import React, { Suspense, lazy, useEffect, useState } from 'react'

const CameraPage = lazy(() =>
  import('./domains/camera/camera.page').then((m) => ({ default: m.CameraPage }))
)
const SettingsPage = lazy(() =>
  import('./domains/settings/settings.page').then((m) => ({ default: m.SettingsPage }))
)
const PermissionsPage = lazy(() =>
  import('./domains/permissions/permissions.page').then((m) => ({ default: m.PermissionsPage }))
)
const CountdownPage = lazy(() =>
  import('./domains/recording/countdown.page').then((m) => ({ default: m.CountdownPage }))
)
const RecordingWorkerPage = lazy(() =>
  import('./domains/camera/recording-worker.page').then((m) => ({
    default: m.RecordingWorkerPage
  }))
)

function App(): React.JSX.Element {
  const [route, setRoute] = useState<string>(() => window.location.hash)
  useEffect(() => {
    const handleHashChange = (): void => {
      setRoute(window.location.hash)
    }
    window.addEventListener('hashchange', handleHashChange)
    return () => window.removeEventListener('hashchange', handleHashChange)
  }, [])

  let page: React.JSX.Element
  if (route === '#/settings') {
    page = <SettingsPage />
  } else if (route === '#/permissions') {
    page = <PermissionsPage />
  } else if (route === '#/countdown') {
    page = <CountdownPage />
  } else if (route === '#/worker') {
    page = <RecordingWorkerPage />
  } else {
    page = <CameraPage />
  }

  return <Suspense fallback={null}>{page}</Suspense>
}

export default App
