from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.models import Lesson, User, UserFollow, UserInterest
from app.schemas import (
    AuthResponse,
    LoginRequest,
    RegisterRequest,
    ResendVerificationRequest,
    UserProfile,
    VerifyEmailRequest,
)
from app.security import (
    create_access_token,
    enforce_auth_rate_limit,
    generate_verification_code,
    get_current_user,
    hash_password,
    hash_verification_code,
    verify_password,
    verify_verification_code,
)
from app.services.email_service import send_verification_email

router = APIRouter(prefix="/api/auth", tags=["auth"])


def serialize_user_profile(user: User, db: Session) -> UserProfile:
    interest_ids = [
        ui.category_id
        for ui in db.query(UserInterest.category_id).filter(UserInterest.user_id == user.id).all()
    ]
    followers_count = db.query(UserFollow).filter(UserFollow.followed_user_id == user.id).count()
    following_count = db.query(UserFollow).filter(UserFollow.follower_id == user.id).count()
    creations_count = (
        db.query(Lesson)
        .filter(Lesson.creator_id == user.id, Lesson.deleted_at.is_(None), Lesson.status == "published")
        .count()
    )
    return UserProfile(
        id=user.id,
        username=user.username,
        email=user.email,
        email_verified=user.email_verified,
        display_name=user.display_name,
        bio=user.bio,
        avatar_url=user.avatar_url,
        is_creator=user.is_creator,
        expertise_areas=list(user.expertise_areas or []),
        difficulty_preference=user.difficulty_preference,
        privacy_settings=dict(user.privacy_settings or {}),
        notification_preferences=dict(user.notification_preferences or {}),
        interest_category_ids=interest_ids,
        followers_count=followers_count,
        following_count=following_count,
        creations_count=creations_count,
        created_at=user.created_at,
    )


@router.post(
    "/register",
    response_model=AuthResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(enforce_auth_rate_limit)],
)
def register(req: RegisterRequest, db: Session = Depends(get_db)):
    username_clean = req.username.strip().lower()
    email_clean = req.email.strip().lower()

    existing = (
        db.query(User)
        .filter(or_(User.username == username_clean, User.email == email_clean))
        .first()
    )
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with that username or email already exists.",
        )

    code = generate_verification_code()
    user = User(
        username=username_clean,
        email=email_clean,
        email_verified=False,
        verification_code_hash=hash_verification_code(code),
        verification_expires_at=datetime.now(timezone.utc) + timedelta(minutes=15),
        password_hash=hash_password(req.password),
        display_name=req.display_name.strip(),
        avatar_url=f"https://api.dicebear.com/9.x/initials/svg?seed={username_clean}",
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    settings = get_settings()
    email_sent, dev_code = send_verification_email(user.email, user.display_name, code)
    token = create_access_token(user.id)
    return AuthResponse(
        access_token=token,
        user=serialize_user_profile(user, db),
        verification_required=True,
        email_sent=email_sent,
        email_delivery_configured=settings.email_provider_configured,
        dev_verification_code=dev_code,
    )


@router.post("/verify-email", response_model=AuthResponse, dependencies=[Depends(enforce_auth_rate_limit)])
def verify_email(req: VerifyEmailRequest, db: Session = Depends(get_db)):
    email_clean = req.email.strip().lower()
    user = db.query(User).filter(User.email == email_clean, User.deleted_at.is_(None)).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found.")
    if user.email_verified:
        return AuthResponse(access_token=create_access_token(user.id), user=serialize_user_profile(user, db))

    now = datetime.now(timezone.utc)
    expires = user.verification_expires_at
    if expires is not None and expires.tzinfo is None:
        expires = expires.replace(tzinfo=timezone.utc)

    if not expires or expires < now:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Verification code expired. Please request a new code.",
        )

    if not verify_verification_code(req.code, user.verification_code_hash):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid verification code.")

    user.email_verified = True
    user.verification_code_hash = None
    user.verification_expires_at = None
    db.commit()
    db.refresh(user)
    return AuthResponse(
        access_token=create_access_token(user.id),
        user=serialize_user_profile(user, db),
        verification_required=False,
    )


@router.post("/resend-verification", dependencies=[Depends(enforce_auth_rate_limit)])
def resend_verification(req: ResendVerificationRequest, db: Session = Depends(get_db)):
    email_clean = req.email.strip().lower()
    user = db.query(User).filter(User.email == email_clean, User.deleted_at.is_(None)).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found.")
    if user.email_verified:
        return {"email_verified": True, "message": "Email is already verified."}

    settings = get_settings()
    code = generate_verification_code()
    user.verification_code_hash = hash_verification_code(code)
    user.verification_expires_at = datetime.now(timezone.utc) + timedelta(minutes=15)
    db.commit()
    email_sent, dev_code = send_verification_email(user.email, user.display_name, code)
    return {
        "email_verified": False,
        "email_sent": email_sent,
        "email_delivery_configured": settings.email_provider_configured,
        "message": "Verification code sent." if email_sent else "Email provider not configured yet.",
        "dev_verification_code": dev_code,
    }


@router.post("/login", response_model=AuthResponse, dependencies=[Depends(enforce_auth_rate_limit)])
def login(req: LoginRequest, db: Session = Depends(get_db)):
    settings = get_settings()
    ident = req.identifier.strip().lower()
    user = (
        db.query(User)
        .filter(User.deleted_at.is_(None), or_(User.username == ident, User.email == ident))
        .first()
    )
    if not user or not verify_password(req.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid username/email or password.",
        )

    if settings.require_email_verification and not user.email_verified:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Please verify your email address before signing in.",
        )

    token = create_access_token(user.id)
    return AuthResponse(
        access_token=token,
        user=serialize_user_profile(user, db),
        verification_required=not user.email_verified,
        email_delivery_configured=settings.email_provider_configured,
    )


@router.get("/me", response_model=UserProfile)
def get_me(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return serialize_user_profile(current_user, db)
