import { useEffect, useState } from 'react'

export function SplashScreen({ onDone }: { onDone: () => void }) {
  const [fading, setFading] = useState(false)

  useEffect(() => {
    const fadeTimer = window.setTimeout(() => setFading(true), 950)
    const doneTimer = window.setTimeout(() => onDone(), 1300)
    return () => {
      window.clearTimeout(fadeTimer)
      window.clearTimeout(doneTimer)
    }
  }, [onDone])

  return (
    <div
      className={`fixed inset-0 z-[100] flex items-center justify-center bg-[#07060A] transition-opacity duration-300 ${
        fading ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      <div className="aura-bg flex h-full w-full max-w-[430px] flex-col items-center justify-center px-8 text-center">
        <div className="relative mb-6 flex h-24 w-24 items-center justify-center rounded-[30px] border border-white/20 bg-white/10 shadow-[0_0_60px_rgba(207,168,250,0.4)] backdrop-blur-2xl">
          <img src="/icon.svg" alt="Curio" className="h-16 w-16 rounded-2xl" />
        </div>

        <h1 className="bg-gradient-to-r from-white via-[#CFA8FA] to-[#D5F45A] bg-clip-text text-[42px] font-extrabold tracking-tight text-transparent">
          Curio
        </h1>
        <p className="mt-2 text-base font-medium text-white/70">
          Explore things that interest you.
        </p>

        <div className="mt-10 h-1 w-28 overflow-hidden rounded-full bg-white/15">
          <div className="h-full w-2/3 animate-pulse rounded-full bg-gradient-to-r from-[#CFA8FA] to-[#D5F45A]" />
        </div>
      </div>
    </div>
  )
}
