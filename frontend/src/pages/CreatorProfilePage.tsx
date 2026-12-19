import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Eye, FolderOpen, Heart, UserCheck, UserPlus } from 'lucide-react'
import { EmptyState, ErrorState, SkeletonCard } from '../components/common/States'
import { CommentsSheet } from '../components/discover/CommentsSheet'
import { LessonDetailModal } from '../components/discover/LessonDetailModal'
import { ReelPlayerOverlay } from '../components/discover/ReelPlayerOverlay'
import { ReelVideoCanvas } from '../components/discover/ReelVideoCanvas'
import { SaveSheet } from '../components/library/SaveSheet'
import { useAuth } from '../context/AuthContext'
import { useTutor } from '../context/TutorContext'
import { apiRequest } from '../lib/api'
import { formatCompactCount } from '../lib/visuals'
import type { ConceptSummary, CreatorProfileResponse, LessonCard } from '../types/api'

export function CreatorProfilePage() {
  const { username } = useParams<{ username: string }>()
  const { user } = useAuth()
  const { openTutor } = useTutor()
  const navigate = useNavigate()

  const [data, setData] = useState<CreatorProfileResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [reelOpenLessonId, setReelOpenLessonId] = useState<string | null>(null)
  const [detailLesson, setDetailLesson] = useState<LessonCard | null>(null)
  const [commentsLesson, setCommentsLesson] = useState<LessonCard | null>(null)
  const [saveTarget, setSaveTarget] = useState<{ lesson: LessonCard | null; concept?: ConceptSummary | null } | null>(null)

  const loadCreator = async () => {
    if (!username) return
    setLoading(true)
    setError(null)
    try {
      const res = await apiRequest<CreatorProfileResponse>(`/users/${username}`)
      setData(res)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load creator')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadCreator()
  }, [username, user?.id])

  const handleToggleFollow = async () => {
    if (!data) return
    if (!user) {
      navigate('/profile')
      return
    }
    const res = await apiRequest<{ following: boolean; follower_count: number }>(
      `/users/${data.creator.id}/follow`,
      { method: 'POST' }
    )
    setData((prev) =>
      prev
        ? {
            ...prev,
            creator: { ...prev.creator, is_following: res.following, follower_count: res.follower_count },
          }
        : prev
    )
  }

  const updateLesson = (lessonId: string, updater: (l: LessonCard) => LessonCard) => {
    setData((prev) =>
      prev ? { ...prev, lessons: prev.lessons.map((l) => (l.id === lessonId ? updater(l) : l)) } : prev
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
    updateLesson(lessonId, (l) => ({ ...l, is_liked: res.liked, like_count: res.like_count }))
  }

  const handleShare = async (lessonId: string) => {
    const res = await apiRequest<{ share_count: number }>(`/lessons/${lessonId}/share`, { method: 'POST' })
    updateLesson(lessonId, (l) => ({ ...l, share_count: res.share_count }))
  }

  return (
    <div className="space-y-4 pt-1">
      <header className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => navigate(-1)}
          aria-label="Back"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 backdrop-blur-xl"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <span className="text-sm font-bold">@{username}</span>
        <div className="w-10" />
      </header>

      {loading ? (
        <SkeletonCard />
      ) : error || !data ? (
        <ErrorState message={error || 'Profile unavailable'} onRetry={() => void loadCreator()} />
      ) : (
        <div className="relative overflow-hidden rounded-[32px] border border-white/15 bg-[#121017] p-5 shadow-2xl">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3.5">
              <img
                src={data.creator.avatar_url}
                alt={data.creator.display_name}
                className="h-16 w-16 rounded-full border-2 border-white/30"
              />
              <div>
                <h1 className="text-[26px] font-extrabold leading-tight">{data.creator.display_name}</h1>
                <p className="text-xs text-white/60">@{data.creator.username}</p>
              </div>
            </div>

            {user?.id !== data.creator.id && (
              <button
                type="button"
                onClick={() => void handleToggleFollow()}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold ${
                  data.creator.is_following
                    ? 'bg-white/15 text-white'
                    : 'bg-[#D5F45A] text-[#111115]'
                }`}
              >
                {data.creator.is_following ? <UserCheck className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}
                {data.creator.is_following ? 'Following' : 'Follow'}
              </button>
            )}
          </div>

          {data.bio && <p className="mt-3 text-sm text-white/75">{data.bio}</p>}

          <div className="mt-4 grid grid-cols-3 gap-2 border-y border-white/10 py-3 text-left">
            <div>
              <p className="text-xl font-extrabold">{data.creator.follower_count}</p>
              <p className="text-xs text-white/55">Followers</p>
            </div>
            <div>
              <p className="text-xl font-extrabold">{data.lessons.length}</p>
              <p className="text-xs text-white/55">Creations</p>
            </div>
            <div>
              <p className="text-xl font-extrabold">{data.public_collections.length}</p>
              <p className="text-xs text-white/55">Folders</p>
            </div>
          </div>

          {data.creator.expertise_areas.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {data.creator.expertise_areas.map((area) => (
                <span key={area} className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold">
                  @{area.toLowerCase().replace(/\s+/g, '')}
                </span>
              ))}
            </div>
          )}

          <h2 className="mt-5 text-base font-bold">Creations</h2>
          {data.lessons.length === 0 ? (
            <div className="mt-3">
              <EmptyState
                icon={<FolderOpen className="h-6 w-6" />}
                title="No reels yet"
                description="Nothing published yet."
              />
            </div>
          ) : (
            <div className="mt-3 grid grid-cols-3 gap-2">
              {data.lessons.map((lesson) => (
                <button
                  key={lesson.id}
                  type="button"
                  onClick={() => setReelOpenLessonId(lesson.id)}
                  className="relative aspect-[3/4] overflow-hidden rounded-2xl border border-white/10 bg-black text-left"
                >
                  <ReelVideoCanvas lesson={lesson} active={false} compact />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent" />
                  <div className="absolute bottom-1.5 left-1.5 right-1.5 space-y-0.5">
                    <p className="line-clamp-1 text-[11px] font-bold">{lesson.title}</p>
                    <div className="flex items-center gap-2 text-[10px] font-bold text-white/80">
                      <span className="inline-flex items-center gap-0.5">
                        <Eye className="h-2.5 w-2.5" />
                        {formatCompactCount(lesson.view_count)}
                      </span>
                      <span className="inline-flex items-center gap-0.5">
                        <Heart className="h-2.5 w-2.5" />
                        {formatCompactCount(lesson.like_count)}
                      </span>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {data && (
        <ReelPlayerOverlay
          lessons={data.lessons}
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
          onToggleFollow={() => void handleToggleFollow()}
          onAskTutor={(l) => openTutor({ lessonId: l.id, lessonTitle: l.title })}
          onViewRecorded={(lid, vc) => updateLesson(lid, (l) => ({ ...l, view_count: vc }))}
        />
      )}

      <LessonDetailModal
        lesson={detailLesson}
        onClose={() => setDetailLesson(null)}
        onOpenCreator={(u) => navigate(`/creators/${u}`)}
        onOpenConcept={(slug) => navigate(`/concepts/${slug}`)}
        onToggleLike={handleToggleLike}
        onOpenSave={(l, c) => setSaveTarget({ lesson: l, concept: c })}
        onShare={handleShare}
        onAskTutor={(l) => openTutor({ lessonId: l.id, lessonTitle: l.title })}
      />

      <CommentsSheet
        lessonId={commentsLesson?.id || null}
        onClose={() => setCommentsLesson(null)}
        onCountChange={(lid, delta) =>
          updateLesson(lid, (l) => ({ ...l, comment_count: Math.max(0, l.comment_count + delta) }))
        }
        onNeedAuth={() => {
          setCommentsLesson(null)
          navigate('/profile')
        }}
      />

      <SaveSheet
        lesson={saveTarget?.lesson || null}
        initialConcept={saveTarget?.concept || null}
        onClose={() => setSaveTarget(null)}
        onNeedAuth={() => {
          setSaveTarget(null)
          navigate('/profile')
        }}
      />
    </div>
  )
}
