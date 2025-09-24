# app/models.py
from sqlalchemy import Boolean, Column, Integer, String, DateTime, ForeignKey, Text
from sqlalchemy.sql import func
from sqlalchemy.orm import relationship
from .database import Base

class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String, unique=True, index=True)
    username = Column(String, unique=True, index=True)
    hashed_password = Column(String, nullable=True)  # Made nullable for Google users
    
    # Email verification fields
    is_verified = Column(Boolean, default=False)
    verification_code = Column(String, nullable=True)
    verification_code_created_at = Column(DateTime(timezone=True), nullable=True)
    
    # Google OAuth fields
    google_id = Column(String, unique=True, nullable=True, index=True)
    full_name = Column(String, nullable=True)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
    
    # Relationships (if you have other models)
    projects = relationship("Project", back_populates="owner")

class Project(Base):
    __tablename__ = "projects"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, index=True)
    repo_url = Column(String, nullable=True)
    owner_id = Column(Integer, ForeignKey("users.id"))
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    
    # Relationships
    owner = relationship("User", back_populates="projects")
    review_sessions = relationship("ReviewSession", back_populates="project")

class ReviewSession(Base):
    __tablename__ = "review_sessions"

    id = Column(Integer, primary_key=True, index=True)
    project_id = Column(Integer, ForeignKey("projects.id"))
    initiator_id = Column(Integer, ForeignKey("users.id"))
    branch = Column(String, default="main")
    status = Column(String, default="pending")  # pending, in_progress, completed
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    
    # Relationships
    project = relationship("Project", back_populates="review_sessions")
    initiator = relationship("User")
    files = relationship("FileBlob", back_populates="session")

class FileBlob(Base):
    __tablename__ = "file_blobs"

    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(Integer, ForeignKey("review_sessions.id"))
    path = Column(String)
    language = Column(String)
    content = Column(Text)
    lines_count = Column(Integer, default=0)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    
    # Relationships
    session = relationship("ReviewSession", back_populates="files")
    suggestions = relationship("Suggestion", back_populates="file")

class Suggestion(Base):
    __tablename__ = "suggestions"

    id = Column(Integer, primary_key=True, index=True)
    file_id = Column(Integer, ForeignKey("file_blobs.id"))
    line_number = Column(Integer)
    message = Column(Text)
    severity = Column(String, default="info")  # info, warning, error
    state = Column(String, default="pending")  # pending, accepted, rejected
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    
    # Relationships
    file = relationship("FileBlob", back_populates="suggestions")