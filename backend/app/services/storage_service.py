import hashlib
from pathlib import Path
import time
import uuid

from fastapi import HTTPException, UploadFile, status
import httpx

from app.config import get_settings

UPLOAD_DIR = Path(__file__).resolve().parents[2] / "uploads"
ALLOWED_MEDIA_EXTS = {".mp4", ".webm", ".mov", ".m4v", ".jpg", ".jpeg", ".png", ".webp"}
VIDEO_EXTS = {".mp4", ".webm", ".mov", ".m4v"}
MAX_UPLOAD_BYTES = 50 * 1024 * 1024


def _validate_magic_bytes(ext: str, data: bytes) -> bool:
    if len(data) < 12:
        return False
    if ext in {".jpg", ".jpeg"}:
        return data.startswith(b"\xff\xd8\xff")
    if ext == ".png":
        return data.startswith(b"\x89PNG\r\n\x1a\n")
    if ext == ".webp":
        return data[:4] == b"RIFF" and data[8:12] == b"WEBP"
    if ext == ".webm":
        return data.startswith(b"\x1a\x45\xdf\xa3")
    if ext in {".mp4", ".mov", ".m4v"}:
        return b"ftyp" in data[:32] or b"moov" in data[:64]
    return False


async def store_uploaded_media(file: UploadFile, user_id: str) -> str:
    settings = get_settings()
    ext = Path(file.filename or "").suffix.lower()
    if ext not in ALLOWED_MEDIA_EXTS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported media format. Upload MP4, WebM, MOV, JPG, PNG, or WebP.",
        )

    data = await file.read()
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="File exceeds 50 MB limit.",
        )

    if not _validate_magic_bytes(ext, data):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="File signature does not match declared media format.",
        )

    object_key = f"reels/{user_id[:8]}/{uuid.uuid4().hex}{ext}"

    # 1. Cloudinary (free 25 credits/mo, NO credit card required)
    if (
        settings.storage_backend == "cloudinary"
        and settings.cloudinary_cloud_name
        and settings.cloudinary_api_key
        and settings.cloudinary_api_secret
    ):
        resource_type = "video" if ext in VIDEO_EXTS else "image"
        timestamp = str(int(time.time()))
        folder = "curio_reels"
        to_sign = f"folder={folder}&timestamp={timestamp}{settings.cloudinary_api_secret}"
        signature = hashlib.sha1(to_sign.encode("utf-8")).hexdigest()
        upload_url = f"https://api.cloudinary.com/v1_1/{settings.cloudinary_cloud_name}/{resource_type}/upload"

        async with httpx.AsyncClient(timeout=60.0) as client:
            resp = await client.post(
                upload_url,
                data={
                    "api_key": settings.cloudinary_api_key,
                    "timestamp": timestamp,
                    "folder": folder,
                    "signature": signature,
                },
                files={"file": (f"{uuid.uuid4().hex}{ext}", data, file.content_type or "application/octet-stream")},
            )
            if resp.status_code >= 400:
                raise HTTPException(
                    status_code=status.HTTP_502_BAD_GATEWAY,
                    detail="Media upload to Cloudinary failed.",
                )
            return resp.json()["secure_url"]

    # 2. S3-compatible storage (Supabase Storage S3 / AWS S3 / Cloudflare R2)
    if settings.storage_backend == "s3" and settings.s3_bucket:
        import boto3

        client_kwargs = {"region_name": settings.s3_region}
        if settings.s3_endpoint_url:
            client_kwargs["endpoint_url"] = settings.s3_endpoint_url
        if settings.aws_access_key_id and settings.aws_secret_access_key:
            client_kwargs["aws_access_key_id"] = settings.aws_access_key_id
            client_kwargs["aws_secret_access_key"] = settings.aws_secret_access_key

        s3 = boto3.client("s3", **client_kwargs)
        s3.put_object(
            Bucket=settings.s3_bucket,
            Key=object_key,
            Body=data,
            ContentType=file.content_type or "application/octet-stream",
            CacheControl="public, max-age=31536000, immutable",
        )
        if settings.media_cdn_url:
            return f"{settings.media_cdn_url.rstrip('/')}/{object_key}"
        if settings.s3_endpoint_url:
            return f"{settings.s3_endpoint_url.rstrip('/')}/{settings.s3_bucket}/{object_key}"
        return f"https://{settings.s3_bucket}.s3.{settings.s3_region}.amazonaws.com/{object_key}"

    # 3. Local disk fallback
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    flat_name = f"{user_id[:8]}_{uuid.uuid4().hex}{ext}"
    (UPLOAD_DIR / flat_name).write_bytes(data)
    return f"/media/{flat_name}"
