import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  Award,
  BarChart3,
  CheckCircle2,
  Eye,
  Heart,
  LogOut,
  MailCheck,
  Moon,
  Plus,
  Sparkles,
  Sun,
  X,
} from 'lucide-react'
import { SkeletonCard } from '../components/common/States'
import { CommentsSheet } from '../components/discover/CommentsSheet'
import { CreatePostModal } from '../components/discover/CreatePostModal'
import { LessonDetailModal } from '../components/discover/LessonDetailModal'
import { ReelPlayerOverlay } from '../components/discover/ReelPlayerOverlay'
import { ReelVideoCanvas } from '../components/discover/ReelVideoCanvas'
import { SaveSheet } from '../components/library/SaveSheet'
import { useAuth } from '../context/AuthContext'
import { useTheme } from '../context/ThemeContext'
import { useTutor } from '../context/TutorContext'
import { apiRequest } from '../lib/api'
import { formatCompactCount } from '../lib/visuals'
import type {
  Category,
  ConceptSummary,
  CreatorProfileResponse,
  LessonCard,
  ProfileStatsResponse,
  UserProfile,
} from '../types/api'

export function ProfilePage() {
  const { user, emailDeliveryConfigured, devVerificationCode, verifyEmail, resendVerification, logout, setUser, refreshUser } = useAuth()
  const { dark, toggleDark } = useTheme()
  const { openTutor } = useTutor()
  const navigate = useNavigate()

  const [categories, setCategories] = useState<Category[]>([])
  const [stats, setStats] = useState<ProfileStatsResponse | null>(null)
  const [creations, setCreations] = useState<LessonCard[]>([])
  const [loadingProfile, setLoadingProfile] = useState(false)

  const [showEditSheet, setShowEditSheet] = useState(false)
  const [showStatsSheet, setShowStatsSheet] = useState(false)
  const [createOpen, setCreateOpen] = useState(false)

  const [editDisplayName, setEditDisplayName] = useState('')
  const [editBio, setEditBio] = useState('')
  const [difficulty, setDifficulty] = useState<'beginner' | 'intermediate' | 'advanced'>('intermediate')
  const [selectedInterests, setSelectedInterests] = useState<string[]>([])
  const [saveMessage, setSaveMessage] = useState<string | null>(null)

  const [verificationCode, setVerificationCode] = useState('')
  const [verifyMsg, setVerifyMsg] = useState<string | null>(null)
  const [verifyErr, setVerifyErr] = useState<string | null>(null)

  const [reelOpenLessonId, setReelOpenLessonId] = useState<string | null>(null)
  const [detailLesson, setDetailLesson] = useState<LessonCard | null>(null)
  const [commentsLesson, setCommentsLesson] = useState<LessonCard | null>(null)
  const [saveTarget, setSaveTarget] = useState<{ lesson: LessonCard | null; concept?: ConceptSummary | null } | null>(null)

  useEffect(() => {
    apiRequest<Category[]>('/discover/categories').then(setCategories).catch(() => {})
  }, [])

  const loadUserExtras = async () => {
    if (!user) return
    setLoadingProfile(true)
    try {
      const [s, prof] = await Promise.all([
        apiRequest<ProfileStatsResponse>('/users/me/stats'),
        apiRequest<CreatorProfileResponse>(`/users/${user.username}`),
      ])
      setStats(s)
      setCreations(prof.lessons)
    } catch {
      // ignore
    } finally {
      setLoadingProfile(false)
    }
  }

  useEffect(() => {
    if (!user) return
    setEditDisplayName(user.display_name)
    setEditBio(user.bio)
    setDifficulty(user.difficulty_preference)
    setSelectedInterests(user.interest_category_ids || [])
    void loadUserExtras()
  }, [user?.id, user?.username])

  if (!user) return null

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaveMessage(null)
    await apiRequest<UserProfile>('/users/me', {
      method: 'PATCH',
      body: JSON.stringify({
        display_name: editDisplayName,
        bio: editBio,
        difficulty_preference: difficulty,
      }),
    })
    const updated = await apiRequest<UserProfile>('/users/me/interests', {
      method: 'PUT',
      body: JSON.stringify({ category_ids: selectedInterests }),
    })
    setUser(updated)
    setSaveMessage('Profile updated!')
    window.setTimeout(() => {
      setSaveMessage(null)
      setShowEditSheet(false)
    }, 600)
  }

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setVerifyErr(null)
    setVerifyMsg(null)
    try {
      await verifyEmail(user.email, verificationCode.trim())
      setVerificationCode('')
      setVerifyMsg('Email verified!')
    } catch (err) {
      setVerifyErr(err instanceof Error ? err.message : 'Verification failed')
    }
  }

  const toggleInterest = (catId: string) => {
    setSelectedInterests((prev) =>
      prev.includes(catId) ? prev.filter((id) => id !== catId) : [...prev, catId]
    )
  }

  const updateLessonInCreations = (lessonId: string, updater: (l: LessonCard) => LessonCard) => {
    setCreations((prev) => prev.map((l) => (l.id === lessonId ? updater(l) : l)))
    setDetailLesson((curr) => (curr && curr.id === lessonId ? updater(curr) : curr))
  }

  const handleToggleLike = async (lessonId: string) => {
    const res = await apiRequest<{ liked: boolean; like_count: number }>(`/lessons/${lessonId}/react`, {
      method: 'POST',
    })
    updateLessonInCreations(lessonId, (l) => ({ ...l, is_liked: res.liked, like_count: res.like_count }))
  }

  const handleShare = async (lessonId: string) => {
    const res = await apiRequest<{ share_count: number }>(`/lessons/${lessonId}/share`, { method: 'POST' })
    updateLessonInCreations(lessonId, (l) => ({ ...l, share_count: res.share_count }))
  }

  const tagLabels = categories
    .filter((c) => selectedInterests.includes(c.id))
    .map((c) => `@${c.name.split(' ')[0].toLowerCase()}`)
  const displayTags = tagLabels.length > 0 ? tagLabels : ['@curious', '@learner']

  return (
    <div className="space-y-4 pt-1">
      {/* Top Bar matching Image 2 Right Screen */}
      <header className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => navigate('/')}
          aria-label="Back"
          className="icon-btn"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>

        <span className="flex items-center gap-1.5 text-sm font-bold">
          @{user.username}
          {user.email_verified && <CheckCircle2 className="h-4 w-4 text-emerald-500 dark:text-[#D5F45A]" />}
        </span>

        <button
          type="button"
          onClick={() => setShowEditSheet(true)}
          className="rounded-full bg-[#141218] px-4 py-1.5 text-xs font-extrabold text-white shadow dark:bg-white dark:text-black"
        >
          Edit Profile
        </button>
      </header>

      {/* Email Verification Prompt when email provider is active or dev code exists */}
      {!user.email_verified && (emailDeliveryConfigured || devVerificationCode) && (
        <form
          onSubmit={handleVerifySubmit}
          className="space-y-3 rounded-[26px] border border-amber-500/40 bg-amber-500/10 p-4 backdrop-blur-xl"
        >
          <div className="flex items-center gap-2 text-sm font-bold text-amber-700 dark:text-amber-200">
            <MailCheck className="h-4 w-4" />
            <span>Verify your email ({user.email})</span>
          </div>
          {devVerificationCode && (
            <p className="text-xs font-semibold text-emerald-700 dark:text-[#D5F45A]">
              Dev verification code: <span className="font-mono">{devVerificationCode}</span>
            </p>
          )}
          <div className="flex gap-2">
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              required
              value={verificationCode}
              onChange={(e) => setVerificationCode(e.target.value)}
              placeholder="6-digit code"
              className="input-field w-36 py-2 font-mono text-sm"
            />
            <button
              type="submit"
              className="rounded-xl bg-[#D5F45A] px-4 py-2 text-xs font-extrabold text-[#111115]"
            >
              Verify
            </button>
            <button
              type="button"
              onClick={() =>
                void resendVerification(user.email).then((r) =>
                  setVerifyMsg(r.emailSent ? 'Code sent!' : 'Check email config.')
                )
              }
              className="pill-muted rounded-xl px-3 py-2 text-xs font-bold"
            >
              Resend
            </button>
          </div>
          {verifyErr && <p className="text-xs text-rose-500">{verifyErr}</p>}
          {verifyMsg && <p className="text-xs text-emerald-600 dark:text-emerald-300">{verifyMsg}</p>}
        </form>
      )}

      {/* Instagram-Style Frosted Profile Card */}
      <div className="glass-card relative overflow-hidden rounded-[32px] shadow-2xl">
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-56 opacity-35 blur-2xl"
          style={{
            background:
              'radial-gradient(circle at 70% 25%, rgba(207,168,250,0.85), rgba(213,244,90,0.35), transparent 70%)',
          }}
        />

        <div className="relative space-y-5 p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <img
                src={user.avatar_url}
                alt={user.display_name}
                className="h-16 w-16 rounded-full border-2 border-black/10 object-cover dark:border-white/30"
              />
              <div>
                <h1 className="text-[26px] font-extrabold leading-none tracking-tight">
                  {user.display_name}
                </h1>
                <p className="mt-1 text-xs font-medium opacity-60">@{user.username}</p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowStatsSheet(true)}
                aria-label="Learning stats"
                className="icon-btn h-9 w-9 text-[#7E3AF2] dark:text-[#CFA8FA]"
              >
                <BarChart3 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={toggleDark}
                aria-label="Toggle theme"
                className="icon-btn h-9 w-9"
              >
                {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={logout}
                aria-label="Sign out"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-rose-500/15 text-rose-600 dark:bg-rose-500/20 dark:text-rose-300"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>

          {user.bio && <p className="text-sm leading-snug opacity-80">{user.bio}</p>}

          <div className="grid grid-cols-3 gap-2 border-y border-black/10 py-3.5 text-left dark:border-white/10">
            <div>
              <p className="text-[22px] font-extrabold leading-none">{user.followers_count}</p>
              <p className="mt-1 text-xs opacity-60">Followers</p>
            </div>
            <div>
              <p className="text-[22px] font-extrabold leading-none">{user.following_count}</p>
              <p className="mt-1 text-xs opacity-60">Following</p>
            </div>
            <div>
              <p className="text-[22px] font-extrabold leading-none">{creations.length}</p>
              <p className="mt-1 text-xs opacity-60">Creations</p>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {displayTags.map((tag) => (
              <span key={tag} className="pill-muted rounded-full px-3 py-1 text-xs font-semibold">
                {tag}
              </span>
            ))}
          </div>

          <div className="flex items-center justify-between pt-1">
            <h2 className="text-base font-bold">Creations</h2>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1 rounded-full bg-[#D5F45A] px-3.5 py-1.5 text-xs font-extrabold text-[#111115]"
            >
              <Plus className="h-3.5 w-3.5" />
              Post Reel
            </button>
          </div>

          {loadingProfile ? (
            <SkeletonCard />
          ) : creations.length === 0 ? (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="flex w-full flex-col items-center justify-center rounded-2xl border border-dashed border-black/20 py-8 text-center hover:border-[#7E3AF2] dark:border-white/20 dark:hover:border-[#D5F45A]"
            >
              <Plus className="mb-2 h-6 w-6 text-[#7E3AF2] dark:text-[#D5F45A]" />
              <p className="text-sm font-bold">Create your first Reel</p>
              <p className="mt-0.5 text-xs opacity-60">Share a concept or upload a short video</p>
            </button>
          ) : (
            <div className="grid grid-cols-3 gap-2">
              {creations.map((post) => (
                <button
                  key={post.id}
                  type="button"
                  onClick={() => setReelOpenLessonId(post.id)}
                  className="relative aspect-[3/4] overflow-hidden rounded-2xl border border-black/10 bg-black text-left text-white dark:border-white/10"
                >
                  <ReelVideoCanvas lesson={post} active={false} compact />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent" />
                  <div className="absolute bottom-1.5 left-1.5 right-1.5 space-y-0.5">
                    <p className="line-clamp-1 text-[11px] font-bold">{post.title}</p>
                    <div className="flex items-center gap-2 text-[10px] font-bold text-white/80">
                      <span className="inline-flex items-center gap-0.5">
                        <Eye className="h-2.5 w-2.5" />
                        {formatCompactCount(post.view_count)}
                      </span>
                      <span className="inline-flex items-center gap-0.5">
                        <Heart className="h-2.5 w-2.5" />
                        {formatCompactCount(post.like_count)}
                      </span>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}

          {stats && (
            <button
              type="button"
              onClick={() => setShowStatsSheet(true)}
              className="flex w-full items-center justify-between rounded-2xl bg-black/[0.04] p-3.5 text-left dark:bg-white/[0.06]"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#CFA8FA]/25 text-[#6D28D9] dark:text-[#CFA8FA]">
                  <Award className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-bold">
                    {stats.knowledge.quiz_accuracy_pct}% quiz accuracy • {stats.retention.saved_items_count} saved
                  </p>
                  <p className="text-xs opacity-60">Tap for full stats & milestones</p>
                </div>
              </div>
              <Sparkles className="h-4 w-4 text-[#6D28D9] dark:text-[#D5F45A]" />
            </button>
          )}
        </div>
      </div>

      {/* Edit Profile Sheet */}
      {showEditSheet && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-md">
          <form onSubmit={handleSaveProfile} className="sheet-panel max-h-[88vh] w-full max-w-[430px] space-y-4 overflow-y-auto rounded-t-[32px] p-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">Edit Profile</h3>
              <button type="button" onClick={() => setShowEditSheet(false)} className="icon-btn h-9 w-9">
                <X className="h-5 w-5" />
              </button>
            </div>

            <input
              type="text"
              value={editDisplayName}
              onChange={(e) => setEditDisplayName(e.target.value)}
              placeholder="Display name"
              className="input-field"
            />

            <textarea
              rows={2}
              value={editBio}
              onChange={(e) => setEditBio(e.target.value)}
              placeholder="Short bio..."
              className="input-field"
            />

            <select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as typeof difficulty)}
              className="input-field"
            >
              <option value="beginner">Beginner</option>
              <option value="intermediate">Intermediate</option>
              <option value="advanced">Advanced</option>
            </select>

            <div className="flex flex-wrap gap-2">
              {categories.map((cat) => {
                const active = selectedInterests.includes(cat.id)
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => toggleInterest(cat.id)}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-bold ${
                      active ? 'bg-[#D5F45A] text-[#111115]' : 'pill-muted'
                    }`}
                  >
                    {cat.name.split(' ')[0]}
                  </button>
                )
              })}
            </div>

            {saveMessage && <p className="text-sm font-bold text-emerald-600 dark:text-[#D5F45A]">{saveMessage}</p>}

            <button type="submit" className="w-full rounded-full bg-[#D5F45A] py-3.5 text-base font-bold text-[#111115]">
              Save Changes
            </button>
          </form>
        </div>
      )}

      {/* Learning Stats Sheet */}
      {showStatsSheet && stats && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-md">
          <div className="sheet-panel max-h-[85vh] w-full max-w-[430px] space-y-4 overflow-y-auto rounded-t-[32px] p-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">Learning Stats</h3>
              <button type="button" onClick={() => setShowStatsSheet(false)} className="icon-btn h-9 w-9">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="glass-card rounded-2xl p-4">
                <p className="text-xs font-bold text-[#6D28D9] dark:text-[#CFA8FA]">Knowledge</p>
                <p className="mt-1 text-2xl font-extrabold">{stats.knowledge.quiz_accuracy_pct}%</p>
                <p className="text-xs opacity-60">{stats.knowledge.quizzes_completed} quizzes</p>
              </div>
              <div className="glass-card rounded-2xl p-4">
                <p className="text-xs font-bold text-emerald-600 dark:text-[#D5F45A]">Saved</p>
                <p className="mt-1 text-2xl font-extrabold">{stats.retention.saved_items_count}</p>
                <p className="text-xs opacity-60">items in library</p>
              </div>
              <div className="glass-card rounded-2xl p-4">
                <p className="text-xs font-bold text-amber-600 dark:text-amber-300">Focus</p>
                <p className="mt-1 text-2xl font-extrabold">{stats.focus.total_focus_minutes}m</p>
                <p className="text-xs opacity-60">{stats.focus.completed_sessions} sprints</p>
              </div>
              <div className="glass-card rounded-2xl p-4">
                <p className="text-xs font-bold text-sky-600 dark:text-sky-300">Explored</p>
                <p className="mt-1 text-2xl font-extrabold">{stats.exploration.topics_explored}</p>
                <p className="text-xs opacity-60">topics</p>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-sm font-bold">Milestones</p>
              <div className="flex flex-wrap gap-2">
                {stats.achievements.map((ach) => (
                  <span
                    key={ach.key}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-bold ${
                      ach.unlocked ? 'bg-[#D5F45A] text-[#111115]' : 'pill-muted opacity-55'
                    }`}
                  >
                    {ach.unlocked ? '✓ ' : ''}{ach.title}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      <CreatePostModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={(newLesson) => {
          setCreations((prev) => [newLesson, ...prev])
          void refreshUser()
        }}
      />

      <ReelPlayerOverlay
        lessons={creations}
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
        onToggleFollow={() => {}}
        onAskTutor={(l) => openTutor({ lessonId: l.id, lessonTitle: l.title })}
        onViewRecorded={(lid, vc) =>
          updateLessonInCreations(lid, (l) => ({ ...l, view_count: vc }))
        }
      />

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
          updateLessonInCreations(lid, (l) => ({ ...l, comment_count: Math.max(0, l.comment_count + delta) }))
        }
        onNeedAuth={() => setCommentsLesson(null)}
      />

      <SaveSheet
        lesson={saveTarget?.lesson || null}
        initialConcept={saveTarget?.concept || null}
        onClose={() => setSaveTarget(null)}
        onNeedAuth={() => setSaveTarget(null)}
      />
    </div>
  )
}
