export interface UserSummary {
  id: string
  username: string
  display_name: string
  bio: string
  avatar_url: string
  is_creator: boolean
  expertise_areas: string[]
  follower_count: number
  is_following: boolean
}

export interface UserProfile {
  id: string
  username: string
  email: string
  email_verified: boolean
  display_name: string
  bio: string
  avatar_url: string
  is_creator: boolean
  expertise_areas: string[]
  difficulty_preference: 'beginner' | 'intermediate' | 'advanced'
  privacy_settings: {
    profile_public: boolean
    show_learning_activity: boolean
    public_collections: boolean
  }
  notification_preferences: {
    revision_due: boolean
    creator_new_lesson: boolean
    challenge_invites: boolean
    focus_reminders: boolean
  }
  interest_category_ids: string[]
  followers_count: number
  following_count: number
  creations_count: number
  created_at: string
}

export interface Topic {
  id: string
  category_id: string
  category_name: string
  slug: string
  name: string
  description: string
}

export interface AuthResponse {
  access_token: string
  token_type: string
  user: UserProfile
  verification_required?: boolean
  email_sent?: boolean
  email_delivery_configured?: boolean
  dev_verification_code?: string | null
}

export interface Category {
  id: string
  slug: string
  name: string
  description: string
  icon_name: string
  display_order: number
}

export interface ConceptSummary {
  id: string
  slug: string
  title: string
  explanation: string
  key_takeaway: string
  difficulty: string
  topic_name: string
  category_name: string
  is_saved: boolean
}

export interface ConceptRelation {
  id: string
  target_concept_id: string
  target_title: string
  target_slug: string
  relation_type: string
  confidence: number
  source: string
}

export interface LessonSource {
  id: string
  source_title: string
  source_uri: string
  attribution: string
  license: string
}

export interface LessonAsset {
  id: string
  asset_type: string
  storage_uri: string
  asset_metadata: Record<string, any>
}

export interface Question {
  id: string
  position: number
  question_type: string
  prompt: string
  options: string[]
}

export interface Quiz {
  id: string
  lesson_id: string | null
  concept_id: string | null
  title: string
  quiz_type: string
  questions: Question[]
}

export interface LessonCard {
  id: string
  title: string
  description: string
  learning_objective: string
  body_markdown: string
  format: 'short_video' | 'animated' | 'diagram' | 'interactive' | 'text_visual' | 'audio' | string
  duration_seconds: number
  difficulty: string
  status: string
  moderation_status: string
  topic_id: string
  topic_name: string
  category_id: string
  category_name: string
  creator: UserSummary
  concepts: ConceptSummary[]
  assets: LessonAsset[]
  sources: LessonSource[]
  quizzes: Quiz[]
  like_count: number
  save_count: number
  share_count: number
  view_count: number
  comment_count: number
  is_liked: boolean
  is_saved: boolean
  progress_percent: number
  completed: boolean
  created_at: string
}

export interface LessonComment {
  id: string
  lesson_id: string
  user: UserSummary
  body: string
  created_at: string
}

export interface FeedEntry {
  entry_type: 'lesson' | 'knowledge_check'
  lesson: LessonCard | null
  quiz: Quiz | null
  source_lesson_title: string | null
}

export interface FeedResponse {
  items: FeedEntry[]
  next_cursor: number | null
  has_more: boolean
  total_lessons: number
}

export interface QuestionFeedback {
  question_id: string
  prompt: string
  submitted_answer: string
  correct_answer: string
  is_correct: boolean
  explanation: string
}

export interface QuizAttemptResponse {
  attempt_id: string
  quiz_id: string
  score: number
  correct_count: number
  total_count: number
  feedback: QuestionFeedback[]
}

export interface SavedItem {
  id: string
  lesson: LessonCard | null
  concept: ConceptSummary | null
  takeaway: string
  saved_at: string
  collection_ids: string[]
}

export interface SaveItemResponse {
  saved_item: SavedItem
  suggested_related_concepts: ConceptSummary[]
}

export interface CollectionItem {
  id: string
  position: number
  added_at: string
  saved_item: SavedItem
}

export interface Collection {
  id: string
  user_id: string
  owner_username: string
  owner_display_name: string
  name: string
  description: string
  visibility: 'private' | 'public'
  item_count: number
  items: CollectionItem[]
  created_at: string
  updated_at: string
}

export interface Note {
  id: string
  lesson_id: string | null
  concept_id: string | null
  body: string
  created_at: string
  updated_at: string
}

export interface LearningHistoryItem {
  id: string
  lesson: LessonCard
  progress_percent: number
  completed: boolean
  last_viewed_at: string
}

export interface LibraryOverviewResponse {
  collections: Collection[]
  saved_items: SavedItem[]
  notes: Note[]
  history: LearningHistoryItem[]
  recent_quiz_attempts: Array<{
    id: string
    quiz_id: string
    quiz_title: string
    lesson_id: string | null
    score: number
    correct_count: number
    total_count: number
    completed_at: string
  }>
}

export interface SearchResponse {
  query: string
  lessons: LessonCard[]
  concepts: ConceptSummary[]
  creators: UserSummary[]
  collections: Collection[]
}

export interface CreatorProfileResponse {
  creator: UserSummary
  bio: string
  lessons: LessonCard[]
  public_collections: Collection[]
}

export interface ConceptDetailResponse {
  concept: ConceptSummary
  relations: ConceptRelation[]
  lessons: LessonCard[]
  related_saved_concepts: ConceptSummary[]
}

export interface TutorSuggestedLesson {
  id: string
  title: string
  format: string
  duration_seconds: number
}

export interface TutorAskResponse {
  answer: string
  source_supported_points: string[]
  additional_explanation: string
  practice_prompt: string | null
  suggested_lessons: TutorSuggestedLesson[]
  provider_used: string
  context_summary: string
}

export interface Achievement {
  key: string
  title: string
  description: string
  unlocked: boolean
}

export interface ProfileStatsResponse {
  knowledge: {
    quiz_accuracy_pct: number
    quizzes_completed: number
    concepts_covered: number
    lessons_completed: number
  }
  retention: {
    saved_items_count: number
    reviews_completed: number
    due_reviews_today: number
  }
  focus: {
    completed_sessions: number
    total_focus_minutes: number
    current_streak_days: number
  }
  exploration: {
    topics_explored: number
    categories_explored: number
    lessons_viewed: number
  }
  achievements: Achievement[]
}

export interface FocusSessionItem {
  id: string
  position: number
  completion_status: 'pending' | 'completed' | 'skipped'
  lesson: LessonCard
}

export interface FocusSession {
  id: string
  duration_target_minutes: number
  no_swipe_mode: boolean
  status: 'active' | 'completed' | 'exited'
  started_at: string
  completed_at: string | null
  items: FocusSessionItem[]
}

export interface FocusSummaryResponse {
  completed_sessions: number
  total_focused_minutes: number
  completion_rate: number
  no_swipe_completion_rate: number
  current_streak_days: number
  longest_streak_days: number
  active_session: FocusSession | null
  recent_sessions: FocusSession[]
}
