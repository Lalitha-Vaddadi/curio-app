import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BookmarkPlus, BookOpen, Send, Sparkles, X } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useTutor } from '../../context/TutorContext'
import { apiRequest } from '../../lib/api'
import type { TutorAskResponse } from '../../types/api'

interface ChatItem {
  role: 'user' | 'assistant'
  text: string
  response?: TutorAskResponse
}

const QUICK_ACTIONS: Array<{
  label: string
  action: 'simplify' | 'analogy' | 'define' | 'practice_question'
  prompt: string
}> = [
  { label: 'Simpler', action: 'simplify', prompt: 'Explain this simply.' },
  { label: 'Analogy', action: 'analogy', prompt: 'Give me an analogy.' },
  { label: 'Define', action: 'define', prompt: 'Define key terms.' },
  { label: 'Quiz me', action: 'practice_question', prompt: 'Give me a practice question.' },
]

export function AiTutorDrawer() {
  const { isOpen, target, closeTutor } = useTutor()
  const { user } = useAuth()
  const navigate = useNavigate()
  const [input, setInput] = useState('')
  const [messages, setMessages] = useState<ChatItem[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [savedNotice, setSavedNotice] = useState<string | null>(null)

  useEffect(() => {
    setMessages([])
    setError(null)
    setSavedNotice(null)
    if (isOpen && target.initialPrompt) {
      void sendQuestion(
        target.initialPrompt,
        target.wrongAnswer ? 'explain_wrong_answer' : 'ask'
      )
    }
  }, [isOpen, target.lessonId, target.conceptId, target.initialPrompt])

  if (!isOpen) return null

  const sendQuestion = async (
    questionText: string,
    action:
      | 'ask'
      | 'simplify'
      | 'analogy'
      | 'define'
      | 'check_understanding'
      | 'practice_question'
      | 'explain_wrong_answer' = 'ask'
  ) => {
    const trimmed = questionText.trim()
    if (!trimmed) return

    const nextHistory = [...messages, { role: 'user' as const, text: trimmed }]
    setMessages(nextHistory)
    setInput('')
    setLoading(true)
    setError(null)

    try {
      const res = await apiRequest<TutorAskResponse>('/tutor/ask', {
        method: 'POST',
        body: JSON.stringify({
          question: trimmed,
          action,
          lesson_id: target.lessonId || null,
          concept_id: target.conceptId || null,
          wrong_answer: target.wrongAnswer || null,
          history: nextHistory.slice(-8).map((m) => ({ role: m.role, content: m.text })),
        }),
      })
      setMessages((prev) => [...prev, { role: 'assistant', text: res.answer, response: res }])
    } catch (e) {
      setError(e instanceof Error ? e.message : 'AI Tutor unavailable')
    } finally {
      setLoading(false)
    }
  }

  const handleSaveNote = async (text: string) => {
    if (!user || (!target.lessonId && !target.conceptId)) return
    await apiRequest('/library/notes', {
      method: 'POST',
      body: JSON.stringify({
        lesson_id: target.lessonId || null,
        concept_id: target.conceptId || null,
        body: `[AI Tutor]\n${text}`,
      }),
    })
    setSavedNotice('Saved to notes')
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/60 backdrop-blur-md">
      <div className="sheet-panel flex h-[88vh] w-full max-w-[430px] flex-col rounded-t-[32px] shadow-2xl">
        <div className="flex items-center justify-between border-b border-black/10 px-5 py-4 dark:border-white/10">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#CFA8FA] text-[#140F1C]">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold">AI Tutor</h3>
              <p className="line-clamp-1 text-xs opacity-60">
                {target.lessonTitle || target.conceptTitle || 'Ask anything'}
              </p>
            </div>
          </div>
          <button type="button" onClick={closeTutor} aria-label="Close AI Tutor" className="icon-btn h-9 w-9">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="no-scrollbar flex gap-2 overflow-x-auto border-b border-black/10 px-4 py-2.5 dark:border-white/10">
          {QUICK_ACTIONS.map((qa) => (
            <button
              key={qa.action}
              type="button"
              disabled={loading}
              onClick={() => sendQuestion(qa.prompt, qa.action)}
              className="pill-muted shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold hover:bg-[#D5F45A] hover:text-[#111115]"
            >
              {qa.label}
            </button>
          ))}
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {messages.length === 0 && (
            <div className="rounded-2xl border border-dashed border-black/15 p-6 text-center dark:border-white/15">
              <Sparkles className="mx-auto mb-2 h-6 w-6 text-[#6D28D9] dark:text-[#CFA8FA]" />
              <p className="text-base font-bold">Contextual Study Help</p>
              <p className="mt-1 text-sm opacity-65">Pick a chip above or ask your question below.</p>
            </div>
          )}

          {messages.map((msg, idx) => (
            <div
              key={idx}
              className={`rounded-2xl p-4 text-[15px] ${
                msg.role === 'user'
                  ? 'ml-8 bg-[#CFA8FA] font-medium text-[#140F1C]'
                  : 'glass-card mr-4'
              }`}
            >
              <p className="whitespace-pre-wrap leading-relaxed">{msg.text.replace(/\*\*/g, '')}</p>

              {msg.response && (
                <div className="mt-3 space-y-2.5 border-t border-black/10 pt-2.5 text-xs dark:border-white/10">
                  {msg.response.source_supported_points.length > 0 && (
                    <div>
                      <p className="font-bold text-emerald-600 dark:text-emerald-300">From lesson</p>
                      <ul className="mt-1 list-disc space-y-1 pl-4 opacity-80">
                        {msg.response.source_supported_points.slice(0, 2).map((pt, i) => (
                          <li key={i}>{pt}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {msg.response.additional_explanation && (
                    <p className="opacity-80">{msg.response.additional_explanation}</p>
                  )}

                  {msg.response.practice_prompt && (
                    <div className="rounded-xl bg-[#CFA8FA]/20 p-2.5 text-[#4C1D95] dark:text-[#E9D5FF]">
                      {msg.response.practice_prompt}
                    </div>
                  )}

                  {msg.response.suggested_lessons.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {msg.response.suggested_lessons.map((sl) => (
                        <button
                          key={sl.id}
                          type="button"
                          onClick={() => {
                            closeTutor()
                            navigate(`/?lesson=${sl.id}`)
                          }}
                          className="pill-muted inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold"
                        >
                          <BookOpen className="h-3 w-3 text-[#6D28D9] dark:text-[#D5F45A]" />
                          {sl.title}
                        </button>
                      ))}
                    </div>
                  )}

                  {user && (target.lessonId || target.conceptId) && (
                    <button
                      type="button"
                      onClick={() => handleSaveNote(msg.text)}
                      className="inline-flex items-center gap-1 pt-1 font-bold text-[#6D28D9] dark:text-[#D5F45A]"
                    >
                      <BookmarkPlus className="h-3.5 w-3.5" />
                      Save note
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}

          {loading && (
            <div className="glass-card mr-8 animate-pulse rounded-2xl p-4 text-sm opacity-65">Thinking...</div>
          )}

          {error && <p className="text-sm text-rose-500">{error}</p>}
          {savedNotice && <p className="text-sm text-emerald-600 dark:text-emerald-400">{savedNotice}</p>}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault()
            void sendQuestion(input, 'ask')
          }}
          className="flex items-center gap-2 border-t border-black/10 p-3.5 dark:border-white/10"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask a question..."
            className="input-field flex-1 rounded-full py-2.5 text-sm"
          />
          <button
            type="submit"
            disabled={!input.trim() || loading}
            aria-label="Send"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-[#D5F45A] text-[#111115] disabled:opacity-40"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  )
}
