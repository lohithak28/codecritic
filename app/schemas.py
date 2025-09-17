# app/schemas.py
from pydantic import BaseModel
from typing import Optional
from datetime import datetime


# schemas.py
from pydantic import BaseModel, EmailStr
from typing import Optional, List


# ---------------------------
# USER SCHEMAS
# ---------------------------

class UserBase(BaseModel):
    username: str
    email: EmailStr


class UserCreate(UserBase):
    password: str   # plain password only for signup


class UserLogin(BaseModel):
    username: str
    password: str


class UserOut(UserBase):
    id: int
    is_active: bool

    class Config:
        orm_mode = True


# ---------------------------
# TEAM SCHEMAS
# ---------------------------

class TeamBase(BaseModel):
    name: str


class TeamCreate(TeamBase):
    pass


class TeamOut(TeamBase):
    id: int
    created_by: int

    class Config:
        orm_mode = True


class TeamMembershipOut(BaseModel):
    user_id: int
    team_id: int
    role: str

    class Config:
        orm_mode = True


# ---------------------------
# AUTH / TOKEN SCHEMAS
# ---------------------------

class Token(BaseModel):
    access_token: str
    refresh_token: Optional[str] = None
    token_type: str = "bearer"


class TokenPayload(BaseModel):
    sub: Optional[str] = None  # username
    user_id: Optional[int] = None
    exp: Optional[int] = None

# Request schema (for submission or feedback)
class SubmitOrFeedback(BaseModel):
    # Case 1: submitting code
    user_id: Optional[int] = None
    project_id: Optional[int] = None
    code: Optional[str] = None
    instruction: Optional[str] = None

    # Case 2: giving feedback
    review_id: Optional[int] = None
    feedback: Optional[bool] = None

     # ADD new detailed feedback fields
    feedback_detailed: Optional[str] = None  # "accepted", "rejected", "modified"
    feedback_reason: Optional[str] = None    # Optional reason

# Response schema - field names must match your Review model
class ReviewOut(BaseModel):
    id: int                              # Changed from review_id
    submission_id: int
    review_text: str                     # Changed from review
    instruction: Optional[str] = None
    feedback: Optional[bool] = None
    #feedback_detailed: Optional[str] = None  # ADD this
    #suggestion_type: Optional[str] = None    # ADD this
    created_at: datetime                 # Add this field from your model

    class Config:
        from_attributes = True


# ============================================================================
# NEW SCHEMAS FOR FILE UPLOAD AND TEXT INPUT (ADD THESE BELOW)
# ============================================================================

# For file upload endpoint
class FileReviewRequest(BaseModel):
    user_id: int
    project_id: int
    instruction: str = ""

# For text input endpoint  
class TextReviewRequest(BaseModel):
    code: str
    user_id: int
    project_id: int
    instruction: str = ""
    filename: Optional[str] = None  # For language detection hints
    language: Optional[str] = None  # Optional language override

# Enhanced response with language detection info
class ReviewOutEnhanced(BaseModel):
    id: int
    submission_id: int
    review_text: str
    instruction: Optional[str] = None
    feedback: Optional[bool] = None
    detected_language: Optional[str] = None  # NEW: Shows what language was detected
    created_at: datetime
    
    class Config:
        from_attributes = True

# Simple response for quick testing (minimal fields)
class ReviewOutSimple(BaseModel):
    id: int
    review_text: str
    detected_language: Optional[str] = None
    
    class Config:
        from_attributes = True