from typing import Dict, List, Optional, Set, Tuple
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

from app.models import (
    Category,
    Collection,
    Concept,
    ConceptRelation,
    LearningHistory,
    Lesson,
    LessonConcept,
    LessonDismissal,
    Quiz,
    Reaction,
    SavedItem,
    Topic,
    User,
    UserFollow,
    UserInterest,
)
from app.schemas import (
    CategoryOut,
    CollectionItemOut,
    CollectionOut,
    ConceptRelationOut,
    ConceptSummary,
    FeedEntry,
    FeedResponse,
    LessonAssetOut,
    LessonCard,
    LessonSourceOut,
    QuestionOut,
    QuizOut,
    SavedItemOut,
    TopicOut,
    UserSummary,
)


def serialize_user_summary(
    user: User,
    db: Session,
    current_user_id: Optional[str] = None,
    following_ids: Optional[Set[str]] = None,
) -> UserSummary:
    follower_count = db.query(UserFollow).filter(UserFollow.followed_user_id == user.id).count()
    if following_ids is not None:
        is_following = user.id in following_ids
    elif current_user_id:
        is_following = (
            db.query(UserFollow)
            .filter(UserFollow.follower_id == current_user_id, UserFollow.followed_user_id == user.id)
            .first()
            is not None
        )
    else:
        is_following = False

    return UserSummary(
        id=user.id,
        username=user.username,
        display_name=user.display_name,
        bio=user.bio,
        avatar_url=user.avatar_url,
        is_creator=user.is_creator,
        expertise_areas=list(user.expertise_areas or []),
        follower_count=follower_count,
        is_following=is_following,
    )


def serialize_concept_summary(
    concept: Concept,
    saved_concept_ids: Optional[Set[str]] = None,
) -> ConceptSummary:
    topic = concept.topic
    category = topic.category if topic else None
    return ConceptSummary(
        id=concept.id,
        slug=concept.slug,
        title=concept.title,
        explanation=concept.explanation,
        key_takeaway=concept.key_takeaway,
        difficulty=concept.difficulty,
        topic_name=topic.name if topic else "",
        category_name=category.name if category else "",
        is_saved=concept.id in (saved_concept_ids or set()),
    )


def serialize_quiz(quiz: Quiz) -> QuizOut:
    return QuizOut(
        id=quiz.id,
        lesson_id=quiz.lesson_id,
        concept_id=quiz.concept_id,
        title=quiz.title,
        quiz_type=quiz.quiz_type,
        questions=[
            QuestionOut(
                id=q.id,
                position=q.position,
                question_type=q.question_type,
                prompt=q.prompt,
                options=list(q.options or []),
            )
            for q in sorted(quiz.questions, key=lambda x: x.position)
        ],
    )


def get_user_context_sets(db: Session, user_id: Optional[str]) -> Dict[str, Set[str]]:
    if not user_id:
        return {
            "liked_lessons": set(),
            "saved_lessons": set(),
            "saved_concepts": set(),
            "following": set(),
            "dismissed_lessons": set(),
            "interest_categories": set(),
        }

    liked = {
        r.lesson_id
        for r in db.query(Reaction.lesson_id)
        .filter(Reaction.user_id == user_id, Reaction.reaction_type == "like")
        .all()
    }
    saved_items = db.query(SavedItem).filter(SavedItem.user_id == user_id).all()
    saved_lessons = {s.lesson_id for s in saved_items if s.lesson_id}
    saved_concepts = {s.concept_id for s in saved_items if s.concept_id}
    following = {
        f.followed_user_id
        for f in db.query(UserFollow.followed_user_id).filter(UserFollow.follower_id == user_id).all()
    }
    dismissed = {
        d.lesson_id
        for d in db.query(LessonDismissal.lesson_id).filter(LessonDismissal.user_id == user_id).all()
    }
    interests = {
        ui.category_id
        for ui in db.query(UserInterest.category_id).filter(UserInterest.user_id == user_id).all()
    }
    return {
        "liked_lessons": liked,
        "saved_lessons": saved_lessons,
        "saved_concepts": saved_concepts,
        "following": following,
        "dismissed_lessons": dismissed,
        "interest_categories": interests,
    }


def serialize_lesson_card(
    lesson: Lesson,
    db: Session,
    current_user_id: Optional[str] = None,
    ctx: Optional[Dict[str, Set[str]]] = None,
    history_map: Optional[Dict[str, LearningHistory]] = None,
) -> LessonCard:
    if ctx is None:
        ctx = get_user_context_sets(db, current_user_id)

    if history_map is None and current_user_id:
        hist = (
            db.query(LearningHistory)
            .filter(LearningHistory.user_id == current_user_id, LearningHistory.lesson_id == lesson.id)
            .first()
        )
        history_map = {lesson.id: hist} if hist else {}

    hist_entry = (history_map or {}).get(lesson.id)
    topic = lesson.topic
    category = topic.category if topic else None

    concepts = [
        serialize_concept_summary(link.concept, ctx["saved_concepts"])
        for link in lesson.concept_links
        if link.concept is not None
    ]

    return LessonCard(
        id=lesson.id,
        title=lesson.title,
        description=lesson.description,
        learning_objective=lesson.learning_objective,
        body_markdown=lesson.body_markdown,
        format=lesson.format,
        duration_seconds=lesson.duration_seconds,
        difficulty=lesson.difficulty,
        status=lesson.status,
        moderation_status=lesson.moderation_status,
        topic_id=lesson.topic_id,
        topic_name=topic.name if topic else "",
        category_id=category.id if category else "",
        category_name=category.name if category else "",
        creator=serialize_user_summary(lesson.creator, db, current_user_id, ctx["following"]),
        concepts=concepts,
        assets=[
            LessonAssetOut(
                id=a.id,
                asset_type=a.asset_type,
                storage_uri=a.storage_uri,
                asset_metadata=dict(a.asset_metadata or {}),
            )
            for a in lesson.assets
        ],
        sources=[
            LessonSourceOut(
                id=s.id,
                source_title=s.source_title,
                source_uri=s.source_uri,
                attribution=s.attribution,
                license=s.license,
            )
            for s in lesson.sources
        ],
        quizzes=[serialize_quiz(q) for q in lesson.quizzes],
        like_count=lesson.like_count,
        save_count=lesson.save_count,
        share_count=lesson.share_count,
        view_count=lesson.view_count,
        comment_count=lesson.comment_count,
        is_liked=lesson.id in ctx["liked_lessons"],
        is_saved=lesson.id in ctx["saved_lessons"],
        progress_percent=hist_entry.progress_percent if hist_entry else 0,
        completed=hist_entry.completed if hist_entry else False,
        created_at=lesson.created_at,
    )


def list_categories(db: Session) -> List[CategoryOut]:
    cats = (
        db.query(Category)
        .filter(Category.is_active.is_(True))
        .order_by(Category.display_order.asc(), Category.name.asc())
        .all()
    )
    return [
        CategoryOut(
            id=c.id,
            slug=c.slug,
            name=c.name,
            description=c.description,
            icon_name=c.icon_name,
            display_order=c.display_order,
        )
        for c in cats
    ]


def list_topics(db: Session) -> List[TopicOut]:
    topics = (
        db.query(Topic)
        .options(joinedload(Topic.category))
        .order_by(Topic.name.asc())
        .all()
    )
    return [
        TopicOut(
            id=t.id,
            category_id=t.category_id,
            category_name=t.category.name if t.category else "",
            slug=t.slug,
            name=t.name,
            description=t.description,
        )
        for t in topics
    ]


def get_feed(
    db: Session,
    *,
    current_user_id: Optional[str],
    mode: str = "for_you",
    category_slug: Optional[str] = None,
    cursor: int = 0,
    limit: int = 5,
) -> FeedResponse:
    ctx = get_user_context_sets(db, current_user_id)

    query = (
        db.query(Lesson)
        .join(Topic, Lesson.topic_id == Topic.id)
        .join(Category, Topic.category_id == Category.id)
        .options(
            joinedload(Lesson.creator),
            joinedload(Lesson.topic).joinedload(Topic.category),
            joinedload(Lesson.concept_links).joinedload(LessonConcept.concept).joinedload(Concept.topic).joinedload(Topic.category),
            joinedload(Lesson.assets),
            joinedload(Lesson.sources),
            joinedload(Lesson.quizzes).joinedload(Quiz.questions),
        )
        .filter(
            Lesson.status == "published",
            Lesson.moderation_status == "approved",
            Lesson.deleted_at.is_(None),
        )
    )

    if ctx["dismissed_lessons"]:
        query = query.filter(~Lesson.id.in_(ctx["dismissed_lessons"]))

    if category_slug and category_slug != "all":
        query = query.filter(Category.slug == category_slug)

    if mode == "following":
        if not ctx["following"]:
            return FeedResponse(items=[], next_cursor=None, has_more=False, total_lessons=0)
        query = query.filter(Lesson.creator_id.in_(ctx["following"]))

    lessons = query.all()

    history_map: Dict[str, LearningHistory] = {}
    if current_user_id:
        for h in db.query(LearningHistory).filter(LearningHistory.user_id == current_user_id).all():
            history_map[h.lesson_id] = h

    def score_lesson(l: Lesson) -> Tuple[float, float]:
        if mode == "trending":
            eng = l.like_count + (l.save_count * 2.0) + (l.share_count * 1.5)
            return (eng, l.created_at.timestamp())

        score = 1.0
        cat_id = l.topic.category_id if l.topic else ""
        if cat_id in ctx["interest_categories"]:
            score += 3.0
        if l.creator_id in ctx["following"]:
            score += 3.5
        # Balanced engagement + educational depth signal (not pure watch-time)
        score += min(2.0, (l.save_count * 0.01) + (0.5 if l.quizzes else 0.0))
        # Fatigue / repeat exposure avoidance
        if l.id in history_map:
            score -= 3.5 if history_map[l.id].completed else 1.2
        return (score, l.created_at.timestamp())

    ordered = sorted(lessons, key=score_lesson, reverse=True)

    # Diversity pass on For You: avoid two consecutive lessons from the same topic when possible
    if mode == "for_you" and len(ordered) > 2:
        diversified: List[Lesson] = []
        pool = list(ordered)
        while pool:
            last_topic = diversified[-1].topic_id if diversified else None
            pick_idx = 0
            for idx, candidate in enumerate(pool):
                if candidate.topic_id != last_topic:
                    pick_idx = idx
                    break
            diversified.append(pool.pop(pick_idx))
        ordered = diversified

    total = len(ordered)
    page_lessons = ordered[cursor : cursor + limit]
    next_cursor = cursor + len(page_lessons) if (cursor + len(page_lessons)) < total else None

    entries: List[FeedEntry] = []
    pending_quiz: Optional[Tuple[QuizOut, str]] = None

    for idx, lesson in enumerate(page_lessons):
        card = serialize_lesson_card(lesson, db, current_user_id, ctx, history_map)
        entries.append(FeedEntry(entry_type="lesson", lesson=card))
        if card.quizzes and pending_quiz is None:
            pending_quiz = (card.quizzes[0], card.title)

        # Insert lightweight knowledge check every ~3-4 lessons
        global_pos = cursor + idx + 1
        if pending_quiz and global_pos % 3 == 0:
            entries.append(
                FeedEntry(
                    entry_type="knowledge_check",
                    quiz=pending_quiz[0],
                    source_lesson_title=pending_quiz[1],
                )
            )
            pending_quiz = None

    # If the page had a quiz and >=2 lessons without hitting %3, place check at end of batch if last page
    if pending_quiz and len(page_lessons) >= 3 and next_cursor is None:
        entries.append(
            FeedEntry(
                entry_type="knowledge_check",
                quiz=pending_quiz[0],
                source_lesson_title=pending_quiz[1],
            )
        )

    return FeedResponse(
        items=entries,
        next_cursor=next_cursor,
        has_more=next_cursor is not None,
        total_lessons=total,
    )


def search_catalog(
    db: Session,
    *,
    query_str: str,
    current_user_id: Optional[str],
) -> dict:
    q = query_str.strip()
    if not q:
        return {"query": "", "lessons": [], "concepts": [], "creators": [], "collections": []}

    like_pat = f"%{q}%"
    ctx = get_user_context_sets(db, current_user_id)

    lessons = (
        db.query(Lesson)
        .join(Topic, Lesson.topic_id == Topic.id)
        .join(Category, Topic.category_id == Category.id)
        .options(
            joinedload(Lesson.creator),
            joinedload(Lesson.topic).joinedload(Topic.category),
            joinedload(Lesson.concept_links).joinedload(LessonConcept.concept).joinedload(Concept.topic).joinedload(Topic.category),
            joinedload(Lesson.assets),
            joinedload(Lesson.sources),
            joinedload(Lesson.quizzes).joinedload(Quiz.questions),
        )
        .filter(
            Lesson.status == "published",
            Lesson.deleted_at.is_(None),
            or_(
                Lesson.title.ilike(like_pat),
                Lesson.description.ilike(like_pat),
                Topic.name.ilike(like_pat),
                Category.name.ilike(like_pat),
            ),
        )
        .limit(12)
        .all()
    )

    concepts = (
        db.query(Concept)
        .join(Topic, Concept.topic_id == Topic.id)
        .options(joinedload(Concept.topic).joinedload(Topic.category))
        .filter(
            or_(
                Concept.title.ilike(like_pat),
                Concept.explanation.ilike(like_pat),
                Topic.name.ilike(like_pat),
            )
        )
        .limit(12)
        .all()
    )

    creators = (
        db.query(User)
        .filter(
            User.deleted_at.is_(None),
            User.is_creator.is_(True),
            or_(
                User.display_name.ilike(like_pat),
                User.username.ilike(like_pat),
                User.bio.ilike(like_pat),
            ),
        )
        .limit(10)
        .all()
    )

    public_collections = (
        db.query(Collection)
        .join(User, Collection.user_id == User.id)
        .filter(
            Collection.visibility == "public",
            Collection.deleted_at.is_(None),
            or_(Collection.name.ilike(like_pat), Collection.description.ilike(like_pat)),
        )
        .limit(10)
        .all()
    )

    return {
        "query": q,
        "lessons": [serialize_lesson_card(l, db, current_user_id, ctx) for l in lessons],
        "concepts": [serialize_concept_summary(c, ctx["saved_concepts"]) for c in concepts],
        "creators": [serialize_user_summary(u, db, current_user_id, ctx["following"]) for u in creators],
        "collections": [serialize_collection(c, db, current_user_id, ctx) for c in public_collections],
    }


def serialize_collection(
    collection: Collection,
    db: Session,
    current_user_id: Optional[str],
    ctx: Optional[Dict[str, Set[str]]] = None,
) -> CollectionOut:
    if ctx is None:
        ctx = get_user_context_sets(db, current_user_id)

    owner = collection.user
    items_out: List[CollectionItemOut] = []
    for ci in sorted(collection.items, key=lambda x: x.position):
        si = ci.saved_item
        if not si:
            continue
        lesson_card = serialize_lesson_card(si.lesson, db, current_user_id, ctx) if si.lesson else None
        concept_sum = serialize_concept_summary(si.concept, ctx["saved_concepts"]) if si.concept else None
        items_out.append(
            CollectionItemOut(
                id=ci.id,
                position=ci.position,
                added_at=ci.added_at,
                saved_item=SavedItemOut(
                    id=si.id,
                    lesson=lesson_card,
                    concept=concept_sum,
                    takeaway=si.takeaway,
                    saved_at=si.saved_at,
                    collection_ids=[collection.id],
                ),
            )
        )

    return CollectionOut(
        id=collection.id,
        user_id=collection.user_id,
        owner_username=owner.username if owner else "",
        owner_display_name=owner.display_name if owner else "",
        name=collection.name,
        description=collection.description,
        visibility=collection.visibility,
        item_count=len(items_out),
        items=items_out,
        created_at=collection.created_at,
        updated_at=collection.updated_at,
    )


def get_concept_detail(
    db: Session,
    *,
    concept_id_or_slug: str,
    current_user_id: Optional[str],
) -> Optional[dict]:
    concept = (
        db.query(Concept)
        .options(joinedload(Concept.topic).joinedload(Topic.category))
        .filter(or_(Concept.id == concept_id_or_slug, Concept.slug == concept_id_or_slug))
        .first()
    )
    if not concept:
        return None

    ctx = get_user_context_sets(db, current_user_id)
    relations_rows = (
        db.query(ConceptRelation)
        .filter(
            or_(
                ConceptRelation.source_concept_id == concept.id,
                ConceptRelation.target_concept_id == concept.id,
            )
        )
        .all()
    )

    relations: List[ConceptRelationOut] = []
    related_ids: Set[str] = set()
    for rel in relations_rows:
        other_id = rel.target_concept_id if rel.source_concept_id == concept.id else rel.source_concept_id
        other = db.query(Concept).filter(Concept.id == other_id).first()
        if other:
            related_ids.add(other.id)
            relations.append(
                ConceptRelationOut(
                    id=rel.id,
                    target_concept_id=other.id,
                    target_title=other.title,
                    target_slug=other.slug,
                    relation_type=rel.relation_type,
                    confidence=rel.confidence,
                    source=rel.source,
                )
            )

    lessons = (
        db.query(Lesson)
        .join(LessonConcept, Lesson.id == LessonConcept.lesson_id)
        .options(
            joinedload(Lesson.creator),
            joinedload(Lesson.topic).joinedload(Topic.category),
            joinedload(Lesson.concept_links).joinedload(LessonConcept.concept).joinedload(Concept.topic).joinedload(Topic.category),
            joinedload(Lesson.assets),
            joinedload(Lesson.sources),
            joinedload(Lesson.quizzes).joinedload(Quiz.questions),
        )
        .filter(
            LessonConcept.concept_id == concept.id,
            Lesson.status == "published",
            Lesson.deleted_at.is_(None),
        )
        .all()
    )

    saved_related = []
    if ctx["saved_concepts"] and related_ids:
        matched_ids = ctx["saved_concepts"] & related_ids
        if matched_ids:
            saved_concepts_objs = (
                db.query(Concept)
                .options(joinedload(Concept.topic).joinedload(Topic.category))
                .filter(Concept.id.in_(matched_ids))
                .all()
            )
            saved_related = [serialize_concept_summary(c, ctx["saved_concepts"]) for c in saved_concepts_objs]

    return {
        "concept": serialize_concept_summary(concept, ctx["saved_concepts"]),
        "relations": relations,
        "lessons": [serialize_lesson_card(l, db, current_user_id, ctx) for l in lessons],
        "related_saved_concepts": saved_related,
    }
