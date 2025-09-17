# app/services/learning_service.py
from sqlalchemy.orm import Session
from app import models

def classify_suggestion_type(review_text: str) -> str:
    """Simple classification based on keywords"""
    text_lower = review_text.lower()
    
    if any(word in text_lower for word in ["variable", "function name", "naming", "rename"]):
        return "naming"
    elif any(word in text_lower for word in ["performance", "optimize", "slow", "efficient"]):
        return "performance"
    elif any(word in text_lower for word in ["style", "format", "indent", "spacing"]):
        return "style"
    elif any(word in text_lower for word in ["bug", "error", "exception", "fix"]):
        return "bug_fix"
    else:
        return "general"

def get_user_feedback_patterns(user_id: int, suggestion_type: str, db: Session):
    """Get user's historical feedback for this suggestion type"""
    user_reviews = db.query(models.Review)\
        .join(models.CodeSubmission)\
        .filter(models.CodeSubmission.user_id == user_id)\
        .filter(models.Review.suggestion_type == suggestion_type)\
        .filter(models.Review.feedback_detailed.isnot(None))\
        .all()
    
    if len(user_reviews) < 3:
        return {"confidence": "low", "acceptance_rate": 0.5, "total_samples": 0}
    
    accepted = len([r for r in user_reviews if r.feedback_detailed == "accepted"])
    acceptance_rate = accepted / len(user_reviews)
    
    return {
        "confidence": "high" if len(user_reviews) > 10 else "medium",
        "acceptance_rate": acceptance_rate,
        "total_samples": len(user_reviews)
    }