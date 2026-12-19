import { useEffect, useState } from 'react'
import { Bookmark, Check, FolderPlus, Layers, Sparkles, X } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { apiRequest } from '../../lib/api'
import type { Collection, ConceptSummary, LessonCard, LibraryOverviewResponse, SaveItemResponse } from '../../types/api'

interface SaveSheetProps {
  lesson: LessonCard | null
  initialConcept?: ConceptSummary | null
  onClose: () => void
  onSaved?: (res: SaveItemResponse) => void
  onNeedAuth: () => void
}

export function SaveSheet({ lesson, initialConcept, onClose, onSaved, onNeedAuth }: SaveSheetProps) {
  const { user } = useAuth()
  const [targetMode, setTargetMode] = useState<'lesson' | string>(
    initialConcept ? initialConcept.id : 'lesson'
  )
  const [takeaway, setTakeaway] = useState('')
  const [collections, setCollections] = useState<Collection[]>([])
  const [selectedCollectionId, setSelectedCollectionId] = useState<string>('')
  const [newColName, setNewColName] = useState('')
  const [creatingCol, setCreatingCol] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<SaveItemResponse | null>(null)

  useEffect(() => {
    setTargetMode(initialConcept ? initialConcept.id : 'lesson')
    setResult(null)
    setError(null)
    setTakeaway('')
  }, [lesson?.id, initialConcept?.id])

  useEffect(() => {
    if (!user || (!lesson && !initialConcept)) return
    apiRequest<LibraryOverviewResponse>('/library/overview')
      .then((res) => {
        setCollections(res.collections)
        if (res.collections.length > 0 && !selectedCollectionId) {
          setSelectedCollectionId(res.collections[0].id)
        }
      })
      .catch(() => {})
  }, [user, lesson?.id, initialConcept?.id])

  if (!lesson && !initialConcept) return null

  const concepts = lesson?.concepts || (initialConcept ? [initialConcept] : [])

  const handleCreateCollection = async () => {
    if (!newColName.trim()) return
    setCreatingCol(true)
    setError(null)
    try {
      const col = await apiRequest<Collection>('/library/collections', {
        method: 'POST',
        body: JSON.stringify({
          name: newColName.trim(),
          description: '',
          visibility: 'private',
        }),
      })
      setCollections((prev) => [col, ...prev])
      setSelectedCollectionId(col.id)
      setNewColName('')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not create folder')
    } finally {
      setCreatingCol(false)
    }
  }

  const handleSave = async () => {
    if (!user) {
      onNeedAuth()
      return
    }
    setSaving(true)
    setError(null)
    try {
      const payload =
        targetMode === 'lesson' && lesson
          ? {
              lesson_id: lesson.id,
              takeaway,
              note_body: '',
              collection_id: selectedCollectionId || null,
            }
          : {
              concept_id: targetMode,
              takeaway,
              note_body: '',
              collection_id: selectedCollectionId || null,
            }
      const res = await apiRequest<SaveItemResponse>('/library/saved', {
        method: 'POST',
        body: JSON.stringify(payload),
      })
      setResult(res)
      onSaved?.(res)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/70 backdrop-blur-md">
      <div className="max-h-[88vh] w-full max-w-[430px] overflow-y-auto rounded-t-[32px] border border-white/15 bg-[#17151E] p-5 text-white shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bookmark className="h-5 w-5 text-[#D5F45A]" />
            <h3 className="text-lg font-bold">Save to Library</h3>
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

        {!user ? (
          <div className="rounded-2xl bg-white/[0.06] p-5 text-center">
            <p className="text-sm text-white/75">Sign in to save lessons and folders.</p>
            <button
              type="button"
              onClick={onNeedAuth}
              className="mt-4 rounded-full bg-[#D5F45A] px-6 py-2.5 text-sm font-bold text-[#111115]"
            >
              Sign In
            </button>
          </div>
        ) : result ? (
          <div className="space-y-4">
            <div className="flex items-center gap-3 rounded-2xl bg-emerald-500/20 p-4 text-emerald-100">
              <Check className="h-5 w-5 shrink-0 text-emerald-400" />
              <p className="text-base font-bold">Saved!</p>
            </div>

            {result.suggested_related_concepts.length > 0 && (
              <div className="rounded-2xl bg-white/[0.06] p-4">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#CFA8FA]">
                  <Sparkles className="h-3.5 w-3.5" />
                  Related in your library
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {result.suggested_related_concepts.map((rc) => (
                    <span
                      key={rc.id}
                      className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold"
                    >
                      {rc.title}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={onClose}
              className="w-full rounded-full bg-[#D5F45A] py-3 text-base font-bold text-[#111115]"
            >
              Done
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="space-y-2">
              {lesson && (
                <button
                  type="button"
                  onClick={() => setTargetMode('lesson')}
                  className={`flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-left text-sm font-semibold ${
                    targetMode === 'lesson'
                      ? 'border-[#D5F45A] bg-[#D5F45A]/15 text-[#D5F45A]'
                      : 'border-white/10 bg-white/[0.04]'
                  }`}
                >
                  <span className="line-clamp-1">Lesson: {lesson.title}</span>
                  {targetMode === 'lesson' && <Check className="h-4 w-4 shrink-0" />}
                </button>
              )}

              {concepts.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setTargetMode(c.id)}
                  className={`flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-left text-sm font-semibold ${
                    targetMode === c.id
                      ? 'border-[#D5F45A] bg-[#D5F45A]/15 text-[#D5F45A]'
                      : 'border-white/10 bg-white/[0.04]'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Layers className="h-4 w-4 shrink-0" />
                    {c.title}
                  </span>
                  {targetMode === c.id && <Check className="h-4 w-4 shrink-0" />}
                </button>
              ))}
            </div>

            <input
              type="text"
              value={takeaway}
              onChange={(e) => setTakeaway(e.target.value)}
              placeholder="Quick takeaway (optional)..."
              className="w-full rounded-2xl border border-white/15 bg-black/30 px-4 py-3 text-sm text-white placeholder-white/40 outline-none focus:border-[#D5F45A]"
            />

            {/* Folder Picker */}
            <div className="space-y-2">
              {collections.length > 0 && (
                <select
                  value={selectedCollectionId}
                  onChange={(e) => setSelectedCollectionId(e.target.value)}
                  className="w-full rounded-2xl border border-white/15 bg-black/40 px-4 py-3 text-sm text-white outline-none focus:border-[#D5F45A]"
                >
                  <option value="">No folder</option>
                  {collections.map((col) => (
                    <option key={col.id} value={col.id}>
                      {col.name}
                    </option>
                  ))}
                </select>
              )}

              <div className="flex gap-2">
                <input
                  type="text"
                  value={newColName}
                  onChange={(e) => setNewColName(e.target.value)}
                  placeholder="New folder name..."
                  className="flex-1 rounded-2xl border border-white/15 bg-black/30 px-3.5 py-2.5 text-sm text-white placeholder-white/40 outline-none"
                />
                <button
                  type="button"
                  disabled={!newColName.trim() || creatingCol}
                  onClick={handleCreateCollection}
                  className="inline-flex items-center gap-1 rounded-2xl bg-white/15 px-4 py-2.5 text-xs font-bold text-white disabled:opacity-40"
                >
                  <FolderPlus className="h-4 w-4" />
                  Add
                </button>
              </div>
            </div>

            {error && <p className="text-sm text-rose-400">{error}</p>}

            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="w-full rounded-full bg-[#D5F45A] py-3.5 text-base font-bold text-[#111115] disabled:opacity-40"
            >
              {saving ? 'Saving...' : 'Save'}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
