# app/api/teams.py
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app import models, schemas
from app.database import get_db
from app.api.auth import get_current_user

router = APIRouter(prefix="/teams", tags=["Teams & Roles"])


# ---------------------------
# CREATE TEAM (creator = lead)
# ---------------------------
@router.post("/", response_model=schemas.TeamOut, status_code=201)
def create_team(
    team_in: schemas.TeamCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Create a new team. Creator becomes the lead."""
    existing = db.query(models.Team).filter(models.Team.name == team_in.name).first()
    if existing:
        raise HTTPException(status_code=400, detail="Team name already exists")

    team = models.Team(name=team_in.name, created_by=current_user.id)
    db.add(team)
    db.commit()
    db.refresh(team)

    membership = models.TeamMembership(user_id=current_user.id, team_id=team.id, role="lead")
    db.add(membership)
    db.commit()

    return team


# ---------------------------
# JOIN TEAM (becomes member)
# ---------------------------
@router.post("/{team_id}/join", response_model=schemas.TeamMembershipOut)
def join_team(
    team_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Join an existing team as a member"""
    team = db.query(models.Team).filter(models.Team.id == team_id).first()
    if not team:
        raise HTTPException(status_code=404, detail="Team not found")

    existing = (
        db.query(models.TeamMembership)
        .filter_by(team_id=team_id, user_id=current_user.id)
        .first()
    )
    if existing:
        raise HTTPException(status_code=400, detail="Already a member")

    membership = models.TeamMembership(user_id=current_user.id, team_id=team_id, role="member")
    db.add(membership)
    db.commit()
    db.refresh(membership)

    return membership


# ---------------------------
# LEAVE TEAM (except lead)
# ---------------------------
@router.post("/{team_id}/leave")
def leave_team(
    team_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Leave a team (lead must transfer before leaving)"""
    membership = (
        db.query(models.TeamMembership)
        .filter_by(team_id=team_id, user_id=current_user.id)
        .first()
    )
    if not membership:
        raise HTTPException(status_code=404, detail="Not a member")

    if membership.role == "lead":
        raise HTTPException(
            status_code=403,
            detail="Lead must transfer leadership before leaving",
        )

    db.delete(membership)
    db.commit()
    return {"detail": "Left team successfully"}


# ---------------------------
# DASHBOARD (restricted to lead)
# ---------------------------
@router.get("/{team_id}/dashboard")
def team_dashboard(
    team_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Dashboard: Only accessible to team lead"""
    membership = (
        db.query(models.TeamMembership)
        .filter_by(team_id=team_id, user_id=current_user.id)
        .first()
    )
    if not membership or membership.role != "lead":
        raise HTTPException(status_code=403, detail="Lead access required")

    team = db.query(models.Team).filter_by(id=team_id).first()
    members = db.query(models.TeamMembership).filter_by(team_id=team_id).all()

    return {
        "team_id": team.id,
        "team_name": team.name,
        "members": [{"user_id": m.user_id, "role": m.role} for m in members],
    }
