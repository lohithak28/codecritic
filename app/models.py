# app/models.py
from sqlalchemy import (
    Boolean, Column, Integer, String, DateTime, ForeignKey, Text, JSON, Enum
)
from sqlalchemy.sql import func
from sqlalchemy.orm import relationship
from .database import Base
import enum

# --------------------------
# User Model
# --------------------------
class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String, unique=True, index=True)
    username = Column(String, unique=True, index=True)
    hashed_password = Column(String, nullable=True)
    full_name = Column(String, nullable=True)

    # Email verification
    is_verified = Column(Boolean, default=False)
    verification_code = Column(String, nullable=True)
    verification_code_created_at = Column(DateTime(timezone=True), nullable=True)

    # Google OAuth
    google_id = Column(String, unique=True, nullable=True, index=True)

    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    # Relationships
    projects = relationship("Project", back_populates="owner")
    suggestions = relationship("Suggestion", back_populates="user")
    feedback_patterns = relationship("UserFeedbackPattern", back_populates="user")
    led_teams = relationship("Team", back_populates="leader")
    team_memberships = relationship("TeamMember", back_populates="user")
    error_logs = relationship("ErrorLog", back_populates="user")

# --------------------------
# Project Model
# --------------------------
class Project(Base):
    __tablename__ = "projects"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, index=True)
    repo_url = Column(String, nullable=True)
    description = Column(Text, nullable=True)
    owner_id = Column(Integer, ForeignKey("users.id"))

    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    # Relationships
    owner = relationship("User", back_populates="projects")
    review_sessions = relationship("ReviewSession", back_populates="project")

# --------------------------
# Review Session Model
# --------------------------
class SessionStatus(enum.Enum):
    ACTIVE = "active"
    COMPLETED = "completed"
    FAILED = "failed"

class ReviewSession(Base):
    __tablename__ = "review_sessions"

    id = Column(Integer, primary_key=True, index=True)
    project_id = Column(Integer, ForeignKey("projects.id"))
    initiator_id = Column(Integer, ForeignKey("users.id"))
    branch = Column(String, default="main")
    status = Column(Enum(SessionStatus), default=SessionStatus.ACTIVE)
    session_name = Column(String(100), nullable=True)  # ✅ FEATURE 1: Optional display name
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
    closed_at = Column(DateTime(timezone=True), nullable=True)

    # Relationships
    project = relationship("Project", back_populates="review_sessions")
    initiator = relationship("User")
    submissions = relationship("CodeSubmission", back_populates="session")
    files = relationship("FileBlob", back_populates="session")
    suggestions = relationship("Suggestion", back_populates="session")
    peer_reviewers = relationship("PeerReviewer", back_populates="session")
    error_logs = relationship("ErrorLog", back_populates="session")

class ReviewResult(Base):
    __tablename__ = "review_results"

    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(Integer, ForeignKey("review_sessions.id"))
    submission_id = Column(Integer)
    file_id = Column(Integer, ForeignKey("file_blobs.id"), nullable=True)
    suggestions = Column(JSON)
    review_text = Column(Text, nullable=True)

    # Relationships
    session = relationship("ReviewSession", backref="review_results")
    file = relationship("FileBlob", backref="review_results")

# --------------------------
# Review Model
# --------------------------
class Review(Base):
    __tablename__ = "reviews"

    id = Column(Integer, primary_key=True, index=True)
    submission_id = Column(Integer, ForeignKey("code_submissions.id"))
    review_text = Column(Text, nullable=False)
    instruction = Column(Text, nullable=True)
    feedback = Column(Boolean, nullable=True)
    feedback_detailed = Column(Text, nullable=True)
    feedback_reason = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    # Relationships
    submission = relationship("CodeSubmission", backref="reviews")

# --------------------------
# Code Submission Model
# --------------------------
class CodeSubmission(Base):
    __tablename__ = "code_submissions"

    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(Integer, ForeignKey("review_sessions.id"), nullable=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    project_id = Column(Integer, ForeignKey("projects.id"), nullable=True)

    submission_type = Column(String)
    submission_order = Column(Integer, default=1)
    submission_metadata = Column(JSON, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    # Relationships
    session = relationship("ReviewSession", back_populates="submissions")
    files = relationship("FileBlob", back_populates="submission")
    suggestions = relationship("Suggestion", back_populates="submission")
    user = relationship("User", backref="submissions")
    project = relationship("Project", backref="submissions")

# --------------------------
# File Blob Model
# --------------------------
class FileBlob(Base):
    __tablename__ = "file_blobs"

    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(Integer, ForeignKey("review_sessions.id"))
    submission_id = Column(Integer, ForeignKey("code_submissions.id"), nullable=True)
    path = Column(String)
    language = Column(String)
    content = Column(Text)
    lines_count = Column(Integer, default=0)
    file_size = Column(Integer, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    # Relationships
    session = relationship("ReviewSession", back_populates="files")
    submission = relationship("CodeSubmission", back_populates="files")
    suggestions = relationship("Suggestion", back_populates="file")

# --------------------------
# Suggestion Model
# --------------------------
class RejectionReason(enum.Enum):
    incorrect_suggestion = "incorrect_suggestion"
    not_applicable = "not_applicable"
    prefer_current_code = "prefer_current_code"
    style_preference = "style_preference"
    performance_concern = "performance_concern"
    readability_issue = "readability_issue"
    context_missing = "context_missing"
    false_positive = "false_positive"

class SuggestionState(enum.Enum):
    pending = "pending"
    accepted = "accepted"
    rejected = "rejected"

class Suggestion(Base):
    __tablename__ = "suggestions"

    id = Column(Integer, primary_key=True, index=True)
    file_id = Column(Integer, ForeignKey("file_blobs.id"))
    submission_id = Column(Integer, ForeignKey("code_submissions.id"), nullable=True)
    session_id = Column(Integer, ForeignKey("review_sessions.id"), nullable=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    line_number = Column(Integer)
    message = Column(Text)
    severity = Column(String, default="info")
    suggested_code = Column(Text, nullable=True)
    original_code = Column(Text, nullable=True)
    explanation = Column(Text, nullable=True)
    state = Column(Enum(SuggestionState), default=SuggestionState.pending)
    rejection_reason = Column(Enum(RejectionReason), nullable=True)
    rejection_comment = Column(Text, nullable=True)
    error_code = Column(String, nullable=True)
    feedback_timestamp = Column(DateTime(timezone=True), nullable=True)
    pattern_fingerprint = Column(String(64), nullable=True, index=True)  # ✅ FEATURE 3: For pattern matching
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    # Relationships
    file = relationship("FileBlob", back_populates="suggestions")
    submission = relationship("CodeSubmission", back_populates="suggestions")
    session = relationship("ReviewSession", back_populates="suggestions")
    user = relationship("User", back_populates="suggestions")

# --------------------------
# Peer Reviewer Model
# --------------------------
class PeerReviewer(Base):
    __tablename__ = "peer_reviewers"

    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(Integer, ForeignKey("review_sessions.id"))
    user_id = Column(Integer, ForeignKey("users.id"))
    status = Column(String, default="pending")
    continue_to_next = Column(Boolean, default=False)
    added_at = Column(DateTime(timezone=True), server_default=func.now())

    # Relationships
    session = relationship("ReviewSession", back_populates="peer_reviewers")
    user = relationship("User")

# --------------------------
# User Feedback Pattern Model
# --------------------------
class UserFeedbackPattern(Base):
    __tablename__ = "user_feedback_patterns"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    suggestion_type = Column(String(100))
    pattern_hash = Column(String(64), index=True)  # ✅ FEATURE 3: MD5 hash of pattern
    acceptance_rate = Column(Integer, default=0)
    total_occurrences = Column(Integer, default=0)
    accepted_count = Column(Integer, default=0)
    rejected_count = Column(Integer, default=0)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    # Relationships
    user = relationship("User", back_populates="feedback_patterns")

# --------------------------
# ✅ FEATURE 2: Error Log Model (NEW)
# --------------------------
class ErrorLog(Base):
    __tablename__ = "error_logs"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    session_id = Column(Integer, ForeignKey("review_sessions.id"), nullable=True)
    error_type = Column(String(50), index=True)  # e.g., "RESOURCE_EXHAUSTED"
    error_code = Column(Integer)  # e.g., 429
    file_name = Column(String(255), nullable=True)
    language = Column(String(50), nullable=True)
    error_message = Column(Text, nullable=True)
    technical_details = Column(Text, nullable=True)
    occurred_at = Column(DateTime(timezone=True), server_default=func.now())

    # Relationships
    user = relationship("User", back_populates="error_logs")
    session = relationship("ReviewSession", back_populates="error_logs")

# --------------------------
# Team Model
# --------------------------
class Team(Base):
    __tablename__ = "teams"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    leader_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    # Relationships
    leader = relationship("User", back_populates="led_teams")
    members = relationship("TeamMember", back_populates="team", cascade="all, delete-orphan")

# --------------------------
# Team Member Model
# --------------------------
class TeamMember(Base):
    __tablename__ = "team_members"

    id = Column(Integer, primary_key=True, index=True)
    team_id = Column(Integer, ForeignKey("teams.id"), nullable=False)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    status = Column(String, default="pending")
    joined_at = Column(DateTime(timezone=True), server_default=func.now())

    # Relationships
    team = relationship("Team", back_populates="members")
    user = relationship("User", back_populates="team_memberships")
