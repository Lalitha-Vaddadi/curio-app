import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Bookmark,
  FolderOpen,
  Globe,
  History,
  Layers,
  Lock,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import { EmptyState, ErrorState, SkeletonCard } from '../components/common/States'
import { useAuth } from '../context/AuthContext'
import { useTutor } from '../context/TutorContext'
import { apiRequest } from '../lib/api'
import { getFolderTheme, getLessonPalette } from '../lib/visuals'
import type { Collection, LibraryOverviewResponse } from '../types/api'

function FolderCard({
  collection,
  index,
  onOpen,
}: {
  collection: Collection
  index: number
  onOpen: (c: Collection) => void
}) {
  const theme = getFolderTheme(index)
  const previewItems = collection.items.slice(0, 3)

  return (
    <button
      type="button"
      onClick={() => onOpen(collection)}
      className="group relative flex w-full flex-col text-left transition-transform active:scale-[0.98]"
    >
      {/* Folder Back + Tab (Inspired by Image 3) */}
      <div className="relative h-8 w-full">
        <div
          className="absolute bottom-0 left-0 h-7 w-20 rounded-t-2xl"
          style={{ backgroundColor: theme.tab }}
        />
        <div
          className="absolute bottom-0 left-0 right-0 h-4 rounded-tr-2xl"
          style={{ backgroundColor: theme.tab }}
        />

        {/* Peeking Preview Cards inside folder pocket */}
        <div className="absolute -bottom-1 left-3 right-3 flex items-end justify-center gap-1.5 px-1">
          {previewItems.length > 0 ? (
            previewItems.map((ci, idx) => {
              const format = ci.saved_item.lesson?.format || 'diagram'
              const pal = getLessonPalette(format)
              const rot = idx === 0 ? '-rotate-6' : idx === 1 ? 'rotate-3' : 'rotate-6'
              return (
                <div
                  key={ci.id}
                  className={`h-11 w-12 rounded-xl border border-white/40 bg-gradient-to-br ${pal.thumbBg} shadow-md transition-transform group-hover:-translate-y-1 ${rot}`}
                />
              )
            })
          ) : (
            <>
              <div className="h-9 w-11 -rotate-6 rounded-xl border border-white/30 bg-white/25" />
              <div className="h-10 w-11 rotate-6 rounded-xl border border-white/30 bg-white/35" />
            </>
          )}
        </div>
      </div>

      {/* Folder Front Pocket */}
      <div
        className="relative z-10 flex h-28 flex-col justify-between rounded-[22px] p-4 shadow-[0_12px_28px_rgba(0,0,0,0.35)]"
        style={{ backgroundColor: theme.body, color: theme.text }}
      >
        <div>
          <h3 className="line-clamp-2 text-[17px] font-extrabold leading-tight">{collection.name}</h3>
          <p className="mt-1 text-xs font-semibold" style={{ color: theme.subtext }}>
            {collection.item_count} {collection.item_count === 1 ? 'item' : 'items'}
          </p>
        </div>

        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1 text-[11px] font-bold opacity-80">
            {collection.visibility === 'public' ? <Globe className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
            {collection.visibility}
          </span>
          <div
            className="flex h-7 w-7 items-center justify-center rounded-full text-white shadow"
            style={{ backgroundColor: theme.badgeBg }}
          >
            <FolderOpen className="h-3.5 w-3.5" />
          </div>
        </div>
      </div>
    </button>
  )
}

export function LibraryPage() {
  const { user } = useAuth()
  const { openTutor } = useTutor()
  const navigate = useNavigate()

  const [tab, setTab] = useState<'folders' | 'saved' | 'history'>('folders')
  const [data, setData] = useState<LibraryOverviewResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [showNewModal, setShowNewModal] = useState(false)
  const [newColName, setNewColName] = useState('')
  const [newColPublic, setNewColPublic] = useState(false)

  const [activeFolder, setActiveFolder] = useState<Collection | null>(null)
  const [editingName, setEditingName] = useState(false)
  const [renameText, setRenameText] = useState('')

  const loadLibrary = async () => {
    if (!user) {
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const res = await apiRequest<LibraryOverviewResponse>('/library/overview')
      setData(res)
      if (activeFolder) {
        const updated = res.collections.find((c) => c.id === activeFolder.id) || null
        setActiveFolder(updated)
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load library')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadLibrary()
  }, [user?.id])

  if (!user) {
    return (
      <div className="space-y-5 pt-2">
        <h1 className="text-[34px] font-extrabold tracking-tight">Saved</h1>
        <EmptyState
          icon={<Bookmark className="h-6 w-6" />}
          title="Your knowledge folders"
          description="Sign in to create folders and save lessons or concepts."
          action={
            <button
              type="button"
              onClick={() => navigate('/profile')}
              className="rounded-full bg-[#D5F45A] px-6 py-3 text-sm font-bold text-[#111115]"
            >
              Sign In
            </button>
          }
        />
      </div>
    )
  }

  const handleCreateCollection = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newColName.trim()) return
    await apiRequest('/library/collections', {
      method: 'POST',
      body: JSON.stringify({
        name: newColName.trim(),
        description: '',
        visibility: newColPublic ? 'public' : 'private',
      }),
    })
    setNewColName('')
    setNewColPublic(false)
    setShowNewModal(false)
    await loadLibrary()
  }

  const handleToggleVisibility = async (col: Collection) => {
    await apiRequest(`/library/collections/${col.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ visibility: col.visibility === 'public' ? 'private' : 'public' }),
    })
    await loadLibrary()
  }

  const handleRename = async (col: Collection) => {
    if (!renameText.trim()) return
    await apiRequest(`/library/collections/${col.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ name: renameText.trim() }),
    })
    setEditingName(false)
    await loadLibrary()
  }

  const handleDeleteCollection = async (colId: string) => {
    await apiRequest(`/library/collections/${colId}`, { method: 'DELETE' })
    setActiveFolder(null)
    await loadLibrary()
  }

  const handleRemoveFromCollection = async (colId: string, savedItemId: string) => {
    await apiRequest(`/library/collections/${colId}/items/${savedItemId}`, { method: 'DELETE' })
    await loadLibrary()
  }

  const handleMoveItem = async (srcColId: string, savedItemId: string, targetColId: string) => {
    if (!targetColId || srcColId === targetColId) return
    await apiRequest(`/library/collections/${srcColId}/items/${savedItemId}/move`, {
      method: 'POST',
      body: JSON.stringify({ target_collection_id: targetColId }),
    })
    await loadLibrary()
  }

  const handleDeleteHistory = async (historyId: string) => {
    await apiRequest(`/library/history/${historyId}`, { method: 'DELETE' })
    await loadLibrary()
  }

  const collections = data?.collections || []
  const savedItems = data?.saved_items || []
  const history = data?.history || []

  return (
    <div className="library-grid-bg -mx-4 min-h-[82vh] px-4 pt-2">
      {/* Header matching Image 3: Big "Saved" + "N folders" + "+" button */}
      <header className="flex items-center justify-between">
        <h1 className="text-[34px] font-extrabold tracking-tight">Saved</h1>
        <div className="flex items-center gap-2.5">
          <span className="text-sm font-semibold opacity-70">
            {collections.length} {collections.length === 1 ? 'folder' : 'folders'}
          </span>
          <button
            type="button"
            onClick={() => setShowNewModal(true)}
            aria-label="Create new folder"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur-md transition hover:bg-[#D5F45A] hover:text-[#111115]"
          >
            <Plus className="h-5 w-5" />
          </button>
        </div>
      </header>

      {/* Clean Pill Tabs */}
      <div className="mt-4 flex gap-2">
        {[
          { id: 'folders', label: 'Folders' },
          { id: 'saved', label: `All Saved (${savedItems.length})` },
          { id: 'history', label: 'History' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as typeof tab)}
            className={`rounded-full px-4 py-2 text-sm font-bold transition ${
              tab === t.id
                ? 'bg-[#D5F45A] text-[#111115]'
                : 'bg-white/10 text-white/80 backdrop-blur-md'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Main Body */}
      <div className="mt-6">
        {loading ? (
          <div className="space-y-4">
            <SkeletonCard />
            <SkeletonCard />
          </div>
        ) : error ? (
          <ErrorState message={error} onRetry={() => void loadLibrary()} />
        ) : tab === 'folders' ? (
          collections.length === 0 ? (
            <EmptyState
              icon={<FolderOpen className="h-6 w-6" />}
              title="No folders yet"
              description="Tap + to create your first topic folder."
              action={
                <button
                  type="button"
                  onClick={() => setShowNewModal(true)}
                  className="rounded-full bg-[#D5F45A] px-6 py-2.5 text-sm font-bold text-[#111115]"
                >
                  New Folder
                </button>
              }
            />
          ) : (
            <div className="grid grid-cols-2 gap-x-3.5 gap-y-6 pb-4">
              {collections.map((col, idx) => (
                <FolderCard key={col.id} collection={col} index={idx} onOpen={(c) => setActiveFolder(c)} />
              ))}
            </div>
          )
        ) : tab === 'saved' ? (
          savedItems.length === 0 ? (
            <EmptyState
              icon={<Layers className="h-6 w-6" />}
              title="Nothing saved yet"
              description="Tap Bookmark on any lesson or concept in Discover."
            />
          ) : (
            <div className="space-y-3 pb-4">
              {savedItems.map((si) => {
                const title = si.lesson ? si.lesson.title : si.concept?.title || 'Saved'
                const pal = getLessonPalette(si.lesson?.format || 'diagram')
                return (
                  <div
                    key={si.id}
                    className="glass-card flex items-center justify-between gap-3 rounded-2xl p-3.5"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        si.concept
                          ? navigate(`/concepts/${si.concept.slug}`)
                          : navigate(`/?lesson=${si.lesson?.id}`)
                      }
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <div className={`h-12 w-12 shrink-0 rounded-xl bg-gradient-to-br ${pal.thumbBg}`} />
                      <div className="min-w-0">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-[#CFA8FA]">
                          {si.concept ? 'Concept' : 'Lesson'}
                        </span>
                        <p className="truncate text-base font-bold">{title}</p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        openTutor({
                          lessonId: si.lesson?.id,
                          lessonTitle: si.lesson?.title,
                          conceptId: si.concept?.id,
                          conceptTitle: si.concept?.title,
                        })
                      }
                      aria-label="Ask AI"
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10 text-[#CFA8FA]"
                    >
                      <Sparkles className="h-4 w-4" />
                    </button>
                  </div>
                )
              })}
            </div>
          )
        ) : history.length === 0 ? (
          <EmptyState
            icon={<History className="h-6 w-6" />}
            title="No recent history"
            description="Lessons you read appear here."
          />
        ) : (
          <div className="space-y-3 pb-4">
            {history.map((item) => (
              <div
                key={item.id}
                className="glass-card flex items-center justify-between gap-3 rounded-2xl p-3.5"
              >
                <button
                  type="button"
                  onClick={() => navigate(`/?lesson=${item.lesson.id}`)}
                  className="min-w-0 flex-1 text-left"
                >
                  <p className="truncate text-base font-bold">{item.lesson.title}</p>
                  <p className="text-xs text-white/60">
                    {item.completed ? 'Completed' : `${item.progress_percent}%`} • {item.lesson.topic_name}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => void handleDeleteHistory(item.id)}
                  aria-label="Remove history"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-rose-300"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* New Folder Sheet */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-md">
          <form
            onSubmit={handleCreateCollection}
            className="w-full max-w-[430px] space-y-4 rounded-t-[32px] border border-white/15 bg-[#17151E] p-5 text-white shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">New Folder</h3>
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <input
              type="text"
              autoFocus
              required
              value={newColName}
              onChange={(e) => setNewColName(e.target.value)}
              placeholder="Folder name (e.g. Astronomy)"
              className="w-full rounded-2xl border border-white/15 bg-black/35 px-4 py-3 text-base text-white placeholder-white/40 outline-none focus:border-[#D5F45A]"
            />
            <label className="flex items-center gap-2 text-sm text-white/75">
              <input
                type="checkbox"
                checked={newColPublic}
                onChange={(e) => setNewColPublic(e.target.checked)}
              />
              Public folder
            </label>
            <button
              type="submit"
              className="w-full rounded-full bg-[#D5F45A] py-3 text-base font-bold text-[#111115]"
            >
              Create Folder
            </button>
          </form>
        </div>
      )}

      {/* Folder Detail Drawer */}
      {activeFolder && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-md">
          <div className="max-h-[85vh] w-full max-w-[430px] overflow-y-auto rounded-t-[32px] border border-white/15 bg-[#17151E] p-5 text-white shadow-2xl">
            <div className="mb-4 flex items-center justify-between gap-2">
              {editingName ? (
                <div className="flex flex-1 items-center gap-2">
                  <input
                    type="text"
                    value={renameText}
                    onChange={(e) => setRenameText(e.target.value)}
                    className="flex-1 rounded-xl border border-[#D5F45A] bg-black/40 px-3 py-1.5 text-base font-bold outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => void handleRename(activeFolder)}
                    className="rounded-full bg-[#D5F45A] px-3.5 py-1.5 text-xs font-bold text-[#111115]"
                  >
                    Save
                  </button>
                </div>
              ) : (
                <div>
                  <h3 className="text-xl font-extrabold">{activeFolder.name}</h3>
                  <p className="text-xs text-white/60">{activeFolder.item_count} items</p>
                </div>
              )}

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleToggleVisibility(activeFolder)}
                  className="rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold"
                >
                  {activeFolder.visibility === 'public' ? 'Public' : 'Private'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingName(true)
                    setRenameText(activeFolder.name)
                  }}
                  aria-label="Rename folder"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10"
                >
                  <Pencil className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleDeleteCollection(activeFolder.id)}
                  aria-label="Delete folder"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-rose-500/20 text-rose-300"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveFolder(null)
                    setEditingName(false)
                  }}
                  aria-label="Close folder"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {activeFolder.items.length === 0 ? (
              <p className="py-8 text-center text-sm text-white/60">No items inside yet.</p>
            ) : (
              <div className="space-y-2.5">
                {activeFolder.items.map((ci) => {
                  const si = ci.saved_item
                  const title = si.lesson ? si.lesson.title : si.concept?.title || 'Item'
                  const otherCols = collections.filter((c) => c.id !== activeFolder.id)
                  return (
                    <div
                      key={ci.id}
                      className="flex items-center justify-between gap-2 rounded-2xl bg-white/[0.06] p-3.5"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setActiveFolder(null)
                          if (si.concept) navigate(`/concepts/${si.concept.slug}`)
                          else navigate(`/?lesson=${si.lesson?.id}`)
                        }}
                        className="min-w-0 flex-1 text-left"
                      >
                        <span className="text-[11px] font-bold uppercase text-[#CFA8FA]">
                          {si.concept ? 'Concept' : 'Lesson'}
                        </span>
                        <p className="truncate text-base font-bold">{title}</p>
                      </button>

                      <div className="flex items-center gap-1.5">
                        {otherCols.length > 0 && (
                          <select
                            defaultValue=""
                            onChange={(e) => void handleMoveItem(activeFolder.id, si.id, e.target.value)}
                            className="rounded-xl bg-black/40 px-2 py-1.5 text-xs text-white"
                          >
                            <option value="" disabled>
                              Move
                            </option>
                            {otherCols.map((oc) => (
                              <option key={oc.id} value={oc.id}>
                                {oc.name}
                              </option>
                            ))}
                          </select>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleRemoveFromCollection(activeFolder.id, si.id)}
                          aria-label="Remove"
                          className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-rose-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
