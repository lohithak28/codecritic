from sqlalchemy.orm import Session
from datetime import datetime, timedelta, timezone
from passlib.context import CryptContext
from . import models

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

def verify_password(plain_password, hashed_password):
    return pwd_context.verify(plain_password, hashed_password)

def get_password_hash(password):
    return pwd_context.hash(password)

# User CRUD operations
def get_user(db: Session, user_id: int):
    return db.query(models.User).filter(models.User.id == user_id).first()

def get_user_by_email(db: Session, email: str):
    return db.query(models.User).filter(models.User.email == email).first()

def get_user_by_username(db: Session, username: str):
    return db.query(models.User).filter(models.User.username == username).first()

def get_user_by_google_id(db: Session, google_id: str):
    return db.query(models.User).filter(models.User.google_id == google_id).first()

def create_user_with_verification(db: Session, email: str, hashed_password: str, username: str, full_name: str, verification_code: str):
    """Create a new user requiring email verification"""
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
    """Create user from Google OAuth"""
    db_user = models.User(
        email=email,
        username=username,
        hashed_password=None,  # No password for Google users
        google_id=google_id,
        full_name=full_name,
        is_verified=True,  # Google accounts are pre-verified
        verification_code=None,
        verification_code_created_at=None
    )
    db.add(db_user)
    db.commit()
    db.refresh(db_user)
    return db_user

def verify_user_email_by_code(db: Session, email: str, verification_code: str):
    """Verify user email with verification code"""
    user = db.query(models.User).filter(models.User.email == email).first()
    
    if not user:
        return None
    
    # Check if code matches and is not expired (10 minutes)
    if user.verification_code != verification_code:
        return None
    
    if user.verification_code_created_at:
        expiry_time = user.verification_code_created_at + timedelta(minutes=10)
        
        # Make the current time timezone-aware by setting the UTC timezone
        now = datetime.now(timezone.utc)
        
        # Ensure expiry_time is also timezone-aware for a valid comparison
        if expiry_time.tzinfo is None:
            expiry_time = expiry_time.replace(tzinfo=timezone.utc)
            
        if now > expiry_time:
            return None
    
    # Verify the user
    user.is_verified = True
    user.verification_code = None  # Clear the code
    user.verification_code_created_at = None
    
    db.commit()
    db.refresh(user)
    return user

def update_verification_code(db: Session, user_id: int, new_code: str):
    """Update verification code for resending"""
    user = db.query(models.User).filter(models.User.id == user_id).first()
    if user:
        user.verification_code = new_code
        user.verification_code_created_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(user)
    return user

def authenticate_user_by_email(db: Session, email: str, password: str):
    """Authenticate a user by email and password"""
    user = get_user_by_email(db, email)
    if user and user.hashed_password and verify_password(password, user.hashed_password):
        return user
    return None

# Project CRUD operations
def create_project(db: Session, name: str, repo_url: str, owner_id: int):
    db_project = models.Project(
        name=name,
        repo_url=repo_url,
        owner_id=owner_id
    )
    db.add(db_project)
    db.commit()
    db.refresh(db_project)
    return db_project

# Review Session CRUD operations
def create_review_session(db: Session, project_id: int, initiator_id: int, branch: str = "main"):
    db_session = models.ReviewSession(
        project_id=project_id,
        initiator_id=initiator_id,
        branch=branch,
        status="pending"
    )
    db.add(db_session)
    db.commit()
    db.refresh(db_session)
    return db_session

def add_file_blob(db: Session, session_id: int, path: str, language: str, content: str, lines_count: int):
    db_file = models.FileBlob(
        session_id=session_id,
        path=path,
        language=language,
        content=content,
        lines_count=lines_count
    )
    db.add(db_file)
    db.commit()
    db.refresh(db_file)
    return db_file

# Suggestion CRUD operations
def bulk_create_suggestions(db: Session, suggestions_data: list):
    suggestions = []
    for suggestion_data in suggestions_data:
        db_suggestion = models.Suggestion(
            file_id=suggestion_data.get("file_id"),
            line_number=suggestion_data.get("line_number", 1),
            message=suggestion_data.get("message", ""),
            severity=suggestion_data.get("severity", "info"),
            suggested_code=suggestion_data.get("suggested_code"),
            explanation=suggestion_data.get("explanation")
        )
        suggestions.append(db_suggestion)
    
    db.add_all(suggestions)
    db.commit()
    
    for suggestion in suggestions:
        db.refresh(suggestion)
    
    return suggestions

def get_suggestions_for_session(db: Session, session_id: int):
    return db.query(models.Suggestion).join(models.FileBlob).filter(
        models.FileBlob.session_id == session_id
    ).all()

def apply_suggestion_action(db: Session, suggestion_id: int, user_id: int, action: str, comment: str = ""):
    suggestion = db.query(models.Suggestion).filter(models.Suggestion.id == suggestion_id).first()
    if suggestion:
        suggestion.state = action  # "accepted" or "rejected"
        db.commit()
        db.refresh(suggestion)
    return suggestion