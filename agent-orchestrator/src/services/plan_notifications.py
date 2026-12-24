import asyncio
import smtplib
from email.message import EmailMessage

from src.config.settings import settings


def _smtp_message(subject: str, recipient: str, body: str) -> EmailMessage:
    message = EmailMessage()
    message["Subject"] = subject
    message["From"] = settings.SMTP_FROM_EMAIL
    message["To"] = recipient
    message.set_content(body)
    return message


async def send_plan_change_notification(tenant, event: dict) -> dict:
    recipients = list(dict.fromkeys(
        email.strip()
        for email in (tenant.email, settings.SUPPORT_EMAIL)
        if email and email.strip()
    ))
    if not settings.SMTP_HOST or not settings.SMTP_USER or not settings.SMTP_PASSWORD:
        return {
            "status": "not_configured",
            "recipients": recipients,
            "detail": "SMTP is not configured; the plan event is recorded in the workspace history.",
        }

    before = event["before"]
    after = event["after"]
    subject = f"IntraFlow plan changed: {before['plan_label']} to {after['plan_label']}"
    body = (
        f"Workspace: {tenant.name} ({tenant.slug})\n"
        f"Previous plan: {before['plan_label']} — {before['monthly_inr'] or 'Custom'} INR/month\n"
        f"New plan: {after['plan_label']} — {after['monthly_inr'] or 'Custom'} INR/month\n"
        f"New limits: {after['max_messages_per_month'] or 'Unlimited'} message/AI units, "
        f"{after['max_workflows'] or 'Unlimited'} workflows\n"
        f"Monthly impact: {event['monthly_delta_inr']} INR\n"
        f"Changed by: {event['actor']}\n"
        f"Changed at: {event['created_at']}\n"
    )

    def _send() -> None:
        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=20) as smtp:
            smtp.starttls()
            smtp.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
            for recipient in recipients:
                smtp.send_message(_smtp_message(subject, recipient, body))

    try:
        await asyncio.to_thread(_send)
        return {"status": "sent", "recipients": recipients}
    except Exception as exc:
        return {
            "status": "failed",
            "recipients": recipients,
            "detail": type(exc).__name__,
        }
