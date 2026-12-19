import { useEffect, useState } from 'react'
import { Film, Upload, X } from 'lucide-react'
import { apiRequest, getStoredToken } from '../../lib/api'
import type { LessonCard, Topic } from '../../types/api'

interface CreatePostModalProps {
  open: boolean
  onClose: () => void
  onCreated: (lesson: LessonCard) => void
}

export function CreatePostModal({ open, onClose, onCreated }: CreatePostModalProps) {
  const [topics, setTopics] = useState<Topic[]>([])
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [bodyMarkdown, setBodyMarkdown] = useState('')
  const [topicId, setTopicId] = useState('')
  const [format, setFormat] = useState<'short_video' | 'animated' | 'diagram' | 'text_visual'>('short_video')
  const [difficulty, setDifficulty] = useState<'beginner' | 'intermediate' | 'advanced'>('beginner')
  const [conceptTitle, setConceptTitle] = useState('')
  const [videoUrl, setVideoUrl] = useState('')
  const [uploading, setUploading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    apiRequest<Topic[]>('/discover/topics')
      .then((list) => {
        setTopics(list)
        if (list.length > 0 && !topicId) setTopicId(list[0].id)
      })
      .catch(() => {})
  }, [open])

  if (!open) return null

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    setError(null)
    try {
      const formData = new FormData()
      formData.append('file', file)
      const token = getStoredToken()
      const resp = await fetch(`${import.meta.env.VITE_API_BASE_URL || '/api'}/media/upload`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: formData,
      })
      if (!resp.ok) {
        const errData = await resp.json().catch(() => ({}))
        throw new Error(errData.detail || 'Upload failed')
      }
      const data = await resp.json()
      setVideoUrl(data.url)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed')
    } finally {
      setUploading(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    setError(null)
    try {
      const created = await apiRequest<LessonCard>('/lessons', {
        method: 'POST',
        body: JSON.stringify({
          title,
          description,
          learning_objective: description,
          body_markdown: bodyMarkdown,
          topic_id: topicId,
          format,
          duration_seconds: 60,
          difficulty,
          video_url: videoUrl,
          concept_title: conceptTitle,
        }),
      })
      setTitle('')
      setDescription('')
      setBodyMarkdown('')
      setConceptTitle('')
      setVideoUrl('')
      onCreated(created)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not publish post')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-md">
      <form
        onSubmit={handleSubmit}
        className="max-h-[90vh] w-full max-w-[430px] space-y-3.5 overflow-y-auto rounded-t-[32px] border border-white/15 bg-[#17151E] p-5 text-white shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Film className="h-5 w-5 text-[#D5F45A]" />
            <h3 className="text-lg font-bold">Create Reel / Lesson</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <input
          type="text"
          required
          minLength={3}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Title (e.g. How Quantum Tunneling Powers Flash Drives)"
          className="w-full rounded-2xl border border-white/15 bg-black/35 px-4 py-3 text-base text-white placeholder-white/40 outline-none focus:border-[#D5F45A]"
        />

        <input
          type="text"
          required
          minLength={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="1-line hook"
          className="w-full rounded-2xl border border-white/15 bg-black/35 px-4 py-3 text-sm text-white placeholder-white/40 outline-none focus:border-[#D5F45A]"
        />

        <textarea
          rows={3}
          required
          minLength={10}
          value={bodyMarkdown}
          onChange={(e) => setBodyMarkdown(e.target.value)}
          placeholder="Lesson explanation (shown when viewers hold & slide up)..."
          className="w-full rounded-2xl border border-white/15 bg-black/35 px-4 py-3 text-sm text-white placeholder-white/40 outline-none focus:border-[#D5F45A]"
        />

        <div className="grid grid-cols-2 gap-2.5">
          <select
            value={topicId}
            onChange={(e) => setTopicId(e.target.value)}
            className="rounded-2xl border border-white/15 bg-black/45 px-3 py-2.5 text-sm text-white"
          >
            {topics.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>

          <select
            value={format}
            onChange={(e) => setFormat(e.target.value as typeof format)}
            className="rounded-2xl border border-white/15 bg-black/45 px-3 py-2.5 text-sm text-white"
          >
            <option value="short_video">Reel Video</option>
            <option value="animated">Animated</option>
            <option value="diagram">Diagram</option>
            <option value="text_visual">Illustrated</option>
          </select>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <select
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value as typeof difficulty)}
            className="rounded-2xl border border-white/15 bg-black/45 px-3 py-2.5 text-sm text-white"
          >
            <option value="beginner">Beginner</option>
            <option value="intermediate">Intermediate</option>
            <option value="advanced">Advanced</option>
          </select>

          <input
            type="text"
            value={conceptTitle}
            onChange={(e) => setConceptTitle(e.target.value)}
            placeholder="Key concept (optional)"
            className="rounded-2xl border border-white/15 bg-black/35 px-3 py-2.5 text-sm text-white placeholder-white/40 outline-none"
          />
        </div>

        {/* Upload video file or paste MP4/WebM URL */}
        <div className="space-y-2 rounded-2xl border border-dashed border-white/20 p-3">
          <label className="flex cursor-pointer items-center justify-center gap-2 text-xs font-bold text-[#CFA8FA]">
            <Upload className="h-4 w-4" />
            <span>{uploading ? 'Uploading video...' : 'Upload MP4 / WebM video (optional)'}</span>
            <input type="file" accept="video/mp4,video/webm,video/quicktime" onChange={handleFileUpload} className="hidden" />
          </label>
          <input
            type="text"
            value={videoUrl}
            onChange={(e) => setVideoUrl(e.target.value)}
            placeholder="Or paste video URL (blank = auto animated reel)"
            className="w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-xs text-white placeholder-white/40 outline-none"
          />
        </div>

        {error && <p className="text-sm text-rose-400">{error}</p>}

        <button
          type="submit"
          disabled={submitting || uploading}
          className="w-full rounded-full bg-[#D5F45A] py-3.5 text-base font-bold text-[#111115] disabled:opacity-40"
        >
          {submitting ? 'Publishing...' : 'Publish Reel'}
        </button>
      </form>
    </div>
  )
}
