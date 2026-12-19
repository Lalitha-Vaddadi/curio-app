from datetime import datetime, timedelta, timezone
from typing import List
from sqlalchemy.orm import Session

from app.models import (
    Collection,
    FocusSession,
    LearningHistory,
    Lesson,
    LessonConcept,
    QuizAttempt,
    ReviewAttempt,
    SavedItem,
    Topic,
    UserFollow,
)
from app.schemas import AchievementOut, ProfileStatsResponse


def get_profile_stats(db: Session, user_id: str) -> ProfileStatsResponse:
    # Knowledge
    attempts = db.query(QuizAttempt).filter(QuizAttempt.user_id == user_id).all()
    total_attempts = len(attempts)
    avg_accuracy = round(sum(a.score for a in attempts) / total_attempts, 1) if total_attempts else 0.0

    completed_history = (
        db.query(LearningHistory)
        .filter(LearningHistory.user_id == user_id, LearningHistory.completed.is_(True))
        .all()
    )
    completed_lesson_ids = [h.lesson_id for h in completed_history]
    concepts_assessed = 0
    if completed_lesson_ids:
        concepts_assessed = (
            db.query(LessonConcept.concept_id)
            .filter(LessonConcept.lesson_id.in_(completed_lesson_ids))
            .distinct()
            .count()
        )

    # Retention
    saved_items = db.query(SavedItem).filter(SavedItem.user_id == user_id).all()
    review_attempts = db.query(ReviewAttempt).filter(ReviewAttempt.user_id == user_id).all()

    # Focus
    focus_sessions = db.query(FocusSession).filter(FocusSession.user_id == user_id).all()
    completed_focus = [fs for fs in focus_sessions if fs.status == "completed"]
    total_focus_minutes = sum(fs.duration_target_minutes for fs in completed_focus)

    # Calculate simple day streak across completed lessons & focus sessions
    active_days = {h.last_viewed_at.date() for h in completed_history} | {
        fs.completed_at.date() for fs in completed_focus if fs.completed_at
    }
    today = datetime.now(timezone.utc).date()
    streak = 0
    cursor_day = today
    while cursor_day in active_days or (cursor_day == today and (today - timedelta(days=1)) in active_days and streak == 0):
        if cursor_day in active_days:
            streak += 1
            cursor_day -= timedelta(days=1)
        elif cursor_day == today:
            cursor_day -= timedelta(days=1)
        else:
            break

    # Exploration
    viewed_history = db.query(LearningHistory).filter(LearningHistory.user_id == user_id).all()
    viewed_lesson_ids = [h.lesson_id for h in viewed_history]
    topics_explored = 0
    categories_explored = 0
    if viewed_lesson_ids:
        topic_ids = [
            row[0]
            for row in db.query(Lesson.topic_id).filter(Lesson.id.in_(viewed_lesson_ids)).distinct().all()
        ]
        topics_explored = len(topic_ids)
        if topic_ids:
            categories_explored = (
                db.query(Topic.category_id).filter(Topic.id.in_(topic_ids)).distinct().count()
            )

    collections = db.query(Collection).filter(Collection.user_id == user_id, Collection.deleted_at.is_(None)).all()
    has_public_collection = any(c.visibility == "public" for c in collections)
    has_follow = db.query(UserFollow).filter(UserFollow.follower_id == user_id).count() > 0

    achievements: List[AchievementOut] = [
        AchievementOut(
            key="first_lesson",
            title="First Lesson Completed",
            description="Complete your first educational lesson.",
            unlocked=len(completed_history) >= 1,
        ),
        AchievementOut(
            key="first_collection",
            title="Curator's Start",
            description="Create your first collection in My Library.",
            unlocked=len(collections) >= 1,
        ),
        AchievementOut(
            key="first_quiz",
            title="Active Learner",
            description="Complete a knowledge check quiz.",
            unlocked=total_attempts >= 1,
        ),
        AchievementOut(
            key="first_focus",
            title="Deep Attention",
            description="Complete a no-swipe focus session.",
            unlocked=len(completed_focus) >= 1,
        ),
        AchievementOut(
            key="public_collection",
            title="Knowledge Sharer",
            description="Share a public collection with the community.",
            unlocked=has_public_collection,
        ),
        AchievementOut(
            key="creator_follow",
            title="Learning Circle",
            description="Follow your first educator or creator.",
            unlocked=has_follow,
        ),
        AchievementOut(
            key="seven_day_streak",
            title="Seven-Day Rhythm",
            description="Maintain a 7-day learning or focus streak.",
            unlocked=streak >= 7,
        ),
    ]

    return ProfileStatsResponse(
        knowledge={
            "quiz_accuracy_pct": avg_accuracy,
            "quizzes_completed": total_attempts,
            "concepts_covered": concepts_assessed,
            "lessons_completed": len(completed_history),
        },
        retention={
            "saved_items_count": len(saved_items),
            "reviews_completed": len(review_attempts),
            "due_reviews_today": 0,
        },
        focus={
            "completed_sessions": len(completed_focus),
            "total_focus_minutes": total_focus_minutes,
            "current_streak_days": streak,
        },
        exploration={
            "topics_explored": topics_explored,
            "categories_explored": categories_explored,
            "lessons_viewed": len(viewed_history),
        },
        achievements=achievements,
    )
