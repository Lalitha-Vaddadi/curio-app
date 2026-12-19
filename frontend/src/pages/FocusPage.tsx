import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  Bell,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Plus,
  Rocket,
  ShieldAlert,
  Timer,
} from 'lucide-react'
import { EmptyState, ErrorState, SkeletonCard } from '../components/common/States'
import { useAuth } from '../context/AuthContext'
import { apiRequest } from '../lib/api'
import type { FocusSession, FocusSummaryResponse } from '../types/api'

const DURATIONS = [3, 5, 10, 15, 25]

function getWeekDays() {
  const today = new Date()
  const sunday = new Date(today)
  sunday.setDate(today.getDate() - today.getDay())
  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(sunday)
    d.setDate(sunday.getDate() + i)
    return {
      label: names[i],
      dateNum: d.getDate(),
      isToday: d.toDateString() === today.toDateString(),
    }
  })
}

export function FocusPage() {
  const { user } = useAuth()
  const navigate = useNavigate()

  const [summary, setSummary] = useState<FocusSummaryResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedMinutes, setSelectedMinutes] = useState(5)
  const [activeSession, setActiveSession] = useState<FocusSession | null>(null)
  const [confirmExit, setConfirmExit] = useState(false)
  const [showPicker, setShowPicker] = useState(false)
  const [busy, setBusy] = useState(false)

  const week = getWeekDays()
  const monthLabel = new Date().toLocaleString('en-US', { month: 'long' })
  const rangeLabel = `${monthLabel} ${week[0].dateNum}–${week[6].dateNum}`

  const loadSummary = async () => {
    if (!user) {
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const res = await apiRequest<FocusSummaryResponse>('/focus/summary')
      setSummary(res)
      setActiveSession(res.active_session)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load Focus')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadSummary()
  }, [user?.id])

  if (!user) {
    return (
      <div className="space-y-5 pt-2">
        <h1 className="text-[32px] font-bold">Focus</h1>
        <EmptyState
          icon={<Timer className="h-6 w-6" />}
          title="No-swipe focus"
          description="Sign in to run timed lesson sequences."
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

  const handleStart = async (mins = selectedMinutes) => {
    setBusy(true)
    setError(null)
    try {
      const session = await apiRequest<FocusSession>('/focus/sessions', {
        method: 'POST',
        body: JSON.stringify({
          duration_target_minutes: mins,
          no_swipe_mode: true,
          lesson_count: 3,
        }),
      })
      setActiveSession(session)
      setShowPicker(false)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not start session')
    } finally {
      setBusy(false)
    }
  }

  const handleCompleteItem = async (itemId: string) => {
    if (!activeSession) return
    setBusy(true)
    try {
      const updated = await apiRequest<FocusSession>(
        `/focus/sessions/${activeSession.id}/items/${itemId}/complete`,
        { method: 'POST' }
      )
      setActiveSession(updated.status === 'active' ? updated : null)
      if (updated.status === 'completed') {
        await loadSummary()
      }
    } finally {
      setBusy(false)
    }
  }

  const handleExitSession = async () => {
    if (!activeSession) return
    setBusy(true)
    try {
      await apiRequest(`/focus/sessions/${activeSession.id}/exit`, { method: 'POST' })
      setActiveSession(null)
      setConfirmExit(false)
      await loadSummary()
    } finally {
      setBusy(false)
    }
  }

  const currentItem = activeSession?.items.find((i) => i.completion_status === 'pending')

  return (
    <div className="space-y-6 pt-1">
      {/* Top Bar matching Image 2 Right Screen */}
      <header className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => navigate('/')}
          aria-label="Back to Discover"
          className="flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-white/10 backdrop-blur-xl"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>

        <div className="flex items-center gap-2 text-lg font-bold">
          <ChevronLeft className="h-4 w-4 text-white/50" />
          <span>{rangeLabel}</span>
          <ChevronRight className="h-4 w-4 text-white/50" />
        </div>

        <button
          type="button"
          onClick={() => navigate('/profile')}
          aria-label="Notifications"
          className="flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-white/10 backdrop-blur-xl"
        >
          <Bell className="h-5 w-5" />
        </button>
      </header>

      {/* 7-Day Circular Ring Strip (Image 2 Right Screen) */}
      <div className="grid grid-cols-7 gap-1.5 text-center">
        {week.map((day) => (
          <div key={day.label} className="flex flex-col items-center gap-2">
            <span className="text-xs font-medium text-white/60">{day.label}</span>
            <div
              className={`flex h-11 w-11 items-center justify-center rounded-full text-xs font-extrabold ${
                day.isToday
                  ? 'border-[3px] border-[#D5F45A] bg-[#D5F45A]/15 text-white shadow-[0_0_16px_rgba(213,244,90,0.35)]'
                  : 'border-2 border-white/15 bg-white/[0.04] text-white/55'
              }`}
            >
              {day.isToday ? `${summary?.completed_sessions || 0}/3` : day.dateNum}
            </div>
          </div>
        ))}
      </div>

      {loading ? (
        <SkeletonCard />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadSummary()} />
      ) : activeSession && currentItem ? (
        /* Active No-Swipe Focus Runner */
        <section className="space-y-4 rounded-[28px] border border-[#CFA8FA]/35 bg-gradient-to-br from-[#2B1D3D] to-[#14121B] p-5 shadow-xl">
          <div className="flex items-center justify-between">
            <span className="rounded-full bg-[#D5F45A] px-3 py-1 text-xs font-extrabold text-[#111115]">
              {activeSession.duration_target_minutes}m No-Swipe
            </span>
            <button
              type="button"
              onClick={() => setConfirmExit(true)}
              className="text-xs font-bold text-white/65 hover:text-rose-300"
            >
              Exit
            </button>
          </div>

          <div className="flex gap-1.5">
            {activeSession.items.map((it) => (
              <div
                key={it.id}
                className={`h-1.5 flex-1 rounded-full ${
                  it.completion_status === 'completed'
                    ? 'bg-[#D5F45A]'
                    : it.id === currentItem.id
                    ? 'bg-[#CFA8FA]'
                    : 'bg-white/15'
                }`}
              />
            ))}
          </div>

          <div>
            <p className="text-xs font-bold text-[#CFA8FA]">
              Lesson {currentItem.position + 1} / {activeSession.items.length}
            </p>
            <h2 className="mt-1 text-2xl font-bold leading-tight">{currentItem.lesson.title}</h2>
            <div className="mt-3 space-y-2.5 rounded-2xl bg-black/30 p-4 text-[15px] leading-relaxed text-white/85">
              {currentItem.lesson.body_markdown.split('\n\n').map((p, idx) => (
                <p key={idx}>{p.replace(/\*\*/g, '')}</p>
              ))}
            </div>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={() => void handleCompleteItem(currentItem.id)}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-[#D5F45A] py-3.5 text-base font-bold text-[#111115]"
          >
            <CheckCircle2 className="h-5 w-5" />
            Complete & Next
          </button>

          {confirmExit && (
            <div className="rounded-2xl border border-amber-400/40 bg-amber-500/15 p-4 text-sm">
              <div className="flex items-start gap-2.5">
                <ShieldAlert className="h-5 w-5 shrink-0 text-amber-300" />
                <div>
                  <p className="font-bold">Leave focus session?</p>
                  <p className="mt-0.5 text-xs text-white/75">Past streaks stay safe.</p>
                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmExit(false)}
                      className="rounded-full bg-white/15 px-4 py-1.5 text-xs font-bold"
                    >
                      Stay
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleExitSession()}
                      className="rounded-full bg-rose-500 px-4 py-1.5 text-xs font-bold text-white"
                    >
                      Exit
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>
      ) : (
        /* Schedule / Focus Sessions List (Image 2 Right Screen Gradient Progress Cards) */
        <section className="space-y-3.5">
          <div className="flex items-baseline justify-between">
            <h2 className="text-xl font-bold">
              Schedule <span className="ml-1 text-sm font-medium text-white/55">Today</span>
            </h2>
            <span className="text-xs font-bold text-[#D5F45A]">
              {summary?.total_focused_minutes || 0} min total
            </span>
          </div>

          {/* Primary Launch Card */}
          <div
            onClick={() => setShowPicker(true)}
            className="relative cursor-pointer overflow-hidden rounded-[26px] border border-white/15 bg-gradient-to-r from-[#8B4789]/80 via-[#593368]/65 to-[#1B1822]/90 p-4 shadow-lg backdrop-blur-xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-black">
                  <Rocket className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold">No-Swipe Sprint</h3>
                  <p className="text-sm text-white/70">{selectedMinutes} min • 3 lessons</p>
                </div>
              </div>
              <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-bold">Start</span>
            </div>
            <div className="mt-4 flex items-center justify-between text-xs font-semibold text-white/75">
              <span>{summary?.current_streak_days || 0}d streak</span>
              <span>Tap to begin &gt;</span>
            </div>
          </div>

          {/* Recent Sessions */}
          {(summary?.recent_sessions || []).slice(0, 3).map((sess) => {
            const doneCount = sess.items.filter((i) => i.completion_status === 'completed').length
            const pct = sess.items.length ? Math.round((doneCount / sess.items.length) * 100) : 0
            return (
              <div
                key={sess.id}
                className="relative overflow-hidden rounded-[24px] border border-white/10 bg-white/[0.06] p-4"
              >
                <div
                  className="pointer-events-none absolute inset-y-0 left-0 bg-gradient-to-r from-[#A855F7]/25 to-transparent"
                  style={{ width: `${pct}%` }}
                />
                <div className="relative flex items-center justify-between">
                  <div>
                    <h4 className="text-base font-bold capitalize">{sess.status} Sprint</h4>
                    <p className="text-xs text-white/60">{sess.duration_target_minutes} min</p>
                  </div>
                  <span className="text-sm font-bold text-[#D5F45A]">{pct}%</span>
                </div>
              </div>
            )
          })}

          {/* Centered Floating "+" Button (Image 2 Right Screen Bottom) */}
          <div className="flex justify-center pt-2">
            <button
              type="button"
              onClick={() => setShowPicker(true)}
              aria-label="New focus session"
              className="flex h-12 w-12 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white shadow-lg backdrop-blur-xl hover:bg-[#D5F45A] hover:text-[#111115]"
            >
              <Plus className="h-5 w-5" />
            </button>
          </div>
        </section>
      )}

      {/* Duration Picker Sheet */}
      {showPicker && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-md">
          <div className="w-full max-w-[430px] space-y-5 rounded-t-[32px] border border-white/15 bg-[#17151E] p-5 text-white">
            <h3 className="text-xl font-bold">Choose Duration</h3>
            <div className="flex flex-wrap gap-2.5">
              {DURATIONS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setSelectedMinutes(m)}
                  className={`rounded-full px-5 py-2.5 text-sm font-bold ${
                    selectedMinutes === m
                      ? 'bg-[#D5F45A] text-[#111115]'
                      : 'bg-white/10 text-white'
                  }`}
                >
                  {m} min
                </button>
              ))}
            </div>
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setShowPicker(false)}
                className="flex-1 rounded-full bg-white/10 py-3 text-sm font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleStart(selectedMinutes)}
                className="flex-1 rounded-full bg-[#D5F45A] py-3 text-sm font-bold text-[#111115]"
              >
                {busy ? 'Starting...' : 'Begin'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
