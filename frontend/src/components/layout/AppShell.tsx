import React, { useEffect, useState } from 'react'
import { NavLink } from 'react-router-dom'
import { Bookmark, Compass, Download, Timer, User, Users, X } from 'lucide-react'
import { useTheme } from '../../context/ThemeContext'
import { OfflineBanner } from '../common/States'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export interface NavDestination {
  id: string
  label: string
  to: string
  icon: React.ComponentType<{ className?: string }>
  enabled: boolean
}

export const PRIMARY_NAV_ITEMS: NavDestination[] = [
  { id: 'discover', label: 'Discover', to: '/', icon: Compass, enabled: true },
  { id: 'library', label: 'Library', to: '/library', icon: Bookmark, enabled: true },
  { id: 'focus', label: 'Focus', to: '/focus', icon: Timer, enabled: true },
  { id: 'community', label: 'Community', to: '/community', icon: Users, enabled: true },
  { id: 'profile', label: 'Profile', to: '/profile', icon: User, enabled: true },
]

export function AppShell({ children }: { children: React.ReactNode }) {
  const { dark } = useTheme()
  const [online, setOnline] = useState<boolean>(() => navigator.onLine)
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null)
  const [dismissInstall, setDismissInstall] = useState(false)

  useEffect(() => {
    const onOnline = () => setOnline(true)
    const onOffline = () => setOnline(false)
    const onInstallPrompt = (e: Event) => {
      e.preventDefault()
      setInstallPrompt(e as BeforeInstallPromptEvent)
    }
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    window.addEventListener('beforeinstallprompt', onInstallPrompt)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
      window.removeEventListener('beforeinstallprompt', onInstallPrompt)
    }
  }, [])

  const handleInstallClick = async () => {
    if (!installPrompt) return
    await installPrompt.prompt()
    await installPrompt.userChoice
    setInstallPrompt(null)
  }

  const visibleNav = PRIMARY_NAV_ITEMS.filter((item) => item.enabled)

  return (
    <div className={`min-h-screen w-full ${dark ? 'bg-[#07060A]' : 'bg-[#EAE6F3]'}`}>
      {/* Mobile-first Pixel 7 optimized frame (412px native, centered up to 430px on larger screens) */}
      <div
        className={`relative mx-auto flex min-h-screen w-full max-w-[430px] flex-col overflow-x-hidden shadow-2xl ${
          dark ? 'aura-bg text-white' : 'aura-bg-light text-[#141218]'
        }`}
      >
        <OfflineBanner online={online} />

        {installPrompt && !dismissInstall && (
          <div className="glass-card mx-4 mt-3 flex items-center justify-between gap-2 rounded-2xl border-[#D5F45A]/50 px-3.5 py-2.5 text-xs">
            <div className="flex items-center gap-2">
              <img src="/icon.svg" alt="Curio" className="h-6 w-6 rounded-lg" />
              <span className="font-bold">Install Curio app</span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handleInstallClick()}
                className="inline-flex items-center gap-1 rounded-full bg-[#D5F45A] px-3 py-1 font-extrabold text-[#111115]"
              >
                <Download className="h-3 w-3" /> Install
              </button>
              <button
                type="button"
                onClick={() => setDismissInstall(true)}
                aria-label="Dismiss install banner"
                className="p-1 opacity-55"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        <main className="flex-1 px-4 pb-28 pt-4">{children}</main>

        {/* Floating Frosted Glass Pill Bottom Navigation */}
        <nav
          aria-label="Primary mobile navigation"
          className="fixed bottom-4 left-1/2 z-30 w-[calc(100%-2rem)] max-w-[398px] -translate-x-1/2"
        >
          <div
            className={`flex items-center justify-between rounded-full border p-1.5 backdrop-blur-2xl ${
              dark
                ? 'border-white/15 bg-[#1B1922]/85 shadow-[0_12px_40px_rgba(0,0,0,0.65)]'
                : 'border-black/10 bg-white/90 shadow-[0_12px_36px_rgba(20,18,24,0.14)]'
            }`}
          >
            {visibleNav.map((item) => {
              const Icon = item.icon
              return (
                <NavLink
                  key={item.id}
                  to={item.to}
                  end={item.to === '/'}
                  aria-label={item.label}
                  className={({ isActive }) =>
                    `flex h-12 w-12 items-center justify-center rounded-full transition-all duration-200 ${
                      isActive
                        ? 'bg-[#D5F45A] text-[#111115] shadow-md scale-105'
                        : dark
                        ? 'text-white/75 hover:bg-white/10 hover:text-white'
                        : 'text-[#524C61] hover:bg-black/5 hover:text-[#141218]'
                    }`
                  }
                >
                  <Icon className="h-5 w-5" />
                </NavLink>
              )
            })}
          </div>
        </nav>
      </div>
    </div>
  )
}
