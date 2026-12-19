from email.message import EmailMessage
import logging
import smtplib
from typing import Optional

from app.config import get_settings

logger = logging.getLogger("curio.email")


def send_verification_email(to_email: str, display_name: str, code: str) -> Optional[str]:
    """Send 6-digit verification email via SMTP when configured; otherwise log safely in dev."""
    settings = get_settings()

    if settings.smtp_host:
        msg = EmailMessage()
        msg["Subject"] = f"Curio verification code: {code}"
        msg["From"] = settings.smtp_from
        msg["To"] = to_email
        msg.set_content(
            f"Hi {display_name},\n\n"
            f"Welcome to Curio — Explore things that interest you.\n\n"
            f"Your 6-digit email verification code is: {code}\n"
            f"This code expires in 15 minutes.\n"
        )
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=10) as server:
            server.starttls()
            if settings.smtp_user and settings.smtp_password:
                server.login(settings.smtp_user, settings.smtp_password)
            server.send_message(msg)
        return None

    logger.info("Verification code generated for %s (SMTP not configured)", to_email)
    if settings.app_env == "development":
        return code
    return None
