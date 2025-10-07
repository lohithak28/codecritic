# app/schemas.py
from pydantic import BaseModel, EmailStr
from typing import Optional, List, Dict, Any
from datetime import datetime
from enum import Enum

# Keep existing user schemas unchanged
class UserBase(BaseModel):
    email: EmailStr

class UserCreate(UserBase):
    password: str
    username: Optional[str] = None
    full_name: Optional[str] = None

class UserOut(UserBase):
    id: int
    username: Optional[str] = None
    full_name: Optional[str] = None
    is_verified: bool = False
    
    class Config:
        from_attributes = True

class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"

# ENHANCED: Project schemas with description
class ProjectCreate(BaseModel):
    name: str
    repo_url: Optional[str] = None
    description: Optional[str] = None

class ProjectOut(BaseModel):
    id: int
    name: str
    repo_url: Optional[str] = None
    description: Optional[str] = None
    owner_id: int
    created_at: datetime
    updated_at: datetime
    
    class Config:
        from_attributes = True

# ENHANCED: Session schemas
class SessionCreate(BaseModel):
    project_id: int
    branch: str = "main"
    session_name: Optional[str] = None

class SessionOut(BaseModel):
    id: int
    project_id: int
    initiator_id: int
    branch: str
    status: str
    session_name: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    closed_at: Optional[datetime] = None
    
    class Config:
        from_attributes = True

# ENHANCED: Code submission schemas
class SubmissionCreate(BaseModel):
    session_id: int
    submission_type: str  # text, file, folder, repo
    metadata: Optional[Dict[str, Any]] = None

class SubmissionOut(BaseModel):
    id: int
    session_id: int
    submission_type: str
    submission_order: int
    metadata: Optional[Dict[str, Any]] = None
    created_at: datetime
    
    class Config:
        from_attributes = True

# Keep existing request schemas but add new ones
class StartReviewRequest(BaseModel):
    project_id: int
    branch: str
    path: str
    language: Optional[str] = "python"
    code: str

class GithubReviewRequest(BaseModel):
    project_id: int
    branch: str
    repo_url: str

# ENHANCED: Multi-submission request schemas
class StartTextSubmission(BaseModel):
    session_id: int
    code: str
    language: Optional[str] = "python"
    path: Optional[str] = "code.py"

class StartFileSubmission(BaseModel):
    session_id: int
    # Files will be handled via FastAPI File upload

class StartRepoSubmission(BaseModel):
    session_id: int
    repo_url: str
    branch: Optional[str] = "main"

# ENHANCED: Rejection reason enum for frontend
class RejectionReasonEnum(str, Enum):
    INCORRECT_SUGGESTION = "incorrect_suggestion"
    NOT_APPLICABLE = "not_applicable"
    PREFER_CURRENT_CODE = "prefer_current_code"
    STYLE_PREFERENCE = "style_preference"
    PERFORMANCE_CONCERN = "performance_concern"
    READABILITY_ISSUE = "readability_issue"
    CONTEXT_MISSING = "context_missing"
    FALSE_POSITIVE = "false_positive"
    CUSTOM = "custom"

# ENHANCED: Suggestion schemas with rejection tracking
class SuggestionOut(BaseModel):
    id: int
    file_id: int
    submission_id: Optional[int] = None
    session_id: Optional[int] = None
    line_number: Optional[int] = None
    message: str
    severity: str
    suggested_code: Optional[str] = None
    original_code: Optional[str] = None
    explanation: Optional[str] = None
    state: str = "pending"
    rejection_reason: Optional[str] = None
    rejection_comment: Optional[str] = None
    error_code: Optional[str] = None
    feedback_timestamp: Optional[datetime] = None
    created_at: datetime
    
    class Config:
        from_attributes = True

# ENHANCED: Suggestion action with rejection details
class SuggestionAction(BaseModel):
    action: str  # "accepted" or "rejected"
    rejection_reason: Optional[RejectionReasonEnum] = None
    comment: Optional[str] = None

# File blob schema
class FileBlobOut(BaseModel):
    id: int
    session_id: int
    submission_id: Optional[int] = None
    path: str
    language: str
    lines_count: int
    file_size: Optional[int] = None
    created_at: datetime
    
    class Config:
        from_attributes = True

# Response schemas
class ProjectsResponse(BaseModel):
    projects: List[ProjectOut]

class SessionsResponse(BaseModel):
    sessions: List[SessionOut]

class SubmissionsResponse(BaseModel):
    submissions: List[SubmissionOut]

class SuggestionsResponse(BaseModel):
    suggestions: List[SuggestionOut]

class StandardResponse(BaseModel):
    message: str
    success: bool = True

# ENHANCED: Session with submission and suggestion counts
class SessionWithStats(SessionOut):
    submission_count: int = 0
    total_suggestions: int = 0
    accepted_suggestions: int = 0
    rejected_suggestions: int = 0
    pending_suggestions: int = 0

class SessionsWithStatsResponse(BaseModel):
    sessions: List[SessionWithStats]

# WebSocket message schemas
class WebSocketMessage(BaseModel):
    type: str
    data: Dict[str, Any]

class SuggestionWebSocketMessage(WebSocketMessage):
    type: str = "new_suggestion"
    data: SuggestionOut

class RejectionReasonsResponse(BaseModel):
    reasons: List[Dict[str, str]] = [
        {"value": "incorrect_suggestion", "label": "Incorrect Suggestion"},
        {"value": "not_applicable", "label": "Not Applicable to My Code"},
        {"value": "prefer_current_code", "label": "Prefer Current Implementation"},
        {"value": "style_preference", "label": "Personal Style Preference"},
        {"value": "performance_concern", "label": "Performance Concerns"},
        {"value": "readability_issue", "label": "Readability Issues"},
        {"value": "context_missing", "label": "Missing Context"},
        {"value": "false_positive", "label": "False Positive"},
        {"value": "custom", "label": "Other (Custom Reason)"},
    ]
# Add at the end of schemas.py

# ============= TEAM SCHEMAS =============

class TeamCreate(BaseModel):
    team_name: Optional[str] = None

class TeamInvite(BaseModel):
    emails: List[str]

class TeamMemberOut(BaseModel):
    id: int
    user_id: int
    name: str
    email: str
    status: str
    joined_at: datetime
    accepted: int = 0
    rejected: int = 0
    total_sessions: int = 0
    
    class Config:
        from_attributes = True

class TeamOut(BaseModel):
    id: int
    name: str
    leader: dict
    
    class Config:
        from_attributes = True

class MyTeamResponse(BaseModel):
    team: Optional[TeamOut] = None
    members: List[TeamMemberOut] = []

class TeamInvitationOut(BaseModel):
    id: int
    team_id: int
    team_name: str
    leader_name: str
    leader_email: str
    invited_at: datetime
    
    class Config:
        from_attributes = True

class TeamInvitationsResponse(BaseModel):
    invitations: List[TeamInvitationOut]

class MemberMetricsResponse(BaseModel):
    user: dict
    metrics: dict