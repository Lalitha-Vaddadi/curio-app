from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone
import hashlib
import hmac
import os
import secrets
import time
from typing import Deque, Dict, Optional

from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
import jwt
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.models import User

bearer_scheme = HTTPBearer(auto_error=False)
_PBKDF2_ITERATIONS = 260_000


def hash_password(password: str) -> str:
    salt = os.urandom(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, _PBKDF2_ITERATIONS)
    return f"pbkdf2_sha256${_PBKDF2_ITERATIONS}${salt.hex()}${digest.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        scheme, iter_str, salt_hex, digest_hex = stored_hash.split("$", 3)
        if scheme != "pbkdf2_sha256":
            return False
        iterations = int(iter_str)
        salt = bytes.fromhex(salt_hex)
        expected = bytes.fromhex(digest_hex)
    except (ValueError, TypeError):
        return False

    actual = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, iterations)
    return hmac.compare_digest(actual, expected)


def generate_verification_code() -> str:
    return f"{secrets.randbelow(1_000_000):06d}"


def hash_verification_code(code: str) -> str:
    settings = get_settings()
    return hmac.new(settings.jwt_secret.encode("utf-8"), code.encode("utf-8"), hashlib.sha256).hexdigest()


def verify_verification_code(code: str, expected_hash: Optional[str]) -> bool:
    if not expected_hash:
        return False
    actual = hash_verification_code(code)
    return hmac.compare_digest(actual, expected_hash)


def create_access_token(user_id: str) -> str:
    settings = get_settings()
    now = datetime.now(timezone.utc)
    payload = {
        "sub": user_id,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=settings.jwt_expire_minutes)).timestamp()),
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm=settings.jwt_algorithm)


def decode_access_token(token: str) -> Optional[str]:
    settings = get_settings()
    try:
        payload = jwt.decode(token, settings.jwt_secret, algorithms=[settings.jwt_algorithm])
        return payload.get("sub")
    except jwt.PyJWTError:
        return None


def get_optional_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> Optional[User]:
    if not credentials or not credentials.credentials:
        return None
    user_id = decode_access_token(credentials.credentials)
    if not user_id:
        return None
    return db.query(User).filter(User.id == user_id, User.deleted_at.is_(None)).first()


def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
            headers={"WWW-Authenticate": "Bearer"},
        )
    user_id = decode_access_token(credentials.credentials)
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
            headers={"WWW-Authenticate": "Bearer"},
        )
    user = db.query(User).filter(User.id == user_id, User.deleted_at.is_(None)).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return user


class DistributedRateLimiter:
    """Sliding-window rate limiter supporting Redis in multi-node prod with in-memory fallback."""

    def __init__(self) -> None:
        self._buckets: Dict[str, Deque[float]] = defaultdict(deque)
        self._redis_client = None
        self._redis_checked = False

    def _get_redis(self):
        if self._redis_checked:
            return self._redis_client
        self._redis_checked = True
        settings = get_settings()
        if settings.redis_url:
            try:
                import redis

                client = redis.Redis.from_url(settings.redis_url, decode_responses=True, socket_timeout=1.0)
                client.ping()
                self._redis_client = client
            except Exception:
                self._redis_client = None
        return self._redis_client

    def check(self, key: str, limit_per_minute: int, detail: str) -> None:
        r = self._get_redis()
        if r is not None:
            try:
                window_key = f"rl:{key}:{int(time.time() // 60)}"
                pipe = r.pipeline()
                pipe.incr(window_key)
                pipe.expire(window_key, 70)
                count, _ = pipe.execute()
                if int(count) > limit_per_minute:
                    raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail=detail)
                return
            except HTTPException:
                raise
            except Exception:
                pass  # Fallback safely if Redis momentarily blips

        now = time.monotonic()
        cutoff = now - 60.0
        bucket = self._buckets[key]
        while bucket and bucket[0] < cutoff:
            bucket.popleft()
        if len(bucket) >= limit_per_minute:
            raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail=detail)
        bucket.append(now)

    def reset(self) -> None:
        self._buckets.clear()


rate_limiter = DistributedRateLimiter()
ai_rate_limiter = rate_limiter


def _client_key(request: Request, user: Optional[User], scope: str) -> str:
    forwarded = request.headers.get("x-forwarded-for", "").split(",")[0].strip()
    host = forwarded or (request.client.host if request.client else "unknown")
    return f"{scope}:user:{user.id}" if user else f"{scope}:ip:{host}"


def enforce_ai_rate_limit(
    request: Request,
    user: Optional[User] = Depends(get_optional_user),
) -> None:
    settings = get_settings()
    rate_limiter.check(
        _client_key(request, user, "ai"),
        settings.ai_rate_limit_per_minute,
        "Rate limit exceeded for AI tutor. Please wait a moment.",
    )


def enforce_auth_rate_limit(request: Request) -> None:
    settings = get_settings()
    rate_limiter.check(
        _client_key(request, None, "auth"),
        settings.auth_rate_limit_per_minute,
        "Too many authentication attempts. Please wait a minute and try again.",
    )


def enforce_upload_rate_limit(
    request: Request,
    user: User = Depends(get_current_user),
) -> None:
    settings = get_settings()
    rate_limiter.check(
        _client_key(request, user, "upload"),
        settings.upload_rate_limit_per_minute,
        "Upload rate limit reached. Please wait a minute before uploading another reel.",
    )
