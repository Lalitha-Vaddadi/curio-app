from typing import List, Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import User
from app.schemas import CategoryOut, FeedResponse, SearchResponse, TopicOut
from app.security import get_optional_user
from app.services.feed_service import get_feed, list_categories, list_topics, search_catalog

router = APIRouter(prefix="/api/discover", tags=["discover"])


@router.get("/categories", response_model=List[CategoryOut])
def get_categories(db: Session = Depends(get_db)):
    return list_categories(db)


@router.get("/topics", response_model=List[TopicOut])
def get_topics(db: Session = Depends(get_db)):
    return list_topics(db)


@router.get("/feed", response_model=FeedResponse)
def get_discover_feed(
    mode: str = Query(default="for_you", pattern="^(for_you|following|trending)$"),
    category: Optional[str] = Query(default=None),
    cursor: int = Query(default=0, ge=0),
    limit: int = Query(default=5, ge=1, le=20),
    current_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    uid = current_user.id if current_user else None
    return get_feed(db, current_user_id=uid, mode=mode, category_slug=category, cursor=cursor, limit=limit)


@router.get("/search", response_model=SearchResponse)
def search_discover(
    q: str = Query(default="", max_length=120),
    current_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    uid = current_user.id if current_user else None
    return search_catalog(db, query_str=q, current_user_id=uid)
