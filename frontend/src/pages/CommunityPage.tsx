import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bell, ChevronRight, FolderOpen, UserCheck, UserPlus, Users } from 'lucide-react'
import { EmptyState, ErrorState, SkeletonCard } from '../components/common/States'
import { useAuth } from '../context/AuthContext'
import { apiRequest } from '../lib/api'
import { getLessonPalette } from '../lib/visuals'
import type { Collection, UserSummary } from '../types/api'

export function CommunityPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [segment, setSegment] = useState<'creators' | 'collections'>('creators')
  const [filterTab, setFilterTab] = useState<'all' | 'following'>('all')
  const [creators, setCreators] = useState<UserSummary[]>([])
  const [publicCollections, setPublicCollections] = useState<Collection[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadCommunity = async () => {
    setLoading(true)
    setError(null)
    try {
      const [cList, colList] = await Promise.all([
        apiRequest<UserSummary[]>('/creators'),
        apiRequest<Collection[]>('/creators/public-collections'),
      ])
      setCreators(cList)
      setPublicCollections(colList)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load community')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadCommunity()
  }, [user?.id])

  const handleToggleFollow = async (creatorId: string) => {
    if (!user) {
      navigate('/profile')
      return
    }
    const res = await apiRequest<{ user_id: string; following: boolean; follower_count: number }>(
      `/users/${creatorId}/follow`,
      { method: 'POST' }
    )
    setCreators((prev) =>
      prev.map((c) =>
        c.id === creatorId ? { ...c, is_following: res.following, follower_count: res.follower_count } : c
      )
    )
  }

  const followingCount = creators.filter((c) => c.is_following).length
  const visibleCreators = filterTab === 'following' ? creators.filter((c) => c.is_following) : creators
  const spotlight = creators[0]

  return (
    <div className="space-y-6 pt-1">
      {/* Header matching Image 2 Center Screen */}
      <header className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => navigate('/profile')}
          className="h-11 w-11 overflow-hidden rounded-full border-2 border-white/20"
        >
          <img
            src={user?.avatar_url || 'https://api.dicebear.com/9.x/initials/svg?seed=LF'}
            alt="Profile"
            className="h-full w-full object-cover"
          />
        </button>

        {/* Segmented Frosted Toggle (My Courses / Progress style) */}
        <div className="flex rounded-full border border-white/15 bg-white/10 p-1 backdrop-blur-xl">
          <button
            type="button"
            onClick={() => setSegment('creators')}
            className={`rounded-full px-4 py-1.5 text-sm font-bold transition ${
              segment === 'creators' ? 'bg-white/20 text-white' : 'text-white/60'
            }`}
          >
            Creators
          </button>
          <button
            type="button"
            onClick={() => setSegment('collections')}
            className={`rounded-full px-4 py-1.5 text-sm font-bold transition ${
              segment === 'collections' ? 'bg-white/20 text-white' : 'text-white/60'
            }`}
          >
            Collections
          </button>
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

      {loading ? (
        <div className="space-y-4">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadCommunity()} />
      ) : segment === 'creators' ? (
        <>
          {/* Featured Hero Creator Card (Image 2 Center Card) */}
          {spotlight && (
            <div
              onClick={() => navigate(`/creators/${spotlight.username}`)}
              className="relative cursor-pointer overflow-hidden rounded-[30px] bg-gradient-to-br from-[#CFA8FA] via-[#B477D9] to-[#4A2563] p-5 text-white shadow-xl"
            >
              <div className="flex items-center justify-between">
                <div className="flex -space-x-2">
                  {creators.slice(0, 3).map((c) => (
                    <img
                      key={c.id}
                      src={c.avatar_url}
                      alt={c.display_name}
                      className="h-9 w-9 rounded-full border-2 border-[#CFA8FA]"
                    />
                  ))}
                </div>
                <span className="rounded-full bg-white px-3.5 py-1 text-xs font-extrabold text-[#140F1C]">
                  Featured
                </span>
              </div>

              <div className="mt-8">
                <h2 className="text-[26px] font-extrabold leading-tight">{spotlight.display_name}</h2>
                <p className="mt-1 text-sm text-white/85">
                  {spotlight.expertise_areas.slice(0, 2).join(' • ')}
                </p>
              </div>

              <div className="mt-5 flex items-center justify-between text-sm font-bold">
                <span>{spotlight.follower_count} followers</span>
                <span className="inline-flex items-center gap-1">
                  Open <ChevronRight className="h-4 w-4" />
                </span>
              </div>
            </div>
          )}

          {/* Superscript Count Tabs (All 4 / Following 1 style from Image 2 Center) */}
          <div className="flex items-center gap-5 border-b border-white/10 pb-2.5">
            <button
              type="button"
              onClick={() => setFilterTab('all')}
              className={`text-base font-bold ${filterTab === 'all' ? 'text-white' : 'text-white/45'}`}
            >
              All <sup className="text-xs">{creators.length}</sup>
            </button>
            <button
              type="button"
              onClick={() => setFilterTab('following')}
              className={`text-base font-bold ${filterTab === 'following' ? 'text-white' : 'text-white/45'}`}
            >
              Following <sup className="text-xs">{followingCount}</sup>
            </button>
          </div>

          {visibleCreators.length === 0 ? (
            <EmptyState
              icon={<Users className="h-6 w-6" />}
              title="Not following anyone yet"
              description="Tap Follow on an educator below."
            />
          ) : (
            <div className="space-y-3">
              {visibleCreators.map((cr, idx) => {
                const pal = getLessonPalette(idx % 2 === 0 ? 'animated' : 'text_visual')
                return (
                  <div
                    key={cr.id}
                    className="glass-card flex items-center gap-3.5 rounded-[26px] p-3.5"
                  >
                    <button
                      type="button"
                      onClick={() => navigate(`/creators/${cr.username}`)}
                      className={`flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br ${pal.cardBg}`}
                    >
                      <img src={cr.avatar_url} alt={cr.display_name} className="h-14 w-14 rounded-full border-2 border-white/70" />
                    </button>

                    <div
                      onClick={() => navigate(`/creators/${cr.username}`)}
                      className="min-w-0 flex-1 cursor-pointer"
                    >
                      <h3 className="truncate text-lg font-bold">{cr.display_name}</h3>
                      <p className="truncate text-sm text-white/60">
                        {cr.expertise_areas[0] || `@${cr.username}`} • {cr.follower_count}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleToggleFollow(cr.id)}
                      aria-label={cr.is_following ? 'Unfollow' : 'Follow'}
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${
                        cr.is_following
                          ? 'bg-white/15 text-white'
                          : 'bg-[#D5F45A] text-[#111115]'
                      }`}
                    >
                      {cr.is_following ? <UserCheck className="h-5 w-5" /> : <UserPlus className="h-5 w-5" />}
                    </button>
                  </div>
                )
              })}
            </div>
          )}
        </>
      ) : (
        /* Public Collections */
        <div className="space-y-3">
          {publicCollections.length === 0 ? (
            <EmptyState
              icon={<FolderOpen className="h-6 w-6" />}
              title="No public collections"
              description="Share a folder publicly in Library."
            />
          ) : (
            publicCollections.map((col) => (
              <button
                key={col.id}
                type="button"
                onClick={() => navigate(`/creators/${col.owner_username}`)}
                className="glass-card flex w-full items-center justify-between rounded-[24px] p-4 text-left"
              >
                <div>
                  <h3 className="text-lg font-bold">{col.name}</h3>
                  <p className="text-sm text-white/60">
                    {col.owner_display_name} • {col.item_count} items
                  </p>
                </div>
                <ChevronRight className="h-5 w-5 text-white/50" />
              </button>
            ))
          )}
        </div>
      )}
    </div>
  )
}
