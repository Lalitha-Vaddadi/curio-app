import { useEffect, useState } from 'react'
import { Film, RefreshCw, Upload, X } from 'lucide-react'
import { apiRequest, getStoredToken } from '../../lib/api'
import type { LessonCard, Topic } from '../../types/api'

interface CreatePostModalProps {
  open: boolean
  onClose: () => void
  onCreated: (lesson: LessonCard) => void
}

export function CreatePostModal({ open, onClose, onCreated }: CreatePostModalProps) {
  const [topics, setTopics] = useState<Topic[]>([])
  const [topicsLoading, setTopicsLoading] = useState(false)
  const [topicsError, setTopicsError] = useState<string | null>(null)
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

  const loadTopics = () => {
    setTopicsLoading(true)
    setTopicsError(null)
    apiRequest<Topic[]>('/discover/topics')
      .then((list) => {
        setTopics(list)
        if (list.length > 0) {
          setTopicId((prev) => (prev && list.some((t) => t.id === prev) ? prev : list[0].id))
        }
      })
      .catch((err) => {
        setTopicsError(err instanceof Error ? err.message : 'Failed to load topics')
      })
      .finally(() => setTopicsLoading(false))
  }

  useEffect(() => {
    if (!open) return
    loadTopics()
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
    if (!topicId) {
      setError('Please select a topic before publishing.')
      return
    }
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
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 backdrop-blur-md">
      <form
        onSubmit={handleSubmit}
        className="sheet-panel max-h-[90vh] w-full max-w-[430px] space-y-3.5 overflow-y-auto rounded-t-[32px] p-5 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Film className="h-5 w-5 text-[#6D28D9] dark:text-[#D5F45A]" />
            <h3 className="text-lg font-bold">Create Reel / Lesson</h3>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="icon-btn h-9 w-9">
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
          className="input-field"
        />

        <input
          type="text"
          required
          minLength={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="1-line hook"
          className="input-field py-2.5 text-sm"
        />

        <textarea
          rows={3}
          required
          minLength={10}
          value={bodyMarkdown}
          onChange={(e) => setBodyMarkdown(e.target.value)}
          placeholder="Lesson explanation (shown when viewers hold & slide up)..."
          className="input-field py-2.5 text-sm"
        />

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            {topicsLoading ? (
              <div className="input-field py-2.5 text-xs opacity-60">Loading topics...</div>
            ) : topicsError ? (
              <button
                type="button"
                onClick={loadTopics}
                className="input-field flex items-center justify-center gap-1 py-2.5 text-xs font-bold text-rose-500"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Retry topics
              </button>
            ) : topics.length === 0 ? (
              <div className="input-field py-2.5 text-xs text-amber-500">No topics found</div>
            ) : (
              <select
                value={topicId}
                onChange={(e) => setTopicId(e.target.value)}
                required
                className="input-field py-2.5 text-sm"
              >
                {topics.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <select
            value={format}
            onChange={(e) => setFormat(e.target.value as typeof format)}
            className="input-field py-2.5 text-sm"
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
            className="input-field py-2.5 text-sm"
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
            className="input-field py-2.5 text-sm"
          />
        </div>

        <div className="space-y-2 rounded-2xl border border-dashed border-black/20 p-3 dark:border-white/20">
          <label className="flex cursor-pointer items-center justify-center gap-2 text-xs font-bold text-[#6D28D9] dark:text-[#CFA8FA]">
            <Upload className="h-4 w-4" />
            <span>{uploading ? 'Uploading video...' : 'Upload MP4 / WebM video (optional)'}</span>
            <input type="file" accept="video/mp4,video/webm,video/quicktime" onChange={handleFileUpload} className="hidden" />
          </label>
          <input
            type="text"
            value={videoUrl}
            onChange={(e) => setVideoUrl(e.target.value)}
            placeholder="Or paste video URL (blank = auto animated reel)"
            className="input-field py-2 text-xs"
          />
        </div>

        {error && <p className="text-sm font-medium text-rose-500">{error}</p>}

        <button
          type="submit"
          disabled={submitting || uploading || topicsLoading || !topicId}
          className="w-full rounded-full bg-[#D5F45A] py-3.5 text-base font-bold text-[#111115] disabled:opacity-40"
        >
          {submitting ? 'Publishing...' : 'Publish Reel'}
        </button>
      </form>
    </div>
  )
}
