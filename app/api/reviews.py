from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
from fastapi.responses import PlainTextResponse
from sqlalchemy.orm import Session
from typing import Optional
from pathlib import Path

from app import models, schemas
from app.database import get_db
from app.services.gemini_service import smart_code_review
from app.api.auth import get_current_user   # ✅ import auth dependency

router = APIRouter(prefix="/reviews", tags=["Code Reviews"])


# ---------------------------
# LANGUAGE DETECTION
# ---------------------------

def detect_language(filename: str = None, code: str = None) -> str:
    """Detect programming language from filename or code content"""
    if filename:
        ext_map = {
            ".py": "python", ".js": "javascript", ".jsx": "javascript",
            ".ts": "typescript", ".java": "java", ".cpp": "cpp",
            ".c": "c", ".cs": "csharp", ".go": "go", ".rs": "rust",
            ".php": "php", ".rb": "ruby", ".html": "html", ".css": "css",
            ".sql": "sql", ".sh": "bash", ".yml": "yaml"
        }
        ext = Path(filename).suffix.lower()
        if ext in ext_map:
            return ext_map[ext]

    if code:  # fallback content detection
        if "def " in code and ("import " in code or "from " in code):
            return "python"
        elif ("function" in code or "const " in code) and "{" in code:
            return "javascript"
        elif "public class" in code and "static void main" in code:
            return "java"

    return "unknown"


# ---------------------------
# ENDPOINT 1: File Upload Review
# ---------------------------

@router.post("/file", response_class=PlainTextResponse)
async def review_code_file(
    file: UploadFile = File(...),
    project_id: int = Form(...),
    instruction: str = Form(default=""),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)  # ✅ logged-in user
):
    """Upload a code file for AI review"""

    if not file.filename:
        raise HTTPException(status_code=400, detail="No filename provided")

    try:
        content = await file.read()
        code = content.decode("utf-8")
    except UnicodeDecodeError:
        raise HTTPException(status_code=400, detail="File must be text-based")

    language = detect_language(filename=file.filename, code=code)

    # Store submission linked to current user
    submission = models.CodeSubmission(
        user_id=current_user.id,
        project_id=project_id,
        code=code,
    )
    db.add(submission)
    db.commit()
    db.refresh(submission)

    # Generate AI review
    review_text = smart_code_review(code, instruction, language)

    review = models.Review(
        submission_id=submission.id,
        review_text=review_text,
        instruction=instruction,
        feedback=None,
    )
    db.add(review)
    db.commit()

    return f"👤 User: {current_user.username}\nLanguage Detected: {language.upper()}\n\n{review_text}"


# ---------------------------
# ENDPOINT 2: Text Input Review
# ---------------------------

@router.post("/text", response_class=PlainTextResponse)
async def review_code_text(
    code: str,
    project_id: int,
    instruction: str = "",
    filename: Optional[str] = None,
    language: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)  # ✅ logged-in user
):
    """Submit code as text for AI review"""

    if not language:
        language = detect_language(filename=filename, code=code)

    submission = models.CodeSubmission(
        user_id=current_user.id,
        project_id=project_id,
        code=code,
    )
    db.add(submission)
    db.commit()
    db.refresh(submission)

    review_text = smart_code_review(code, instruction, language)

    review = models.Review(
        submission_id=submission.id,
        review_text=review_text,
        instruction=instruction,
        feedback=None,
    )
    db.add(review)
    db.commit()

    return f"👤 User: {current_user.username}\nLanguage Detected: {language.upper()}\n\n{review_text}"


# ---------------------------
# ENDPOINT 3: Feedback
# ---------------------------

@router.post("/feedback", response_class=PlainTextResponse)
def submit_feedback(
    review_id: int,
    feedback: bool,
    feedback_detailed: Optional[str] = None,
    feedback_reason: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)  # ✅ logged-in user
):
    """Submit feedback for a specific review"""

    review = db.query(models.Review).filter(models.Review.id == review_id).first()
    if not review:
        raise HTTPException(status_code=404, detail="Review not found")

    review.feedback = feedback
    if feedback_detailed:
        review.feedback_detailed = feedback_detailed
    if feedback_reason:
        review.feedback_reason = feedback_reason

    db.commit()

    feedback_status = "✅ ACCEPTED" if feedback else "❌ REJECTED"
    reason_text = f"\nReason: {feedback_reason}" if feedback_reason else ""

    return f"👤 User: {current_user.username}\nFeedback recorded for Review #{review_id}: {feedback_status}{reason_text}"
