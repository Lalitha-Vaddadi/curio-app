from typing import Optional
from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import User
from app.schemas import (
    CollectionAddItemRequest,
    CollectionCreateRequest,
    CollectionOut,
    CollectionUpdateRequest,
    LibraryOverviewResponse,
    MoveCollectionItemRequest,
    NoteCreateRequest,
    NoteOut,
    SaveItemRequest,
    SaveItemResponse,
)
from app.security import get_current_user, get_optional_user
from app.services.library_service import (
    add_item_to_collection,
    create_collection,
    create_note,
    delete_collection,
    delete_learning_history_item,
    get_collection_detail,
    get_library_overview,
    move_item_between_collections,
    remove_item_from_collection,
    save_lesson_or_concept,
    update_collection,
)

router = APIRouter(prefix="/api/library", tags=["library"])


@router.get("/overview", response_model=LibraryOverviewResponse)
def library_overview(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return get_library_overview(db, current_user.id)


@router.post("/saved", response_model=SaveItemResponse, status_code=status.HTTP_201_CREATED)
def save_item(
    req: SaveItemRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return save_lesson_or_concept(db, current_user.id, req)


@router.post("/collections", response_model=CollectionOut, status_code=status.HTTP_201_CREATED)
def create_user_collection(
    req: CollectionCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return create_collection(db, current_user.id, req)


@router.get("/collections/{collection_id}", response_model=CollectionOut)
def get_collection(
    collection_id: str,
    current_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    uid = current_user.id if current_user else None
    return get_collection_detail(db, collection_id, uid)


@router.patch("/collections/{collection_id}", response_model=CollectionOut)
def patch_collection(
    collection_id: str,
    req: CollectionUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return update_collection(db, current_user.id, collection_id, req)


@router.delete("/collections/{collection_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_collection(
    collection_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    delete_collection(db, current_user.id, collection_id)


@router.post("/collections/{collection_id}/items", response_model=CollectionOut)
def add_to_collection(
    collection_id: str,
    req: CollectionAddItemRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return add_item_to_collection(db, current_user.id, collection_id, req.saved_item_id)


@router.delete("/collections/{collection_id}/items/{saved_item_id}", response_model=CollectionOut)
def remove_from_collection(
    collection_id: str,
    saved_item_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return remove_item_from_collection(db, current_user.id, collection_id, saved_item_id)


@router.post("/collections/{collection_id}/items/{saved_item_id}/move", response_model=CollectionOut)
def move_collection_item(
    collection_id: str,
    saved_item_id: str,
    req: MoveCollectionItemRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return move_item_between_collections(
        db, current_user.id, collection_id, saved_item_id, req.target_collection_id
    )


@router.post("/notes", response_model=NoteOut, status_code=status.HTTP_201_CREATED)
def add_note(
    req: NoteCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return create_note(db, current_user.id, req)


@router.delete("/history/{history_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_history(
    history_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    delete_learning_history_item(db, current_user.id, history_id)
