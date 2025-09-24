from pydantic import BaseModel, EmailStr
from typing import Optional, List
from datetime import datetime

class UserBase(BaseModel):
    email: EmailStr
    
class UserCreate(UserBase):
    password: str
    username: Optional[str] = None
    full_name: Optional[str] = None

class UserOut(UserBase):
    id: int
    username: Optional[str] = None
    
    class Config:
        from_attributes = True

class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"

class ProjectCreate(BaseModel):
    name: str
    repo_url: Optional[str] = None

class ProjectOut(BaseModel):
    id: int
    name: str
    repo_url: Optional[str] = None
    owner_id: int

    class Config:
        from_attributes = True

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

class SuggestionOut(BaseModel):
    id: int
    message: str
    severity: str
    line_number: Optional[int] = None
    suggested_code: Optional[str] = None
    explanation: Optional[str] = None
    state: Optional[str] = "pending"

    class Config:
        from_attributes = True

class SuggestionAction(BaseModel):
    action: str
    comment: Optional[str] = None