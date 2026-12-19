from email.message import EmailMessage
import logging
import smtplib
from typing import Optional, Tuple

import httpx

from app.config import get_settings

logger = logging.getLogger("curio.email")


def send_verification_email(to_email: str, display_name: str, code: str) -> Tuple[bool, Optional[str]]:
    """Send 6-digit verification email via Resend HTTPS API, Brevo HTTPS API, or SMTP.

    Returns (email_sent, dev_code_if_dev_mode).
    """
    settings = get_settings()
    subject = f"Curio verification code: {code}"
    text_body = (
        f"Hi {display_name},\n\n"
        f"Welcome to Curio — Explore things that interest you.\n\n"
        f"Your 6-digit verification code is: {code}\n"
        f"This code expires in 15 minutes.\n"
    )
    html_body = (
        f"<div style='font-family:sans-serif;padding:24px;background:#0B0A0F;color:#fff;border-radius:16px'>"
        f"<h2 style='margin:0 0 8px'>Curio</h2>"
        f"<p style='color:#bbb;margin:0 0 20px'>Explore things that interest you.</p>"
        f"<p>Hi {display_name}, your 6-digit verification code is:</p>"
        f"<div style='font-size:32px;font-weight:800;letter-spacing:6px;color:#D5F45A;margin:16px 0'>{code}</div>"
        f"<p style='color:#888;font-size:12px'>Expires in 15 minutes.</p></div>"
    )

    # 1. Resend HTTP API (works over HTTPS port 443 on Render free tier, 3,000 free/month)
    if settings.resend_api_key:
        try:
            resp = httpx.post(
                "https://api.resend.com/emails",
                headers={
                    "Authorization": f"Bearer {settings.resend_api_key}",
                    "Content-Type": "application/json",
                },
                json={
                    "from": settings.smtp_from or "Curio <onboarding@resend.dev>",
                    "to": [to_email],
                    "subject": subject,
                    "html": html_body,
                    "text": text_body,
                },
                timeout=10.0,
            )
            resp.raise_for_status()
            return True, None
        except Exception as exc:
            logger.error("Resend email delivery failed: %s", exc)

    # 2. Brevo HTTP API (works over HTTPS port 443, 300 free/day, no card needed)
    if settings.brevo_api_key:
        try:
            sender_email = settings.smtp_from if "@" in settings.smtp_from else "noreply@curio.app"
            resp = httpx.post(
                "https://api.brevo.com/v3/smtp/email",
                headers={
                    "api-key": settings.brevo_api_key,
                    "Content-Type": "application/json",
                },
                json={
                    "sender": {"name": "Curio", "email": sender_email},
                    "to": [{"email": to_email, "name": display_name}],
                    "subject": subject,
                    "htmlContent": html_body,
                    "textContent": text_body,
                },
                timeout=10.0,
            )
            resp.raise_for_status()
            return True, None
        except Exception as exc:
            logger.error("Brevo email delivery failed: %s", exc)

    # 3. Standard SMTP
    if settings.smtp_host:
        try:
            msg = EmailMessage()
            msg["Subject"] = subject
            msg["From"] = settings.smtp_from
            msg["To"] = to_email
            msg.set_content(text_body)
            with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=10) as server:
                server.starttls()
                if settings.smtp_user and settings.smtp_password:
                    server.login(settings.smtp_user, settings.smtp_password)
                server.send_message(msg)
            return True, None
        except Exception as exc:
            logger.error("SMTP email delivery failed: %s", exc)

    logger.info("No email provider configured or delivery failed for %s", to_email)
    if settings.app_env == "development":
        return False, code
    return False, None
