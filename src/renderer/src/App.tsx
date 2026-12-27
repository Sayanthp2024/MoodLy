import { useEffect } from 'react'
import type { PresentationMode } from '@shared/index'
import { FloatingMode } from './modes/floating/FloatingMode'
import { PlayerMode } from './modes/player/PlayerMode'
import { WallpaperMode } from './modes/wallpaper/WallpaperMode'
import { useMoodlyStore } from './store/useMoodlyStore'

interface AppProps {
  readonly initialMode: PresentationMode
}

export function App({ initialMode }: AppProps) {
  const hydrate = useMoodlyStore((s) => s.hydrate)

  useEffect(() => {
    let disposed = false
    let cleanup: (() => void) | undefined

    void hydrate().then((unsubscribe) => {
      if (disposed) {
        unsubscribe()
      } else {
        cleanup = unsubscribe
      }
    })

    return () => {
      disposed = true
      cleanup?.()
    }
  }, [hydrate])

  switch (initialMode) {
    case 'floating':
      return <FloatingMode />
    case 'wallpaper':
      return <WallpaperMode />
    case 'player':
      return <PlayerMode />
  }
}
