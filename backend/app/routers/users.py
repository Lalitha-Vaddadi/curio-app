from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.models import Category, Collection, CollectionItem, Lesson, LessonConcept, Quiz, Topic, User, UserFollow, UserInterest
from app.routers.auth import serialize_user_profile
from app.schemas import (
    CollectionOut,
    CreatorProfileResponse,
    ProfileStatsResponse,
    UpdateInterestsRequest,
    UpdateProfileRequest,
    UserProfile,
    UserSummary,
)
from app.security import get_current_user, get_optional_user
from app.services.feed_service import (
    get_user_context_sets,
    serialize_collection,
    serialize_lesson_card,
    serialize_user_summary,
)
from app.services.profile_service import get_profile_stats

router = APIRouter(prefix="/api", tags=["users"])


@router.patch("/users/me", response_model=UserProfile)
def update_my_profile(
    req: UpdateProfileRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if req.display_name is not None:
        current_user.display_name = req.display_name.strip()
    if req.bio is not None:
        current_user.bio = req.bio.strip()
    if req.avatar_url is not None:
        current_user.avatar_url = req.avatar_url.strip()
    if req.difficulty_preference is not None:
        current_user.difficulty_preference = req.difficulty_preference
    if req.expertise_areas is not None:
        current_user.expertise_areas = [a.strip() for a in req.expertise_areas if a.strip()][:8]
    if req.privacy_settings is not None:
        current_user.privacy_settings = req.privacy_settings.model_dump()
    if req.notification_preferences is not None:
        current_user.notification_preferences = req.notification_preferences.model_dump()

    db.commit()
    db.refresh(current_user)
    return serialize_user_profile(current_user, db)


@router.put("/users/me/interests", response_model=UserProfile)
def update_my_interests(
    req: UpdateInterestsRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    valid_cats = {
        c.id
        for c in db.query(Category.id).filter(Category.id.in_(req.category_ids), Category.is_active.is_(True)).all()
    }
    db.query(UserInterest).filter(UserInterest.user_id == current_user.id).delete()
    for cat_id in valid_cats:
        db.add(UserInterest(user_id=current_user.id, category_id=cat_id, preference_weight=1.0))
    db.commit()
    return serialize_user_profile(current_user, db)


@router.get("/users/me/stats", response_model=ProfileStatsResponse)
def my_stats(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return get_profile_stats(db, current_user.id)


@router.get("/creators", response_model=List[UserSummary])
def list_creators(
    current_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    uid = current_user.id if current_user else None
    ctx = get_user_context_sets(db, uid)
    creators = (
        db.query(User)
        .filter(User.is_creator.is_(True), User.deleted_at.is_(None))
        .order_by(User.display_name.asc())
        .all()
    )
    return [serialize_user_summary(c, db, uid, ctx["following"]) for c in creators]


@router.get("/creators/public-collections", response_model=List[CollectionOut])
def list_public_collections(
    current_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    uid = current_user.id if current_user else None
    ctx = get_user_context_sets(db, uid)
    cols = (
        db.query(Collection)
        .options(joinedload(Collection.user), joinedload(Collection.items).joinedload(CollectionItem.saved_item))
        .filter(Collection.visibility == "public", Collection.deleted_at.is_(None))
        .order_by(Collection.updated_at.desc())
        .limit(20)
        .all()
    )
    return [serialize_collection(c, db, uid, ctx) for c in cols]


@router.get("/users/{username}", response_model=CreatorProfileResponse)
def get_user_profile(
    username: str,
    current_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    target = (
        db.query(User)
        .filter(User.username == username.strip().lower(), User.deleted_at.is_(None))
        .first()
    )
    if not target:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    uid = current_user.id if current_user else None
    is_self = uid == target.id
    privacy = dict(target.privacy_settings or {})
    if not is_self and not privacy.get("profile_public", True) and not target.is_creator:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="This profile is private.")

    ctx = get_user_context_sets(db, uid)
    lessons = (
        db.query(Lesson)
        .options(
            joinedload(Lesson.creator),
            joinedload(Lesson.topic).joinedload(Topic.category),
            joinedload(Lesson.concept_links).joinedload(LessonConcept.concept),
            joinedload(Lesson.assets),
            joinedload(Lesson.sources),
            joinedload(Lesson.quizzes).joinedload(Quiz.questions),
        )
        .filter(Lesson.creator_id == target.id, Lesson.status == "published", Lesson.deleted_at.is_(None))
        .order_by(Lesson.created_at.desc())
        .all()
    )

    public_cols = []
    if is_self or privacy.get("public_collections", True):
        cols_query = (
            db.query(Collection)
            .options(joinedload(Collection.user), joinedload(Collection.items).joinedload(CollectionItem.saved_item))
            .filter(Collection.user_id == target.id, Collection.deleted_at.is_(None))
        )
        if not is_self:
            cols_query = cols_query.filter(Collection.visibility == "public")
        public_cols = [serialize_collection(c, db, uid, ctx) for c in cols_query.all()]

    return CreatorProfileResponse(
        creator=serialize_user_summary(target, db, uid, ctx["following"]),
        bio=target.bio,
        lessons=[serialize_lesson_card(l, db, uid, ctx) for l in lessons],
        public_collections=public_cols,
    )


@router.post("/users/{target_user_id}/follow")
def toggle_follow(
    target_user_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if target_user_id == current_user.id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="You cannot follow yourself.")

    target = db.query(User).filter(User.id == target_user_id, User.deleted_at.is_(None)).first()
    if not target:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    existing = (
        db.query(UserFollow)
        .filter(UserFollow.follower_id == current_user.id, UserFollow.followed_user_id == target.id)
        .first()
    )
    if existing:
        db.delete(existing)
        following = False
    else:
        db.add(UserFollow(follower_id=current_user.id, followed_user_id=target.id))
        following = True
    db.commit()

    follower_count = db.query(UserFollow).filter(UserFollow.followed_user_id == target.id).count()
    return {"user_id": target.id, "following": following, "follower_count": follower_count}
