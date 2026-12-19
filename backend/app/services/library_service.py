from datetime import datetime, timezone
from typing import List, Optional, Set
from fastapi import HTTPException, status
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

from app.models import (
    Collection,
    CollectionItem,
    Concept,
    ConceptRelation,
    LearningHistory,
    Lesson,
    LessonConcept,
    Quiz,
    QuizAttempt,
    SavedItem,
    Topic,
    UserNote,
)
from app.schemas import (
    CollectionCreateRequest,
    CollectionOut,
    CollectionUpdateRequest,
    ConceptSummary,
    LearningHistoryOut,
    LibraryOverviewResponse,
    NoteCreateRequest,
    NoteOut,
    SaveItemRequest,
    SaveItemResponse,
    SavedItemOut,
)
from app.services.feed_service import (
    get_user_context_sets,
    serialize_collection,
    serialize_concept_summary,
    serialize_lesson_card,
)


def _serialize_saved_item(si: SavedItem, db: Session, user_id: str, ctx: dict) -> SavedItemOut:
    col_ids = [
        ci.collection_id
        for ci in db.query(CollectionItem.collection_id)
        .join(Collection, CollectionItem.collection_id == Collection.id)
        .filter(CollectionItem.saved_item_id == si.id, Collection.deleted_at.is_(None))
        .all()
    ]
    return SavedItemOut(
        id=si.id,
        lesson=serialize_lesson_card(si.lesson, db, user_id, ctx) if si.lesson else None,
        concept=serialize_concept_summary(si.concept, ctx["saved_concepts"]) if si.concept else None,
        takeaway=si.takeaway,
        saved_at=si.saved_at,
        collection_ids=col_ids,
    )


def save_lesson_or_concept(db: Session, user_id: str, req: SaveItemRequest) -> SaveItemResponse:
    if not req.lesson_id and not req.concept_id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Provide lesson_id or concept_id to save.")
    if req.lesson_id and req.concept_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Save either a lesson or a standalone concept per item.",
        )

    lesson: Optional[Lesson] = None
    concept: Optional[Concept] = None
    if req.lesson_id:
        lesson = db.query(Lesson).filter(Lesson.id == req.lesson_id, Lesson.deleted_at.is_(None)).first()
        if not lesson:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Lesson not found.")
        existing = (
            db.query(SavedItem)
            .filter(SavedItem.user_id == user_id, SavedItem.lesson_id == lesson.id)
            .first()
        )
    else:
        concept = db.query(Concept).filter(Concept.id == req.concept_id).first()
        if not concept:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Concept not found.")
        existing = (
            db.query(SavedItem)
            .filter(SavedItem.user_id == user_id, SavedItem.concept_id == concept.id)
            .first()
        )

    if existing:
        if req.takeaway.strip():
            existing.takeaway = req.takeaway.strip()
        saved_item = existing
    else:
        saved_item = SavedItem(
            user_id=user_id,
            lesson_id=lesson.id if lesson else None,
            concept_id=concept.id if concept else None,
            takeaway=req.takeaway.strip(),
        )
        db.add(saved_item)
        if lesson:
            lesson.save_count = (lesson.save_count or 0) + 1
        db.flush()

    if req.note_body.strip():
        db.add(
            UserNote(
                user_id=user_id,
                lesson_id=lesson.id if lesson else None,
                concept_id=concept.id if concept else None,
                body=req.note_body.strip(),
            )
        )

    if req.collection_id:
        col = (
            db.query(Collection)
            .filter(Collection.id == req.collection_id, Collection.user_id == user_id, Collection.deleted_at.is_(None))
            .first()
        )
        if not col:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Target collection not found.")
        already_in_col = (
            db.query(CollectionItem)
            .filter(CollectionItem.collection_id == col.id, CollectionItem.saved_item_id == saved_item.id)
            .first()
        )
        if not already_in_col:
            max_pos = db.query(CollectionItem).filter(CollectionItem.collection_id == col.id).count()
            db.add(CollectionItem(collection_id=col.id, saved_item_id=saved_item.id, position=max_pos))

    db.commit()
    db.refresh(saved_item)

    ctx = get_user_context_sets(db, user_id)
    suggested: List[ConceptSummary] = []
    # Suggest related concepts already present in the user's library
    target_concept_ids: Set[str] = set()
    if concept:
        target_concept_ids.add(concept.id)
    elif lesson:
        target_concept_ids.update(
            lc.concept_id for lc in db.query(LessonConcept).filter(LessonConcept.lesson_id == lesson.id).all()
        )

    if target_concept_ids and ctx["saved_concepts"]:
        relations = (
            db.query(ConceptRelation)
            .filter(
                or_(
                    ConceptRelation.source_concept_id.in_(target_concept_ids),
                    ConceptRelation.target_concept_id.in_(target_concept_ids),
                )
            )
            .all()
        )
        candidate_ids: Set[str] = set()
        for r in relations:
            if r.source_concept_id in target_concept_ids:
                candidate_ids.add(r.target_concept_id)
            if r.target_concept_id in target_concept_ids:
                candidate_ids.add(r.source_concept_id)
        matched = (candidate_ids & ctx["saved_concepts"]) - target_concept_ids
        if matched:
            rel_concepts = (
                db.query(Concept)
                .options(joinedload(Concept.topic).joinedload(Topic.category))
                .filter(Concept.id.in_(matched))
                .all()
            )
            suggested = [serialize_concept_summary(c, ctx["saved_concepts"]) for c in rel_concepts]

    return SaveItemResponse(
        saved_item=_serialize_saved_item(saved_item, db, user_id, ctx),
        suggested_related_concepts=suggested,
    )


def create_collection(db: Session, user_id: str, req: CollectionCreateRequest) -> CollectionOut:
    col = Collection(
        user_id=user_id,
        name=req.name.strip(),
        description=req.description.strip(),
        visibility=req.visibility,
    )
    db.add(col)
    db.commit()
    db.refresh(col)
    return serialize_collection(col, db, user_id)


def update_collection(db: Session, user_id: str, collection_id: str, req: CollectionUpdateRequest) -> CollectionOut:
    col = (
        db.query(Collection)
        .filter(Collection.id == collection_id, Collection.deleted_at.is_(None))
        .first()
    )
    if not col:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Collection not found.")
    if col.user_id != user_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Cannot edit another user's collection.")

    if req.name is not None:
        col.name = req.name.strip()
    if req.description is not None:
        col.description = req.description.strip()
    if req.visibility is not None:
        col.visibility = req.visibility
    db.commit()
    db.refresh(col)
    return serialize_collection(col, db, user_id)


def delete_collection(db: Session, user_id: str, collection_id: str) -> None:
    col = (
        db.query(Collection)
        .filter(Collection.id == collection_id, Collection.deleted_at.is_(None))
        .first()
    )
    if not col:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Collection not found.")
    if col.user_id != user_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Cannot delete another user's collection.")
    col.deleted_at = datetime.now(timezone.utc)
    db.commit()


def get_collection_detail(db: Session, collection_id: str, viewer_user_id: Optional[str]) -> CollectionOut:
    col = (
        db.query(Collection)
        .options(joinedload(Collection.user), joinedload(Collection.items).joinedload(CollectionItem.saved_item))
        .filter(Collection.id == collection_id, Collection.deleted_at.is_(None))
        .first()
    )
    if not col:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Collection not found.")
    if col.visibility != "public" and col.user_id != viewer_user_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="This collection is private.")
    return serialize_collection(col, db, viewer_user_id)


def add_item_to_collection(db: Session, user_id: str, collection_id: str, saved_item_id: str) -> CollectionOut:
    col = (
        db.query(Collection)
        .filter(Collection.id == collection_id, Collection.deleted_at.is_(None))
        .first()
    )
    if not col:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Collection not found.")
    if col.user_id != user_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Cannot modify another user's collection.")

    si = db.query(SavedItem).filter(SavedItem.id == saved_item_id, SavedItem.user_id == user_id).first()
    if not si:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Saved item not found.")

    existing = (
        db.query(CollectionItem)
        .filter(CollectionItem.collection_id == col.id, CollectionItem.saved_item_id == si.id)
        .first()
    )
    if not existing:
        pos = db.query(CollectionItem).filter(CollectionItem.collection_id == col.id).count()
        db.add(CollectionItem(collection_id=col.id, saved_item_id=si.id, position=pos))
        db.commit()
    db.refresh(col)
    return serialize_collection(col, db, user_id)


def remove_item_from_collection(db: Session, user_id: str, collection_id: str, saved_item_id: str) -> CollectionOut:
    col = (
        db.query(Collection)
        .filter(Collection.id == collection_id, Collection.deleted_at.is_(None))
        .first()
    )
    if not col:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Collection not found.")
    if col.user_id != user_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Cannot modify another user's collection.")

    ci = (
        db.query(CollectionItem)
        .filter(CollectionItem.collection_id == col.id, CollectionItem.saved_item_id == saved_item_id)
        .first()
    )
    if ci:
        db.delete(ci)
        db.commit()
    db.refresh(col)
    return serialize_collection(col, db, user_id)


def move_item_between_collections(
    db: Session,
    user_id: str,
    source_collection_id: str,
    saved_item_id: str,
    target_collection_id: str,
) -> CollectionOut:
    src = (
        db.query(Collection)
        .filter(Collection.id == source_collection_id, Collection.user_id == user_id, Collection.deleted_at.is_(None))
        .first()
    )
    dst = (
        db.query(Collection)
        .filter(Collection.id == target_collection_id, Collection.user_id == user_id, Collection.deleted_at.is_(None))
        .first()
    )
    if not src or not dst:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Collection not found.")

    ci = (
        db.query(CollectionItem)
        .filter(CollectionItem.collection_id == src.id, CollectionItem.saved_item_id == saved_item_id)
        .first()
    )
    if not ci:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Item not found in source collection.")

    db.delete(ci)
    exists_in_dst = (
        db.query(CollectionItem)
        .filter(CollectionItem.collection_id == dst.id, CollectionItem.saved_item_id == saved_item_id)
        .first()
    )
    if not exists_in_dst:
        pos = db.query(CollectionItem).filter(CollectionItem.collection_id == dst.id).count()
        db.add(CollectionItem(collection_id=dst.id, saved_item_id=saved_item_id, position=pos))
    db.commit()
    db.refresh(dst)
    return serialize_collection(dst, db, user_id)


def create_note(db: Session, user_id: str, req: NoteCreateRequest) -> NoteOut:
    if not req.lesson_id and not req.concept_id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Provide lesson_id or concept_id.")
    note = UserNote(
        user_id=user_id,
        lesson_id=req.lesson_id,
        concept_id=req.concept_id,
        body=req.body.strip(),
    )
    db.add(note)
    db.commit()
    db.refresh(note)
    return NoteOut(
        id=note.id,
        lesson_id=note.lesson_id,
        concept_id=note.concept_id,
        body=note.body,
        created_at=note.created_at,
        updated_at=note.updated_at,
    )


def record_learning_history(
    db: Session,
    user_id: str,
    lesson_id: str,
    progress_percent: int,
    completed: bool,
) -> LearningHistory:
    now = datetime.now(timezone.utc)
    hist = (
        db.query(LearningHistory)
        .filter(LearningHistory.user_id == user_id, LearningHistory.lesson_id == lesson_id)
        .first()
    )
    if hist:
        hist.progress_percent = max(hist.progress_percent, progress_percent)
        hist.completed = hist.completed or completed or progress_percent >= 90
        hist.last_viewed_at = now
    else:
        hist = LearningHistory(
            user_id=user_id,
            lesson_id=lesson_id,
            progress_percent=progress_percent,
            completed=completed or progress_percent >= 90,
            last_viewed_at=now,
        )
        db.add(hist)
    db.commit()
    db.refresh(hist)
    return hist


def delete_learning_history_item(db: Session, user_id: str, history_id: str) -> None:
    hist = db.query(LearningHistory).filter(LearningHistory.id == history_id).first()
    if not hist:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="History item not found.")
    if hist.user_id != user_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Cannot delete another user's history.")
    db.delete(hist)
    db.commit()


def get_library_overview(db: Session, user_id: str) -> LibraryOverviewResponse:
    ctx = get_user_context_sets(db, user_id)

    collections = (
        db.query(Collection)
        .options(joinedload(Collection.user), joinedload(Collection.items).joinedload(CollectionItem.saved_item))
        .filter(Collection.user_id == user_id, Collection.deleted_at.is_(None))
        .order_by(Collection.updated_at.desc())
        .all()
    )

    saved_items = (
        db.query(SavedItem)
        .options(
            joinedload(SavedItem.lesson).joinedload(Lesson.creator),
            joinedload(SavedItem.lesson).joinedload(Lesson.topic).joinedload(Topic.category),
            joinedload(SavedItem.concept).joinedload(Concept.topic).joinedload(Topic.category),
        )
        .filter(SavedItem.user_id == user_id)
        .order_by(SavedItem.saved_at.desc())
        .all()
    )

    notes = (
        db.query(UserNote)
        .filter(UserNote.user_id == user_id, UserNote.deleted_at.is_(None))
        .order_by(UserNote.updated_at.desc())
        .all()
    )

    history_rows = (
        db.query(LearningHistory)
        .options(
            joinedload(LearningHistory.lesson).joinedload(Lesson.creator),
            joinedload(LearningHistory.lesson).joinedload(Lesson.topic).joinedload(Topic.category),
        )
        .filter(LearningHistory.user_id == user_id)
        .order_by(LearningHistory.last_viewed_at.desc())
        .limit(40)
        .all()
    )

    attempts = (
        db.query(QuizAttempt, Quiz)
        .join(Quiz, QuizAttempt.quiz_id == Quiz.id)
        .filter(QuizAttempt.user_id == user_id)
        .order_by(QuizAttempt.completed_at.desc())
        .limit(20)
        .all()
    )

    return LibraryOverviewResponse(
        collections=[serialize_collection(c, db, user_id, ctx) for c in collections],
        saved_items=[_serialize_saved_item(s, db, user_id, ctx) for s in saved_items],
        notes=[
            NoteOut(
                id=n.id,
                lesson_id=n.lesson_id,
                concept_id=n.concept_id,
                body=n.body,
                created_at=n.created_at,
                updated_at=n.updated_at,
            )
            for n in notes
        ],
        history=[
            LearningHistoryOut(
                id=h.id,
                lesson=serialize_lesson_card(h.lesson, db, user_id, ctx),
                progress_percent=h.progress_percent,
                completed=h.completed,
                last_viewed_at=h.last_viewed_at,
            )
            for h in history_rows
            if h.lesson is not None and h.lesson.deleted_at is None
        ],
        recent_quiz_attempts=[
            {
                "id": qa.id,
                "quiz_id": qa.quiz_id,
                "quiz_title": quiz.title,
                "lesson_id": quiz.lesson_id,
                "score": qa.score,
                "correct_count": qa.correct_count,
                "total_count": qa.total_count,
                "completed_at": qa.completed_at.isoformat(),
            }
            for qa, quiz in attempts
        ],
    )
