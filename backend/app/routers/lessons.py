from datetime import datetime, timezone
from pathlib import Path
import re
from typing import List, Optional
import uuid

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.models import (
    Concept,
    ContentReport,
    Lesson,
    LessonAsset,
    LessonComment,
    LessonConcept,
    LessonDismissal,
    Quiz,
    Reaction,
    Topic,
    User,
)
from app.schemas import (
    ConceptDetailOut,
    DismissLessonRequest,
    LessonCard,
    LessonCommentCreateRequest,
    LessonCommentOut,
    LessonCreateRequest,
    LessonProgressRequest,
    ReactionResponse,
    ReportContentRequest,
    ShareResponse,
    ViewResponse,
)
from app.security import enforce_upload_rate_limit, get_current_user, get_optional_user
from app.services.feed_service import (
    get_concept_detail,
    get_user_context_sets,
    serialize_lesson_card,
    serialize_user_summary,
)
from app.services.library_service import record_learning_history
from app.services.storage_service import store_uploaded_media

router = APIRouter(prefix="/api", tags=["lessons"])


@router.post("/media/upload", dependencies=[Depends(enforce_upload_rate_limit)])
async def upload_media(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
):
    url = await store_uploaded_media(file, current_user.id)
    return {"url": url}


@router.post("/lessons", response_model=LessonCard, status_code=status.HTTP_201_CREATED)
def create_lesson_post(
    req: LessonCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    topic = db.query(Topic).filter(Topic.id == req.topic_id).first()
    if not topic:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Topic not found.")

    # Mark user as creator once they publish content
    if not current_user.is_creator:
        current_user.is_creator = True

    lesson = Lesson(
        creator_id=current_user.id,
        topic_id=topic.id,
        title=req.title.strip(),
        description=req.description.strip(),
        learning_objective=req.learning_objective.strip() or req.description.strip(),
        body_markdown=req.body_markdown.strip(),
        format=req.format,
        duration_seconds=req.duration_seconds,
        difficulty=req.difficulty,
        status="published",
        moderation_status="approved",
        view_count=1,
    )
    db.add(lesson)
    db.flush()

    asset_meta = {
        "scenes": [
            {"time": "0:00", "caption": req.title.strip()},
            {"time": "0:20", "caption": req.description.strip()},
            {"time": "0:40", "caption": req.learning_objective.strip() or "Key takeaway"},
        ]
    }
    db.add(
        LessonAsset(
            lesson_id=lesson.id,
            asset_type="video_poster",
            storage_uri=req.video_url.strip(),
            asset_metadata=asset_meta,
        )
    )

    if req.concept_title.strip():
        clean_title = req.concept_title.strip()
        slug_base = re.sub(r"[^a-z0-9]+", "-", clean_title.lower()).strip("-") or "concept"
        slug = f"{slug_base}-{uuid.uuid4().hex[:6]}"
        concept = Concept(
            topic_id=topic.id,
            slug=slug,
            title=clean_title,
            explanation=req.description.strip(),
            key_takeaway=req.learning_objective.strip() or req.description.strip(),
            difficulty=req.difficulty,
        )
        db.add(concept)
        db.flush()
        db.add(LessonConcept(lesson_id=lesson.id, concept_id=concept.id, coverage_type="primary"))

    db.commit()

    loaded = (
        db.query(Lesson)
        .options(
            joinedload(Lesson.creator),
            joinedload(Lesson.topic).joinedload(Topic.category),
            joinedload(Lesson.concept_links).joinedload(LessonConcept.concept).joinedload(Concept.topic).joinedload(Topic.category),
            joinedload(Lesson.assets),
            joinedload(Lesson.sources),
            joinedload(Lesson.quizzes).joinedload(Quiz.questions),
        )
        .filter(Lesson.id == lesson.id)
        .first()
    )
    return serialize_lesson_card(loaded, db, current_user.id)


@router.get("/lessons/{lesson_id}", response_model=LessonCard)
def get_lesson_detail(
    lesson_id: str,
    current_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    lesson = (
        db.query(Lesson)
        .options(
            joinedload(Lesson.creator),
            joinedload(Lesson.topic).joinedload(Topic.category),
            joinedload(Lesson.concept_links).joinedload(LessonConcept.concept).joinedload(Concept.topic).joinedload(Topic.category),
            joinedload(Lesson.assets),
            joinedload(Lesson.sources),
            joinedload(Lesson.quizzes).joinedload(Quiz.questions),
        )
        .filter(Lesson.id == lesson_id, Lesson.deleted_at.is_(None), Lesson.status == "published")
        .first()
    )
    if not lesson:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Lesson not found or unavailable.")

    uid = current_user.id if current_user else None
    if uid:
        record_learning_history(db, uid, lesson.id, progress_percent=15, completed=False)
    return serialize_lesson_card(lesson, db, uid)


@router.delete("/lessons/{lesson_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_lesson_post(
    lesson_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    lesson = db.query(Lesson).filter(Lesson.id == lesson_id, Lesson.deleted_at.is_(None)).first()
    if not lesson:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Lesson not found.")
    if lesson.creator_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Cannot delete another user's reel.")
    lesson.deleted_at = datetime.now(timezone.utc)
    db.commit()


@router.post("/lessons/{lesson_id}/progress")
def update_lesson_progress(
    lesson_id: str,
    req: LessonProgressRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    lesson = db.query(Lesson).filter(Lesson.id == lesson_id, Lesson.deleted_at.is_(None)).first()
    if not lesson:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Lesson not found.")
    hist = record_learning_history(db, current_user.id, lesson.id, req.progress_percent, req.completed)
    return {"lesson_id": lesson.id, "progress_percent": hist.progress_percent, "completed": hist.completed}


@router.post("/lessons/{lesson_id}/react", response_model=ReactionResponse)
def toggle_lesson_like(
    lesson_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    lesson = db.query(Lesson).filter(Lesson.id == lesson_id, Lesson.deleted_at.is_(None)).first()
    if not lesson:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Lesson not found.")

    existing = (
        db.query(Reaction)
        .filter(Reaction.user_id == current_user.id, Reaction.lesson_id == lesson.id, Reaction.reaction_type == "like")
        .first()
    )
    if existing:
        db.delete(existing)
        lesson.like_count = max(0, (lesson.like_count or 0) - 1)
        liked = False
    else:
        db.add(Reaction(user_id=current_user.id, lesson_id=lesson.id, reaction_type="like"))
        lesson.like_count = (lesson.like_count or 0) + 1
        liked = True

    db.commit()
    return ReactionResponse(lesson_id=lesson.id, liked=liked, like_count=lesson.like_count)


@router.post("/lessons/{lesson_id}/share", response_model=ShareResponse)
def share_lesson(
    lesson_id: str,
    current_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    lesson = db.query(Lesson).filter(Lesson.id == lesson_id, Lesson.deleted_at.is_(None)).first()
    if not lesson:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Lesson not found.")
    lesson.share_count = (lesson.share_count or 0) + 1
    db.commit()
    return ShareResponse(lesson_id=lesson.id, share_count=lesson.share_count, share_url=f"/lesson/{lesson.id}")


@router.post("/lessons/{lesson_id}/view", response_model=ViewResponse)
def record_lesson_view(
    lesson_id: str,
    db: Session = Depends(get_db),
):
    lesson = db.query(Lesson).filter(Lesson.id == lesson_id, Lesson.deleted_at.is_(None)).first()
    if not lesson:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Lesson not found.")
    lesson.view_count = (lesson.view_count or 0) + 1
    db.commit()
    return ViewResponse(lesson_id=lesson.id, view_count=lesson.view_count)


@router.get("/lessons/{lesson_id}/comments", response_model=List[LessonCommentOut])
def list_lesson_comments(
    lesson_id: str,
    current_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    lesson = db.query(Lesson).filter(Lesson.id == lesson_id, Lesson.deleted_at.is_(None)).first()
    if not lesson:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Lesson not found.")

    uid = current_user.id if current_user else None
    ctx = get_user_context_sets(db, uid)
    rows = (
        db.query(LessonComment)
        .options(joinedload(LessonComment.user))
        .filter(LessonComment.lesson_id == lesson_id, LessonComment.deleted_at.is_(None))
        .order_by(LessonComment.created_at.desc())
        .limit(50)
        .all()
    )
    return [
        LessonCommentOut(
            id=c.id,
            lesson_id=c.lesson_id,
            user=serialize_user_summary(c.user, db, uid, ctx["following"]),
            body=c.body,
            created_at=c.created_at,
        )
        for c in rows
        if c.user is not None
    ]


@router.post("/lessons/{lesson_id}/comments", response_model=LessonCommentOut, status_code=status.HTTP_201_CREATED)
def add_lesson_comment(
    lesson_id: str,
    req: LessonCommentCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    lesson = db.query(Lesson).filter(Lesson.id == lesson_id, Lesson.deleted_at.is_(None)).first()
    if not lesson:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Lesson not found.")

    comment = LessonComment(
        lesson_id=lesson.id,
        user_id=current_user.id,
        body=req.body.strip(),
    )
    db.add(comment)
    lesson.comment_count = (lesson.comment_count or 0) + 1
    db.commit()
    db.refresh(comment)
    return LessonCommentOut(
        id=comment.id,
        lesson_id=comment.lesson_id,
        user=serialize_user_summary(current_user, db, current_user.id),
        body=comment.body,
        created_at=comment.created_at,
    )


@router.delete("/lessons/{lesson_id}/comments/{comment_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_lesson_comment(
    lesson_id: str,
    comment_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    comment = (
        db.query(LessonComment)
        .filter(
            LessonComment.id == comment_id,
            LessonComment.lesson_id == lesson_id,
            LessonComment.deleted_at.is_(None),
        )
        .first()
    )
    if not comment:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Comment not found.")
    if comment.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Cannot delete another user's comment.")

    comment.deleted_at = datetime.now(timezone.utc)
    lesson = db.query(Lesson).filter(Lesson.id == lesson_id).first()
    if lesson:
        lesson.comment_count = max(0, (lesson.comment_count or 0) - 1)
    db.commit()


@router.post("/lessons/{lesson_id}/dismiss")
def dismiss_lesson(
    lesson_id: str,
    req: DismissLessonRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    lesson = db.query(Lesson).filter(Lesson.id == lesson_id, Lesson.deleted_at.is_(None)).first()
    if not lesson:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Lesson not found.")
    existing = (
        db.query(LessonDismissal)
        .filter(LessonDismissal.user_id == current_user.id, LessonDismissal.lesson_id == lesson.id)
        .first()
    )
    if not existing:
        db.add(LessonDismissal(user_id=current_user.id, lesson_id=lesson.id, reason=req.reason))
        db.commit()
    return {"lesson_id": lesson.id, "dismissed": True}


@router.post("/lessons/{lesson_id}/report", status_code=status.HTTP_201_CREATED)
def report_lesson(
    lesson_id: str,
    req: ReportContentRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    lesson = db.query(Lesson).filter(Lesson.id == lesson_id, Lesson.deleted_at.is_(None)).first()
    if not lesson:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Lesson not found.")
    report = ContentReport(
        reporter_id=current_user.id,
        lesson_id=lesson.id,
        reported_user_id=lesson.creator_id,
        reason=req.reason.strip(),
        details=req.details.strip(),
    )
    db.add(report)
    db.commit()
    return {"report_id": report.id, "status": report.status}


@router.get("/concepts/{concept_id_or_slug}", response_model=ConceptDetailOut)
def get_concept(
    concept_id_or_slug: str,
    current_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    uid = current_user.id if current_user else None
    detail = get_concept_detail(db, concept_id_or_slug=concept_id_or_slug, current_user_id=uid)
    if not detail:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Concept not found.")
    return detail
