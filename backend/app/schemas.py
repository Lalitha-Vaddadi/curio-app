from datetime import datetime
import re
from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field, field_validator


RESERVED_USERNAMES = {
    "admin",
    "administrator",
    "root",
    "system",
    "curio",
    "support",
    "help",
    "api",
    "moderator",
    "staff",
    "null",
    "undefined",
}


# --- Auth & User Schemas ---

class RegisterRequest(BaseModel):
    username: str = Field(min_length=3, max_length=24)
    email: str = Field(min_length=5, max_length=255)
    password: str = Field(min_length=8, max_length=128)
    display_name: str = Field(min_length=1, max_length=80)

    @field_validator("username")
    @classmethod
    def validate_username(cls, v: str) -> str:
        clean = v.strip().lower()
        if not re.fullmatch(r"[a-z][a-z0-9._]{2,23}", clean):
            raise ValueError(
                "Username must be 3-24 characters, start with a letter, and contain only letters, numbers, '.' or '_'."
            )
        if clean.endswith(".") or clean.endswith("_") or ".." in clean or "__" in clean or "._" in clean or "_." in clean:
            raise ValueError("Username cannot end with '.' or '_' or have consecutive punctuation.")
        if clean in RESERVED_USERNAMES:
            raise ValueError("That username is reserved.")
        return clean

    @field_validator("email")
    @classmethod
    def validate_email(cls, v: str) -> str:
        v = v.strip().lower()
        if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", v):
            raise ValueError("Invalid email address")
        return v

    @field_validator("password")
    @classmethod
    def validate_password(cls, v: str) -> str:
        if len(v) < 8:
            raise ValueError("Password must be at least 8 characters.")
        if not re.search(r"[A-Z]", v):
            raise ValueError("Password must contain at least 1 uppercase letter.")
        if not re.search(r"[a-z]", v):
            raise ValueError("Password must contain at least 1 lowercase letter.")
        if not re.search(r"\d", v):
            raise ValueError("Password must contain at least 1 number.")
        if not re.search(r"[^A-Za-z0-9]", v):
            raise ValueError("Password must contain at least 1 special character.")
        return v


class LoginRequest(BaseModel):
    identifier: str = Field(min_length=1, max_length=255, description="Username or email")
    password: str = Field(min_length=1, max_length=128)


class VerifyEmailRequest(BaseModel):
    email: str = Field(min_length=5, max_length=255)
    code: str = Field(min_length=6, max_length=6, pattern=r"^\d{6}$")


class ResendVerificationRequest(BaseModel):
    email: str = Field(min_length=5, max_length=255)


class PrivacySettings(BaseModel):
    profile_public: bool = True
    show_learning_activity: bool = False
    public_collections: bool = True


class NotificationPreferences(BaseModel):
    revision_due: bool = True
    creator_new_lesson: bool = True
    challenge_invites: bool = True
    focus_reminders: bool = False


class UserSummary(BaseModel):
    id: str
    username: str
    display_name: str
    bio: str
    avatar_url: str
    is_creator: bool
    expertise_areas: List[str] = Field(default_factory=list)
    follower_count: int = 0
    is_following: bool = False


class UserProfile(BaseModel):
    id: str
    username: str
    email: str
    email_verified: bool = False
    display_name: str
    bio: str
    avatar_url: str
    is_creator: bool
    expertise_areas: List[str]
    difficulty_preference: str
    privacy_settings: Dict[str, Any]
    notification_preferences: Dict[str, Any]
    interest_category_ids: List[str] = Field(default_factory=list)
    followers_count: int = 0
    following_count: int = 0
    creations_count: int = 0
    created_at: datetime


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserProfile
    verification_required: bool = False
    email_sent: bool = False
    email_delivery_configured: bool = False
    dev_verification_code: Optional[str] = None


class UpdateProfileRequest(BaseModel):
    display_name: Optional[str] = Field(default=None, min_length=1, max_length=80)
    bio: Optional[str] = Field(default=None, max_length=500)
    avatar_url: Optional[str] = Field(default=None, max_length=500)
    difficulty_preference: Optional[Literal["beginner", "intermediate", "advanced"]] = None
    expertise_areas: Optional[List[str]] = None
    privacy_settings: Optional[PrivacySettings] = None
    notification_preferences: Optional[NotificationPreferences] = None


class UpdateInterestsRequest(BaseModel):
    category_ids: List[str]


# --- Taxonomy & Concepts ---

class CategoryOut(BaseModel):
    id: str
    slug: str
    name: str
    description: str
    icon_name: str
    display_order: int


class TopicOut(BaseModel):
    id: str
    category_id: str
    category_name: str
    slug: str
    name: str
    description: str


class ConceptSummary(BaseModel):
    id: str
    slug: str
    title: str
    explanation: str
    key_takeaway: str
    difficulty: str
    topic_name: str
    category_name: str
    is_saved: bool = False


class ConceptRelationOut(BaseModel):
    id: str
    target_concept_id: str
    target_title: str
    target_slug: str
    relation_type: str
    confidence: float
    source: str


# --- Lessons & Quizzes ---

class LessonSourceOut(BaseModel):
    id: str
    source_title: str
    source_uri: str
    attribution: str
    license: str


class LessonAssetOut(BaseModel):
    id: str
    asset_type: str
    storage_uri: str
    asset_metadata: Dict[str, Any]


class QuestionOut(BaseModel):
    id: str
    position: int
    question_type: str
    prompt: str
    options: List[str]


class QuizOut(BaseModel):
    id: str
    lesson_id: Optional[str]
    concept_id: Optional[str]
    title: str
    quiz_type: str
    questions: List[QuestionOut]


class LessonCard(BaseModel):
    id: str
    title: str
    description: str
    learning_objective: str
    body_markdown: str
    format: str
    duration_seconds: int
    difficulty: str
    status: str
    moderation_status: str
    topic_id: str
    topic_name: str
    category_id: str
    category_name: str
    creator: UserSummary
    concepts: List[ConceptSummary]
    assets: List[LessonAssetOut]
    sources: List[LessonSourceOut]
    quizzes: List[QuizOut]
    like_count: int
    save_count: int
    share_count: int
    view_count: int = 0
    comment_count: int = 0
    is_liked: bool = False
    is_saved: bool = False
    progress_percent: int = 0
    completed: bool = False
    created_at: datetime


class LessonCommentOut(BaseModel):
    id: str
    lesson_id: str
    user: UserSummary
    body: str
    created_at: datetime


class LessonCommentCreateRequest(BaseModel):
    body: str = Field(min_length=1, max_length=1000)


class LessonCreateRequest(BaseModel):
    title: str = Field(min_length=3, max_length=200)
    description: str = Field(min_length=3, max_length=1000)
    learning_objective: str = Field(default="", max_length=500)
    body_markdown: str = Field(min_length=10, max_length=8000)
    topic_id: str
    format: Literal["short_video", "animated", "diagram", "interactive", "text_visual", "audio"] = "short_video"
    duration_seconds: int = Field(default=60, ge=15, le=1800)
    difficulty: Literal["beginner", "intermediate", "advanced"] = "beginner"
    video_url: str = Field(default="", max_length=500)
    concept_title: str = Field(default="", max_length=160)


class ViewResponse(BaseModel):
    lesson_id: str
    view_count: int


class FeedEntry(BaseModel):
    entry_type: Literal["lesson", "knowledge_check"]
    lesson: Optional[LessonCard] = None
    quiz: Optional[QuizOut] = None
    source_lesson_title: Optional[str] = None


class FeedResponse(BaseModel):
    items: List[FeedEntry]
    next_cursor: Optional[int] = None
    has_more: bool = False
    total_lessons: int = 0


class ConceptDetailOut(BaseModel):
    concept: ConceptSummary
    relations: List[ConceptRelationOut]
    lessons: List[LessonCard]
    related_saved_concepts: List[ConceptSummary]


class LessonProgressRequest(BaseModel):
    progress_percent: int = Field(ge=0, le=100)
    completed: bool = False


class ReactionResponse(BaseModel):
    lesson_id: str
    liked: bool
    like_count: int


class ShareResponse(BaseModel):
    lesson_id: str
    share_count: int
    share_url: str


class DismissLessonRequest(BaseModel):
    reason: str = Field(default="not_relevant", max_length=60)


class ReportContentRequest(BaseModel):
    reason: str = Field(min_length=2, max_length=80)
    details: str = Field(default="", max_length=1000)


class QuizAttemptRequest(BaseModel):
    answers: Dict[str, str]
    response_time_ms: int = Field(default=0, ge=0)


class QuestionFeedback(BaseModel):
    question_id: str
    prompt: str
    submitted_answer: str
    correct_answer: str
    is_correct: bool
    explanation: str


class QuizAttemptResponse(BaseModel):
    attempt_id: str
    quiz_id: str
    score: float
    correct_count: int
    total_count: int
    feedback: List[QuestionFeedback]


# --- Library & Collections ---

class SaveItemRequest(BaseModel):
    lesson_id: Optional[str] = None
    concept_id: Optional[str] = None
    takeaway: str = Field(default="", max_length=1000)
    note_body: str = Field(default="", max_length=2000)
    collection_id: Optional[str] = None


class SavedItemOut(BaseModel):
    id: str
    lesson: Optional[LessonCard] = None
    concept: Optional[ConceptSummary] = None
    takeaway: str
    saved_at: datetime
    collection_ids: List[str] = Field(default_factory=list)


class SaveItemResponse(BaseModel):
    saved_item: SavedItemOut
    suggested_related_concepts: List[ConceptSummary] = Field(default_factory=list)


class CollectionCreateRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    description: str = Field(default="", max_length=500)
    visibility: Literal["private", "public"] = "private"


class CollectionUpdateRequest(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    description: Optional[str] = Field(default=None, max_length=500)
    visibility: Optional[Literal["private", "public"]] = None


class CollectionItemOut(BaseModel):
    id: str
    position: int
    added_at: datetime
    saved_item: SavedItemOut


class CollectionOut(BaseModel):
    id: str
    user_id: str
    owner_username: str
    owner_display_name: str
    name: str
    description: str
    visibility: str
    item_count: int
    items: List[CollectionItemOut] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime


class CollectionAddItemRequest(BaseModel):
    saved_item_id: str


class MoveCollectionItemRequest(BaseModel):
    target_collection_id: str


class NoteCreateRequest(BaseModel):
    lesson_id: Optional[str] = None
    concept_id: Optional[str] = None
    body: str = Field(min_length=1, max_length=3000)


class NoteOut(BaseModel):
    id: str
    lesson_id: Optional[str]
    concept_id: Optional[str]
    body: str
    created_at: datetime
    updated_at: datetime


class LearningHistoryOut(BaseModel):
    id: str
    lesson: LessonCard
    progress_percent: int
    completed: bool
    last_viewed_at: datetime


class LibraryOverviewResponse(BaseModel):
    collections: List[CollectionOut]
    saved_items: List[SavedItemOut]
    notes: List[NoteOut]
    history: List[LearningHistoryOut]
    recent_quiz_attempts: List[Dict[str, Any]]


# --- Search & Creator Profile ---

class SearchResponse(BaseModel):
    query: str
    lessons: List[LessonCard]
    concepts: List[ConceptSummary]
    creators: List[UserSummary]
    collections: List[CollectionOut]


class CreatorProfileResponse(BaseModel):
    creator: UserSummary
    bio: str
    lessons: List[LessonCard]
    public_collections: List[CollectionOut]


# --- AI Tutor ---

class TutorMessageTurn(BaseModel):
    role: Literal["user", "assistant"]
    content: str


class TutorAskRequest(BaseModel):
    question: str = Field(min_length=1, max_length=1500)
    action: Literal[
        "ask",
        "simplify",
        "analogy",
        "define",
        "check_understanding",
        "practice_question",
        "explain_wrong_answer",
    ] = "ask"
    lesson_id: Optional[str] = None
    concept_id: Optional[str] = None
    wrong_answer: Optional[str] = Field(default=None, max_length=500)
    history: List[TutorMessageTurn] = Field(default_factory=list, max_length=12)


class TutorSuggestedLesson(BaseModel):
    id: str
    title: str
    format: str
    duration_seconds: int


class TutorAskResponse(BaseModel):
    answer: str
    source_supported_points: List[str]
    additional_explanation: str
    practice_prompt: Optional[str] = None
    suggested_lessons: List[TutorSuggestedLesson]
    provider_used: str
    context_summary: str


# --- Profile Stats & Achievements ---

class AchievementOut(BaseModel):
    key: str
    title: str
    description: str
    unlocked: bool


class ProfileStatsResponse(BaseModel):
    knowledge: Dict[str, Any]
    retention: Dict[str, Any]
    focus: Dict[str, Any]
    exploration: Dict[str, Any]
    achievements: List[AchievementOut]


# --- Focus Foundations ---

class FocusSessionStartRequest(BaseModel):
    duration_target_minutes: int = Field(ge=1, le=120)
    no_swipe_mode: bool = True
    lesson_count: int = Field(default=3, ge=2, le=6)


class FocusSessionItemOut(BaseModel):
    id: str
    position: int
    completion_status: str
    lesson: LessonCard


class FocusSessionOut(BaseModel):
    id: str
    duration_target_minutes: int
    no_swipe_mode: bool
    status: str
    started_at: datetime
    completed_at: Optional[datetime]
    items: List[FocusSessionItemOut]


class FocusSummaryResponse(BaseModel):
    completed_sessions: int
    total_focused_minutes: int
    completion_rate: float
    no_swipe_completion_rate: float
    current_streak_days: int
    longest_streak_days: int
    active_session: Optional[FocusSessionOut] = None
    recent_sessions: List[FocusSessionOut]
