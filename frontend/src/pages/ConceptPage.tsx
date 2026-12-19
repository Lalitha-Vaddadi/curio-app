import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Bookmark, ChevronRight, Sparkles } from 'lucide-react'
import { ErrorState, SkeletonCard } from '../components/common/States'
import { SaveSheet } from '../components/library/SaveSheet'
import { useTutor } from '../context/TutorContext'
import { apiRequest } from '../lib/api'
import type { ConceptDetailResponse } from '../types/api'

export function ConceptPage() {
  const { slug } = useParams<{ slug: string }>()
  const { openTutor } = useTutor()
  const navigate = useNavigate()

  const [data, setData] = useState<ConceptDetailResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [showSave, setShowSave] = useState(false)

  useEffect(() => {
    if (!slug) return
    setLoading(true)
    setError(null)
    apiRequest<ConceptDetailResponse>(`/concepts/${slug}`)
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : 'Unable to load concept'))
      .finally(() => setLoading(false))
  }, [slug])

  return (
    <div className="space-y-5 pt-1">
      <button
        type="button"
        onClick={() => navigate(-1)}
        aria-label="Back"
        className="flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-white/10 backdrop-blur-xl"
      >
        <ArrowLeft className="h-5 w-5" />
      </button>

      {loading ? (
        <SkeletonCard />
      ) : error || !data ? (
        <ErrorState message={error || 'Concept not found'} />
      ) : (
        <>
          <section className="glass-card rounded-[28px] p-5">
            <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-bold text-[#CFA8FA]">
              {data.concept.topic_name}
            </span>
            <h1 className="mt-3 text-[28px] font-extrabold leading-tight">{data.concept.title}</h1>
            <p className="mt-2.5 text-base leading-relaxed text-white/80">
              {data.concept.key_takeaway || data.concept.explanation}
            </p>

            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => setShowSave(true)}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#D5F45A] py-3 text-sm font-bold text-[#111115]"
              >
                <Bookmark className="h-4 w-4" />
                {data.concept.is_saved ? 'Saved' : 'Save'}
              </button>
              <button
                type="button"
                onClick={() => openTutor({ conceptId: data.concept.id, conceptTitle: data.concept.title })}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#CFA8FA] py-3 text-sm font-bold text-[#140F1C]"
              >
                <Sparkles className="h-4 w-4" />
                Ask AI
              </button>
            </div>
          </section>

          {data.relations.length > 0 && (
            <section className="space-y-2.5">
              <h2 className="text-lg font-bold">Connected</h2>
              {data.relations.map((rel) => (
                <button
                  key={rel.id}
                  type="button"
                  onClick={() => navigate(`/concepts/${rel.target_slug}`)}
                  className="glass-card flex w-full items-center justify-between rounded-2xl px-4 py-3.5 text-left"
                >
                  <div>
                    <p className="text-base font-bold">{rel.target_title}</p>
                    <p className="text-xs capitalize text-white/55">{rel.relation_type.replace(/_/g, ' ')}</p>
                  </div>
                  <ChevronRight className="h-5 w-5 text-white/45" />
                </button>
              ))}
            </section>
          )}

          {data.lessons.length > 0 && (
            <section className="space-y-2.5">
              <h2 className="text-lg font-bold">Lessons</h2>
              {data.lessons.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => navigate(`/?lesson=${l.id}`)}
                  className="glass-card flex w-full items-center justify-between rounded-2xl px-4 py-3.5 text-left"
                >
                  <span className="truncate pr-3 text-base font-bold">{l.title}</span>
                  <ChevronRight className="h-5 w-5 shrink-0 text-white/45" />
                </button>
              ))}
            </section>
          )}
        </>
      )}

      {showSave && data && (
        <SaveSheet
          lesson={null}
          initialConcept={data.concept}
          onClose={() => setShowSave(false)}
          onNeedAuth={() => {
            setShowSave(false)
            navigate('/profile')
          }}
        />
      )}
    </div>
  )
}
