import { useState, useCallback, useRef, useEffect } from 'react'

const RESOLUTION_BITRATES: Record<string, number> = {
  '720p': 5000000,
  '1080p': 8000000,
  '1440p': 14000000,
  '2160p': 24000000
}

export function isLinuxPlatform(): boolean {
  return /Linux/.test(navigator.userAgent) && !/Android|Chromium.*cros/i.test(navigator.userAgent)
}

export async function getLinuxSystemAudioStream(): Promise<MediaStream | null> {
  if (!isLinuxPlatform()) return null
  if (!navigator.mediaDevices?.enumerateDevices) return null

  try {
    const devices = await navigator.mediaDevices.enumerateDevices()
    const monitor = devices.find(
      (d) => d.kind === 'audioinput' && /monitor|loopback/i.test(d.label)
    )
    if (!monitor) return null
    return await navigator.mediaDevices.getUserMedia({
      audio: {
        deviceId: { exact: monitor.deviceId },
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false
      }
    })
  } catch (e) {
    console.warn('Linux system audio capture unavailable:', e)
    return null
  }
}

export async function getMacOSVirtualAudioStream(): Promise<MediaStream | null> {
  if (navigator.userAgent.indexOf('Mac') === -1) return null
  try {
    const allDevices = await navigator.mediaDevices.enumerateDevices()
    const virtualDevice = allDevices.find(
      (d) => d.kind === 'audioinput' && /blackhole|loopback|soundflower|virtual/i.test(d.label)
    )
    if (!virtualDevice) return null
    return await navigator.mediaDevices.getUserMedia({
      audio: {
        deviceId: { exact: virtualDevice.deviceId },
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false
      }
    })
  } catch (err) {
    console.warn('System audio via virtual device unavailable:', err)
    return null
  }
}

interface StartRecordingPayload {
  resolution: string
  fps: string
  encoder: string
  format?: string
  systemAudioVolume: number
  microphoneAudioVolume: number
  selectedMicrophoneId: string
}

type StartRecordingFn = (payload: StartRecordingPayload) => Promise<void>

export function useScreenRecorder(): {
  isRecording: boolean
  screenPermissionDenied: boolean
  micPermissionDenied: boolean
  startRecording: StartRecordingFn
  stopRecording: () => void
} {
  const [isRecording, setIsRecording] = useState(false)
  const [screenPermissionDenied, setScreenPermissionDenied] = useState(false)
  const [micPermissionDenied, setMicPermissionDenied] = useState(false)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const audioContextRef = useRef<AudioContext | null>(null)
  const audioNodesRef = useRef<AudioNode[]>([])

  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop()
      } catch (err) {
        console.error('Failed to stop MediaRecorder:', err)
        mediaRecorderRef.current = null
      }
    }
  }, [])

  const startRecording = useCallback(
    async ({
      resolution,
      fps,
      encoder,
      format,
      systemAudioVolume,
      microphoneAudioVolume,
      selectedMicrophoneId
    }: StartRecordingPayload): Promise<void> => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        console.warn('startRecording ignored: a recording is already in progress')
        return
      }

      let desktopStream: MediaStream | null = null
      let micStream: MediaStream | null = null
      let systemAudioStream: MediaStream | null = null
      const ipc = window.electron?.ipcRenderer

      const reportError = (message: string): void => {
        if (ipc) {
          ipc.send('recording-error-renderer', { message })
        }
      }

      try {
        if (!ipc) throw new Error('No IPC found')

        // Screen permission handling differs per OS:
        // - macOS: 'denied'/'restricted' is a hard block; 'not-determined' means
        //   the OS prompt has not been answered yet, so we let getDisplayMedia
        //   trigger it instead of showing a misleading "blocked" overlay.
        // - Windows/Linux: always 'granted'; the source picker handles consent.
        const screenPermission = await ipc.invoke('check-screen-permission')
        const screenBlocked = screenPermission === 'denied' || screenPermission === 'restricted'
        if (screenBlocked) {
          setScreenPermissionDenied(true)
          throw new Error('Screen permission denied')
        }
        setScreenPermissionDenied(false)

        // Microphone is optional. A denied/blocked mic must not abort the whole
        // recording: we fall back to capturing system audio + video only.
        let micAllowed = true
        try {
          const micPermission = await ipc.invoke('check-media-permission', 'microphone')
          micAllowed = micPermission !== 'denied' && micPermission !== 'restricted'
          setMicPermissionDenied(!micAllowed)
        } catch (micCheckErr) {
          console.warn('Mic permission check failed; assuming allowed:', micCheckErr)
          micAllowed = true
          setMicPermissionDenied(false)
        }

        const parsedFps = parseInt(fps, 10) || 30
        desktopStream = await navigator.mediaDevices.getDisplayMedia({
          video: {
            frameRate: { ideal: parsedFps, max: parsedFps },
            displaySurface: 'monitor'
          } as MediaTrackConstraints,
          audio: {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false
          }
        })

        const videoTrack = desktopStream.getVideoTracks()[0]
        if (videoTrack) {
          try {
            await videoTrack.applyConstraints({
              frameRate: { ideal: parsedFps }
            })
          } catch (constraintErr) {
            console.warn('applyConstraints failed (will rely on FFmpeg scale):', constraintErr)
          }
        }

        const micConstraintsBase: MediaTrackConstraints = {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false
        }

        const useExactDevice = selectedMicrophoneId && selectedMicrophoneId !== 'default'

        if (micAllowed) {
          try {
            micStream = await navigator.mediaDevices.getUserMedia({
              video: false,
              audio: useExactDevice
                ? { ...micConstraintsBase, deviceId: { exact: selectedMicrophoneId } }
                : micConstraintsBase
            })
          } catch (micErr) {
            if (useExactDevice) {
              try {
                micStream = await navigator.mediaDevices.getUserMedia({
                  video: false,
                  audio: micConstraintsBase
                })
              } catch (retryErr) {
                console.warn('Microphone unavailable after retry, recording without mic:', retryErr)
                micStream = null
              }
            } else {
              console.warn('Microphone unavailable, recording without mic:', micErr)
              micStream = null
            }
          }
        }

        const desktopAudioTracks = desktopStream.getAudioTracks()

        if (desktopAudioTracks.length === 0) {
          if (isLinuxPlatform()) {
            systemAudioStream = await getLinuxSystemAudioStream()
          } else if (navigator.userAgent.indexOf('Mac') !== -1) {
            systemAudioStream = await getMacOSVirtualAudioStream()
          }
        }

        const audioCtx = new AudioContext()
        if (audioCtx.state === 'suspended') {
          try {
            await Promise.race([
              audioCtx.resume(),
              new Promise<void>((_, reject) =>
                setTimeout(() => reject(new Error('AudioContext resume timeout')), 5000)
              )
            ])
          } catch (resumeErr) {
            console.warn('AudioContext resume failed or timed out:', resumeErr)
          }
        }
        if (audioCtx.state !== 'running') {
          console.warn(
            `AudioContext is "${audioCtx.state}"; recorded audio may be silent. Retrying resume.`
          )
          try {
            await audioCtx.resume()
          } catch (err) {
            console.warn('Final AudioContext resume attempt failed:', err)
          }
        }
        audioContextRef.current = audioCtx
        const dest = audioCtx.createMediaStreamDestination()

        audioNodesRef.current = [dest]

        function safeGain(value: unknown, fallback: number): number {
          const n = Number(value)
          return isFinite(n) && n >= 0 && n <= 100 ? n / 100 : fallback / 100
        }

        const systemTracks =
          desktopAudioTracks.length > 0
            ? desktopAudioTracks
            : (systemAudioStream?.getAudioTracks() ?? [])

        if (systemTracks.length > 0) {
          const systemSource = audioCtx.createMediaStreamSource(new MediaStream([systemTracks[0]]))
          const systemGain = audioCtx.createGain()
          systemGain.gain.value = safeGain(systemAudioVolume, 50)
          systemSource.connect(systemGain)
          systemGain.connect(dest)
          audioNodesRef.current.push(systemSource, systemGain)
        } else {
          console.warn(
            'No system audio available. On macOS install BlackHole or grant Screen Recording to the Electron binary.'
          )
        }

        if (micStream && micStream.getAudioTracks().length > 0) {
          const micSource = audioCtx.createMediaStreamSource(
            new MediaStream([micStream.getAudioTracks()[0]])
          )
          const micGain = audioCtx.createGain()
          micGain.gain.value = safeGain(microphoneAudioVolume, 100)
          micSource.connect(micGain)
          micGain.connect(dest)
          audioNodesRef.current.push(micSource, micGain)
        } else {
          console.warn('No microphone audio track found')
        }

        const mixedStream = new MediaStream([
          ...desktopStream.getVideoTracks(),
          ...dest.stream.getAudioTracks()
        ])

        let mimeType = 'video/webm; codecs=avc1,opus'
        if (!MediaRecorder.isTypeSupported(mimeType)) {
          mimeType = 'video/webm; codecs=h264,opus'
        }
        if (!MediaRecorder.isTypeSupported(mimeType)) {
          mimeType = 'video/webm; codecs=vp9,opus'
        }
        if (!MediaRecorder.isTypeSupported(mimeType)) {
          mimeType = 'video/webm; codecs=vp8,opus'
        }
        if (!MediaRecorder.isTypeSupported(mimeType)) {
          console.warn(`MimeType ${mimeType} not supported, falling back to default webm`)
          mimeType = 'video/webm'
        }

        const mediaRecorder = new MediaRecorder(mixedStream, {
          mimeType,
          videoBitsPerSecond: RESOLUTION_BITRATES[resolution] ?? 8000000,
          audioBitsPerSecond: 192000
        })

        // Sequential chunk chain guarantees backpressure and ensures the final
        // chunk emitted on stop is completely written before `recording-stop`.
        let chunkChain: Promise<void> = Promise.resolve()

        let finalized = false
        const finalizeRecording = async (): Promise<void> => {
          if (finalized) return
          finalized = true
          // Wait for any in-flight `arrayBuffer()` / IPC chunk writes to finish
          await chunkChain.catch(() => {})
          desktopStream?.getTracks().forEach((track) => track.stop())
          micStream?.getTracks().forEach((track) => track.stop())
          systemAudioStream?.getTracks().forEach((track) => track.stop())
          mixedStream.getTracks().forEach((track) => track.stop())
          if (audioContextRef.current) {
            const ctx = audioContextRef.current
            audioContextRef.current = null
            try {
              await ctx.close()
            } catch (err) {
              console.warn('Failed to close AudioContext:', err)
            }
          }
          audioNodesRef.current = []
          if (ipc) {
            ipc.send('recording-stopped')
            try {
              await ipc.invoke('recording-stop')
            } catch (err) {
              console.error('Failed to finalize recording file:', err)
            }
          }
          mediaRecorderRef.current = null
        }

        mediaRecorder.ondataavailable = (e) => {
          if (e.data.size > 0) {
            const blob = e.data
            chunkChain = chunkChain.then(async () => {
              try {
                const buffer = await blob.arrayBuffer()
                if (!ipc) return
                try {
                  await ipc.invoke('recording-chunk-sync', buffer)
                } catch {
                  ipc.send('recording-chunk', buffer)
                }
              } catch (err) {
                console.error('Failed to read recording chunk:', err)
              }
            })
          }
        }

        mediaRecorder.onstop = () => {
          void finalizeRecording()
        }

        mediaRecorder.onerror = (event: Event) => {
          const mediaError = (event as { error?: unknown })?.error
          console.error('MediaRecorder error:', mediaError)
          reportError('The screen recorder failed during capture.')
          void finalizeRecording()
        }

        // If the user ends the screen share through the OS UI, stop cleanly.
        if (videoTrack && typeof videoTrack.addEventListener === 'function') {
          videoTrack.addEventListener('ended', () => {
            console.warn('Screen capture track ended; stopping recording')
            stopRecording()
          })
        }

        const started = await ipc.invoke('recording-start', {
          encoder,
          resolution,
          fps,
          format
        })
        if (!started) {
          throw new Error('Recording could not start (destination folder unavailable?)')
        }

        mediaRecorder.start(250)
        mediaRecorderRef.current = mediaRecorder

        ipc.send('recording-started')
      } catch (e) {
        console.error('Failed to start recording', e)
        // Distinguish a genuine screen-permission refusal (user cancelled the
        // picker / denied the OS prompt) so the UI can guide them properly.
        const errorName = (e as { name?: string })?.name
        if (errorName === 'NotAllowedError') {
          setScreenPermissionDenied(true)
        }
        desktopStream?.getTracks().forEach((track) => track.stop())
        micStream?.getTracks().forEach((track) => track.stop())
        systemAudioStream?.getTracks().forEach((track) => track.stop())
        if (audioContextRef.current) {
          const ctx = audioContextRef.current
          audioContextRef.current = null
          try {
            const result = ctx.close()
            if (result && typeof result.catch === 'function') result.catch(() => {})
          } catch {
            /* ignore */
          }
        }
        audioNodesRef.current = []
        reportError(e instanceof Error ? e.message : String(e))
      }
    },
    [stopRecording]
  )

  useEffect(() => {
    return () => {
      stopRecording()
    }
  }, [stopRecording])

  useEffect(() => {
    const ipc = window.electron?.ipcRenderer
    if (!ipc) return

    const handleStartRecording = (
      _e: unknown,
      {
        resolution,
        fps,
        encoder,
        format,
        systemAudioVolume,
        microphoneAudioVolume,
        selectedMicrophoneId
      }: StartRecordingPayload
    ): void => {
      startRecording({
        resolution,
        fps,
        encoder,
        format,
        systemAudioVolume,
        microphoneAudioVolume,
        selectedMicrophoneId
      })
    }

    const handleStopRecording = (): void => {
      stopRecording()
    }

    const handleSyncSetting = (
      _e: unknown,
      { key, value }: { key: string; value: unknown }
    ): void => {
      if (key === 'isRecording') {
        setIsRecording(value === true)
      }
    }

    ipc.on('start-recording', handleStartRecording)
    ipc.on('stop-recording', handleStopRecording)
    ipc.on('sync-setting', handleSyncSetting)

    return () => {
      ipc.removeAllListeners('start-recording')
      ipc.removeAllListeners('stop-recording')
      ipc.removeAllListeners('sync-setting')
    }
  }, [startRecording, stopRecording])

  return { isRecording, screenPermissionDenied, micPermissionDenied, startRecording, stopRecording }
}
