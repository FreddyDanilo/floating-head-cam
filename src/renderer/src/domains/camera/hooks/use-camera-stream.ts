import { useEffect, useRef, useState } from 'react'
import { classifyCameraError, isCameraBlockingError } from '../camera-errors'

export type CameraQualityPreset = 'eco' | 'small' | 'medium' | 'high'

function buildVideoConstraints(
  selectedDeviceId: string,
  quality: CameraQualityPreset
): MediaTrackConstraints {
  if (quality === 'eco') {
    return {
      deviceId: { exact: selectedDeviceId },
      width: { ideal: 640, max: 640 },
      height: { ideal: 480, max: 480 },
      frameRate: { ideal: 24, max: 30 }
    }
  }
  if (quality === 'small') {
    return {
      deviceId: { exact: selectedDeviceId },
      width: { ideal: 854, max: 1280 },
      height: { ideal: 480, max: 720 },
      aspectRatio: { ideal: 16 / 9 },
      frameRate: { ideal: 30, max: 30 }
    }
  }
  if (quality === 'medium') {
    return {
      deviceId: { exact: selectedDeviceId },
      width: { ideal: 1280, max: 1280 },
      height: { ideal: 720, max: 720 },
      aspectRatio: { ideal: 16 / 9 },
      frameRate: { ideal: 30, max: 30 }
    }
  }
  return {
    deviceId: { exact: selectedDeviceId },
    width: { ideal: 1920, max: 1920 },
    height: { ideal: 1080, max: 1080 },
    aspectRatio: { ideal: 16 / 9 },
    frameRate: { ideal: 30, max: 60 }
  }
}

export function useCameraStream(
  selectedDeviceId: string,
  powerOn: boolean,
  retryNonce = 0,
  quality: CameraQualityPreset = 'high'
): {
  videoRef: React.RefObject<HTMLVideoElement | null>
  permissionError: boolean
} {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [permissionError, setPermissionError] = useState(false)

  useEffect(() => {
    const videoElement = videoRef.current

    if (!selectedDeviceId || !powerOn) {
      if (videoElement?.srcObject) {
        const stream = videoElement.srcObject as MediaStream
        stream.getTracks().forEach((track) => track.stop())
        videoElement.srcObject = null
      }
      return
    }

    let isActive = true
    let streamInstance: MediaStream | null = null

    const acquireWithFallback = async (): Promise<MediaStream> => {
      try {
        return await navigator.mediaDevices.getUserMedia({
          video: buildVideoConstraints(selectedDeviceId, quality),
          audio: false
        })
      } catch (err) {
        // Older VGA/USB webcams may reject 1080p/720p constraints; gracefully
        // step down to basic device capture before surfacing an error.
        if (classifyCameraError(err) === 'constraint') {
          try {
            return await navigator.mediaDevices.getUserMedia({
              video: { deviceId: { exact: selectedDeviceId } },
              audio: false
            })
          } catch {
            return await navigator.mediaDevices.getUserMedia({ video: true, audio: false })
          }
        }
        throw err
      }
    }

    const startStream = async (): Promise<void> => {
      try {
        const stream = await acquireWithFallback()

        if (!isActive) {
          stream.getTracks().forEach((track) => track.stop())
          return
        }

        streamInstance = stream
        if (videoElement) {
          videoElement.srcObject = stream
        }
        setPermissionError(false)
      } catch (err) {
        if (isCameraBlockingError(err)) {
          setPermissionError(true)
        }
        console.error('Error starting video stream:', err)
      }
    }

    void startStream()

    return () => {
      isActive = false
      if (streamInstance) {
        streamInstance.getTracks().forEach((track) => track.stop())
      }
      if (videoElement?.srcObject) {
        const stream = videoElement.srcObject as MediaStream
        stream.getTracks().forEach((track) => track.stop())
        videoElement.srcObject = null
      }
    }
  }, [selectedDeviceId, powerOn, retryNonce, quality])

  return { videoRef, permissionError }
}
