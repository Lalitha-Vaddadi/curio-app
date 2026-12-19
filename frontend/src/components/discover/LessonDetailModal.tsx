import { useEffect, useState } from 'react'
import {
  ArrowLeft,
  Bookmark,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Heart,
  Layers,
  Pause,
  Play,
  Share2,
  Sparkles,
  Star,
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { apiRequest } from '../../lib/api'
import { getLessonPalette } from '../../lib/visuals'
import type { ConceptSummary, LessonCard } from '../../types/api'
import { KnowledgeCheckCard } from './KnowledgeCheckCard'

interface LessonDetailModalProps {
  lesson: LessonCard | null
  onClose: () => void
  onOpenCreator: (username: string) => void
  onOpenConcept: (slug: string) => void
  onToggleLike: (lessonId: string) => void
  onOpenSave: (lesson: LessonCard, concept?: ConceptSummary) => void
  onShare: (lessonId: string) => void
  onAskTutor: (lesson: LessonCard) => void
  onMarkedComplete?: (lessonId: string) => void
}

function HeroVisualPlayer({ lesson }: { lesson: LessonCard }) {
  const palette = getLessonPalette(lesson.format)
  const asset = lesson.assets[0]
  const meta = asset?.asset_metadata || {}

  const [prevalence, setPrevalence] = useState<number>(meta.default_prevalence_per_1000 ?? 1)
  const [altitudeKm, setAltitudeKm] = useState<number>(20200)
  const [cartAPos, setCartAPos] = useState<number>(25)
  const scenes: Array<{ time: string; caption: string }> = meta.scenes || []
  const [sceneIdx, setSceneIdx] = useState<number>(0)
  const [playing, setPlaying] = useState<boolean>(false)

  useEffect(() => {
    setSceneIdx(0)
    setPlaying(false)
  }, [lesson.id])

  useEffect(() => {
    if (!playing || scenes.length === 0) return
    const timer = window.setInterval(() => {
      setSceneIdx((prev) => (prev + 1) % scenes.length)
    }, 2400)
    return () => window.clearInterval(timer)
  }, [playing, scenes.length])

  let content: React.ReactNode = (
    <div className="flex h-full flex-col justify-center px-6 text-center">
      <span className="mx-auto rounded-full bg-black/25 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-white/90">
        {lesson.topic_name}
      </span>
      <p className="mt-3 text-lg font-bold leading-snug text-white drop-shadow">
        {lesson.learning_objective || lesson.description}
      </p>
    </div>
  )

  if (meta.kind === 'bayes_calculator') {
    const tp = (prevalence / 1000) * 0.99
    const fp = ((1000 - prevalence) / 1000) * 0.01
    const posterior = ((tp / (tp + fp)) * 100).toFixed(1)
    content = (
      <div className="mx-4 rounded-2xl bg-black/35 p-4 backdrop-blur-xl">
        <div className="flex items-center justify-between text-xs font-bold text-white/80">
          <span>Prevalence: {prevalence}/1000</span>
          <span className="text-[#D5F45A]">True odds: {posterior}%</span>
        </div>
        <input
          type="range"
          min={1}
          max={100}
          value={prevalence}
          onChange={(e) => setPrevalence(Number(e.target.value))}
          className="mt-3 w-full accent-[#D5F45A]"
        />
      </div>
    )
  } else if (meta.kind === 'time_dilation_slider') {
    const gravBonus = Math.round((altitudeKm / 20200) * 45)
    const velPenalty = altitudeKm > 0 ? Math.max(2, Math.round(7 * Math.sqrt(20200 / Math.max(altitudeKm, 500)))) : 0
    const net = altitudeKm === 0 ? 0 : gravBonus - velPenalty
    content = (
      <div className="mx-4 rounded-2xl bg-black/35 p-4 backdrop-blur-xl">
        <div className="flex items-center justify-between text-xs font-bold text-white/85">
          <span>{altitudeKm.toLocaleString()} km orbit</span>
          <span className="text-[#D5F45A]">{net >= 0 ? `+${net}` : net} us/day</span>
        </div>
        <input
          type="range"
          min={0}
          max={24000}
          step={400}
          value={altitudeKm}
          onChange={(e) => setAltitudeKm(Number(e.target.value))}
          className="mt-3 w-full accent-[#D5F45A]"
        />
      </div>
    )
  } else if (meta.kind === 'hotelling_beach') {
    const midpoint = Math.round((cartAPos + 75) / 2)
    content = (
      <div className="mx-4 rounded-2xl bg-black/35 p-4 backdrop-blur-xl">
        <div className="flex justify-between text-xs font-bold text-white/85">
          <span>Cart A: {cartAPos}%</span>
          <span className="text-[#D5F45A]">Share: {midpoint}%</span>
        </div>
        <input
          type="range"
          min={10}
          max={70}
          value={cartAPos}
          onChange={(e) => setCartAPos(Number(e.target.value))}
          className="mt-3 w-full accent-[#D5F45A]"
        />
      </div>
    )
  } else if (asset?.asset_type === 'diagram_spec' && Array.isArray(meta.nodes)) {
    content = (
      <div className="mx-4 flex flex-wrap items-center justify-center gap-2 rounded-2xl bg-black/30 p-4 backdrop-blur-xl">
        {meta.nodes.map((node: string) => (
          <span
            key={node}
            className={`rounded-xl px-3 py-1.5 text-xs font-bold ${
              node === meta.focus ? 'bg-[#D5F45A] text-[#111115]' : 'bg-white/15 text-white'
            }`}
          >
            {node}
          </span>
        ))}
      </div>
    )
  } else if (scenes.length > 0) {
    const sc = scenes[sceneIdx] || scenes[0]
    content = (
      <div className="px-6 text-center">
        <span className="rounded-full bg-black/30 px-3 py-1 font-mono text-xs text-[#D5F45A]">{sc.time}</span>
        <p className="mt-3 text-lg font-bold leading-snug text-white">{sc.caption}</p>
      </div>
    )
  }

  return (
    <div className={`relative h-[280px] w-full overflow-hidden rounded-b-[32px] bg-gradient-to-br ${palette.thumbBg}`}>
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(255,255,255,0.28),transparent_55%)]" />
      <div className="relative flex h-full flex-col justify-center pb-10 pt-14">{content}</div>

      {/* Frosted Scrubber Bar inspired by Image 2 Left Screen */}
      <div className="absolute bottom-3 left-4 right-4 flex items-center gap-3 rounded-full border border-white/20 bg-black/35 px-3 py-2 backdrop-blur-xl">
        <button
          type="button"
          onClick={() => setPlaying((p) => !p)}
          className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-xs font-extrabold text-black"
          aria-label={playing ? 'Pause' : 'Play'}
        >
          {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
        </button>
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/25">
          <div
            className="h-full rounded-full bg-white transition-all"
            style={{
              width: scenes.length > 0 ? `${((sceneIdx + 1) / scenes.length) * 100}%` : '45%',
            }}
          />
        </div>
        <span className="text-xs font-semibold text-white/85">
          {Math.max(1, Math.round(lesson.duration_seconds / 60))}m
        </span>
      </div>
    </div>
  )
}

export function LessonDetailModal({
  lesson,
  onClose,
  onOpenCreator,
  onOpenConcept,
  onToggleLike,
  onOpenSave,
  onShare,
  onAskTutor,
  onMarkedComplete,
}: LessonDetailModalProps) {
  const { user } = useAuth()
  const [expandedText, setExpandedText] = useState(false)

  useEffect(() => {
    setExpandedText(false)
    if (!lesson || !user) return
    apiRequest(`/lessons/${lesson.id}`).catch(() => {})
  }, [lesson?.id, user])

  if (!lesson) return null

  const handleMarkComplete = async () => {
    if (!user) return
    await apiRequest(`/lessons/${lesson.id}/progress`, {
      method: 'POST',
      body: JSON.stringify({ progress_percent: 100, completed: true }),
    })
    onMarkedComplete?.(lesson.id)
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-center bg-black/80 backdrop-blur-md">
      <div className="relative flex h-full w-full max-w-[430px] flex-col overflow-y-auto bg-[#0B0A0F] pb-10 text-white">
        {/* Top Floating Buttons (Image 2 Left Screen) */}
        <div className="pointer-events-none fixed top-4 z-50 flex w-full max-w-[430px] items-center justify-between px-4">
          <button
            type="button"
            onClick={onClose}
            aria-label="Back"
            className="pointer-events-auto flex h-11 w-11 items-center justify-center rounded-full border border-white/25 bg-black/35 text-white backdrop-blur-xl"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => onOpenSave(lesson)}
            aria-label="Save lesson"
            className="pointer-events-auto flex h-11 w-11 items-center justify-center rounded-full border border-white/25 bg-black/35 text-white backdrop-blur-xl"
          >
            <Bookmark className={`h-5 w-5 ${lesson.is_saved ? 'fill-[#D5F45A] text-[#D5F45A]' : ''}`} />
          </button>
        </div>

        {/* Hero Visual */}
        <HeroVisualPlayer lesson={lesson} />

        {/* Main Body */}
        <div className="space-y-5 px-5 pt-5">
          <div>
            <h2 className="text-[26px] font-bold leading-tight tracking-tight">{lesson.title}</h2>
            <p className="mt-2 text-[15px] leading-snug text-white/65">
              {lesson.description}
            </p>

            {/* Expandable Full Lesson Reading */}
            <button
              type="button"
              onClick={() => setExpandedText((e) => !e)}
              className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-[#CFA8FA]"
            >
              {expandedText ? 'Hide notes' : 'Read full lesson'}
              {expandedText ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>

            {expandedText && (
              <div className="mt-3 space-y-2.5 rounded-2xl bg-white/[0.06] p-4 text-[15px] leading-relaxed text-white/85">
                {lesson.body_markdown.split('\n\n').map((para, idx) => (
                  <p key={idx}>{para.replace(/\*\*/g, '')}</p>
                ))}
              </div>
            )}
          </div>

          {/* Creator Row (By Daniel Reed • 4.9 ★ style) */}
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => {
                onClose()
                onOpenCreator(lesson.creator.username)
              }}
              className="flex items-center gap-3 text-left"
            >
              <img
                src={lesson.creator.avatar_url}
                alt={lesson.creator.display_name}
                className="h-10 w-10 rounded-full border border-white/15"
              />
              <div>
                <p className="text-xs text-white/50">By</p>
                <p className="text-base font-semibold leading-tight">{lesson.creator.display_name}</p>
              </div>
            </button>
            <div className="flex items-center gap-1 text-sm font-bold text-amber-300">
              <span className="capitalize text-white/80">{lesson.difficulty}</span>
              <Star className="h-4 w-4 fill-amber-300" />
            </div>
          </div>

          {/* Quick Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onToggleLike(lesson.id)}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2.5 text-sm font-semibold ${
                lesson.is_liked ? 'bg-rose-500/25 text-rose-300' : 'bg-white/10 text-white'
              }`}
            >
              <Heart className={`h-4 w-4 ${lesson.is_liked ? 'fill-current' : ''}`} />
              {lesson.like_count}
            </button>
            <button
              type="button"
              onClick={() => onShare(lesson.id)}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-4 py-2.5 text-sm font-semibold text-white"
            >
              <Share2 className="h-4 w-4" />
              Share
            </button>
            <button
              type="button"
              onClick={() => onAskTutor(lesson)}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#CFA8FA] px-4 py-2.5 text-sm font-bold text-[#140F1C]"
            >
              <Sparkles className="h-4 w-4" />
              Ask AI
            </button>
          </div>

          {/* Concepts Section (Image 2 Left Screen List Rows) */}
          {lesson.concepts.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold">Concepts</h3>
                <span className="text-sm text-white/50">{lesson.concepts.length}</span>
              </div>
              {lesson.concepts.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.06] px-4 py-3.5"
                >
                  <button
                    type="button"
                    onClick={() => {
                      onClose()
                      onOpenConcept(c.slug)
                    }}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-black">
                      <Layers className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-base font-semibold">{c.title}</p>
                      <p className="truncate text-xs text-white/55">{c.topic_name}</p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenSave(lesson, c)}
                    className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-[#D5F45A]"
                  >
                    Save <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Embedded Quiz */}
          {lesson.quizzes.map((quiz) => (
            <KnowledgeCheckCard key={quiz.id} quiz={quiz} sourceLessonTitle={lesson.title} />
          ))}

          {user && !lesson.completed && (
            <button
              type="button"
              onClick={handleMarkComplete}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-[#D5F45A] py-3.5 text-base font-bold text-[#111115]"
            >
              <CheckCircle2 className="h-5 w-5" />
              Complete Lesson
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
