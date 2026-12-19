import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  Compass,
  Eye,
  Heart,
  MessageCircle,
  Plus,
  Search,
  Sparkles,
  X,
} from 'lucide-react'
import { EmptyState, ErrorState, SkeletonCard } from '../components/common/States'
import { CommentsSheet } from '../components/discover/CommentsSheet'
import { CreatePostModal } from '../components/discover/CreatePostModal'
import { LessonDetailModal } from '../components/discover/LessonDetailModal'
import { ReelPlayerOverlay } from '../components/discover/ReelPlayerOverlay'
import { ReelVideoCanvas } from '../components/discover/ReelVideoCanvas'
import { SaveSheet } from '../components/library/SaveSheet'
import { useAuth } from '../context/AuthContext'
import { useTutor } from '../context/TutorContext'
import { apiRequest } from '../lib/api'
import { formatCompactCount } from '../lib/visuals'
import type {
  Category,
  ConceptSummary,
  FeedEntry,
  FeedResponse,
  LessonCard,
  SearchResponse,
  UserSummary,
} from '../types/api'

function shortCategoryName(name: string): string {
  if (name.includes('Science')) return 'Science'
  if (name.includes('Technology')) return 'Tech & AI'
  if (name.includes('Psychology')) return 'Mind'
  if (name.includes('History')) return 'History'
  if (name.includes('Economics')) return 'Econ'
  if (name.includes('Mathematics')) return 'Math'
  if (name.includes('Arts')) return 'Design'
  return name.split(' ')[0]
}

export function DiscoverPage() {
  const { user } = useAuth()
  const { openTutor } = useTutor()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()

  const [mode, setMode] = useState<'for_you' | 'following' | 'trending'>('for_you')
  const [selectedCategory, setSelectedCategory] = useState<string>('all')
  const [categories, setCategories] = useState<Category[]>([])
  const [creators, setCreators] = useState<UserSummary[]>([])

  const [entries, setEntries] = useState<FeedEntry[]>([])
  const [nextCursor, setNextCursor] = useState<number | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState<SearchResponse | null>(null)
  const [searching, setSearching] = useState(false)

  const [reelOpenLessonId, setReelOpenLessonId] = useState<string | null>(null)
  const [detailLesson, setDetailLesson] = useState<LessonCard | null>(null)
  const [commentsLesson, setCommentsLesson] = useState<LessonCard | null>(null)
  const [saveTarget, setSaveTarget] = useState<{ lesson: LessonCard | null; concept?: ConceptSummary | null } | null>(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  const showToast = (msg: string) => {
    setToast(msg)
    window.setTimeout(() => setToast(null), 2600)
  }

  useEffect(() => {
    apiRequest<Category[]>('/discover/categories').then(setCategories).catch(() => {})
    apiRequest<UserSummary[]>('/creators').then(setCreators).catch(() => {})
  }, [])

  useEffect(() => {
    const lessonId = searchParams.get('lesson')
    if (lessonId) {
      apiRequest<LessonCard>(`/lessons/${lessonId}`)
        .then((l) => {
          setDetailLesson(l)
          setSearchParams({}, { replace: true })
        })
        .catch(() => showToast('Lesson unavailable'))
    }
  }, [searchParams, setSearchParams])

  const loadFeed = async (cursor = 0, append = false) => {
    if (append) setLoadingMore(true)
    else setLoading(true)
    setError(null)
    try {
      const catParam = selectedCategory !== 'all' ? `&category=${encodeURIComponent(selectedCategory)}` : ''
      const res = await apiRequest<FeedResponse>(
        `/discover/feed?mode=${mode}&cursor=${cursor}&limit=8${catParam}`
      )
      setEntries((prev) => (append ? [...prev, ...res.items] : res.items))
      setNextCursor(res.next_cursor)
      setHasMore(res.has_more)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load feed')
    } finally {
      setLoading(false)
      setLoadingMore(false)
    }
  }

  useEffect(() => {
    void loadFeed(0, false)
  }, [mode, selectedCategory, user?.id])

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!searchQuery.trim()) {
      setSearchResults(null)
      return
    }
    setSearching(true)
    try {
      const res = await apiRequest<SearchResponse>(
        `/discover/search?q=${encodeURIComponent(searchQuery.trim())}`
      )
      setSearchResults(res)
    } catch {
      showToast('Search failed')
    } finally {
      setSearching(false)
    }
  }

  const updateLessonInFeed = (lessonId: string, updater: (l: LessonCard) => LessonCard) => {
    setEntries((prev) =>
      prev.map((entry) =>
        entry.entry_type === 'lesson' && entry.lesson?.id === lessonId
          ? { ...entry, lesson: updater(entry.lesson) }
          : entry
      )
    )
    setDetailLesson((curr) => (curr && curr.id === lessonId ? updater(curr) : curr))
  }

  const handleToggleLike = async (lessonId: string) => {
    if (!user) {
      navigate('/profile')
      return
    }
    const res = await apiRequest<{ liked: boolean; like_count: number }>(`/lessons/${lessonId}/react`, {
      method: 'POST',
    })
    updateLessonInFeed(lessonId, (l) => ({ ...l, is_liked: res.liked, like_count: res.like_count }))
  }

  const handleShare = async (lessonId: string) => {
    const res = await apiRequest<{ share_count: number }>(`/lessons/${lessonId}/share`, { method: 'POST' })
    updateLessonInFeed(lessonId, (l) => ({ ...l, share_count: res.share_count }))
    await navigator.clipboard?.writeText(`${window.location.origin}/?lesson=${lessonId}`).catch(() => {})
    showToast('Link copied')
  }

  const handleToggleFollow = async (creatorId: string) => {
    if (!user) {
      navigate('/profile')
      return
    }
    const res = await apiRequest<{ user_id: string; following: boolean; follower_count: number }>(
      `/users/${creatorId}/follow`,
      { method: 'POST' }
    )
    setEntries((prev) =>
      prev.map((entry) =>
        entry.entry_type === 'lesson' && entry.lesson?.creator.id === creatorId
          ? {
              ...entry,
              lesson: {
                ...entry.lesson,
                creator: {
                  ...entry.lesson.creator,
                  is_following: res.following,
                  follower_count: res.follower_count,
                },
              },
            }
          : entry
      )
    )
  }

  const allLessons: LessonCard[] = entries
    .filter((e) => e.entry_type === 'lesson' && e.lesson)
    .map((e) => e.lesson!)

  const liveReels = allLessons.slice(0, 4)

  return (
    <div className="space-y-5 pt-1">
      {toast && (
        <div className="fixed left-1/2 top-5 z-[70] -translate-x-1/2 rounded-full bg-[#D5F45A] px-4 py-2 text-xs font-extrabold text-[#111115] shadow-lg">
          {toast}
        </div>
      )}

      {/* Top Brand Header: Curio + Subtitle */}
      <header className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <img src="/icon.svg" alt="Curio" className="h-10 w-10 rounded-xl shadow" />
          <div>
            <span className="block text-xl font-extrabold leading-none tracking-tight">Curio</span>
            <span className="mt-0.5 block text-[11px] font-medium text-white/60">
              Explore things that interest you.
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (!user) navigate('/profile')
              else setCreateOpen(true)
            }}
            aria-label="Create reel"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-[#D5F45A] text-[#111115] shadow"
          >
            <Plus className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => setSearchOpen((o) => !o)}
            aria-label="Search"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 backdrop-blur-xl"
          >
            <Search className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => openTutor()}
            aria-label="AI Tutor"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-[#CFA8FA] backdrop-blur-xl"
          >
            <Sparkles className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => navigate('/profile')}
            aria-label="Profile"
            className="h-10 w-10 overflow-hidden rounded-full border border-white/25"
          >
            <img
              src={user?.avatar_url || 'https://api.dicebear.com/9.x/initials/svg?seed=LF'}
              alt="Profile"
              className="h-full w-full object-cover"
            />
          </button>
        </div>
      </header>

      {/* Expandable Search */}
      {searchOpen && (
        <form onSubmit={handleSearch} className="relative">
          <input
            type="search"
            autoFocus
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value)
              if (!e.target.value.trim()) setSearchResults(null)
            }}
            placeholder="Search reels, concepts, creators..."
            className="w-full rounded-full border border-white/20 bg-white/10 py-2.5 pl-4 pr-20 text-sm text-white placeholder-white/50 outline-none focus:border-[#D5F45A]"
          />
          <button
            type="button"
            onClick={() => {
              setSearchOpen(false)
              setSearchQuery('')
              setSearchResults(null)
            }}
            className="absolute right-14 top-1/2 -translate-y-1/2 p-1 text-white/60"
          >
            <X className="h-4 w-4" />
          </button>
          <button
            type="submit"
            className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-full bg-[#D5F45A] px-3.5 py-1 text-xs font-extrabold text-[#111115]"
          >
            {searching ? '...' : 'Go'}
          </button>
        </form>
      )}

      {/* Stories / Creators Row ("Your Creators" matching Image 2 Left Screen) */}
      {!searchResults && creators.length > 0 && (
        <section className="space-y-2.5">
          <p className="text-xs font-bold text-white/60">Your Creators</p>
          <div className="no-scrollbar flex gap-3.5 overflow-x-auto pb-1">
            {creators.map((cr) => (
              <button
                key={cr.id}
                type="button"
                onClick={() => navigate(`/creators/${cr.username}`)}
                className="flex shrink-0 flex-col items-center gap-1.5"
              >
                <div className="relative rounded-full bg-gradient-to-tr from-[#D5F45A] to-[#CFA8FA] p-[2.5px]">
                  <img
                    src={cr.avatar_url}
                    alt={cr.display_name}
                    className="h-14 w-14 rounded-full border-2 border-[#0B0A0F] object-cover"
                  />
                  <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-[#0B0A0F] bg-[#D5F45A]" />
                </div>
                <span className="max-w-[60px] truncate text-[11px] font-semibold text-white/80">
                  {cr.display_name.split(' ')[0]}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Filter Pills */}
      {!searchResults && (
        <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
          {[
            { id: 'for_you', label: 'All' },
            { id: 'following', label: 'Following' },
            { id: 'trending', label: 'Trending' },
          ].map((t) => {
            const active = mode === t.id && selectedCategory === 'all'
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setMode(t.id as typeof mode)
                  setSelectedCategory('all')
                }}
                className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold ${
                  active ? 'bg-[#D5F45A] text-[#111115]' : 'bg-white/10 text-white/80'
                }`}
              >
                {t.label}
              </button>
            )
          })}
          {categories.map((cat) => {
            const active = selectedCategory === cat.slug
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(active ? 'all' : cat.slug)}
                className={`shrink-0 rounded-full px-3.5 py-2 text-xs font-bold ${
                  active ? 'bg-[#D5F45A] text-[#111115]' : 'bg-white/10 text-white/80'
                }`}
              >
                {shortCategoryName(cat.name)}
              </button>
            )
          })}
        </div>
      )}

      {/* Search Results */}
      {searchResults ? (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold">Results</h2>
            <button
              type="button"
              onClick={() => setSearchResults(null)}
              className="text-xs font-bold text-[#D5F45A]"
            >
              Back
            </button>
          </div>
          {searchResults.lessons.length === 0 ? (
            <EmptyState
              icon={<Search className="h-6 w-6" />}
              title="No matching reels"
              description="Ask AI Tutor about this topic."
              action={
                <button
                  type="button"
                  onClick={() => openTutor({ initialPrompt: searchResults.query })}
                  className="rounded-full bg-[#D5F45A] px-5 py-2.5 text-sm font-bold text-[#111115]"
                >
                  Ask AI
                </button>
              }
            />
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {searchResults.lessons.map((lesson) => (
                <button
                  key={lesson.id}
                  type="button"
                  onClick={() => setReelOpenLessonId(lesson.id)}
                  className="relative aspect-[3/4] overflow-hidden rounded-[24px] text-left"
                >
                  <ReelVideoCanvas lesson={lesson} active={false} compact />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-black/35" />
                  <div className="absolute bottom-3 left-3 right-3">
                    <p className="line-clamp-2 text-sm font-extrabold leading-tight">{lesson.title}</p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      ) : loading ? (
        <div className="grid grid-cols-2 gap-3">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadFeed(0, false)} />
      ) : allLessons.length === 0 ? (
        <EmptyState
          icon={<Compass className="h-6 w-6" />}
          title="No posts yet"
          description="Follow creators or switch back to All."
          action={
            <button
              type="button"
              onClick={() => {
                setMode('for_you')
                setSelectedCategory('all')
              }}
              className="rounded-full bg-[#D5F45A] px-5 py-2.5 text-sm font-bold text-[#111115]"
            >
              Show All
            </button>
          }
        />
      ) : (
        <>
          {/* "Reels on Now" 2-up Horizontal Portrait Reel Cards (Image 2 Left Screen) */}
          <section className="space-y-3">
            <h2 className="text-base font-bold text-white/85">Reels on Now</h2>
            <div className="no-scrollbar flex snap-x snap-mandatory gap-3 overflow-x-auto pb-1">
              {liveReels.map((lesson) => (
                <div
                  key={`live-${lesson.id}`}
                  onClick={() => setReelOpenLessonId(lesson.id)}
                  className="relative aspect-[3/4.1] w-[62%] shrink-0 cursor-pointer snap-start overflow-hidden rounded-[26px] border border-white/15 bg-black shadow-xl"
                >
                  <ReelVideoCanvas lesson={lesson} active compact />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/90 via-black/15 to-black/50" />

                  {/* Creator Top Pill */}
                  <div className="absolute left-3 right-3 top-3 flex items-center justify-between gap-1.5">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <img
                        src={lesson.creator.avatar_url}
                        alt={lesson.creator.display_name}
                        className="h-7 w-7 rounded-full border border-white/40"
                      />
                      <span className="truncate text-xs font-bold">{lesson.creator.display_name}</span>
                    </div>
                  </div>

                  {/* Bottom Title + Live Stats (Likes, Views, Comments) */}
                  <div className="absolute bottom-3 left-3 right-3 space-y-2">
                    <h3 className="line-clamp-2 text-base font-extrabold uppercase leading-tight tracking-tight">
                      {lesson.title}
                    </h3>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                      <span className="rounded-full bg-[#FF5E3A] px-2 py-0.5 text-white">REEL</span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-black/50 px-2 py-0.5 backdrop-blur">
                        <Eye className="h-3 w-3 text-[#D5F45A]" />
                        {formatCompactCount(lesson.view_count)}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-black/50 px-2 py-0.5 backdrop-blur">
                        <Heart className="h-3 w-3 text-rose-400" />
                        {formatCompactCount(lesson.like_count)}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-black/50 px-2 py-0.5 backdrop-blur">
                        <MessageCircle className="h-3 w-3 text-[#CFA8FA]" />
                        {formatCompactCount(lesson.comment_count)}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Scrollable Instagram Feed Grid ("Explore Posts" matching Image 2 Left Bottom) */}
          <section className="space-y-3">
            <h2 className="text-base font-bold text-white/85">Popular Posts</h2>

            <div className="grid grid-cols-2 gap-3">
              {allLessons.map((lesson) => {
                return (
                  <div
                    key={lesson.id}
                    onClick={() => setReelOpenLessonId(lesson.id)}
                    className="relative aspect-[3/4] cursor-pointer overflow-hidden rounded-[22px] border border-white/10 bg-black shadow-lg"
                  >
                    <ReelVideoCanvas lesson={lesson} active={false} compact />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/90 via-transparent to-black/35" />

                    <div className="absolute left-2.5 top-2.5 rounded-full bg-[#2B7FFF] px-2.5 py-0.5 text-[10px] font-extrabold text-white">
                      {shortCategoryName(lesson.category_name)}
                    </div>

                    <div className="absolute bottom-2.5 left-2.5 right-2.5 space-y-1.5">
                      <p className="line-clamp-2 text-sm font-extrabold leading-tight">{lesson.title}</p>
                      <div className="flex items-center gap-2 text-[11px] font-bold text-white/80">
                        <span className="inline-flex items-center gap-0.5">
                          <Eye className="h-3 w-3" />
                          {formatCompactCount(lesson.view_count)}
                        </span>
                        <span className="inline-flex items-center gap-0.5">
                          <Heart className="h-3 w-3" />
                          {formatCompactCount(lesson.like_count)}
                        </span>
                        <span className="inline-flex items-center gap-0.5">
                          <MessageCircle className="h-3 w-3" />
                          {formatCompactCount(lesson.comment_count)}
                        </span>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>

            {hasMore && nextCursor !== null && (
              <button
                type="button"
                disabled={loadingMore}
                onClick={() => void loadFeed(nextCursor, true)}
                className="w-full rounded-full border border-white/15 bg-white/5 py-3 text-sm font-bold text-white hover:bg-white/10"
              >
                {loadingMore ? 'Loading more...' : 'Scroll / Load more posts'}
              </button>
            )}
          </section>
        </>
      )}

      {/* Full-Screen Instagram Reels Scroller + Hold & Slide Up Gesture */}
      <ReelPlayerOverlay
        lessons={allLessons}
        initialLessonId={reelOpenLessonId}
        onClose={() => setReelOpenLessonId(null)}
        onOpenDetails={(l) => setDetailLesson(l)}
        onOpenComments={(l) => setCommentsLesson(l)}
        onOpenSave={(l) => setSaveTarget({ lesson: l })}
        onOpenCreator={(u) => {
          setReelOpenLessonId(null)
          navigate(`/creators/${u}`)
        }}
        onToggleLike={handleToggleLike}
        onShare={handleShare}
        onToggleFollow={handleToggleFollow}
        onAskTutor={(l) => openTutor({ lessonId: l.id, lessonTitle: l.title })}
        onViewRecorded={(lid, vc) =>
          updateLessonInFeed(lid, (l) => ({ ...l, view_count: vc }))
        }
      />

      {/* Lesson Description & Concepts Page (Your 3rd Uploaded Image) */}
      <LessonDetailModal
        lesson={detailLesson}
        onClose={() => setDetailLesson(null)}
        onOpenCreator={(u) => {
          setDetailLesson(null)
          setReelOpenLessonId(null)
          navigate(`/creators/${u}`)
        }}
        onOpenConcept={(slug) => {
          setDetailLesson(null)
          setReelOpenLessonId(null)
          navigate(`/concepts/${slug}`)
        }}
        onToggleLike={handleToggleLike}
        onOpenSave={(l, c) => setSaveTarget({ lesson: l, concept: c })}
        onShare={handleShare}
        onAskTutor={(l) => openTutor({ lessonId: l.id, lessonTitle: l.title })}
        onMarkedComplete={(id) => {
          updateLessonInFeed(id, (l) => ({ ...l, completed: true, progress_percent: 100 }))
          showToast('Completed!')
        }}
      />

      {/* Comments Drawer */}
      <CommentsSheet
        lessonId={commentsLesson?.id || null}
        onClose={() => setCommentsLesson(null)}
        onCountChange={(lid, delta) =>
          updateLessonInFeed(lid, (l) => ({ ...l, comment_count: Math.max(0, l.comment_count + delta) }))
        }
        onNeedAuth={() => {
          setCommentsLesson(null)
          setReelOpenLessonId(null)
          navigate('/profile')
        }}
      />

      {/* Save Sheet */}
      <SaveSheet
        lesson={saveTarget?.lesson || null}
        initialConcept={saveTarget?.concept || null}
        onClose={() => setSaveTarget(null)}
        onNeedAuth={() => {
          setSaveTarget(null)
          setReelOpenLessonId(null)
          navigate('/profile')
        }}
        onSaved={(res) => {
          if (res.saved_item.lesson) {
            const lid = res.saved_item.lesson.id
            updateLessonInFeed(lid, (l) => ({
              ...l,
              is_saved: true,
              save_count: res.saved_item.lesson?.save_count ?? l.save_count,
            }))
          }
        }}
      />

      {/* Create Post / Reel Modal */}
      <CreatePostModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={(newLesson) => {
          setEntries((prev) => [{ entry_type: 'lesson', lesson: newLesson, quiz: null, source_lesson_title: null }, ...prev])
          showToast('Reel published!')
        }}
      />
    </div>
  )
}
