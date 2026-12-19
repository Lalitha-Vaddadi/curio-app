import { useState } from 'react'
import { CheckCircle2, HelpCircle, Sparkles, XCircle } from 'lucide-react'
import { apiRequest } from '../../lib/api'
import { useTutor } from '../../context/TutorContext'
import type { Quiz, QuizAttemptResponse } from '../../types/api'

export function KnowledgeCheckCard({
  quiz,
  sourceLessonTitle,
}: {
  quiz: Quiz
  sourceLessonTitle?: string | null
}) {
  const { openTutor } = useTutor()
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [startedAt] = useState<number>(() => Date.now())
  const [submitting, setSubmitting] = useState(false)
  const [result, setResult] = useState<QuizAttemptResponse | null>(null)
  const [error, setError] = useState<string | null>(null)

  const allAnswered = quiz.questions.every((q) => Boolean(answers[q.id]))

  const handleSubmit = async () => {
    setSubmitting(true)
    setError(null)
    try {
      const res = await apiRequest<QuizAttemptResponse>(`/quizzes/${quiz.id}/attempt`, {
        method: 'POST',
        body: JSON.stringify({
          answers,
          response_time_ms: Date.now() - startedAt,
        }),
      })
      setResult(res)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to submit')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="rounded-[28px] border border-[#CFA8FA]/40 bg-gradient-to-br from-[#2B1F3D]/95 to-[#15131C]/95 p-5 text-white shadow-lg backdrop-blur-xl">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#D5F45A] text-[#111115]">
            <HelpCircle className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#CFA8FA]">Quick Check</p>
            <h3 className="text-base font-bold text-white">{quiz.title}</h3>
          </div>
        </div>
        {result && (
          <span className="rounded-full bg-[#D5F45A] px-3 py-1 text-xs font-extrabold text-[#111115]">
            {result.correct_count}/{result.total_count}
          </span>
        )}
      </div>

      <div className="space-y-4">
        {quiz.questions.map((q, idx) => {
          const fb = result?.feedback.find((f) => f.question_id === q.id)
          return (
            <div key={q.id} className="rounded-2xl bg-white/[0.06] p-4">
              <p className="text-base font-semibold leading-snug text-white">
                {idx + 1}. {q.prompt}
              </p>
              <div className="mt-3 space-y-2">
                {q.options.map((opt) => {
                  const selected = answers[q.id] === opt
                  let optStyle = 'border-white/10 bg-white/[0.04] text-white/90 hover:border-white/30'
                  if (fb) {
                    if (opt === fb.correct_answer) {
                      optStyle = 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                    } else if (selected && !fb.is_correct) {
                      optStyle = 'border-rose-400 bg-rose-500/20 text-rose-100'
                    }
                  } else if (selected) {
                    optStyle = 'border-[#D5F45A] bg-[#D5F45A]/15 text-[#D5F45A]'
                  }

                  return (
                    <button
                      key={opt}
                      type="button"
                      disabled={Boolean(result)}
                      onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: opt }))}
                      className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left text-sm font-medium transition ${optStyle}`}
                    >
                      <span>{opt}</span>
                      {fb && opt === fb.correct_answer && (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                      )}
                      {fb && selected && !fb.is_correct && (
                        <XCircle className="h-4 w-4 shrink-0 text-rose-400" />
                      )}
                    </button>
                  )
                })}
              </div>

              {fb && (
                <div className="mt-3 rounded-xl bg-black/30 p-3 text-sm text-white/85">
                  <p className="font-semibold">{fb.is_correct ? 'Correct!' : fb.explanation}</p>
                  {!fb.is_correct && (
                    <button
                      type="button"
                      onClick={() =>
                        openTutor({
                          lessonId: quiz.lesson_id || undefined,
                          lessonTitle: sourceLessonTitle || quiz.title,
                          conceptId: quiz.concept_id || undefined,
                          wrongAnswer: fb.submitted_answer,
                          initialPrompt: `Why is "${fb.submitted_answer}" incorrect for "${q.prompt}"?`,
                        })
                      }
                      className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold text-[#D5F45A]"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      Ask AI why
                    </button>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>

      {error && <p className="mt-2 text-sm text-rose-400">{error}</p>}

      {!result && (
        <button
          type="button"
          disabled={!allAnswered || submitting}
          onClick={handleSubmit}
          className="mt-4 w-full rounded-full bg-[#D5F45A] py-3 text-sm font-bold text-[#111115] transition hover:brightness-95 disabled:opacity-40"
        >
          {submitting ? 'Checking...' : 'Check Answers'}
        </button>
      )}
    </section>
  )
}
