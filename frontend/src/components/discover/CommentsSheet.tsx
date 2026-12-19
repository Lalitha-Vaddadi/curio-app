import { useEffect, useState } from 'react'
import { Send, Trash2, X } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { apiRequest } from '../../lib/api'
import type { LessonComment } from '../../types/api'

interface CommentsSheetProps {
  lessonId: string | null
  onClose: () => void
  onCountChange: (lessonId: string, delta: number) => void
  onNeedAuth: () => void
}

export function CommentsSheet({ lessonId, onClose, onCountChange, onNeedAuth }: CommentsSheetProps) {
  const { user } = useAuth()
  const [comments, setComments] = useState<LessonComment[]>([])
  const [loading, setLoading] = useState(false)
  const [body, setBody] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!lessonId) return
    setLoading(true)
    apiRequest<LessonComment[]>(`/lessons/${lessonId}/comments`)
      .then(setComments)
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [lessonId])

  if (!lessonId) return null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!user) {
      onNeedAuth()
      return
    }
    if (!body.trim()) return
    setSubmitting(true)
    try {
      const created = await apiRequest<LessonComment>(`/lessons/${lessonId}/comments`, {
        method: 'POST',
        body: JSON.stringify({ body: body.trim() }),
      })
      setComments((prev) => [created, ...prev])
      setBody('')
      onCountChange(lessonId, 1)
    } finally {
      setSubmitting(false)
    }
  }

  const handleDelete = async (commentId: string) => {
    await apiRequest(`/lessons/${lessonId}/comments/${commentId}`, { method: 'DELETE' })
    setComments((prev) => prev.filter((c) => c.id !== commentId))
    onCountChange(lessonId, -1)
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/60 backdrop-blur-sm">
      <div className="sheet-panel flex h-[68vh] w-full max-w-[430px] flex-col rounded-t-[32px] shadow-2xl">
        <div className="flex items-center justify-between border-b border-black/10 px-5 py-4 dark:border-white/10">
          <h3 className="text-base font-bold">Comments ({comments.length})</h3>
          <button type="button" onClick={onClose} aria-label="Close comments" className="icon-btn h-9 w-9">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {loading ? (
            <p className="text-center text-sm opacity-55">Loading comments...</p>
          ) : comments.length === 0 ? (
            <p className="py-10 text-center text-sm opacity-55">No comments yet. Start the discussion!</p>
          ) : (
            comments.map((c) => (
              <div key={c.id} className="flex items-start gap-3 rounded-2xl bg-black/[0.04] p-3 dark:bg-white/[0.05]">
                <img src={c.user.avatar_url} alt={c.user.display_name} className="h-9 w-9 rounded-full" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold opacity-70">@{c.user.username}</p>
                  <p className="mt-0.5 text-sm leading-snug">{c.body}</p>
                </div>
                {user?.id === c.user.id && (
                  <button
                    type="button"
                    onClick={() => void handleDelete(c.id)}
                    aria-label="Delete comment"
                    className="p-1.5 opacity-45 hover:text-rose-500 hover:opacity-100"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))
          )}
        </div>

        <form onSubmit={handleSubmit} className="flex items-center gap-2 border-t border-black/10 p-3.5 dark:border-white/10">
          <input
            type="text"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder={user ? 'Add a comment...' : 'Sign in to comment...'}
            className="input-field flex-1 rounded-full py-2.5 text-sm"
          />
          <button
            type="submit"
            disabled={submitting || (Boolean(user) && !body.trim())}
            aria-label="Post comment"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-[#D5F45A] text-[#111115] disabled:opacity-40"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  )
}
