import React, { createContext, useContext, useState } from 'react'

export interface TutorTargetContext {
  lessonId?: string
  lessonTitle?: string
  conceptId?: string
  conceptTitle?: string
  initialPrompt?: string
  wrongAnswer?: string
}

interface TutorContextValue {
  isOpen: boolean
  target: TutorTargetContext
  openTutor: (ctx?: TutorTargetContext) => void
  closeTutor: () => void
}

const TutorContext = createContext<TutorContextValue | null>(null)

export function TutorProvider({ children }: { children: React.ReactNode }) {
  const [isOpen, setIsOpen] = useState(false)
  const [target, setTarget] = useState<TutorTargetContext>({})

  const openTutor = (ctx: TutorTargetContext = {}) => {
    setTarget(ctx)
    setIsOpen(true)
  }

  const closeTutor = () => setIsOpen(false)

  return (
    <TutorContext.Provider value={{ isOpen, target, openTutor, closeTutor }}>
      {children}
    </TutorContext.Provider>
  )
}

export function useTutor() {
  const ctx = useContext(TutorContext)
  if (!ctx) throw new Error('useTutor must be used inside TutorProvider')
  return ctx
}
