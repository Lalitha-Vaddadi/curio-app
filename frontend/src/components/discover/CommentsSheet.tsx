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
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/65 backdrop-blur-sm">
      <div className="flex h-[68vh] w-full max-w-[430px] flex-col rounded-t-[32px] border border-white/15 bg-[#17151E] text-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <h3 className="text-base font-bold">Comments ({comments.length})</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close comments"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {loading ? (
            <p className="text-center text-sm text-white/50">Loading comments...</p>
          ) : comments.length === 0 ? (
            <p className="py-10 text-center text-sm text-white/50">No comments yet. Start the discussion!</p>
          ) : (
            comments.map((c) => (
              <div key={c.id} className="flex items-start gap-3 rounded-2xl bg-white/[0.05] p-3">
                <img src={c.user.avatar_url} alt={c.user.display_name} className="h-9 w-9 rounded-full" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-white/75">@{c.user.username}</p>
                  <p className="mt-0.5 text-sm leading-snug text-white">{c.body}</p>
                </div>
                {user?.id === c.user.id && (
                  <button
                    type="button"
                    onClick={() => void handleDelete(c.id)}
                    aria-label="Delete comment"
                    className="p-1.5 text-white/40 hover:text-rose-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))
          )}
        </div>

        <form onSubmit={handleSubmit} className="flex items-center gap-2 border-t border-white/10 p-3.5">
          <input
            type="text"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder={user ? 'Add a comment...' : 'Sign in to comment...'}
            className="flex-1 rounded-full border border-white/15 bg-black/35 px-4 py-2.5 text-sm text-white placeholder-white/40 outline-none focus:border-[#D5F45A]"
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
