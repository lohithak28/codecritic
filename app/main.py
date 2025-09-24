from fastapi import FastAPI, Depends, WebSocket, WebSocketDisconnect, HTTPException, UploadFile, File, Form, Body, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse
from sqlalchemy.orm import Session
import uvicorn
from .database import get_db, engine
from . import models, crud, schemas, notify
from dotenv import load_dotenv
import os
import shutil
import git
from typing import List, Optional
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
from passlib.context import CryptContext
from jose import JWTError, jwt
from datetime import datetime, timedelta
import json
import smtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
import random
import string
from google.oauth2 import id_token
from google.auth.transport import requests as google_requests
import requests as http_requests
from worker.tasks import process_review_task
from fastapi.responses import RedirectResponse
import urllib.parse
from app.notify import manager
from fastapi import Query
import secrets  # Add this line at the top

load_dotenv()

app = FastAPI(title="CodeCritic - API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000","http://127.0.0.1:3000"],  # Specific origin of your frontend
    allow_credentials=True,  # This is now allowed
    allow_methods=["*"],
    allow_headers=["*"],
)
manager = notify.manager

@app.on_event("startup")
def startup():
    models.Base.metadata.create_all(bind=engine)

# --- Authentication Setup ---
SECRET_KEY = os.getenv("SECRET_KEY", "prlpls31cc")
ALGORITHM = "HS256"
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/token")

# Email configuration
EMAIL_USER = os.getenv('EMAIL_USER')
EMAIL_PASSWORD = os.getenv('EMAIL_PASSWORD')
SMTP_SERVER = os.getenv('SMTP_SERVER', 'smtp.gmail.com')
SMTP_PORT = int(os.getenv('SMTP_PORT', 587))

# Google OAuth configuration
GOOGLE_CLIENT_ID = os.getenv('GOOGLE_CLIENT_ID')
GOOGLE_CLIENT_SECRET = os.getenv('GOOGLE_CLIENT_SECRET')

def verify_password(plain_password, hashed_password):
    return pwd_context.verify(plain_password, hashed_password)

def get_password_hash(password):
    return pwd_context.hash(password)

def create_access_token(data: dict, expires_delta: Optional[timedelta] = None):
    to_encode = data.copy()
    if expires_delta:
        expire = datetime.utcnow() + expires_delta
    else:
        expire = datetime.utcnow() + timedelta(days=7)  # 7 days like Flask version
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt

async def get_current_user(token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)):
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        user_id: int = payload.get("user_id")
        if user_id is None:
            raise HTTPException(status_code=401, detail="Invalid token")
    except JWTError:
        raise HTTPException(status_code=401, detail="Invalid token")
    user = crud.get_user(db, user_id=user_id)
    if user is None:
        raise HTTPException(status_code=401, detail="User not found")
    return user

# --- Email Utility Functions ---
def generate_verification_code():
    return ''.join(random.choices(string.digits, k=6))

def send_verification_email(email, code):
    try:
        msg = MIMEMultipart()
        msg['From'] = EMAIL_USER
        msg['To'] = email
        msg['Subject'] = "CodeCritic - Email Verification"
        
        body = f"""
        <html>
        <body>
            <h2>Welcome to CodeCritic!</h2>
            <p>Your verification code is: <strong style="font-size: 24px; color: #4f46e5;">{code}</strong></p>
            <p>This code will expire in 10 minutes.</p>
            <p>If you didn't request this verification, please ignore this email.</p>
        </body>
        </html>
        """
        
        msg.attach(MIMEText(body, 'html'))
        
        server = smtplib.SMTP(SMTP_SERVER, SMTP_PORT)
        server.starttls()
        server.login(EMAIL_USER, EMAIL_PASSWORD)
        server.send_message(msg)
        server.quit()
        
        return True
    except Exception as e:
        print(f"Error sending email: {e}")
        return False

# --- Authentication Endpoints ---
@app.post("/api/signup")
def signup(payload: dict = Body(...), db: Session = Depends(get_db)):
    """
    Handle user signup with email verification
    """
    name = payload.get("name")
    email = payload.get("email")
    password = payload.get("password")
    confirm_password = payload.get("confirmPassword")
    username = payload.get("username")

    if not all([name, email, password, confirm_password]):
        raise HTTPException(status_code=400, detail="All fields are required")
    
    if password != confirm_password:
        raise HTTPException(status_code=400, detail="Passwords do not match")

    db_user = crud.get_user_by_email(db, email=email)
    if db_user:
        raise HTTPException(status_code=400, detail="Email already registered")
    db_username = crud.get_user_by_username(db, username=name)
    if db_username:
        raise HTTPException(status_code=400, detail="name already registered")

    if not username:
        username = email.split("@")[0]
    
    counter = 1
    original_username = username
    while crud.get_user_by_username(db, username):
        username = f"{original_username}{counter}"
        counter += 1

    verification_code = generate_verification_code()
    
    if not send_verification_email(email, verification_code):
        raise HTTPException(status_code=500, detail="Failed to send verification email")
    
    hashed_password = get_password_hash(password)
    user = crud.create_user_with_verification(
        db, 
        email=email, 
        hashed_password=hashed_password, 
        username=username,
        full_name=name,
        verification_code=verification_code
    )

    return {
        "message": "Verification code sent to your email",
        "email": email
    }

@app.post("/api/verify-email")
def verify_email(payload: dict = Body(...), db: Session = Depends(get_db)):
    """
    Verify email with code and complete registration
    """
    email = payload.get("email")
    code = payload.get("code")
    
    if not email or not code:
        raise HTTPException(status_code=400, detail="Email and code are required")
    
    user = crud.verify_user_email_by_code(db, email, code)
    
    if not user:
        raise HTTPException(status_code=400, detail="Invalid or expired verification code")
    
    access_token = create_access_token(data={"user_id": user.id})
    
    return {
        "message": "Email verified successfully",
        "access_token": access_token,
        "token_type": "bearer",
        "user": {
            "id": user.id,
            "name": user.full_name or user.username,
            "email": user.email,
            "username": user.username
        }
    }

@app.post("/api/login")
def login(payload: dict = Body(...), db: Session = Depends(get_db)):
    """
    Handle regular email/password login
    """
    email = payload.get("email")
    password = payload.get("password")
    
    if not email or not password:
        raise HTTPException(status_code=400, detail="Email and password are required")
    
    user = crud.authenticate_user_by_email(db, email, password)
    if not user:
        raise HTTPException(status_code=401, detail="Invalid email or password")
    
    if not user.is_verified:
        raise HTTPException(status_code=401, detail="Please verify your email first")
    
    access_token = create_access_token(data={"user_id": user.id})
    
    return {
        "message": "Login successful",
        "access_token": access_token,
        "token_type": "bearer",
        "user": {
            "id": user.id,
            "name": user.full_name or user.username,
            "email": user.email,
            "username": user.username
        }
    }

@app.post("/api/forgot-password")
def forgot_password(payload: dict = Body(...), db: Session = Depends(get_db)):
    """
    Handle forgot password request by sending a reset link (placeholder)
    """
    email = payload.get("email")

    if not email:
        raise HTTPException(status_code=400, detail="Email is required")

    user = crud.get_user_by_email(db, email)
    if not user:
        # Don't reveal if user doesn't exist for security
        return {"message": "If an account with that email exists, a password reset link has been sent."}
    
    # In a real app, you would generate a password reset token and send an email here.
    # For now, we'll just return a success message.
    print(f"Password reset requested for {email}. (Note: No email was actually sent)")

    return {"message": "Password reset link sent successfully"}


@app.get("/api/auth/google")
def google_login(request: Request):
    """
    Initiate Google OAuth login (v2 endpoint, proper parameters)
    """
    try:
        # Use 127.0.0.1 for consistency
        redirect_uri = "http://127.0.0.1:8000/api/auth/google/callback"

        if not GOOGLE_CLIENT_ID:
            raise HTTPException(status_code=500, detail="Google Client ID not configured")

        # Secure random state to prevent CSRF
        state = secrets.token_urlsafe(16)

        google_auth_url = "https://accounts.google.com/o/oauth2/v2/auth"
        params = {
            "client_id": GOOGLE_CLIENT_ID,
            "redirect_uri": redirect_uri,
            "scope": "openid email profile",
            "response_type": "code",
            "access_type": "offline",
            "prompt": "consent",
            "state": state
        }

        auth_url = f"{google_auth_url}?{urllib.parse.urlencode(params)}"

        print(f"=== Google OAuth Initiation ===")
        print(f"Client ID: {GOOGLE_CLIENT_ID}")
        print(f"Redirect URI: {redirect_uri}")
        print(f"Full Auth URL: {auth_url}")
        print(f"State: {state}")

        return RedirectResponse(url=auth_url)

    except Exception as e:
        print(f"Error in Google OAuth initiation: {e}")
        raise HTTPException(status_code=500, detail="OAuth configuration error")
@app.get("/api/auth/google/callback")
def google_callback( code: str = Query(...),
    scope: str = Query(None),
    state: str = Query(None),
    db: Session = Depends(get_db)):
    """
    Handle Google OAuth callback
    """
    try:
        # Use consistent redirect_uri - match what's in Google Cloud Console
        redirect_uri = "http://127.0.0.1:8000/api/auth/google/callback"
        
        token_url = "https://oauth2.googleapis.com/token"
        token_data = {
            "client_id": GOOGLE_CLIENT_ID,
            "client_secret": GOOGLE_CLIENT_SECRET,
            "code": code,
            "grant_type": "authorization_code",
            "redirect_uri": redirect_uri  # Use consistent URI
        }
        
        print(f"Exchanging authorization code for access token...")
        print(f"Redirect URI: {redirect_uri}")
        print(f"Client ID: {GOOGLE_CLIENT_ID}")
        
        token_response = http_requests.post(token_url, data=token_data)
        token_response.raise_for_status()
        token_json = token_response.json()
        
        if "error" in token_json:
            error_msg = token_json.get('error_description', 'Unknown error')
            print(f"Error from Google token exchange: {error_msg}")
            print(f"Full error response: {token_json}")
            return RedirectResponse(url="http://127.0.0.1:3000/login?error=google_auth_failed")
        
        access_token = token_json["access_token"]
        print("Access token received. Fetching user info...")
        
        # Use the proper Google API endpoint with Authorization header
        user_info_url = "https://www.googleapis.com/oauth2/v2/userinfo"
        headers = {"Authorization": f"Bearer {access_token}"}
        user_response = http_requests.get(user_info_url, headers=headers)
        user_response.raise_for_status()
        user_info = user_response.json()
        
        print(f"User info received: {user_info}")
        
        email = user_info.get("email")
        name = user_info.get("name")
        google_id = user_info.get("id")
        
        if not email:
            raise HTTPException(status_code=400, detail="Email not provided by Google")
        
        user = crud.get_user_by_email(db, email)
        
        if not user:
            username = email.split("@")[0]
            counter = 1
            original_username = username
            while crud.get_user_by_username(db, username):
                username = f"{original_username}{counter}"
                counter += 1
            
            user = crud.create_google_user(
                db=db,
                email=email,
                username=username,
                google_id=google_id,
                full_name=name
            )
            print(f"New user created: {user.email} (ID: {user.id})")
        else:
            if not user.google_id:
                user.google_id = google_id
                user.is_verified = True
                db.commit()
                db.refresh(user)
                print(f"Existing user updated with Google ID: {user.email}")
            else:
                print(f"Existing user logged in: {user.email}")
        
        jwt_token = create_access_token(data={"user_id": user.id})
        print(f"JWT token created for user ID: {user.id}")
        
        frontend_redirect = f"http://127.0.0.1:3000/login-success?token={jwt_token}"
        print(f"Redirecting to: {frontend_redirect}")
        
        return RedirectResponse(url=frontend_redirect)
        
    except http_requests.exceptions.HTTPError as http_err:
        print(f"HTTP error during Google OAuth: {http_err}")
        if 'token_response' in locals():
            print(f"Token response status: {token_response.status_code}")
            print(f"Token response content: {token_response.text}")
        return RedirectResponse(url="http://127.0.0.1:3000/login?error=token_exchange_failed")
    except http_requests.exceptions.RequestException as req_e:
        print(f"Request error during Google OAuth: {req_e}")
        return RedirectResponse(url="http://127.0.0.1:3000/login?error=network_error")
    except Exception as e:
        print(f"Unexpected error during Google OAuth: {e}")
        import traceback
        traceback.print_exc()
        return RedirectResponse(url="http://127.0.0.1:3000/login?error=google_auth_failed")
@app.post("/api/resend-verification")
def resend_verification(payload: dict = Body(...), db: Session = Depends(get_db)):
    """
    Resend verification code
    """
    email = payload.get("email")
    
    if not email:
        raise HTTPException(status_code=400, detail="Email is required")
    
    user = crud.get_user_by_email(db, email)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    if user.is_verified:
        raise HTTPException(status_code=400, detail="Email is already verified")
    
    verification_code = generate_verification_code()
    
    if not send_verification_email(email, verification_code):
        raise HTTPException(status_code=500, detail="Failed to send verification email")
    
    crud.update_verification_code(db, user.id, verification_code)
    
    return {"message": "Verification code sent successfully"}

@app.post("/api/token")
async def login_for_access_token(form_data: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    """
    OAuth2 compatible login endpoint
    """
    user = crud.authenticate_user(db, form_data.username, form_data.password)
    if not user:
        raise HTTPException(status_code=401, detail="Incorrect username or password")

    access_token = create_access_token(data={"user_id": user.id})
    return {"access_token": access_token, "token_type": "bearer"}

@app.get("/api/users/me")
def read_users_me(current_user: models.User = Depends(get_current_user)):
    """
    Get current user profile
    """
    return {
        "user": {
            "id": current_user.id,
            "name": current_user.full_name or current_user.username,
            "email": current_user.email,
            "username": current_user.username,
            "is_verified": current_user.is_verified,
            "created_at": current_user.created_at.isoformat() if current_user.created_at else None
        }
    }

@app.get("/api/user/profile")
def get_profile(current_user: models.User = Depends(get_current_user)):
    """
    Get user profile (Flask-compatible endpoint)
    """
    return {
        "user": {
            "id": current_user.id,
            "name": current_user.full_name or current_user.username,
            "email": current_user.email,
            "username": current_user.username,
            "is_verified": current_user.is_verified,
            "created_at": current_user.created_at.isoformat() if current_user.created_at else None
        }
    }

# --- General API Endpoints ---
@app.get("/api/health")
def health():
    return {"status": "healthy", "message": "CodeCritic API is running"}

@app.post("/api/projects", response_model=list[schemas.ProjectOut])
def create_project(payload: schemas.ProjectCreate, db: Session = Depends(get_db), current_user: models.User = Depends(get_current_user)):
    proj = crud.create_project(db, payload.name, payload.repo_url or "", owner_id=current_user.id)
    return [proj]
@app.get("/api/projects", response_model=list[schemas.ProjectOut])
def list_projects_for_user(db: Session = Depends(get_db), current_user: models.User = Depends(get_current_user)):
    projects = db.query(models.Project).filter(models.Project.owner_id == current_user.id).all()
    return projects  # simply return empty list if none
@app.get("/api/projects/{project_id}/sessions")
def list_sessions(project_id: int, db: Session = Depends(get_db), current_user: models.User = Depends(get_current_user)):
    sessions = db.query(models.ReviewSession).filter(
        models.ReviewSession.project_id == project_id
    ).all()
    return sessions


@app.options("/api/reviews/start-files")
async def options_start_review_files():
    return {"message": "CORS preflight check successful."}

# --- Review Submission Endpoints ---
@app.post("/api/reviews/start-text", response_model=dict)
def start_review_text(payload: dict = Body(...), db: Session = Depends(get_db), current_user: models.User = Depends(get_current_user)):
    """
    Start review with text/code snippet
    """
    project_id = payload.get("project_id")
    branch = payload.get("branch")
    path = payload.get("path", "snippet.py")
    language = payload.get("language") or "python"
    code = payload.get("code") or payload.get("code_text") or ""

    if not project_id or not branch or not code:
        raise HTTPException(status_code=400, detail="project_id, branch and code are required")

    session = crud.create_review_session(db, project_id, initiator_id=current_user.id, branch=branch)
    f = crud.add_file_blob(db, session.id, path, language, code, lines_count=len(code.splitlines()))

    process_review_task.delay(session.id)

    return {"session_id": session.id, "file_id": f.id, "message": "Code snippet submitted."}

@app.post("/api/reviews/start-files", response_model=dict)
async def start_review_files(
    project_id: int = Form(...),
    branch: str = Form(...),
    files: List[UploadFile] = File(...),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    """
    Start review with uploaded files
    """
    session = crud.create_review_session(db, project_id, initiator_id=current_user.id, branch=branch)
    file_ids = []
    for file in files:
        contents = await file.read()
        file_blob = crud.add_file_blob(
            db,
            session.id,
            file.filename,
            "auto",
            contents.decode("utf-8", "ignore"),
            lines_count=len(contents.splitlines())
        )
        file_ids.append(file_blob.id)

    process_review_task.delay(session.id)

    return {"session_id": session.id, "file_ids": file_ids, "message": "Files submitted."}

@app.post("/api/reviews/start-github", response_model=dict)
async def start_review_github(payload: dict = Body(...), db: Session = Depends(get_db), current_user: models.User = Depends(get_current_user)):
    """
    Start review with GitHub repository
    """
    repo_url = payload.get("repo_url") or payload.get("github_url") or payload.get("githubUrl")
    project_id = payload.get("project_id")
    branch = payload.get("branch", "main")

    if not repo_url:
        raise HTTPException(status_code=400, detail="GitHub URL is required.")

    session = crud.create_review_session(db, project_id, initiator_id=current_user.id, branch=branch)

    try:
        temp_dir = f"/tmp/repos/{session.id}"
        if os.path.exists(temp_dir):
            shutil.rmtree(temp_dir)
        git.Repo.clone_from(repo_url, temp_dir)

        process_review_task.delay(session.id)

        return {"session_id": session.id, "message": "GitHub repository cloned and review enqueued."}
    except git.exc.GitCommandError as e:
        raise HTTPException(status_code=400, detail=f"Failed to clone repository: {str(e)}")
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"An error occurred: {str(e)}")

# --- Suggestions & WebSocket Endpoints ---
@app.get("/api/sessions/{session_id}/suggestions", response_model=list[schemas.SuggestionOut])
def list_suggestions(session_id: int, db: Session = Depends(get_db), current_user: models.User = Depends(get_current_user)):
    s = crud.get_suggestions_for_session(db, session_id)
    return s

@app.post("/api/suggestions/{suggestion_id}/action")
def suggestion_action(
    suggestion_id: int,
    payload: schemas.SuggestionAction,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    s = crud.apply_suggestion_action(db, suggestion_id, current_user.id, payload.action, payload.comment)
    if not s:
        raise HTTPException(status_code=404, detail="Suggestion not found")

    sess_id = s.file.session_id
    import asyncio
    asyncio.create_task(manager.send_to_session(str(sess_id), {"type": "suggestion_update", "suggestion_id": suggestion_id, "action": payload.action}))
    return {"status": "ok", "suggestion_state": s.state}

@app.post("/api/worker/notify")
def worker_notify(payload: dict, db: Session = Depends(get_db)):
    session_id = payload.get("session_id")
    suggestions = payload.get("suggestions", [])
    inserted = []
    if suggestions:
        inserted = crud.bulk_create_suggestions(db, suggestions)

    import asyncio
    asyncio.create_task(manager.send_to_session(str(session_id), {"type": "suggestions", "items": [{"id": s.id, "message": s.message, "severity": s.severity} for s in inserted]}))
    return {"status": "notified", "created": len(inserted)}

@app.websocket("/ws/{session_id}")
async def websocket_endpoint(
    websocket: WebSocket,
    session_id: str,
    token: str = None
):
    user = None
    if token:
        try:
            user = get_current_user(token)   # decode JWT
            user_id = str(user.id)
        except Exception:
            user_id = None
    else:
        user_id = None

    await manager.connect(session_id, websocket, user_id)

    try:
        while True:
            data = await websocket.receive_text()
            await manager.send_to_session(session_id, {"message": data, "user_id": user_id})
    except WebSocketDisconnect:
        manager.disconnect(session_id, websocket)
@app.post("/review/snippet")
async def review_snippet(code: str = Form(...), language: str = Form("python")):
    submission = {"type": "snippet", "content": code, "language": language}
    results = review_submission(submission)
    return JSONResponse(results)

@app.post("/review/file")
async def review_file(file: UploadFile = File(...)):
    temp_dir = tempfile.mkdtemp()
    file_path = os.path.join(temp_dir, file.filename)
    with open(file_path, "wb") as f:
        shutil.copyfileobj(file.file, f)
    submission = {"type": "file", "content": file_path}
    results = review_submission(submission)
    shutil.rmtree(temp_dir)
    return JSONResponse(results)

@app.post("/review/folder")
async def review_folder(zip_file: UploadFile = File(...)):
    temp_dir = tempfile.mkdtemp()
    zip_path = os.path.join(temp_dir, zip_file.filename)
    with open(zip_path, "wb") as f:
        shutil.copyfileobj(zip_file.file, f)

    # Extract zip
    extract_dir = os.path.join(temp_dir, "extracted")
    shutil.unpack_archive(zip_path, extract_dir)

    submission = {"type": "folder", "content": extract_dir}
    results = review_submission(submission)
    shutil.rmtree(temp_dir)
    return JSONResponse(results)

@app.post("/review/repo")
async def review_repo(repo_url: str = Form(...), branch: str = Form("main")):
    submission = {"type": "repo", "content": repo_url}
    results = review_submission(submission)
    return JSONResponse(results)

if __name__ == "__main__":
    uvicorn.run("app.main:app", host="localhost", port=8000, reload=True)
