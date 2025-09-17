from sqlalchemy import Column, Integer, Text, ForeignKey, DateTime, func, Boolean, String
from sqlalchemy.orm import relationship
from app.database import Base

# ---------------------------
# USER + TEAM MODELS
# ---------------------------

class User(Base):
    __tablename__ = "users"  # ✅ CORRECTED

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String, unique=True, index=True, nullable=False)
    email = Column(String, unique=True, index=True, nullable=False)
    hashed_password = Column(String, nullable=False)
    is_active = Column(Boolean, default=True)

    # relationships
    memberships = relationship("TeamMembership", back_populates="user")
    submissions = relationship("CodeSubmission", back_populates="user")

class Team(Base):
    __tablename__ = "teams"  # ✅ CORRECTED

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, unique=True, index=True, nullable=False)
    created_by = Column(Integer, ForeignKey("users.id"))

    # relationships
    members = relationship("TeamMembership", back_populates="team")

class TeamMembership(Base):
    __tablename__ = "team_memberships"  # ✅ CORRECTED

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    team_id = Column(Integer, ForeignKey("teams.id"), nullable=False)
    role = Column(String, default="member")

    # relationships
    user = relationship("User", back_populates="memberships")
    team = relationship("Team", back_populates="members")

class CodeSubmission(Base):
    __tablename__ = "code_submission"  # ✅ CORRECTED

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False) # ✅ CORRECTED (Added ForeignKey)
    project_id = Column(Integer, nullable=False)
    code = Column(Text, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    # relationships
    reviews = relationship("Review", back_populates="submission")
    user = relationship("User", back_populates="submissions")

class Review(Base):
    __tablename__ = "review"  # ✅ CORRECTED

    id = Column(Integer, primary_key=True, index=True)
    submission_id = Column(Integer, ForeignKey("code_submission.id"))
    review_text = Column(Text, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    feedback = Column(Boolean, nullable=True)
    instruction = Column(Text, nullable=True)

    # relationships
    submission = relationship("CodeSubmission", back_populates="reviews")

