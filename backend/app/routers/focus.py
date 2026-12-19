from datetime import datetime, timezone
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.models import FocusSession, FocusSessionItem, Lesson, LessonConcept, Quiz, Topic, User
from app.schemas import (
    FocusSessionItemOut,
    FocusSessionOut,
    FocusSessionStartRequest,
    FocusSummaryResponse,
)
from app.security import get_current_user
from app.services.feed_service import get_user_context_sets, serialize_lesson_card
from app.services.library_service import record_learning_history

router = APIRouter(prefix="/api/focus", tags=["focus"])


def _serialize_focus_session(fs: FocusSession, db: Session, user_id: str, ctx: dict) -> FocusSessionOut:
    return FocusSessionOut(
        id=fs.id,
        duration_target_minutes=fs.duration_target_minutes,
        no_swipe_mode=fs.no_swipe_mode,
        status=fs.status,
        started_at=fs.started_at,
        completed_at=fs.completed_at,
        items=[
            FocusSessionItemOut(
                id=item.id,
                position=item.position,
                completion_status=item.completion_status,
                lesson=serialize_lesson_card(item.lesson, db, user_id, ctx),
            )
            for item in sorted(fs.items, key=lambda x: x.position)
            if item.lesson is not None
        ],
    )


def _load_session(db: Session, session_id: str) -> FocusSession | None:
    return (
        db.query(FocusSession)
        .options(
            joinedload(FocusSession.items)
            .joinedload(FocusSessionItem.lesson)
            .joinedload(Lesson.creator),
            joinedload(FocusSession.items)
            .joinedload(FocusSessionItem.lesson)
            .joinedload(Lesson.topic)
            .joinedload(Topic.category),
            joinedload(FocusSession.items)
            .joinedload(FocusSessionItem.lesson)
            .joinedload(Lesson.concept_links)
            .joinedload(LessonConcept.concept),
            joinedload(FocusSession.items)
            .joinedload(FocusSessionItem.lesson)
            .joinedload(Lesson.assets),
            joinedload(FocusSession.items)
            .joinedload(FocusSessionItem.lesson)
            .joinedload(Lesson.sources),
            joinedload(FocusSession.items)
            .joinedload(FocusSessionItem.lesson)
            .joinedload(Lesson.quizzes)
            .joinedload(Quiz.questions),
        )
        .filter(FocusSession.id == session_id)
        .first()
    )


@router.get("/summary", response_model=FocusSummaryResponse)
def get_focus_summary(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ctx = get_user_context_sets(db, current_user.id)
    sessions = (
        db.query(FocusSession)
        .filter(FocusSession.user_id == current_user.id)
        .order_by(FocusSession.started_at.desc())
        .limit(15)
        .all()
    )
    total = len(sessions)
    completed = [s for s in sessions if s.status == "completed"]
    no_swipe_all = [s for s in sessions if s.no_swipe_mode]
    no_swipe_done = [s for s in no_swipe_all if s.status == "completed"]

    active = next((s for s in sessions if s.status == "active"), None)
    active_out = _serialize_focus_session(_load_session(db, active.id), db, current_user.id, ctx) if active else None

    recent_out: List[FocusSessionOut] = []
    for s in sessions[:6]:
        loaded = _load_session(db, s.id)
        if loaded:
            recent_out.append(_serialize_focus_session(loaded, db, current_user.id, ctx))

    return FocusSummaryResponse(
        completed_sessions=len(completed),
        total_focused_minutes=sum(s.duration_target_minutes for s in completed),
        completion_rate=round((len(completed) / total) * 100.0, 1) if total else 0.0,
        no_swipe_completion_rate=round((len(no_swipe_done) / len(no_swipe_all)) * 100.0, 1) if no_swipe_all else 0.0,
        current_streak_days=1 if completed else 0,
        longest_streak_days=1 if completed else 0,
        active_session=active_out,
        recent_sessions=recent_out,
    )


@router.post("/sessions", response_model=FocusSessionOut, status_code=status.HTTP_201_CREATED)
def start_focus_session(
    req: FocusSessionStartRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    # Mark any stale active session as exited without penalty to prior streak
    stale = (
        db.query(FocusSession)
        .filter(FocusSession.user_id == current_user.id, FocusSession.status == "active")
        .all()
    )
    for s in stale:
        s.status = "exited"

    lessons = (
        db.query(Lesson)
        .filter(Lesson.status == "published", Lesson.deleted_at.is_(None))
        .order_by(Lesson.save_count.desc())
        .limit(req.lesson_count)
        .all()
    )
    if not lessons:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No lessons available for focus session.")

    fs = FocusSession(
        user_id=current_user.id,
        duration_target_minutes=req.duration_target_minutes,
        no_swipe_mode=req.no_swipe_mode,
        status="active",
    )
    db.add(fs)
    db.flush()

    for idx, lesson in enumerate(lessons):
        db.add(FocusSessionItem(session_id=fs.id, lesson_id=lesson.id, position=idx, completion_status="pending"))

    db.commit()
    ctx = get_user_context_sets(db, current_user.id)
    loaded = _load_session(db, fs.id)
    return _serialize_focus_session(loaded, db, current_user.id, ctx)


@router.post("/sessions/{session_id}/items/{item_id}/complete", response_model=FocusSessionOut)
def complete_focus_item(
    session_id: str,
    item_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    fs = db.query(FocusSession).filter(FocusSession.id == session_id, FocusSession.user_id == current_user.id).first()
    if not fs:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Focus session not found.")
    if fs.status != "active":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Focus session is not active.")

    item = (
        db.query(FocusSessionItem)
        .filter(FocusSessionItem.id == item_id, FocusSessionItem.session_id == fs.id)
        .first()
    )
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Focus item not found.")

    item.completion_status = "completed"
    record_learning_history(db, current_user.id, item.lesson_id, progress_percent=100, completed=True)

    remaining = (
        db.query(FocusSessionItem)
        .filter(FocusSessionItem.session_id == fs.id, FocusSessionItem.completion_status == "pending")
        .count()
    )
    if remaining == 0:
        fs.status = "completed"
        fs.completed_at = datetime.now(timezone.utc)
    db.commit()

    ctx = get_user_context_sets(db, current_user.id)
    return _serialize_focus_session(_load_session(db, fs.id), db, current_user.id, ctx)


@router.post("/sessions/{session_id}/exit", response_model=FocusSessionOut)
def exit_focus_session(
    session_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    fs = db.query(FocusSession).filter(FocusSession.id == session_id, FocusSession.user_id == current_user.id).first()
    if not fs:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Focus session not found.")
    if fs.status == "active":
        fs.status = "exited"
        db.commit()
    ctx = get_user_context_sets(db, current_user.id)
    return _serialize_focus_session(_load_session(db, fs.id), db, current_user.id, ctx)
