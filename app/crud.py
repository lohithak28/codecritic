# app/crud.py
from sqlalchemy.orm import Session
from datetime import datetime, timedelta, timezone
from passlib.context import CryptContext
from . import models

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")


# -------------------------
# Password utilities
# -------------------------
def verify_password(plain_password, hashed_password):
    return pwd_context.verify(plain_password, hashed_password)


def get_password_hash(password):
    return pwd_context.hash(password)


# -------------------------
# User CRUD
# -------------------------
def get_user(db: Session, user_id: int):
    return db.query(models.User).filter(models.User.id == user_id).first()


def get_user_by_email(db: Session, email: str):
    return db.query(models.User).filter(models.User.email == email).first()


def get_user_by_username(db: Session, username: str):
    return db.query(models.User).filter(models.User.username == username).first()


def get_user_by_google_id(db: Session, google_id: str):
    return db.query(models.User).filter(models.User.google_id == google_id).first()


def create_user_with_verification(db: Session, email: str, hashed_password: str, username: str, full_name: str, verification_code: str):
    db_user = models.User(
        email=email,
        username=username,
        full_name=full_name,
        hashed_password=hashed_password,
        verification_code=verification_code,
        is_verified=False,
        verification_code_created_at=datetime.now(timezone.utc)
    )
    db.add(db_user)
    db.commit()
    db.refresh(db_user)
    return db_user


def create_google_user(db: Session, email: str, username: str, google_id: str, full_name: str = None):
    db_user = models.User(
        email=email,
        username=username,
        hashed_password=None,
        google_id=google_id,
        full_name=full_name,
        is_verified=True,
        verification_code=None,
        verification_code_created_at=None
    )
    db.add(db_user)
    db.commit()
    db.refresh(db_user)
    return db_user


def verify_user_email_by_code(db: Session, email: str, verification_code: str):
    user = get_user_by_email(db, email)
    if not user or user.verification_code != verification_code:
        return None

    if user.verification_code_created_at:
        expiry = user.verification_code_created_at + timedelta(minutes=10)
        now = datetime.now(timezone.utc)
        if expiry.tzinfo is None:
            expiry = expiry.replace(tzinfo=timezone.utc)
        if now > expiry:
            return None

    user.is_verified = True
    user.verification_code = None
    user.verification_code_created_at = None
    db.commit()
    db.refresh(user)
    return user


def update_verification_code(db: Session, user_id: int, new_code: str):
    user = get_user(db, user_id)
    if user:
        user.verification_code = new_code
        user.verification_code_created_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(user)
    return user


def authenticate_user_by_email(db: Session, email: str, password: str):
    user = get_user_by_email(db, email)
    if user and user.hashed_password and verify_password(password, user.hashed_password):
        return user
    return None


# -------------------------
# Project CRUD
# -------------------------
def create_project(db: Session, name: str, repo_url: str, owner_id: int, description: str = None):
    db_project = models.Project(
        name=name,
        repo_url=repo_url,
        owner_id=owner_id,
        description=description
    )
    db.add(db_project)
    db.commit()
    db.refresh(db_project)
    return db_project


# -------------------------
# Review Session CRUD
# -------------------------
def create_review_session(db: Session, project_id: int, initiator_id: int, branch: str = "main", session_name: str = None):
    db_session = models.ReviewSession(
        project_id=project_id,
        initiator_id=initiator_id,
        branch=branch,
        session_name=session_name,
        status=models.SessionStatus.ACTIVE
    )
    db.add(db_session)
    db.commit()
    db.refresh(db_session)
    return db_session


# -------------------------
# Code Submission CRUD
# -------------------------
def create_code_submission(db: Session, session_id: int, submission_type: str, submission_order: int = 1, metadata: dict = None):
    submission = models.CodeSubmission(
        session_id=session_id,
        submission_type=submission_type,
        submission_order=submission_order,
        submission_metadata=metadata
    )
    db.add(submission)
    db.commit()
    db.refresh(submission)
    return submission


# -------------------------
# FileBlob CRUD
# -------------------------
def add_file_blob(db: Session, session_id: int, path: str, language: str, content: str, lines_count: int, submission_id: int = None, file_size: int = None):
    db_file = models.FileBlob(
        session_id=session_id,
        submission_id=submission_id,
        path=path,
        language=language,
        content=content,
        lines_count=lines_count,
        file_size=file_size
    )
    db.add(db_file)
    db.commit()
    db.refresh(db_file)
    return db_file


# -------------------------
# Suggestion CRUD
# -------------------------
def bulk_create_suggestions(db: Session, suggestions_data: list):
    suggestions = []
    for data in suggestions_data:
        db_suggestion = models.Suggestion(
            file_id=data.get("file_id"),
            submission_id=data.get("submission_id"),
            session_id=data.get("session_id"),
            user_id=data.get("user_id"),
            line_number=data.get("line_number", 1),
            message=data.get("message", ""),
            severity=data.get("severity", "info"),
            suggested_code=data.get("suggested_code"),
            original_code=data.get("original_code"),
            explanation=data.get("explanation")
        )
        suggestions.append(db_suggestion)

    db.add_all(suggestions)
    db.commit()
    for s in suggestions:
        db.refresh(s)
    return suggestions


def get_suggestions_for_session(db: Session, session_id: int):
    suggestions = db.query(models.Suggestion).filter(
        models.Suggestion.session_id == session_id
    ).all()
    
    result = []
    for s in suggestions:
        sug_dict = {
            "id": s.id,
            "line_number": s.line_number,
            "message": s.message,
            "severity": s.severity,
            "state": s.state.value,
            "explanation": s.explanation,
            "file_id": s.file_id,
            "original_code": s.original_code,
            "suggested_code": s.suggested_code,
        }
        
        # Add owner info (session initiator)
        if s.session and s.session.initiator:
            sug_dict["owner"] = {
                "id": s.session.initiator.id,
                "username": s.session.initiator.username
            }
        
        # Add reviewer info (who accepted/rejected)
        if s.user:
            sug_dict["reviewed_by"] = {
                "id": s.user.id,
                "username": s.user.username
            }
        
        result.append(sug_dict)
    
    return result


def apply_suggestion_action(db: Session, suggestion_id: int, user_id: int, action: str, comment: str = None, rejection_reason: str = None):
    suggestion = db.query(models.Suggestion).filter(models.Suggestion.id == suggestion_id).first()
    if suggestion:
        suggestion.state = action  # accepted/rejected
        suggestion.rejection_comment = comment
        if rejection_reason:
            suggestion.rejection_reason = rejection_reason
        suggestion.user_id = user_id
        suggestion.feedback_timestamp = datetime.now(timezone.utc)
        db.commit()
        db.refresh(suggestion)
    return suggestion


# -------------------------
# PeerReviewer CRUD
# -------------------------
def add_peer_reviewer(db: Session, session_id: int, user_id: int, status: str = "pending"):
    reviewer = models.PeerReviewer(
        session_id=session_id,
        user_id=user_id,
        status=status
    )
    db.add(reviewer)
    db.commit()
    db.refresh(reviewer)
    return reviewer


def update_peer_reviewer_status(db: Session, reviewer_id: int, status: str):
    reviewer = db.query(models.PeerReviewer).filter(models.PeerReviewer.id == reviewer_id).first()
    if reviewer:
        reviewer.status = status
        db.commit()
        db.refresh(reviewer)
    return reviewer
# Add these functions to your app/crud.py file

from sqlalchemy.orm import Session
from . import models
from datetime import datetime, timedelta
from passlib.context import CryptContext
import hashlib

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

# ============= SESSION HELPERS =============

def get_session_submissions(db: Session, session_id: int):
    """Get all submissions for a session"""
    return db.query(models.CodeSubmission).filter(
        models.CodeSubmission.session_id == session_id
    ).all()

def get_or_create_submission(db: Session, session_id: int, submission_type: str):
    """Get existing submission or create new one"""
    submission = db.query(models.CodeSubmission).filter(
        models.CodeSubmission.session_id == session_id,
        models.CodeSubmission.submission_type == submission_type
    ).first()
    
    if not submission:
        max_order = db.query(models.CodeSubmission).filter(
            models.CodeSubmission.session_id == session_id
        ).count()
        
        submission = models.CodeSubmission(
            session_id=session_id,
            submission_type=submission_type,
            submission_order=max_order + 1
        )
        db.add(submission)
        db.commit()
        db.refresh(submission)
    
    return submission

# ============= USER FEEDBACK PATTERNS =============

def get_user_feedback_patterns(db: Session, user_id: int):
    """Get all feedback patterns for a user"""
    return db.query(models.UserFeedbackPattern).filter(
        models.UserFeedbackPattern.user_id == user_id
    ).all()

def update_feedback_pattern(
    db: Session,
    user_id: int,
    suggestion: models.Suggestion,
    action: str,
    rejection_reason: str = None
):
    """Update or create feedback pattern based on user action"""
    # Create pattern hash based on suggestion characteristics
    pattern_str = f"{suggestion.severity}:{suggestion.message[:50]}"
    pattern_hash = hashlib.md5(pattern_str.encode()).hexdigest()
    
    # Get or create pattern
    pattern = db.query(models.UserFeedbackPattern).filter(
        models.UserFeedbackPattern.user_id == user_id,
        models.UserFeedbackPattern.pattern_hash == pattern_hash
    ).first()
    
    if not pattern:
        pattern = models.UserFeedbackPattern(
            user_id=user_id,
            suggestion_type=suggestion.severity,
            pattern_hash=pattern_hash,
            total_occurrences=0,
            accepted_count=0,
            rejected_count=0,
            acceptance_rate=0
        )
        db.add(pattern)
    
    # Update counts
    pattern.total_occurrences += 1
    if action == 'accepted':
        pattern.accepted_count += 1
    elif action == 'rejected':
        pattern.rejected_count += 1
    
    # Recalculate acceptance rate
    if pattern.total_occurrences > 0:
        pattern.acceptance_rate = int(
            (pattern.accepted_count / pattern.total_occurrences) * 100
        )
    
    db.commit()
    db.refresh(pattern)
    
    return pattern

# ============= BULK SUGGESTION CREATION =============

def bulk_create_suggestions(db: Session, suggestions_data: list):
    """Create multiple suggestions at once"""
    created_suggestions = []
    
    for sug_data in suggestions_data:
        suggestion = models.Suggestion(
            file_id=sug_data.get('file_id'),
            submission_id=sug_data.get('submission_id'),
            session_id=sug_data.get('session_id'),
            line_number=sug_data.get('line_number', 1),
            message=sug_data.get('message', ''),
            severity=sug_data.get('severity', 'info'),
            suggested_code=sug_data.get('suggested_code'),
            original_code=sug_data.get('original_code'),
            explanation=sug_data.get('explanation'),
            error_code=sug_data.get('error_code'),
            state=models.SuggestionState.pending
        )
        db.add(suggestion)
        created_suggestions.append(suggestion)
    
    db.commit()
    
    # Refresh all to get IDs
    for sug in created_suggestions:
        db.refresh(sug)
    
    return created_suggestions

# ============= PEER REVIEWER OPERATIONS =============

def add_peer_reviewer(db: Session, session_id: int, user_id: int):
    """Add a peer reviewer to a session"""
    # Check if already exists
    existing = db.query(models.PeerReviewer).filter(
        models.PeerReviewer.session_id == session_id,
        models.PeerReviewer.user_id == user_id
    ).first()
    
    if existing:
        return existing
    
    peer = models.PeerReviewer(
        session_id=session_id,
        user_id=user_id,
        status="pending"
    )
    db.add(peer)
    db.commit()
    db.refresh(peer)
    
    return peer

def update_peer_status(db: Session, peer_id: int, status: str):
    """Update peer reviewer status"""
    peer = db.query(models.PeerReviewer).filter(
        models.PeerReviewer.id == peer_id
    ).first()
    
    if peer:
        peer.status = status
        db.commit()
        db.refresh(peer)
    
    return peer

def remove_peer_reviewer(db: Session, peer_id: int):
    """Remove a peer reviewer"""
    peer = db.query(models.PeerReviewer).filter(
        models.PeerReviewer.id == peer_id
    ).first()
    
    if peer:
        db.delete(peer)
        db.commit()
        return True
    
    return False

# ============= SUGGESTION QUERIES =============

def get_suggestions_for_session(db: Session, session_id: int):
    """Get all suggestions for a session"""
    return db.query(models.Suggestion).filter(
        models.Suggestion.session_id == session_id
    ).order_by(models.Suggestion.created_at.desc()).all()

def apply_suggestion_action(
    db: Session,
    suggestion_id: int,
    user_id: int,
    action: str,
    comment: str = None,
    reject_reason: str = None
):
    """Apply user action to a suggestion"""
    suggestion = db.query(models.Suggestion).filter(
        models.Suggestion.id == suggestion_id
    ).first()
    
    if not suggestion:
        return None
    
    if action == 'accepted':
        suggestion.state = models.SuggestionState.accepted
    elif action == 'rejected':
        suggestion.state = models.SuggestionState.rejected
        if reject_reason:
            suggestion.rejection_reason = models.RejectionReason(reject_reason)
        if comment:
            suggestion.rejection_comment = comment
    
    suggestion.user_id = user_id
    suggestion.feedback_timestamp = datetime.now(timezone.utc)
    
    db.commit()
    db.refresh(suggestion)
    
    return suggestion
from .database import SessionLocal
from .models import ReviewResult

def create_review_result(
    db: Session, 
    session_id: int, 
    submission_id: int, 
    file_id: int | None = None, 
    suggestions: dict = {},
    review_text: str = None  # ADD THIS PARAMETER
):
    result = ReviewResult(
        session_id=session_id,
        submission_id=submission_id,
        file_id=file_id,
        suggestions=suggestions,
        review_text=review_text  # ADD THIS LINE
    )
    db.add(result)
    db.commit()
    db.refresh(result)
    return result
# ============= USER OPERATIONS =============

def create_user_with_verification(
    db: Session,
    email: str,
    hashed_password: str,
    username: str,
    full_name: str,
    verification_code: str
):
    """Create a new user with verification code"""
    user = models.User(
        email=email,
        username=username,
        hashed_password=hashed_password,
        full_name=full_name,
        is_verified=False,
        verification_code=verification_code,
        verification_code_created_at=datetime.now(timezone.utc)
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user

def verify_user_email_by_code(db: Session, email: str, code: str):
    """Verify user email with code"""
    user = db.query(models.User).filter(models.User.email == email).first()
    
    if not user:
        return None
    
    # Check if code matches and is not expired (10 minutes)
    if user.verification_code != code:
        return None
    
    if user.verification_code_created_at:
        expiry_time = user.verification_code_created_at + timedelta(minutes=10)
        if datetime.now(timezone.utc) > expiry_time: 
            return None
    
    # Mark as verified
    user.is_verified = True
    user.verification_code = None
    user.verification_code_created_at = None
    db.commit()
    db.refresh(user)
    
    return user

def update_verification_code(db: Session, user_id: int, code: str):
    """Update verification code for a user"""
    user = db.query(models.User).filter(models.User.id == user_id).first()
    if user:
        user.verification_code = code
        user.verification_code_created_at=datetime.now(timezone.utc)
        db.commit()

def authenticate_user_by_email(db: Session, email: str, password: str):
    """Authenticate user by email and password"""
    user = db.query(models.User).filter(models.User.email == email).first()
    if not user:
        return None
    if not user.hashed_password:
        return None  # Google OAuth user
    if not pwd_context.verify(password, user.hashed_password):
        return None
    return user

def create_google_user(
    db: Session,
    email: str,
    username: str,
    google_id: str,
    full_name: str = None
):
    """Create a user from Google OAuth"""
    user = models.User(
        email=email,
        username=username,
        google_id=google_id,
        full_name=full_name,
        is_verified=True,  # Google users are auto-verified
        hashed_password=None  # No password for OAuth users
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user

def get_user_by_username(db: Session, username: str):
    """Get user by username"""
    return db.query(models.User).filter(models.User.username == username).first()

# ============= PROJECT OPERATIONS =============

def create_project(db: Session, name: str, repo_url: str, owner_id: int, description: str = None):
    """Create a new project"""
    project = models.Project(
        name=name,
        repo_url=repo_url,
        description=description,
        owner_id=owner_id
    )
    db.add(project)
    db.commit()
    db.refresh(project)
    return project
# Add at the end of crud.py

# ============= TEAM OPERATIONS =============

def create_team(db: Session, team_name: str, leader_id: int):
    """Create a new team"""
    team = models.Team(
        name=team_name,
        leader_id=leader_id
    )
    db.add(team)
    db.commit()
    db.refresh(team)
    return team

def get_team_by_leader(db: Session, leader_id: int):
    """Get team where user is leader"""
    return db.query(models.Team).filter(
        models.Team.leader_id == leader_id
    ).first()

def add_team_member(db: Session, team_id: int, user_id: int, status: str = "pending"):
    """Add a member to team"""
    member = models.TeamMember(
        team_id=team_id,
        user_id=user_id,
        status=status
    )
    db.add(member)
    db.commit()
    db.refresh(member)
    return member

def get_team_members(db: Session, team_id: int):
    """Get all members of a team"""
    return db.query(models.TeamMember).filter(
        models.TeamMember.team_id == team_id
    ).all()

def get_user_team_invitations(db: Session, user_id: int):
    """Get pending team invitations for user"""
    return db.query(models.TeamMember).filter(
        models.TeamMember.user_id == user_id,
        models.TeamMember.status == "pending"
    ).all()

def update_team_member_status(db: Session, member_id: int, status: str):
    """Update team member status"""
    member = db.query(models.TeamMember).filter(
        models.TeamMember.id == member_id
    ).first()
    if member:
        member.status = status
        db.commit()
        db.refresh(member)
    return member

def remove_team_member(db: Session, member_id: int):
    """Remove a team member"""
    member = db.query(models.TeamMember).filter(
        models.TeamMember.id == member_id
    ).first()
    if member:
        db.delete(member)
        db.commit()
        return True
    return False
# ============================================================================
# ✅ FEATURE 1: SESSION RENAME
# ============================================================================
def rename_session(db: Session, session_id: int, new_name: str):
    """
    Rename a session's display name.
    
    Args:
        db: Database session
        session_id: ID of the session to rename
        new_name: New display name (max 100 chars, can be empty string for null)
    
    Returns:
        Updated ReviewSession object or None if not found
    """
    session = db.query(models.ReviewSession).filter(
        models.ReviewSession.id == session_id
    ).first()
    
    if session:
        # Set to None if empty, otherwise trim to 100 chars
        session.session_name = new_name[:100] if new_name.strip() else None
        db.commit()
        db.refresh(session)
    
    return session


# ============================================================================
# ✅ FEATURE 2: ERROR LOGGING
# ============================================================================
def log_api_error(
    db: Session,
    error_type: str,
    error_code: int,
    error_message: str,
    user_id: int = None,
    session_id: int = None,
    file_name: str = None,
    language: str = None,
    technical_details: str = None
):
    """
    Log an API error to the database for tracking and analytics.
    
    Args:
        db: Database session
        error_type: Type of error (e.g., "RESOURCE_EXHAUSTED", "TIMEOUT")
        error_code: HTTP error code (e.g., 429, 504)
        error_message: User-friendly error message
        user_id: Optional user who encountered the error
        session_id: Optional session where error occurred
        file_name: Optional file being reviewed when error occurred
        language: Optional programming language
        technical_details: Optional technical error details
    
    Returns:
        Created ErrorLog object
    """
    error_log = models.ErrorLog(
        user_id=user_id,
        session_id=session_id,
        error_type=error_type,
        error_code=error_code,
        file_name=file_name,
        language=language,
        error_message=error_message,
        technical_details=technical_details
    )
    db.add(error_log)
    db.commit()
    db.refresh(error_log)
    return error_log


def get_error_metrics(db: Session, user_id: int, days: int = 30):
    """
    Get error metrics for a user over the specified time period.
    Returns error counts grouped by error type.
    
    Args:
        db: Database session
        user_id: User ID to get metrics for
        days: Number of days to look back (default 30)
    
    Returns:
        List of dicts with error_type and count
        Example: [{"error_type": "RESOURCE_EXHAUSTED", "count": 15}, ...]
    """
    from sqlalchemy import func
    
    since_date = datetime.utcnow() - timedelta(days=days)
    
    # Group errors by type and count them
    error_counts = db.query(
        models.ErrorLog.error_type,
        func.count(models.ErrorLog.id).label('count')
    ).filter(
        models.ErrorLog.user_id == user_id,
        models.ErrorLog.occurred_at >= since_date
    ).group_by(models.ErrorLog.error_type).all()
    
    return [
        {"error_type": err.error_type, "count": err.count}
        for err in error_counts
    ]


# ============================================================================
# ✅ FEATURE 3: PATTERN LEARNING
# ============================================================================
def update_user_feedback_pattern(
    db: Session,
    user_id: int,
    suggestion: dict,
    action: str  # 'accepted' or 'rejected'
):
    """
    Update user's feedback pattern based on their action (accept/reject).
    This is the CORE of the learning system.
    
    After a user accepts/rejects a suggestion 2+ times, the system learns
    their preference and automatically filters similar suggestions in the future.
    
    Args:
        db: Database session
        user_id: User ID
        suggestion: Dict with suggestion details (must have pattern_fingerprint)
        action: Either 'accepted' or 'rejected'
    
    Returns:
        Updated or created UserFeedbackPattern object
    """
    # Get the pattern fingerprint (generated by gemini_client)
    pattern_hash = suggestion.get("pattern_fingerprint")
    
    if not pattern_hash:
        # Fallback: generate from suggestion if not present
        from app.gemini_client import generate_suggestion_fingerprint
        pattern_hash = generate_suggestion_fingerprint(suggestion)
    
    # Determine suggestion type
    suggestion_type = suggestion.get("severity", "unknown")
    
    # Find existing pattern or create new
    pattern = db.query(models.UserFeedbackPattern).filter(
        models.UserFeedbackPattern.user_id == user_id,
        models.UserFeedbackPattern.pattern_hash == pattern_hash
    ).first()
    
    if not pattern:
        # Create new pattern entry
        pattern = models.UserFeedbackPattern(
            user_id=user_id,
            suggestion_type=suggestion_type,
            pattern_hash=pattern_hash,
            total_occurrences=0,
            accepted_count=0,
            rejected_count=0,
            acceptance_rate=0
        )
        db.add(pattern)
    
    # Update counts based on action
    pattern.total_occurrences += 1
    
    if action == 'accepted':
        pattern.accepted_count += 1
    elif action == 'rejected':
        pattern.rejected_count += 1
    
    # Recalculate acceptance rate (0-100%)
    if pattern.total_occurrences > 0:
        pattern.acceptance_rate = int(
            (pattern.accepted_count / pattern.total_occurrences) * 100
        )
    
    pattern.updated_at = datetime.now(timezone.utc)
    
    db.commit()
    db.refresh(pattern)
    
    # Log learning activity for debugging
    print(f"[LEARNING] Updated pattern for user {user_id}:")
    print(f"  - Pattern Hash: {pattern_hash[:8]}...")
    print(f"  - Type: {suggestion_type}")
    print(f"  - Acceptance Rate: {pattern.acceptance_rate}%")
    print(f"  - Total: {pattern.total_occurrences}, Accepted: {pattern.accepted_count}, Rejected: {pattern.rejected_count}")
    
    return pattern


def get_user_learning_stats(db: Session, user_id: int):
    """
    Get statistics about user's learned preferences.
    Shows which patterns they consistently accept or reject.
    
    Args:
        db: Database session
        user_id: User ID
    
    Returns:
        Dict with learning statistics including:
        - total_patterns: Total number of tracked patterns
        - learned_preferences: Patterns user has rejected 2+ times (will be filtered)
        - positive_patterns: Patterns user has accepted 2+ times
        - patterns: List of all patterns with details
    """
    patterns = db.query(models.UserFeedbackPattern).filter(
        models.UserFeedbackPattern.user_id == user_id
    ).all()
    
    # Categorize patterns by user preference
    highly_rejected = [
        p for p in patterns 
        if p.rejected_count >= 2 and p.acceptance_rate < 30
    ]
    
    highly_accepted = [
        p for p in patterns 
        if p.accepted_count >= 2 and p.acceptance_rate > 70
    ]
    
    return {
        "total_patterns": len(patterns),
        "learned_preferences": len(highly_rejected),  # These will be filtered out
        "positive_patterns": len(highly_accepted),     # User likes these
        "patterns": [
            {
                "type": p.suggestion_type,
                "acceptance_rate": p.acceptance_rate,
                "total": p.total_occurrences,
                "accepted": p.accepted_count,
                "rejected": p.rejected_count,
                "will_be_filtered": p.rejected_count >= 2 and p.acceptance_rate < 30
            }
            for p in patterns
        ]
    }
def get_session_suggestions(db, session_id: int):
    """Get suggestions with error_code inferred if missing."""
    suggestions = db.query(models.Suggestion).filter(
        models.Suggestion.session_id == session_id
    ).all()
    
    # ✅ POST-PROCESS: Infer error_code if None/null
    for sug in suggestions:
        if not sug.error_code:
            # Infer from message
            message_lower = sug.message.lower() if sug.message else ""
            
            if any(word in message_lower for word in ['parenthes', 'syntax', 'compile']):
                sug.error_code = 'SYNTAX_ERROR'
            elif any(word in message_lower for word in ['division', 'zero', 'divisor']):
                sug.error_code = 'DIVISION_BY_ZERO'
            elif any(word in message_lower for word in ['index', 'bounds', 'array']):
                sug.error_code = 'INDEX_ERROR'
            elif sug.severity == 'error':
                sug.error_code = 'RUNTIME_ERROR'
            else:
                sug.error_code = 'CODE_SMELL'
    
    return suggestions
