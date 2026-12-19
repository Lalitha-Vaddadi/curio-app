import { useEffect, useRef, useState } from 'react'
import { Pause, Play, Volume2, VolumeX } from 'lucide-react'
import type { LessonCard } from '../../types/api'

interface ReelVideoCanvasProps {
  lesson: LessonCard
  active: boolean
  compact?: boolean
}

function isVideoUri(uri: string): boolean {
  if (!uri) return false
  const lower = uri.toLowerCase()
  return (
    lower.endsWith('.mp4') ||
    lower.endsWith('.webm') ||
    lower.endsWith('.mov') ||
    lower.endsWith('.m4v') ||
    lower.startsWith('/media/')
  )
}

export function ReelVideoCanvas({ lesson, active, compact = false }: ReelVideoCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const [paused, setPaused] = useState(false)
  const [muted, setMuted] = useState(true)
  const [progress, setProgress] = useState(0)

  const asset = lesson.assets[0]
  const storageUri = asset?.storage_uri || ''
  const hasRealVideo = isVideoUri(storageUri)
  const meta = asset?.asset_metadata || {}

  // Build kinetic scenes for animated canvas reel when no MP4 is attached
  const rawScenes: Array<{ time: string; caption: string }> =
    meta.scenes && meta.scenes.length > 0
      ? meta.scenes
      : [
          { time: '0:00', caption: lesson.title },
          { time: '0:15', caption: lesson.learning_objective || lesson.description },
          {
            time: '0:30',
            caption: lesson.concepts[0]?.key_takeaway || lesson.body_markdown.split('\n')[0]?.replace(/\*\*/g, '') || '',
          },
        ]

  // Real <video> playback control
  useEffect(() => {
    const vid = videoRef.current
    if (!vid || !hasRealVideo) return
    if (active && !paused) {
      void vid.play().catch(() => {})
    } else {
      vid.pause()
    }
  }, [active, paused, hasRealVideo])

  // 60fps HTML5 Canvas animated motion-video renderer for kinetic reels
  useEffect(() => {
    if (hasRealVideo) return
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let rafId = 0
    let startTime = performance.now()
    let elapsedAtPause = 0

    const seedOffset = lesson.id.charCodeAt(0) + lesson.id.charCodeAt(lesson.id.length - 1)
    const hueBase = (seedOffset * 37) % 360

    const drawFrame = (now: number) => {
      const elapsed = paused || !active ? elapsedAtPause : (now - startTime) / 1000
      if (!paused && active) {
        elapsedAtPause = elapsed
      }
      const cycle = 15 // 15-second seamless reel loop
      const t = elapsed % cycle
      if (active && !compact) {
        setProgress((t / cycle) * 100)
      }

      const w = canvas.width
      const h = canvas.height

      // Deep atmospheric base gradient
      const bg = ctx.createLinearGradient(0, 0, w, h)
      bg.addColorStop(0, `hsl(${hueBase}, 55%, 14%)`)
      bg.addColorStop(0.55, `hsl(${(hueBase + 45) % 360}, 60%, 19%)`)
      bg.addColorStop(1, '#09080D')
      ctx.fillStyle = bg
      ctx.fillRect(0, 0, w, h)

      // Smooth moving aura orbs
      for (let i = 0; i < 3; i++) {
        const angle = elapsed * (0.45 + i * 0.2) + i * 2.1
        const ox = w * (0.5 + 0.28 * Math.cos(angle))
        const oy = h * (0.42 + 0.22 * Math.sin(angle * 0.85))
        const rad = w * (0.42 + 0.08 * Math.sin(elapsed + i))
        const orb = ctx.createRadialGradient(ox, oy, 10, ox, oy, rad)
        orb.addColorStop(0, `hsla(${(hueBase + i * 55) % 360}, 90%, 68%, 0.42)`)
        orb.addColorStop(1, 'hsla(0, 0%, 0%, 0)')
        ctx.fillStyle = orb
        ctx.fillRect(0, 0, w, h)
      }

      // Orbiting kinetic rings / wave lines
      ctx.strokeStyle = 'rgba(213, 244, 90, 0.28)'
      ctx.lineWidth = 2
      ctx.beginPath()
      const cx = w / 2
      const cy = h * 0.42
      const ringR = Math.min(w, h) * (0.22 + 0.02 * Math.sin(elapsed * 2))
      ctx.arc(cx, cy, ringR, elapsed * 0.6, elapsed * 0.6 + Math.PI * 1.45)
      ctx.stroke()

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)'
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.arc(cx, cy, ringR * 1.32, -elapsed * 0.45, -elapsed * 0.45 + Math.PI * 1.1)
      ctx.stroke()

      // Floating data particles
      for (let p = 0; p < 14; p++) {
        const px = ((w * ((p * 73) % 100)) / 100 + elapsed * (12 + (p % 5) * 4)) % w
        const py = (h * ((p * 41) % 100)) / 100 + Math.sin(elapsed * 1.5 + p) * 14
        ctx.fillStyle = p % 3 === 0 ? 'rgba(213, 244, 90, 0.65)' : 'rgba(255, 255, 255, 0.35)'
        ctx.beginPath()
        ctx.arc(px, py, (p % 3) + 1.5, 0, Math.PI * 2)
        ctx.fill()
      }

      if (!compact) {
        // Synced kinetic scene caption
        const sceneIdx = Math.min(rawScenes.length - 1, Math.floor((t / cycle) * rawScenes.length))
        const scene = rawScenes[sceneIdx]

        // Topic pill
        ctx.fillStyle = 'rgba(213, 244, 90, 0.92)'
        const pillText = lesson.topic_name.toUpperCase()
        ctx.font = '700 13px "Plus Jakarta Sans", sans-serif'
        const pillW = ctx.measureText(pillText).width + 28
        const pillX = (w - pillW) / 2
        const pillY = cy - 72
        ctx.beginPath()
        ctx.roundRect(pillX, pillY, pillW, 28, 14)
        ctx.fill()

        ctx.fillStyle = '#111115'
        ctx.textAlign = 'center'
        ctx.fillText(pillText, cx, pillY + 19)

        // Kinetic Caption lines wrapped cleanly
        ctx.fillStyle = '#FFFFFF'
        ctx.font = '800 24px "Plus Jakarta Sans", sans-serif'
        const words = (scene?.caption || lesson.title).split(' ')
        const lines: string[] = []
        let curr = ''
        for (const word of words) {
          const test = curr ? `${curr} ${word}` : word
          if (ctx.measureText(test).width > w - 84) {
            lines.push(curr)
            curr = word
          } else {
            curr = test
          }
        }
        if (curr) lines.push(curr)

        const lineHeight = 32
        const startY = cy - ((lines.length - 1) * lineHeight) / 2 + 12
        lines.slice(0, 4).forEach((line, idx) => {
          ctx.fillText(line, cx, startY + idx * lineHeight)
        })
      }

      if (active && !paused) {
        rafId = requestAnimationFrame(drawFrame)
      }
    }

    rafId = requestAnimationFrame(drawFrame)
    return () => cancelAnimationFrame(rafId)
  }, [active, paused, hasRealVideo, compact, lesson.id, lesson.topic_name, lesson.title])

  return (
    <div className="relative h-full w-full overflow-hidden bg-black">
      {hasRealVideo ? (
        <video
          ref={videoRef}
          src={storageUri}
          playsInline
          autoPlay={active}
          loop
          muted={muted}
          onTimeUpdate={(e) => {
            const v = e.currentTarget
            if (v.duration) setProgress((v.currentTime / v.duration) * 100)
          }}
          className="h-full w-full object-cover"
        />
      ) : (
        <canvas
          ref={canvasRef}
          width={compact ? 260 : 420}
          height={compact ? 340 : 760}
          className="h-full w-full object-cover"
        />
      )}

      {!compact && (
        <>
          {/* Tap center toggle play/pause indicator */}
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            aria-label={paused ? 'Play reel' : 'Pause reel'}
            className="absolute inset-0 z-10 flex items-center justify-center focus:outline-none"
          >
            {paused && (
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-md">
                <Play className="h-7 w-7 fill-current" />
              </div>
            )}
          </button>

          {hasRealVideo && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                setMuted((m) => !m)
              }}
              aria-label={muted ? 'Unmute video' : 'Mute video'}
              className="absolute right-4 top-16 z-30 flex h-10 w-10 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-md"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
          )}

          {/* Bottom live video progress bar */}
          <div className="pointer-events-none absolute bottom-0 left-0 right-0 z-20 h-1 bg-white/20">
            <div
              className="h-full bg-[#D5F45A] transition-[width] duration-150"
              style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
            />
          </div>
        </>
      )}

      {compact && (
        <div className="pointer-events-none absolute right-2.5 top-2.5 flex h-7 w-7 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-md">
          {paused ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 fill-current" />}
        </div>
      )}
    </div>
  )
}
