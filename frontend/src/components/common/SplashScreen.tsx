import { useEffect, useState } from 'react'
import { useTheme } from '../../context/ThemeContext'

export function SplashScreen({ onDone }: { onDone: () => void }) {
  const { dark } = useTheme()
  const [fading, setFading] = useState(false)

  useEffect(() => {
    const fadeTimer = window.setTimeout(() => setFading(true), 850)
    const doneTimer = window.setTimeout(() => onDone(), 1150)
    return () => {
      window.clearTimeout(fadeTimer)
      window.clearTimeout(doneTimer)
    }
  }, [onDone])

  return (
    <div
      className={`fixed inset-0 z-[100] flex items-center justify-center transition-opacity duration-300 ${
        dark ? 'bg-[#07060A]' : 'bg-[#EAE4F5]'
      } ${fading ? 'pointer-events-none opacity-0' : 'opacity-100'}`}
    >
      <div
        className={`flex h-full w-full max-w-[430px] flex-col items-center justify-center px-8 text-center ${
          dark ? 'aura-bg text-white' : 'aura-bg-light text-[#141218]'
        }`}
      >
        <div
          className={`relative mb-6 flex h-24 w-24 items-center justify-center rounded-[30px] border shadow-[0_0_60px_rgba(207,168,250,0.4)] backdrop-blur-2xl ${
            dark ? 'border-white/20 bg-white/10' : 'border-[#D7CFE8] bg-white'
          }`}
        >
          <img src="/icon.svg" alt="Curio" className="h-16 w-16 rounded-2xl" />
        </div>

        <h1 className="bg-gradient-to-r from-[#7E3AF2] via-[#EC4899] to-[#84CC16] bg-clip-text text-[42px] font-extrabold tracking-tight text-transparent dark:from-white dark:via-[#CFA8FA] dark:to-[#D5F45A]">
          Curio
        </h1>
        <p className="text-muted mt-2 text-base font-semibold">
          Explore things that interest you.
        </p>

        <div className="mt-10 h-1.5 w-28 overflow-hidden rounded-full bg-black/10 dark:bg-white/15">
          <div className="h-full w-2/3 animate-pulse rounded-full bg-gradient-to-r from-[#7E3AF2] to-[#D5F45A]" />
        </div>
      </div>
    </div>
  )
}
