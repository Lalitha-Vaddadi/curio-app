import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  Award,
  BarChart3,
  CheckCircle2,
  Eye,
  EyeOff,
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
  const { user, devVerificationCode, login, register, verifyEmail, resendVerification, logout, setUser, refreshUser } = useAuth()
  const { dark, toggleDark } = useTheme()
  const { openTutor } = useTutor()
  const navigate = useNavigate()

  const [authMode, setAuthMode] = useState<'login' | 'register'>('login')
  const [identifier, setIdentifier] = useState('')
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [verificationCode, setVerificationCode] = useState('')
  const [verifyMsg, setVerifyMsg] = useState<string | null>(null)
  const [authError, setAuthError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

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

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setAuthError(null)
    setSubmitting(true)
    try {
      if (authMode === 'login') await login(identifier, password)
      else await register(username, email, password, displayName)
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign in failed')
    } finally {
      setSubmitting(false)
    }
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!user) return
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
    }, 700)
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

  const usernameValid = /^[a-zA-Z][a-zA-Z0-9._]{2,23}$/.test(username.trim()) && !/[._]{2}/.test(username) && !/[._]$/.test(username)
  const pwRules = {
    len: password.length >= 8,
    upper: /[A-Z]/.test(password),
    lower: /[a-z]/.test(password),
    num: /\d/.test(password),
    special: /[^A-Za-z0-9]/.test(password),
  }
  const passwordStrong = Object.values(pwRules).every(Boolean)

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!user) return
    setVerifyMsg(null)
    setAuthError(null)
    setSubmitting(true)
    try {
      await verifyEmail(user.email, verificationCode.trim())
      setVerificationCode('')
      setVerifyMsg('Email verified!')
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Verification failed')
    } finally {
      setSubmitting(false)
    }
  }

  if (!user) {
    return (
      <div className="space-y-6 pt-2">
        <div className="flex items-center gap-3">
          <img src="/icon.svg" alt="Curio" className="h-12 w-12 rounded-2xl shadow" />
          <div>
            <h1 className="text-[30px] font-extrabold leading-none tracking-tight">Curio</h1>
            <p className="mt-1 text-xs font-medium text-white/65">Explore things that interest you.</p>
          </div>
        </div>

        <div className="glass-card rounded-[28px] p-5">
          <div className="mb-4 flex rounded-full bg-black/30 p-1">
            <button
              type="button"
              onClick={() => {
                setAuthMode('login')
                setAuthError(null)
              }}
              className={`flex-1 rounded-full py-2 text-sm font-bold ${
                authMode === 'login' ? 'bg-[#D5F45A] text-[#111115]' : 'text-white/65'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode('register')
                setAuthError(null)
              }}
              className={`flex-1 rounded-full py-2 text-sm font-bold ${
                authMode === 'register' ? 'bg-[#D5F45A] text-[#111115]' : 'text-white/65'
              }`}
            >
              Create Account
            </button>
          </div>

          <form onSubmit={handleAuthSubmit} className="space-y-3">
            {authMode === 'login' ? (
              <>
                <input
                  type="text"
                  required
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="Username or email"
                  className="w-full rounded-2xl border border-white/15 bg-black/35 px-4 py-3 text-base text-white placeholder-white/40 outline-none focus:border-[#D5F45A]"
                />
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Password"
                    className="w-full rounded-2xl border border-white/15 bg-black/35 py-3 pl-4 pr-11 text-base text-white placeholder-white/40 outline-none focus:border-[#D5F45A]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-white/55"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </>
            ) : (
              <>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Full name"
                  className="w-full rounded-2xl border border-white/15 bg-black/35 px-4 py-3 text-base text-white placeholder-white/40 outline-none focus:border-[#D5F45A]"
                />
                <div>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value.toLowerCase())}
                    placeholder="Username (e.g. maya_k)"
                    className="w-full rounded-2xl border border-white/15 bg-black/35 px-4 py-3 text-base text-white placeholder-white/40 outline-none focus:border-[#D5F45A]"
                  />
                  {username.length > 0 && (
                    <p className={`mt-1 px-1 text-[11px] font-semibold ${usernameValid ? 'text-emerald-400' : 'text-amber-300'}`}>
                      {usernameValid
                        ? '✓ Username available format'
                        : '3-24 chars, starts with a letter, only a-z, 0-9, . or _'}
                    </p>
                  )}
                </div>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email address"
                  className="w-full rounded-2xl border border-white/15 bg-black/35 px-4 py-3 text-base text-white placeholder-white/40 outline-none focus:border-[#D5F45A]"
                />
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Strong password"
                    className="w-full rounded-2xl border border-white/15 bg-black/35 py-3 pl-4 pr-11 text-base text-white placeholder-white/40 outline-none focus:border-[#D5F45A]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-white/55"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>

                {password.length > 0 && (
                  <div className="grid grid-cols-2 gap-1 rounded-2xl bg-black/25 p-3 text-[11px] font-semibold">
                    <span className={pwRules.len ? 'text-emerald-400' : 'text-white/45'}>✓ 8+ characters</span>
                    <span className={pwRules.upper ? 'text-emerald-400' : 'text-white/45'}>✓ Uppercase (A-Z)</span>
                    <span className={pwRules.lower ? 'text-emerald-400' : 'text-white/45'}>✓ Lowercase (a-z)</span>
                    <span className={pwRules.num ? 'text-emerald-400' : 'text-white/45'}>✓ Number (0-9)</span>
                    <span className={pwRules.special ? 'text-emerald-400' : 'text-white/45'}>✓ Special (!@#$...)</span>
                  </div>
                )}
              </>
            )}

            {authError && <p className="text-sm font-medium text-rose-400">{authError}</p>}

            <button
              type="submit"
              disabled={submitting || (authMode === 'register' && (!usernameValid || !passwordStrong))}
              className="w-full rounded-full bg-[#D5F45A] py-3.5 text-base font-bold text-[#111115] disabled:opacity-40"
            >
              {submitting ? 'Please wait...' : authMode === 'login' ? 'Sign In' : 'Create Account'}
            </button>
          </form>

          {authMode === 'login' && (
            <button
              type="button"
              onClick={() => {
                setIdentifier('maya_learner')
                setPassword('demo1234')
              }}
              className="mt-3 w-full rounded-full border border-white/15 py-2.5 text-xs font-bold text-white/75"
            >
              Demo Account (maya_learner)
            </button>
          )}
        </div>
      </div>
    )
  }

  const tagLabels = categories
    .filter((c) => selectedInterests.includes(c.id))
    .map((c) => `@${c.name.split(' ')[0].toLowerCase()}`)
  const displayTags = tagLabels.length > 0 ? tagLabels : ['@curious', '@learner']

  return (
    <div className="space-y-4 pt-1">
      {/* Top Bar matching Image 2 Right Screen (@oliver_bennet) */}
      <header className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => navigate('/')}
          aria-label="Back"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 backdrop-blur-xl"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>

        <span className="flex items-center gap-1.5 text-sm font-bold">
          @{user.username}
          {user.email_verified && <CheckCircle2 className="h-4 w-4 text-[#D5F45A]" />}
        </span>

        <button
          type="button"
          onClick={() => setShowEditSheet(true)}
          className="rounded-full bg-white px-4 py-1.5 text-xs font-extrabold text-black shadow"
        >
          Edit Profile
        </button>
      </header>

      {/* Email Verification Prompt Banner when unverified */}
      {!user.email_verified && (
        <form
          onSubmit={handleVerifySubmit}
          className="space-y-3 rounded-[26px] border border-amber-400/40 bg-amber-500/10 p-4 backdrop-blur-xl"
        >
          <div className="flex items-center gap-2 text-sm font-bold text-amber-200">
            <MailCheck className="h-4 w-4" />
            <span>Verify your email ({user.email})</span>
          </div>
          {devVerificationCode && (
            <p className="text-xs font-semibold text-[#D5F45A]">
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
              className="w-36 rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-sm font-mono text-white outline-none focus:border-[#D5F45A]"
            />
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-[#D5F45A] px-4 py-2 text-xs font-extrabold text-[#111115]"
            >
              Verify
            </button>
            <button
              type="button"
              onClick={() => void resendVerification(user.email).then(() => setVerifyMsg('Code resent!'))}
              className="rounded-xl bg-white/10 px-3 py-2 text-xs font-bold text-white"
            >
              Resend
            </button>
          </div>
          {authError && <p className="text-xs text-rose-400">{authError}</p>}
          {verifyMsg && <p className="text-xs text-emerald-300">{verifyMsg}</p>}
        </form>
      )}

      {/* Atmospheric Portrait + Frosted Glass Instagram Profile Card (Image 2 Right Screen) */}
      <div className="relative overflow-hidden rounded-[32px] border border-white/15 bg-[#121017] shadow-2xl">
        {/* Background blurred avatar aura */}
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-56 opacity-45 blur-2xl"
          style={{
            background:
              'radial-gradient(circle at 70% 25%, rgba(207,168,250,0.8), rgba(213,244,90,0.35), transparent 70%)',
          }}
        />

        <div className="relative space-y-5 p-5">
          {/* Top-right quick icon badges (Stats, Theme, Sign out) */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <img
                src={user.avatar_url}
                alt={user.display_name}
                className="h-16 w-16 rounded-full border-2 border-white/30 object-cover"
              />
              <div>
                <h1 className="text-[28px] font-extrabold leading-none tracking-tight">
                  {user.display_name}
                </h1>
                <p className="mt-1 text-xs font-medium text-white/60">@{user.username}</p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowStatsSheet(true)}
                aria-label="Learning stats"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 backdrop-blur"
              >
                <BarChart3 className="h-4 w-4 text-[#CFA8FA]" />
              </button>
              <button
                type="button"
                onClick={toggleDark}
                aria-label="Toggle theme"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 backdrop-blur"
              >
                {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={logout}
                aria-label="Sign out"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-rose-500/20 text-rose-300"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Concise Bio */}
          {user.bio && <p className="text-sm leading-snug text-white/80">{user.bio}</p>}

          {/* 3-Column Instagram Stats Row: Followers | Following | Creations */}
          <div className="grid grid-cols-3 gap-2 border-y border-white/10 py-3.5 text-left">
            <div>
              <p className="text-[22px] font-extrabold leading-none">{user.followers_count}</p>
              <p className="mt-1 text-xs text-white/60">Followers</p>
            </div>
            <div>
              <p className="text-[22px] font-extrabold leading-none">{user.following_count}</p>
              <p className="mt-1 text-xs text-white/60">Following</p>
            </div>
            <div>
              <p className="text-[22px] font-extrabold leading-none">{creations.length}</p>
              <p className="mt-1 text-xs text-white/60">Creations</p>
            </div>
          </div>

          {/* Interest Tags (@science @tech @design) */}
          <div className="flex flex-wrap gap-1.5">
            {displayTags.map((tag) => (
              <span
                key={tag}
                className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white/85"
              >
                {tag}
              </span>
            ))}
          </div>

          {/* Creations Header + Create Post Button */}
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

          {/* Instagram 3-Column / Grid of User Creations */}
          {loadingProfile ? (
            <SkeletonCard />
          ) : creations.length === 0 ? (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="flex w-full flex-col items-center justify-center rounded-2xl border border-dashed border-white/20 py-8 text-center hover:border-[#D5F45A]"
            >
              <Plus className="mb-2 h-6 w-6 text-[#D5F45A]" />
              <p className="text-sm font-bold">Create your first Reel</p>
              <p className="mt-0.5 text-xs text-white/55">Share a concept or upload a short video</p>
            </button>
          ) : (
            <div className="grid grid-cols-3 gap-2">
              {creations.map((post) => (
                <button
                  key={post.id}
                  type="button"
                  onClick={() => setReelOpenLessonId(post.id)}
                  className="relative aspect-[3/4] overflow-hidden rounded-2xl border border-white/10 bg-black text-left"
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

          {/* Quick Learning Summary Strip (Image 2 Right Bottom Testimonial/Note Slot) */}
          {stats && (
            <button
              type="button"
              onClick={() => setShowStatsSheet(true)}
              className="flex w-full items-center justify-between rounded-2xl bg-white/[0.06] p-3.5 text-left"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#CFA8FA]/20 text-[#CFA8FA]">
                  <Award className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-bold">
                    {stats.knowledge.quiz_accuracy_pct}% quiz accuracy • {stats.retention.saved_items_count} saved
                  </p>
                  <p className="text-xs text-white/55">Tap for full stats & milestones</p>
                </div>
              </div>
              <Sparkles className="h-4 w-4 text-[#D5F45A]" />
            </button>
          )}
        </div>
      </div>

      {/* Edit Profile Sheet */}
      {showEditSheet && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-md">
          <form
            onSubmit={handleSaveProfile}
            className="max-h-[88vh] w-full max-w-[430px] space-y-4 overflow-y-auto rounded-t-[32px] border border-white/15 bg-[#17151E] p-5 text-white"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">Edit Profile</h3>
              <button
                type="button"
                onClick={() => setShowEditSheet(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <input
              type="text"
              value={editDisplayName}
              onChange={(e) => setEditDisplayName(e.target.value)}
              placeholder="Display name"
              className="w-full rounded-2xl border border-white/15 bg-black/35 px-4 py-3 text-base text-white outline-none focus:border-[#D5F45A]"
            />

            <textarea
              rows={2}
              value={editBio}
              onChange={(e) => setEditBio(e.target.value)}
              placeholder="Short bio..."
              className="w-full rounded-2xl border border-white/15 bg-black/35 px-4 py-3 text-sm text-white outline-none focus:border-[#D5F45A]"
            />

            <select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as typeof difficulty)}
              className="w-full rounded-2xl border border-white/15 bg-black/45 px-4 py-3 text-sm text-white"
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
                      active ? 'bg-[#D5F45A] text-[#111115]' : 'bg-white/10 text-white/75'
                    }`}
                  >
                    {cat.name.split(' ')[0]}
                  </button>
                )
              })}
            </div>

            {saveMessage && <p className="text-sm font-bold text-[#D5F45A]">{saveMessage}</p>}

            <button
              type="submit"
              className="w-full rounded-full bg-[#D5F45A] py-3.5 text-base font-bold text-[#111115]"
            >
              Save Changes
            </button>
          </form>
        </div>
      )}

      {/* Learning Stats & Milestones Sheet */}
      {showStatsSheet && stats && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-md">
          <div className="max-h-[85vh] w-full max-w-[430px] space-y-4 overflow-y-auto rounded-t-[32px] border border-white/15 bg-[#17151E] p-5 text-white">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">Learning Stats</h3>
              <button
                type="button"
                onClick={() => setShowStatsSheet(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-white/[0.06] p-4">
                <p className="text-xs font-bold text-[#CFA8FA]">Knowledge</p>
                <p className="mt-1 text-2xl font-extrabold">{stats.knowledge.quiz_accuracy_pct}%</p>
                <p className="text-xs text-white/55">{stats.knowledge.quizzes_completed} quizzes</p>
              </div>
              <div className="rounded-2xl bg-white/[0.06] p-4">
                <p className="text-xs font-bold text-[#D5F45A]">Saved</p>
                <p className="mt-1 text-2xl font-extrabold">{stats.retention.saved_items_count}</p>
                <p className="text-xs text-white/55">items in library</p>
              </div>
              <div className="rounded-2xl bg-white/[0.06] p-4">
                <p className="text-xs font-bold text-amber-300">Focus</p>
                <p className="mt-1 text-2xl font-extrabold">{stats.focus.total_focus_minutes}m</p>
                <p className="text-xs text-white/55">{stats.focus.completed_sessions} sprints</p>
              </div>
              <div className="rounded-2xl bg-white/[0.06] p-4">
                <p className="text-xs font-bold text-sky-300">Explored</p>
                <p className="mt-1 text-2xl font-extrabold">{stats.exploration.topics_explored}</p>
                <p className="text-xs text-white/55">topics</p>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-sm font-bold">Milestones</p>
              <div className="flex flex-wrap gap-2">
                {stats.achievements.map((ach) => (
                  <span
                    key={ach.key}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-bold ${
                      ach.unlocked ? 'bg-[#D5F45A] text-[#111115]' : 'bg-white/10 text-white/45'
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

      {/* Create Post / Reel Modal */}
      <CreatePostModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={(newLesson) => {
          setCreations((prev) => [newLesson, ...prev])
          void refreshUser()
        }}
      />

      {/* Full-Screen Reel Player for User Creations */}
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
