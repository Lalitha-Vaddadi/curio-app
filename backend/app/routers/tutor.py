from typing import Optional
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import User
from app.schemas import TutorAskRequest, TutorAskResponse
from app.security import enforce_ai_rate_limit, get_optional_user
from app.services.ai_tutor_service import ask_contextual_tutor

router = APIRouter(prefix="/api/tutor", tags=["tutor"])


@router.post("/ask", response_model=TutorAskResponse, dependencies=[Depends(enforce_ai_rate_limit)])
async def ask_tutor(
    req: TutorAskRequest,
    current_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    return await ask_contextual_tutor(db, req, current_user)
