import socket
from fastapi import FastAPI, Depends, WebSocket, WebSocketDisconnect, HTTPException, UploadFile, File, Form, Body, Request
from fastapi.middleware.cors import CORSMiddleware
import tempfile
from app.services.review_service import review_submission as full_review_submission
from pathlib import Path
from app.gemini_client import is_supported_file, detect_language_from_extension
from fastapi.responses import JSONResponse
from fastapi.responses import RedirectResponse
from sqlalchemy.orm import Session
from sqlalchemy import func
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
from datetime import datetime, timedelta, timezone
import json
# import smtplib
# from email.mime.text import MIMEText
# from email.mime.multipart import MIMEMultipart

import random
import string
import google.generativeai as genai
from google.oauth2 import id_token
from google.auth.transport import requests as google_requests
import requests as http_requests
from fastapi.responses import RedirectResponse
import urllib.parse
from app.notify import manager
from fastapi import Query
import secrets
from worker.tasks import process_review_task, train_on_rejection
from fastapi.responses import RedirectResponse
from app.gemini_client import is_supported_file, detect_language_from_extension, get_modified_code # <--- Make sure 'get_modified_code' is here!
import tempfile
import platform
from sendgrid import SendGridAPIClient
from sendgrid.helpers.mail import Mail
load_dotenv()
# Environment-based URL configuration
from .models import FileBlob 

BACKEND_URL = os.getenv("BACKEND_URL", "http://127.0.0.1:8000")

FRONTEND_URL = os.getenv("FRONTEND_URL", "http://127.0.0.1:3000")



print(f"🔧 Backend URL: {BACKEND_URL}")

print(f"🔧 Frontend URL: {FRONTEND_URL}")
app = FastAPI(title="CodeCritic - API")
@app.get("/")
async def root():
    return {
        "status": "online",
        "service": "CodeCritic API",
        "backend_url": BACKEND_URL,
        "docs": f"{BACKEND_URL}/docs",
        "health": f"{BACKEND_URL}/api/health"
    }
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "https://codecritic-three.vercel.app",
        "https://codecritic-backend-g9nw.onrender.com"
    ],
    allow_credentials=True,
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

# In app/main.py

# Define the maximum length for bcrypt
MAX_PASSWORD_LENGTH = 72

def get_password_hash(password: str) -> str:
    """Hash the password, ensuring it is truncated to the bcrypt limit."""
    
    # --- CRITICAL FIX: Truncate the password string ---
    safe_password = password[:MAX_PASSWORD_LENGTH]
    
    # Note: If password is very long, truncating it is better than crashing, 
    # but ideally, the frontend should prevent this.
    
    return pwd_context.hash(safe_password)

def create_access_token(data: dict, expires_delta: Optional[timedelta] = None):
    to_encode = data.copy()
    if expires_delta:
        expire = datetime.utcnow() + expires_delta
    else:
        expire = datetime.utcnow() + timedelta(days=7)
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
#def send_password_reset_email(email: str, user_name: str, reset_link: str) -> bool:
    """
    Send password reset email with comprehensive error handling
    """
    if not EMAIL_USER or not EMAIL_PASSWORD:
        print("⚠️ Email credentials not configured")
        return False
    
    try:
        msg = MIMEMultipart()
        msg['From'] = EMAIL_USER
        msg['To'] = email
        msg['Subject'] = "CodeCritic - Password Reset Request"
        
        body = f"""
        <html>
        <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333;">
            <div style="max-width: 600px; margin: 0 auto; padding: 20px;">
                <h2 style="color: #4f46e5;">Password Reset Request</h2>
                <p>Hi {user_name},</p>
                <p>We received a request to reset your password for your CodeCritic account.</p>
                <p style="margin: 30px 0;">
                    <a href="{reset_link}" 
                       style="display: inline-block; padding: 12px 24px; background: #4f46e5; color: white; text-decoration: none; border-radius: 6px; font-weight: bold;">
                       Reset Password
                    </a>
                </p>
                <p style="color: #666; font-size: 14px;">
                    This link will expire in 30 minutes.
                </p>
                <p style="color: #666; font-size: 14px;">
                    If you didn't request this password reset, please ignore this email.
                </p>
                <hr style="border: none; border-top: 1px solid #eee; margin: 30px 0;">
                <p style="color: #999; font-size: 12px;">
                    CodeCritic - Code Review Platform
                </p>
            </div>
        </body>
        </html>
        """
        
        msg.attach(MIMEText(body, 'html'))
        
        print(f"📧 Attempting to send email to {email}...")
        print(f"   SMTP Server: {SMTP_SERVER}:{SMTP_PORT}")
        
        server = smtplib.SMTP(SMTP_SERVER, SMTP_PORT, timeout=30)
        server.ehlo()
        server.starttls()
        server.ehlo()
        
        print(f"   Logging in as: {EMAIL_USER}")
        server.login(EMAIL_USER, EMAIL_PASSWORD)
        
        print(f"   Sending message...")
        server.send_message(msg)
        server.quit()
        
        print(f"✅ Email sent successfully to {email}")
        return True
        
    except smtplib.SMTPAuthenticationError as e:
        print(f"❌ SMTP Authentication Error: {e}")
        return False
        
    except smtplib.SMTPException as e:
        print(f"❌ SMTP Error: {e}")
        return False
        
    except socket.gaierror as e:
        print(f"❌ DNS/Network Error: {e}")
        return False
        
    except socket.timeout as e:
        print(f"❌ Connection Timeout: {e}")
        return False
        
    except OSError as e:
        if e.errno == 101:
            print(f"❌ Network Unreachable - Render may be blocking SMTP")
        print(f"❌ OS Error: {e}")
        return False
        
    except Exception as e:
        print(f"❌ Unexpected Error: {type(e).__name__}: {e}")
        return False #
#def send_verification_email(email, code):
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
        return False #


SENDGRID_API_KEY = os.getenv('SENDGRID_API_KEY')

def send_password_reset_email(email: str, user_name: str, reset_link: str) -> bool:
    """Send password reset using SendGrid"""
    try:
        message = Mail(
            from_email=(os.getenv('SENDGRID_FROM_EMAIL', 'lohitha.kunduru28@gmail.com'), 'CodeCritic'),
            to_emails=email,
            subject='CodeCritic - Password Reset Request',
            html_content=f'''
            <html>
            <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333;">
                <div style="max-width: 600px; margin: 0 auto; padding: 20px;">
                    <h2 style="color: #4f46e5;">Password Reset Request</h2>
                    <p>Hi {user_name},</p>
                    <p>We received a request to reset your password for your CodeCritic account.</p>
                    <p style="margin: 30px 0;">
                        <a href="{reset_link}" 
                           style="display: inline-block; padding: 12px 24px; background: #4f46e5; color: white; text-decoration: none; border-radius: 6px; font-weight: bold;">
                           Reset Password
                        </a>
                    </p>
                    <p style="color: #666; font-size: 14px;">
                        This link will expire in 30 minutes.
                    </p>
                    <p style="color: #666; font-size: 14px;">
                        If you didn't request this password reset, please ignore this email.
                    </p>
                    <hr style="border: none; border-top: 1px solid #eee; margin: 30px 0;">
                    <p style="color: #999; font-size: 12px;">
                        CodeCritic - Code Review Platform
                    </p>
                </div>
            </body>
            </html>
            '''
        )
        
        sg = SendGridAPIClient(os.getenv('SENDGRID_API_KEY'))
        response = sg.send(message)
        
        if response.status_code == 202:
            print(f"✅ Password reset email sent to {email}")
            return True
        else:
            print(f"⚠️ SendGrid returned status: {response.status_code}")
            return False
            
    except Exception as e:
        print(f"❌ SendGrid error: {e}")
        return False
# --- Authentication Endpoints ---
def send_verification_email(email: str, code: str) -> bool:
    """Send email verification code using SendGrid"""
    try:
        message = Mail(
            from_email=(os.getenv('SENDGRID_FROM_EMAIL', 'lohitha.kunduru28@gmail.com'), 'CodeCritic'),
            to_emails=email,
            subject='CodeCritic - Email Verification',
            html_content=f'''
            <html>
            <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333;">
                <div style="max-width: 600px; margin: 0 auto; padding: 20px;">
                    <h2 style="color: #4f46e5;">Welcome to CodeCritic!</h2>
                    <p>Your verification code is:</p>
                    <p style="font-size: 32px; font-weight: bold; color: #4f46e5; letter-spacing: 8px; text-align: center; margin: 30px 0;">
                        {code}
                    </p>
                    <p style="color: #666; font-size: 14px;">
                        This code will expire in 10 minutes.
                    </p>
                    <p style="color: #666; font-size: 14px;">
                        If you didn't request this verification, please ignore this email.
                    </p>
                    <hr style="border: none; border-top: 1px solid #eee; margin: 30px 0;">
                    <p style="color: #999; font-size: 12px;">
                        CodeCritic - Code Review Platform
                    </p>
                </div>
            </body>
            </html>
            '''
        )
        
        sg = SendGridAPIClient(os.getenv('SENDGRID_API_KEY'))
        response = sg.send(message)
        
        if response.status_code == 202:
            print(f"✅ Verification email sent to {email}")
            return True
        else:
            print(f"⚠️ SendGrid returned status: {response.status_code}")
            return False
            
    except Exception as e:
        print(f"❌ Error sending verification email: {e}")
        return False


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
    print(f"[LOGIN] Attempt for email: {email}")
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
@app.post("/api/reset-password")
def reset_password(payload: dict = Body(...), db: Session = Depends(get_db)):
    """
    Handle password reset using token from email
    """
    token = payload.get("token")
    new_password = payload.get("new_password")

    if not token or not new_password:
        raise HTTPException(status_code=400, detail="Token and new password are required")

    try:
        payload_data = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        if payload_data.get("purpose") != "password_reset":
            raise HTTPException(status_code=400, detail="Invalid token purpose")

        user_id = payload_data.get("user_id")
        user = crud.get_user(db, user_id)
        if not user:
            raise HTTPException(status_code=404, detail="User not found")

        user.hashed_password = get_password_hash(new_password)
        db.commit()
        db.refresh(user)

        return {"message": "Password reset successful"}

    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=400, detail="Reset token expired")
    except JWTError:
        raise HTTPException(status_code=400, detail="Invalid reset token")

@app.post("/api/forgot-password")
def forgot_password(payload: dict = Body(...), db: Session = Depends(get_db)):
    """
    Handle forgot password request by sending a reset link via email
    """
    email = payload.get("email")

    if not email:
        raise HTTPException(status_code=400, detail="Email is required")

    user = crud.get_user_by_email(db, email)
    
    # Security: Don't reveal if user exists
    if not user:
        print(f"⚠️ Password reset requested for non-existent email: {email}")
        return {"message": "If an account with that email exists, a password reset link has been sent."}

    # Generate reset token
    reset_token = create_access_token(
        data={"user_id": user.id, "purpose": "password_reset"},
        expires_delta=timedelta(minutes=30)
    )

    # Build reset link
    reset_link = f"{FRONTEND_URL}/reset-password?token={reset_token}"

    # Send email
    try:
        success = send_password_reset_email(
            email=user.email,
            user_name=user.full_name or user.username,
            reset_link=reset_link
        )
        
        if success:
            print(f"✅ Password reset email sent to {email}")
        else:
            print(f"❌ Failed to send email to {email}")
        
        # Always return success message (security best practice)
        return {"message": "If an account with that email exists, a password reset link has been sent."}
            
    except Exception as e:
        print(f"❌ Error in password reset: {e}")
        import traceback
        traceback.print_exc()
        
        # Still return success to user (don't leak info)
        return {"message": "If an account with that email exists, a password reset link has been sent."}


@app.get("/api/auth/google")
def google_login(request: Request):
    """
    Initiate Google OAuth login (v2 endpoint, proper parameters)
    """
    try:
        redirect_uri = f"{BACKEND_URL}/api/auth/google/callback"  # ✅ USE THIS

        if not GOOGLE_CLIENT_ID:
            raise HTTPException(status_code=500, detail="Google Client ID not configured")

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
        redirect_uri = f"{BACKEND_URL}/api/auth/google/callback"  # ✅ USE THIS

        
        token_url = "https://oauth2.googleapis.com/token"
        token_data = {
            "client_id": GOOGLE_CLIENT_ID,
            "client_secret": GOOGLE_CLIENT_SECRET,
            "code": code,
            "grant_type": "authorization_code",
            "redirect_uri": redirect_uri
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
            return RedirectResponse(url=f"{FRONTEND_URL}/login?error=google_auth_failed")  # ✅ FIXED
        
        access_token = token_json["access_token"]
        print("Access token received. Fetching user info...")
        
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
        
        frontend_redirect = f"{FRONTEND_URL}/login-success?token={jwt_token}"  # ✅ USE THIS
        print(f"Redirecting to: {frontend_redirect}")
        
        return RedirectResponse(url=frontend_redirect)
        
    except http_requests.exceptions.HTTPError as http_err:
        print(f"HTTP error during Google OAuth: {http_err}")
        if 'token_response' in locals():
            print(f"Token response status: {token_response.status_code}")
            print(f"Token response content: {token_response.text}")
        return RedirectResponse(url=f"{FRONTEND_URL}/login?error=token_exchange_failed")  # ✅ USE THIS
    except http_requests.exceptions.RequestException as req_e:
        print(f"Request error during Google OAuth: {req_e}")
        return RedirectResponse(url=f"{FRONTEND_URL}/login?error=network_error")  # ✅ USE THIS
    except Exception as e:
        print(f"Unexpected error during Google OAuth: {e}")
        import traceback
        traceback.print_exc()
        return RedirectResponse(url=f"{FRONTEND_URL}/login?error=google_auth_failed")  # ✅ USE THIS
@app.post("/api/resend-verification")
def resend_verification(payload: dict = Body(...), db: Session = Depends(get_db)):
    """
    Resend verification code securely using SendGrid
    """
    email = payload.get("email")
    
    if not email:
        raise HTTPException(status_code=400, detail="Email is required")
    
    user = crud.get_user_by_email(db, email)
    
    # Always return success message to avoid leaking info
    generic_response = {"message": "If an account with that email exists, a verification code has been sent."}

    # If user doesn't exist or already verified, return generic message
    if not user or user.is_verified:
        return generic_response
    
    # Generate new verification code
    verification_code = generate_verification_code()
    
    # Send email using SendGrid
    try:
        

        message = Mail(
            from_email=('lohitha.kunduru28@gmail.com', 'CodeCritic'),
            to_emails=email,
            subject='CodeCritic - Email Verification',
            html_content=f'''
            <html>
            <body>
                <h2>Welcome to CodeCritic!</h2>
                <p>Your verification code is: <strong style="font-size: 24px; color: #4f46e5;">{verification_code}</strong></p>
                <p>This code will expire in 10 minutes.</p>
                <p>If you didn't request this verification, please ignore this email.</p>
            </body>
            </html>
            '''
        )

        sg = SendGridAPIClient(SENDGRID_API_KEY)
        response = sg.send(message)
        if response.status_code != 202:
            print(f"⚠️ SendGrid returned status {response.status_code} for {email}")
    
    except Exception as e:
        print(f"❌ SendGrid error for {email}: {e}")

    # Update verification code in DB (regardless of email success)
    crud.update_verification_code(db, user.id, verification_code)
    
    return generic_response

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
    return projects

@app.get("/api/projects/{project_id}/sessions")
def list_sessions(project_id: int, db: Session = Depends(get_db), current_user: models.User = Depends(get_current_user)):
    sessions = db.query(models.ReviewSession).filter(
        models.ReviewSession.project_id == project_id
    ).all()
    return sessions


@app.options("/api/reviews/start-files")
async def options_start_review_files():
    return {"message": "CORS preflight check successful."}
# In your main.py or wherever your FastAPI app is created
from app.services.review_service import cleanup_service

@app.on_event("startup")
async def startup_cleanup():
    """Clean up any old temp directories on startup"""
    temp_parent = Path(tempfile.gettempdir()) / "codecritic_repos"
    if temp_parent.exists():
        # Clean up directories older than 1 hour on startup
        current_time = datetime.now()
        for dir_path in temp_parent.iterdir():
            if dir_path.is_dir():
                dir_time = datetime.fromtimestamp(dir_path.stat().st_mtime)
                if current_time - dir_time > timedelta(hours=1):
                    cleanup_service._safe_remove_tree(str(dir_path))
# --- Review Submission Endpoints ---
@app.post("/api/reviews/start-text", response_model=dict)
def start_review_text(payload: dict = Body(...), db: Session = Depends(get_db), current_user: models.User = Depends(get_current_user)):
    """
    Start review with text/code snippet - supports all languages
    """
    project_id = payload.get("project_id")
    branch = payload.get("branch")
    path = payload.get("path", "snippet.txt")
    language = payload.get("language")
    code = payload.get("code") or payload.get("code_text") or ""

    if not code or not code.strip():
        raise HTTPException(status_code=400, detail="Code content cannot be empty")

    if not project_id or not branch:
        raise HTTPException(status_code=400, detail="project_id and branch are required")

    # Auto-detect language if not provided
    if not language:
        language = detect_language_from_extension(path) if path else "python"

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
    Start review with uploaded files - supports all languages
    """
    session = crud.create_review_session(db, project_id, initiator_id=current_user.id, branch=branch)
    file_ids = []
    
    for file in files:
        # Auto-detect language from filename
        language = detect_language_from_extension(file.filename)
        
        contents = await file.read()
        file_blob = crud.add_file_blob(
            db,
            session.id,
            file.filename,
            language,
            contents.decode("utf-8", "ignore"),
            lines_count=len(contents.splitlines())
        )
        file_ids.append(file_blob.id)

    process_review_task.delay(session.id)

    return {"session_id": session.id, "file_ids": file_ids, "message": "Files submitted."}


@app.post("/review/snippet")
async def review_snippet(code: str = Form(...), language: str = Form("python")):
    submission = {"type": "snippet", "content": code, "language": language}
    results = full_review_submission(submission)
    return JSONResponse({"status": "ok", "suggestions": results})
    
@app.post("/review/file")
async def review_file(file: UploadFile = File(...)):
    temp_dir = tempfile.mkdtemp()
    file_path = os.path.join(temp_dir, file.filename)
    with open(file_path, "wb") as f:
        shutil.copyfileobj(file.file, f)
    submission = {"type": "file", "content": file_path}
    results = full_review_submission(submission)
    shutil.rmtree(temp_dir)
    return JSONResponse({"status": "ok", "suggestions": results})

@app.post("/review/folder")
async def review_folder(zip_file: UploadFile = File(...)):
    temp_dir = tempfile.mkdtemp()
    zip_path = os.path.join(temp_dir, zip_file.filename)
    with open(zip_path, "wb") as f:
        shutil.copyfileobj(zip_file.file, f)

    extract_dir = os.path.join(temp_dir, "extracted")
    shutil.unpack_archive(zip_path, extract_dir)

    submission = {"type": "folder", "content": extract_dir}
    results = full_review_submission(submission)
    shutil.rmtree(temp_dir)
    return JSONResponse({"status": "ok", "suggestions": results})

@app.post("/review/repo")
async def review_repo(repo_url: str = Form(...), branch: str = Form("main")):
    submission = {"type": "repo", "content": repo_url, "language": "python"}
    results = full_review_submission(submission)
    return JSONResponse({"status": "ok", "suggestions": results})

# Invite peer reviewer
@app.post("/api/sessions/{session_id}/peer")
def add_peer_reviewer(session_id: int, payload: dict = Body(...), db: Session = Depends(get_db), current_user: models.User = Depends(get_current_user)):
    email = payload.get("email")
    if not email:
        raise HTTPException(status_code=400, detail="Email is required")
    
    user = crud.get_user_by_email(db, email)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    peer = crud.add_peer_reviewer(db, session_id, user.id)
    
    return {"message": f"Peer reviewer {user.email} invited", "peer_id": peer.id}
def get_system_temp_dir():
    """Get system-appropriate temp directory"""
    system = platform.system()
    if system == "Windows":
        return Path(tempfile.gettempdir()) / "codecritic" / "repos"
    else:
        return Path("/tmp") / "codecritic" / "repos"

def ensure_temp_dir():
    """Ensure temp directory exists with proper permissions"""
    system = platform.system()
    if system == "Windows":
        temp_dir = Path(tempfile.gettempdir()) / "codecritic" / "repos"
    else:
        temp_dir = Path("/tmp") / "codecritic" / "repos"
    
    temp_dir.mkdir(parents=True, exist_ok=True)
    return temp_dir

def cleanup_temp_dir(session_id: int):
    """Clean up temporary directory for session"""
    temp_dir = get_system_temp_dir() / str(session_id)
    if temp_dir.exists():
        try:
            shutil.rmtree(temp_dir)
        except Exception as e:
            print(f"Warning: Could not cleanup temp dir {temp_dir}: {e}")
# Accept peer reviewer
@app.post("/api/sessions/{session_id}/peer/{peer_id}/accept")
def accept_peer_reviewer(session_id: int, peer_id: int, db: Session = Depends(get_db), current_user: models.User = Depends(get_current_user)):
    peer = crud.update_peer_status(db, peer_id, "accepted")
    return {"message": f"Peer reviewer accepted", "peer": {"id": peer.id, "status": peer.status}}

# Remove peer reviewer
@app.post("/api/sessions/{session_id}/peer/{peer_id}/remove")
def remove_peer_reviewer(session_id: int, peer_id: int, db: Session = Depends(get_db), current_user: models.User = Depends(get_current_user)):
    crud.remove_peer_reviewer(db, peer_id)
    return {"message": "Peer reviewer removed"}

@app.get("/api/sessions/active")
def get_active_session(db: Session = Depends(get_db), current_user: models.User = Depends(get_current_user)):
    session = db.query(models.ReviewSession).filter(
        models.ReviewSession.initiator_id == current_user.id,
        models.ReviewSession.active == True
    ).first()
    return {"active_session": session}

# ============= SESSION MANAGEMENT ENDPOINTS =============

@app.post("/api/sessions/create")
def create_session(
    payload: dict = Body(...),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    """Create a new review session"""
    project_id = payload.get("project_id")
    
    if not project_id:
        project = db.query(models.Project).filter(
            models.Project.owner_id == current_user.id
        ).first()
        
        if not project:
            project = crud.create_project(
                db, 
                name=f"{current_user.username}'s Project",
                repo_url="",
                owner_id=current_user.id
            )
        project_id = project.id
    
    session = crud.create_review_session(
        db, 
        project_id, 
        initiator_id=current_user.id,
        branch=payload.get("branch", "main")
    )
    
    return {
        "id": session.id,
        "project_id": session.project_id,
        "branch": session.branch,
        "status": session.status.value,
        "created_at": session.created_at.isoformat(),
        "is_active": True
    }

@app.get("/api/sessions")
def list_user_sessions(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    """List all sessions for current user"""
    sessions = db.query(models.ReviewSession).filter(
        models.ReviewSession.initiator_id == current_user.id
    ).order_by(models.ReviewSession.created_at.desc()).all()
    
    return {
        "sessions": [
            {
                "id": s.id,
                "session_name": s.session_name,  # ✅ ADD THIS LINE
                "project_id": s.project_id,
                "branch": s.branch,
                "status": s.status.value,
                "created_at": s.created_at.isoformat(),
                "is_active": s.status == models.SessionStatus.ACTIVE
            }
            for s in sessions
        ]
    }



@app.post("/api/sessions/{session_id}/activate")
def activate_session(
    session_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    """Set a session as active"""
    session = db.query(models.ReviewSession).filter(
        models.ReviewSession.id == session_id,
        models.ReviewSession.initiator_id == current_user.id
    ).first()
    
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    
    return {"message": "Session activated", "session_id": session_id}

# ============= SUGGESTIONS & WEBSOCKET ENDPOINTS =============

@app.get("/api/sessions/{session_id}/suggestions")
async def get_suggestions(
    session_id: int,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Get suggestions for a session"""
    
    # Verify session exists
    session = db.query(models.ReviewSession).filter(
        models.ReviewSession.id == session_id
    ).first()
    
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    
    # Check access
    is_owner = session.initiator_id == current_user.id
    is_peer = db.query(models.PeerReviewer).filter(
        models.PeerReviewer.session_id == session_id,
        models.PeerReviewer.user_id == current_user.id,
        models.PeerReviewer.status == "accepted"
    ).first()
    
    if not is_owner and not is_peer:
        raise HTTPException(status_code=403, detail="Access denied")
    
    # Get all suggestions
    suggestions = db.query(models.Suggestion).filter(
        models.Suggestion.session_id == session_id
    ).all()
    
    result = []
    for sug in suggestions:
        # ✅ FIX: Get submission_id from FileBlob
        file = db.query(models.FileBlob).filter(
            models.FileBlob.id == sug.file_id
        ).first()
        
        submission_id = file.submission_id if file else None
        
        # Infer error_code if missing
        error_code = sug.error_code
        if not error_code or error_code == "undefined":
            message_lower = (sug.message or "").lower()
            if any(word in message_lower for word in ["parenthes", "syntax", "compile"]):
                error_code = "SYNTAX_ERROR"
            elif any(word in message_lower for word in ["division", "zero", "divisor", "arithmeticexception"]):
                error_code = "DIVISION_BY_ZERO"
            elif any(word in message_lower for word in ["index", "bounds", "arrayindexoutofbounds", "array"]):
                error_code = "INDEX_ERROR"
            elif any(word in message_lower for word in ["null", "nullpointer"]):
                error_code = "NULL_POINTER"
            elif any(word in message_lower for word in ["memory leak", "resource leak"]):
                error_code = "MEMORY_LEAK"
            elif any(word in message_lower for word in ["security", "injection", "xss"]):
                error_code = "SECURITY_ISSUE"
            elif sug.severity == "error":
                error_code = "RUNTIME_ERROR"
            elif sug.severity == "warning":
                error_code = "CODE_SMELL"
            else:
                error_code = "STYLE_ISSUE"
        
        result.append({
            "id": sug.id,
            "line_number": sug.line_number,
            "message": sug.message,
            "severity": sug.severity,
            "error_code": error_code,  # ✅ ADDED
            "suggested_code": sug.suggested_code,
            "original_code": sug.original_code,
            "explanation": sug.explanation,
            "state": sug.state.value,
            "file_id": sug.file_id,
            "submission_id": submission_id,  # ✅ ADDED
            "created_at": sug.created_at.isoformat()  # ✅ ADDED
        })
    
    return result

@app.get("/api/sessions/{session_id}")
def get_session_status(
    session_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    """Get session status and details"""
    session = db.query(models.ReviewSession).filter(
        models.ReviewSession.id == session_id
    ).first()
    
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    
    total_suggestions = db.query(func.count(models.Suggestion.id)).filter(
        models.Suggestion.session_id == session_id
    ).scalar()
    
    total_files = db.query(func.count(models.FileBlob.id)).filter(
        models.FileBlob.session_id == session_id
    ).scalar()
    
    return {
        "id": session.id,
        "status": session.status.value,
        "total_files": total_files,
        "total_suggestions": total_suggestions,
        "created_at": session.created_at.isoformat()
    }
# Update the suggestion action endpoint to notify others

@app.post("/api/suggestions/{suggestion_id}/action")
async def suggestion_action(
    suggestion_id: int,
    payload: schemas.SuggestionAction,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    s = crud.apply_suggestion_action(
        db, 
        suggestion_id, 
        current_user.id, 
        payload.action, 
        payload.comment, 
        payload.reject_reason
    )
    
    if not s:
        raise HTTPException(status_code=404, detail="Suggestion not found")
    
    # ✅ NEW: Update learning pattern
    suggestion_dict = {
        "severity": s.severity,
        "message": s.message,
        "pattern_fingerprint": s.pattern_fingerprint
    }
    
    crud.update_user_feedback_pattern(
        db=db,
        user_id=current_user.id,
        suggestion=suggestion_dict,
        action=payload.action  # 'accepted' or 'rejected'
    )

    sess_id = s.file.session_id
    
    # Notify session about update
    await manager.send_to_session(str(sess_id), {
        "type": "suggestion_update",
        "suggestion_id": suggestion_id,
        "action": payload.action,
        "reviewer": current_user.username,
        "reviewer_name": current_user.full_name or current_user.username
    })
    
    # ✅ NEW: Notify session owner if reviewer made the change
    session = db.query(models.ReviewSession).filter(
        models.ReviewSession.id == sess_id
    ).first()
    
    if session and session.initiator_id != current_user.id:
        await manager.send_personal_message(
            {
                "type": "peer_reviewed_suggestion",
                "session_id": sess_id,
                "suggestion_id": suggestion_id,
                "action": payload.action,
                "reviewer": current_user.username,
                "reviewer_name": current_user.full_name or current_user.username,
                "message": f"{current_user.full_name or current_user.username} {payload.action} a suggestion"
            },
            session.initiator_id
        )
    
    return {"status": "ok", "suggestion_state": s.state}

@app.post("/api/worker/notify")
async def worker_notify(payload: dict, db: Session = Depends(get_db)):
    session_id = payload.get("session_id")
    suggestions = payload.get("suggestions", [])
    inserted = []
    
    if suggestions:
        inserted = crud.bulk_create_suggestions(db, suggestions)
    
    # Get session to find submitter
    session = db.query(models.ReviewSession).filter(
        models.ReviewSession.id == session_id
    ).first()
    
    # Notify all connected clients about new suggestions
    await manager.send_to_session(str(session_id), {
        "type": "suggestions",
        "items": [{"id": s.id, "message": s.message, "severity": s.severity} for s in inserted]
    })
    
    # ✅ NEW: Notify peer reviewers
    if session:
        peer_reviewers = db.query(models.PeerReviewer).filter(
            models.PeerReviewer.session_id == session_id,
            models.PeerReviewer.status == "accepted"
        ).all()
        
        for peer in peer_reviewers:
            await manager.send_personal_message(
                {
                    "type": "new_suggestions_available",
                    "session_id": session_id,
                    "count": len(inserted),
                    "message": f"{len(inserted)} new suggestions available for review"
                },
                peer.user_id
            )
    
    return {"status": "notified", "created": len(inserted)}
@app.websocket("/ws/{session_id}")
async def websocket_endpoint(
    websocket: WebSocket,
    session_id: str,
    token: str = None
):
    user_id = None
    if token:
        try:
            payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
            user_id = str(payload.get("user_id"))
        except Exception:
            user_id = None

    await manager.connect(session_id, websocket, user_id)

    try:
        while True:
            data = await websocket.receive_text()
            await manager.send_to_session(session_id, {"message": data, "user_id": user_id})
    except WebSocketDisconnect:
        manager.disconnect(session_id, websocket, user_id)

# ============= REVIEW SUBMISSION ENDPOINT =============
async def notify_peer_reviewers_of_submission(db: Session, session_id: int, submitter: models.User):
    """
    Notify all accepted peer reviewers that new code has been submitted
    """
    peer_reviewers = db.query(models.PeerReviewer).filter(
        models.PeerReviewer.session_id == session_id,
        models.PeerReviewer.status == "accepted"
    ).all()
    
    for peer in peer_reviewers:
        # Send WebSocket notification
        await manager.send_personal_message(
            {
                "type": "new_code_submission",
                "session_id": session_id,
                "submitter": submitter.username,
                "submitter_name": submitter.full_name or submitter.username,
                "message": f"{submitter.full_name or submitter.username} submitted new code for review"
            },
            peer.user_id
        )
    
    # Also broadcast to the session room
    await manager.send_to_session(str(session_id), {
        "type": "new_submission",
        "session_id": session_id,
        "submitter": submitter.username,
        "timestamp": datetime.utcnow().isoformat()
    })

@app.post("/api/reviews/submit")
async def submit_review(
    payload: dict = Body(...),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    """
    Unified endpoint for submitting code reviews - supports all languages
    NOW WITH: Error logging and pattern learning
    """
    session_id = payload.get("session_id")
    review_type = payload.get("type")
    content = payload.get("content")
    metadata = payload.get("metadata", {})
    
    if not session_id or not review_type or not content:
        raise HTTPException(
            status_code=400, 
            detail="session_id, type, and content are required"
        )
    
    if isinstance(content, str) and not content.strip():
        raise HTTPException(status_code=400, detail="Content cannot be empty")
    
    session = db.query(models.ReviewSession).filter(
        models.ReviewSession.id == session_id,
        models.ReviewSession.initiator_id == current_user.id
    ).first()
    
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    
    submission = db.query(models.CodeSubmission).filter(
        models.CodeSubmission.session_id == session_id
    ).first()
    
    if not submission:
        submission_order = 1
        submission = models.CodeSubmission(
            session_id=session_id,
            submission_type=review_type,
            submission_order=submission_order,
            submission_metadata=metadata
        )
        db.add(submission)
        db.commit()
        db.refresh(submission)
    
    # In app/main.py, replace the logic block from where you find/create the submission:

    # Use crud function to get or create submission
    # ASSUMPTION: crud.get_or_create_submission is implemented in crud.py
    submission = crud.get_or_create_submission(db, session_id, review_type)
    submission.submission_metadata = metadata # Update metadata 
    db.commit()
    db.refresh(submission) # Refresh to ensure the object is up to date

    if review_type == "file" or review_type == "snippet":
        file_name = metadata.get("fileName", "code.txt")
        language = payload.get("language") or metadata.get("language")
        
        if not language:
            language = detect_language_from_extension(file_name)
        
        # IMPORTANT: Clear previous file blobs for this submission. 
        # This prevents duplicate files in the DB on re-submission.
            try:
    # Replace the existing delete() call with this try/except block
                db.query(FileBlob).filter(
                    FileBlob.submission_id == submission.id
                ).delete(synchronize_session=False)
                db.commit()
                print(f"[DEBUG] Successfully cleaned up submission {submission.id}")
            except Exception as e:
                db.rollback()
                print(f"[CLEANUP WARNING] Could not fully clean up submission {submission.id}: {e}")
    # Don't raise the exception - this prevents the 500 error
        
        file_blob = crud.add_file_blob(
            db,
            session_id=session_id,
            path=file_name,
            language=language,
            content=content,
            lines_count=len(content.splitlines()),
            submission_id=submission.id # Ensure submission ID is passed
        )
        from app.services.review_service import review_submission
        
        # ✅ NEW: Call with user_id and db_session for pattern learning
        suggestions = review_submission(
            {
                "type": "snippet",
                "content": content,
                "language": language,
                "filename": file_name
            },
            user_id=current_user.id,  # ✅ ADD THIS
            db_session=db              # ✅ ADD THIS
        )
        
        # ✅ NEW: Log any API errors
        for sug in suggestions:
            if sug.get("is_api_error") and "error_details" in sug:
                error_info = sug["error_details"]
                
                crud.log_api_error(
                    db=db,
                    error_type=error_info.get("error_type", "UNKNOWN"),
                    error_code=error_info.get("error_code", 500),
                    error_message=error_info.get("user_message", ""),
                    technical_details=error_info.get("technical_details", ""),
                    user_id=current_user.id,
                    session_id=session_id,
                    file_name=file_name,
                    language=language
                )
        process_review_task.delay(session_id)
        await notify_peer_reviewers_of_submission(db, session_id, current_user)
        return {
            "success": True,
            "message": "Code submitted for review",
            "session_id": session_id,
            "submission_id": submission.id,
            "file_id": file_blob.id
        }
    # ... (rest of the /api/reviews/submit logic for repo/folder placeholders)
    elif review_type == "repo":
        try:
            temp_dir = f"/tmp/repos/{session_id}"
            if os.path.exists(temp_dir):
                shutil.rmtree(temp_dir)
            
            git.Repo.clone_from(content, temp_dir)
            
            file_count = 0
            for root, dirs, files in os.walk(temp_dir):
                for file in files:
                    if is_supported_file(file):
                        file_count += 1
                        file_path = os.path.join(root, file)
                        relative_path = os.path.relpath(file_path, temp_dir)
                        
                        language = detect_language_from_extension(file)
                        
                        with open(file_path, 'r', encoding='utf-8', errors='ignore') as f:
                            file_content = f.read()
                        
                        file_blob = crud.add_file_blob(
                            db,
                            session_id=session_id,
                            path=relative_path,
                            language=language,
                            content=file_content,
                            lines_count=len(file_content.splitlines())
                        )
                        file_blob.submission_id = submission.id
            
            db.commit()
            
            if file_count == 0:
                raise HTTPException(
                    status_code=400,
                    detail="No supported files found in repository"
                )
            
            process_review_task.delay(session_id)
            await notify_peer_reviewers_of_submission(db, session_id, current_user)
            return {
                "message": f"Repository cloned and {file_count} files queued for review",
                "session_id": session_id,
                "submission_id": submission.id,
                "files_processed": file_count
            }
            
        except git.exc.GitCommandError as e:
            raise HTTPException(
                status_code=400,
                detail=f"Failed to clone repository: {str(e)}"
            )
        except Exception as e:
            raise HTTPException(
                status_code=500,
                detail=f"An error occurred: {str(e)}"
            )
    
    elif review_type == "folder":
        raise HTTPException(
            status_code=501,
            detail="Folder upload not yet implemented. Please use file or repo."
        )
    
    else:
        raise HTTPException(
            status_code=400,
            detail=f"Unknown review type: {review_type}"
        )

@app.post("/api/sessions/{session_id}/apply-modifications")
async def apply_modifications(
    session_id: int,
    payload: dict = Body(...),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    """
    Apply accepted/rejected suggestions and get modified code for a specific file
    """
    file_id = payload.get('file_id')
    accepted_suggestions = payload.get('accepted_suggestions', [])
    rejected_suggestions = payload.get('rejected_suggestions', [])
    
    if not file_id:
        raise HTTPException(status_code=400, detail="file_id is required")
    
    file_blob = db.query(models.FileBlob).filter(
        models.FileBlob.id == file_id,
        models.FileBlob.session_id == session_id
    ).first()
    
    if not file_blob:
        raise HTTPException(status_code=404, detail="File not found")
    
    # If no accepted suggestions, return original code
    if not accepted_suggestions:
        return {
            "original_code": file_blob.content,
            "modified_code": file_blob.content,
            "accepted_count": 0,
            "rejected_count": len(rejected_suggestions)
        }
    
    from app.gemini_client import get_modified_code
    
    accepted_for_api = [
        {
            "message": s.get('message', ''),
            "line_number": s.get('line_number', 1),
            "explanation": s.get('explanation', ''),
            "suggested_code": s.get('suggested_code', '')
        }
        for s in accepted_suggestions
    ]
    
    rejected_for_api = [
        {
            "message": s.get('message', ''),
            "line_number": s.get('line_number', 1),
            "explanation": s.get('explanation', '')
        }
        for s in rejected_suggestions
    ]
    
    modified_code = get_modified_code(
        original_code=file_blob.content,
        language=file_blob.language,
        accepted_suggestions=accepted_for_api,
        rejected_suggestions=rejected_for_api
    )
    
    return {
        "original_code": file_blob.content,
        "modified_code": modified_code,
        "accepted_count": len(accepted_suggestions),
        "rejected_count": len(rejected_suggestions),
        "file_path": file_blob.path,
        "language": file_blob.language
    }
# ============= PEER REVIEWER ENDPOINTS =============

@app.get("/api/sessions/{session_id}/peers")
def get_peer_reviewers(
    session_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    """Get all peer reviewers for a session"""
    peers = db.query(models.PeerReviewer).filter(
        models.PeerReviewer.session_id == session_id
    ).all()
    
    return {
        "peers": [
            {
                "id": p.id,
                "email": p.user.email if p.user else "Unknown",
                "status": p.status,
                "added_at": p.added_at.isoformat()
            }
            for p in peers
        ]
    }

@app.post("/api/sessions/{session_id}/peers/invite")
async def invite_peer_reviewer(
    session_id: int,
    payload: dict = Body(...),
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Invite a peer reviewer to a session
    """
    email = payload.get("email")
    continue_to_next = payload.get("continue_to_next", False)
    
    if not email:
        raise HTTPException(status_code=400, detail="Email is required")
    
    # Get session and verify ownership
    session = db.query(models.ReviewSession).filter(
        models.ReviewSession.id == session_id
    ).first()
    
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    
    if session.initiator_id != current_user.id:
        raise HTTPException(status_code=403, detail="Only session owner can invite reviewers")
    
    # Find user by email
    invited_user = crud.get_user_by_email(db, email)
    
    if not invited_user:
        raise HTTPException(status_code=404, detail="User not found with this email")
    
    if invited_user.id == current_user.id:
        raise HTTPException(status_code=400, detail="Cannot invite yourself")
    
    # Check if already invited
    existing = db.query(models.PeerReviewer).filter(
        models.PeerReviewer.session_id == session_id,
        models.PeerReviewer.user_id == invited_user.id
    ).first()
    
    if existing:
        raise HTTPException(status_code=400, detail="User already invited to this session")
    
    # Create peer reviewer invitation
    peer_reviewer = models.PeerReviewer(
        session_id=session_id,
        user_id=invited_user.id,
        status="pending",
        continue_to_next=continue_to_next
    )
    db.add(peer_reviewer)
    db.commit()
    db.refresh(peer_reviewer)
    
    # Send notification via WebSocket
    await manager.send_personal_message(
        {
            "type": "peer_review_invitation",
            "session_id": session_id,
            "inviter": current_user.username,
            "message": f"{current_user.username} invited you to review session {session_id}"
        },
        invited_user.id
    )
    
    # Try to send email (optional)
    email_sent = False
    try:
        email_sent = send_peer_invitation_email(
            email=invited_user.email,
            inviter_name=current_user.full_name or current_user.username,
            session_id=session_id
        )
    except Exception as e:
        print(f"Failed to send email: {e}")
    
    return {
        "message": "Peer reviewer invited successfully",
        "peer_reviewer_id": peer_reviewer.id,
        "email_sent": email_sent,
        "invitation_count": db.query(models.PeerReviewer).filter(
            models.PeerReviewer.session_id == session_id
        ).count()
    }



@app.delete("/api/sessions/{session_id}/peers/{peer_id}")
def remove_peer_reviewer_endpoint(
    session_id: int,
    peer_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    """Remove a peer reviewer"""
    peer = db.query(models.PeerReviewer).filter(
        models.PeerReviewer.id == peer_id,
        models.PeerReviewer.session_id == session_id
    ).first()
    
    if not peer:
        raise HTTPException(status_code=404, detail="Peer reviewer not found")
    
    db.delete(peer)
    db.commit()
    
    return {"message": "Peer reviewer removed"}
# Add these endpoints to your main.py file

# ============= PEER REVIEWER ENDPOINTS =============



@app.get("/api/peer-invitations")
async def get_peer_invitations(
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Get all peer review invitations for current user
    """
    invitations = db.query(models.PeerReviewer).filter(
        models.PeerReviewer.user_id == current_user.id,
        models.PeerReviewer.status == "pending"
    ).all()
    
    result = []
    for inv in invitations:
        session = inv.session
        result.append({
            "id": inv.id,
            "session_id": session.id,
            "session_name": session.session_name or f"Session {session.id}",
            "inviter": {
                "id": session.initiator.id,
                "username": session.initiator.username,
                "email": session.initiator.email
            },
            "invited_at": inv.added_at.isoformat(),
            "status": inv.status
        })
    
    return {
        "invitations": result,
        "count": len(result)
    }


@app.post("/api/peer-invitations/{invitation_id}/accept")
async def accept_peer_invitation(
    invitation_id: int,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Accept a peer review invitation
    """
    invitation = db.query(models.PeerReviewer).filter(
        models.PeerReviewer.id == invitation_id,
        models.PeerReviewer.user_id == current_user.id
    ).first()
    
    if not invitation:
        raise HTTPException(status_code=404, detail="Invitation not found")
    
    if invitation.status != "pending":
        raise HTTPException(status_code=400, detail="Invitation already processed")
    
    invitation.status = "accepted"
    db.commit()
    
    # Notify session owner
    session = invitation.session
    await manager.send_personal_message(
        {
            "type": "peer_invitation_accepted",
            "session_id": session.id,
            "reviewer": current_user.username,
            "message": f"{current_user.username} accepted your review invitation"
        },
        session.initiator_id
    )
    
    return {
        "message": "Invitation accepted",
        "session_id": session.id
    }


@app.post("/api/peer-invitations/{invitation_id}/reject")
async def reject_peer_invitation(
    invitation_id: int,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Reject a peer review invitation
    """
    invitation = db.query(models.PeerReviewer).filter(
        models.PeerReviewer.id == invitation_id,
        models.PeerReviewer.user_id == current_user.id
    ).first()
    
    if not invitation:
        raise HTTPException(status_code=404, detail="Invitation not found")
    
    if invitation.status != "pending":
        raise HTTPException(status_code=400, detail="Invitation already processed")
    
    invitation.status = "rejected"
    db.commit()
    
    # Notify session owner
    session = invitation.session
    await manager.send_personal_message(
        {
            "type": "peer_invitation_rejected",
            "session_id": session.id,
            "reviewer": current_user.username,
            "message": f"{current_user.username} declined your review invitation"
        },
        session.initiator_id
    )
    
    return {"message": "Invitation rejected"}


@app.get("/api/sessions/{session_id}/suggestions-with-reviewers")
async def get_suggestions_with_reviewers(
    session_id: int,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Get suggestions for session with reviewer information"""
    
    # Verify session exists
    session = db.query(models.ReviewSession).filter(
        models.ReviewSession.id == session_id
    ).first()
    
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    
    # Check if user has access
    is_owner = session.initiator_id == current_user.id
    is_peer = db.query(models.PeerReviewer).filter(
        models.PeerReviewer.session_id == session_id,
        models.PeerReviewer.user_id == current_user.id,
        models.PeerReviewer.status == "accepted"
    ).first()
    
    if not is_owner and not is_peer:
        raise HTTPException(status_code=403, detail="Access denied")
    
    # Get all suggestions for this session
    suggestions = db.query(models.Suggestion).filter(
        models.Suggestion.session_id == session_id
    ).all()
    
    result = []
    for sug in suggestions:
        # ✅ FIX 1: Get submission_id from FileBlob
        file = db.query(models.FileBlob).filter(
            models.FileBlob.id == sug.file_id
        ).first()
        
        submission_id = file.submission_id if file else None
        
        # Infer error_code if missing (existing logic)
        error_code = sug.error_code
        if not error_code or error_code == "undefined":
            message_lower = (sug.message or "").lower()
            if any(word in message_lower for word in ["parenthes", "syntax", "compile"]):
                error_code = "SYNTAX_ERROR"
            elif any(word in message_lower for word in ["division", "zero", "divisor", "arithmeticexception"]):
                error_code = "DIVISION_BY_ZERO"
            elif any(word in message_lower for word in ["index", "bounds", "arrayindexoutofbounds", "array"]):
                error_code = "INDEX_ERROR"
            elif any(word in message_lower for word in ["null", "nullpointer"]):
                error_code = "NULL_POINTER"
            elif any(word in message_lower for word in ["memory leak", "resource leak"]):
                error_code = "MEMORY_LEAK"
            elif any(word in message_lower for word in ["security", "injection", "xss"]):
                error_code = "SECURITY_ISSUE"
            elif sug.severity == "error":
                error_code = "RUNTIME_ERROR"
            elif sug.severity == "warning":
                error_code = "CODE_SMELL"
            else:
                error_code = "STYLE_ISSUE"
        
        # ✅ FIX 2: Build suggestion data with submission_id and file_id
        sug_data = {
            "id": sug.id,
            "line_number": sug.line_number,
            "message": sug.message,
            "severity": sug.severity,
            "error_code": error_code,
            "state": sug.state.value,
            "original_code": sug.original_code,
            "suggested_code": sug.suggested_code,
            "explanation": sug.explanation,
            "created_at": sug.created_at.isoformat(),
            "file_id": sug.file_id,           # ✅ ADDED
            "submission_id": submission_id     # ✅ ADDED
        }
        
        # Add reviewer info if reviewed
        if sug.user_id:
            reviewer = db.query(models.User).filter(
                models.User.id == sug.user_id
            ).first()
            
            if reviewer:
                sug_data["reviewed_by"] = {
                    "id": reviewer.id,
                    "username": reviewer.username,
                    "email": reviewer.email
                }
                sug_data["reviewed_at"] = sug.feedback_timestamp.isoformat() if sug.feedback_timestamp else None
        
        if sug.state == models.SuggestionState.rejected:
            sug_data["rejection_reason"] = sug.rejection_reason.value if sug.rejection_reason else None
            sug_data["rejection_comment"] = sug.rejection_comment
        
        result.append(sug_data)
    
    return {"suggestions": result}


@app.get("/api/sessions/{session_id}/can-access")
async def check_session_access(
    session_id: int,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Check if user can access a session
    """
    session = db.query(models.ReviewSession).filter(
        models.ReviewSession.id == session_id
    ).first()
    
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    
    # Check if user is owner
    if session.initiator_id == current_user.id:
        return {
            "can_access": True,
            "role": "owner",
            "session": {
                "id": session.id,
                "name": session.session_name,
                "status": session.status.value
            }
        }
    
    # Check if user is accepted peer reviewer
    peer = db.query(models.PeerReviewer).filter(
        models.PeerReviewer.session_id == session_id,
        models.PeerReviewer.user_id == current_user.id,
        models.PeerReviewer.status == "accepted"
    ).first()
    
    if peer:
        return {
            "can_access": True,
            "role": "peer_reviewer",
            "session": {
                "id": session.id,
                "name": session.session_name,
                "status": session.status.value
            }
        }
    
    # Check if pending
    pending_peer = db.query(models.PeerReviewer).filter(
        models.PeerReviewer.session_id == session_id,
        models.PeerReviewer.user_id == current_user.id,
        models.PeerReviewer.status == "pending"
    ).first()
    
    if pending_peer:
        return {
            "can_access": False,
            "role": "pending_peer",
            "message": "You must accept the invitation first"
        }
    
    return {
        "can_access": False,
        "role": "unauthorized",
        "message": "You don't have access to this session"
    }


@app.post("/api/suggestions/{suggestion_id}/peer-accept")
async def peer_accept_suggestion(
    suggestion_id: int,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Peer reviewer accepts a suggestion
    """
    suggestion = db.query(models.Suggestion).filter(
        models.Suggestion.id == suggestion_id
    ).first()
    
    if not suggestion:
        raise HTTPException(status_code=404, detail="Suggestion not found")
    
    # Verify peer reviewer access
    peer = db.query(models.PeerReviewer).filter(
        models.PeerReviewer.session_id == suggestion.session_id,
        models.PeerReviewer.user_id == current_user.id,
        models.PeerReviewer.status == "accepted"
    ).first()
    
    if not peer:
        raise HTTPException(status_code=403, detail="You are not an accepted peer reviewer")
    
    if suggestion.state != models.SuggestionState.pending:
        raise HTTPException(status_code=400, detail="Suggestion already reviewed")
    
    suggestion.state = models.SuggestionState.accepted
    suggestion.user_id = current_user.id  # Track who reviewed
    suggestion.feedback_timestamp = datetime.now(timezone.utc)
    db.commit()
    db.refresh(suggestion)
    
    return {
        "message": "Suggestion accepted",
        "suggestion": {
            "id": suggestion.id,
            "state": suggestion.state.value,
            "reviewed_by": {
                "id": current_user.id,
                "username": current_user.username
            }
        }
    }


@app.post("/api/suggestions/{suggestion_id}/peer-reject")
async def peer_reject_suggestion(
    suggestion_id: int,
    payload: dict = Body(...),
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Peer reviewer rejects a suggestion with reason
    """
    suggestion = db.query(models.Suggestion).filter(
        models.Suggestion.id == suggestion_id
    ).first()
    
    if not suggestion:
        raise HTTPException(status_code=404, detail="Suggestion not found")
    
    # Verify peer reviewer access
    peer = db.query(models.PeerReviewer).filter(
        models.PeerReviewer.session_id == suggestion.session_id,
        models.PeerReviewer.user_id == current_user.id,
        models.PeerReviewer.status == "accepted"
    ).first()
    
    if not peer:
        raise HTTPException(status_code=403, detail="You are not an accepted peer reviewer")
    
    if suggestion.state != models.SuggestionState.pending:
        raise HTTPException(status_code=400, detail="Suggestion already reviewed")
    
    reason = payload.get("reason")
    comment = payload.get("comment")
    
    if not reason:
        raise HTTPException(status_code=400, detail="Rejection reason is required")
    
    suggestion.state = models.SuggestionState.rejected
    suggestion.rejection_reason = models.RejectionReason(reason)
    suggestion.rejection_comment = comment
    suggestion.user_id = current_user.id  # Track who reviewed
    suggestion.feedback_timestamp = datetime.now(timezone.utc)
    db.commit()
    db.refresh(suggestion)
    
    return {
        "message": "Suggestion rejected",
        "suggestion": {
            "id": suggestion.id,
            "state": suggestion.state.value,
            "rejection_reason": suggestion.rejection_reason.value,
            "reviewed_by": {
                "id": current_user.id,
                "username": current_user.username
            }
        }
    }


# Helper function for email (add to your email utilities)
def send_peer_invitation_email(email: str, inviter_name: str, session_id: int) -> bool:
    """Send peer review invitation email using SendGrid"""
    try:
        from sendgrid import SendGridAPIClient
        from sendgrid.helpers.mail import Mail
        
        FRONTEND_URL = os.getenv('FRONTEND_URL', 'http://localhost:3000')
        
        message = Mail(
            from_email=os.getenv('SENDGRID_FROM_EMAIL', 'lohitha.kunduru28@gmail.com'),
            to_emails=email,
            subject=f"Peer Review Invitation from {inviter_name}",
            html_content=f"""
            <html>
            <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333;">
              <div style="max-width: 600px; margin: 0 auto; padding: 20px;">
                <h2 style="color: #4f46e5;">You've been invited to review code!</h2>
                <p><strong>{inviter_name}</strong> has invited you to review their code submission.</p>
                <p style="margin: 30px 0;">
                  <a href="{FRONTEND_URL}/invitations" 
                     style="display: inline-block; padding: 12px 24px; background: #4f46e5; 
                            color: white; text-decoration: none; border-radius: 6px; font-weight: bold;">
                    View Invitation
                  </a>
                </p>
                <p style="color: #666; font-size: 14px;">
                  Please log in to CodeCritic to accept or decline this invitation.
                </p>
                <hr style="border: none; border-top: 1px solid #eee; margin: 30px 0;">
                <p style="color: #999; font-size: 12px;">CodeCritic - Code Review Platform</p>
              </div>
            </body>
            </html>
            """
        )
        
        sg = SendGridAPIClient(os.getenv('SENDGRID_API_KEY'))
        response = sg.send(message)
        
        if response.status_code == 202:
            print(f"✅ Peer invitation email sent to {email}")
            return True
        else:
            print(f"❌ SendGrid returned status {response.status_code}")
            return False
            
    except Exception as e:
        print(f"❌ Failed to send peer invitation email: {e}")
        return False

@app.get("/api/sessions/{session_id}/code")
def get_session_code(
    session_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    """Get all code files for a session"""
    
    # Verify access
    session = db.query(models.ReviewSession).filter(
        models.ReviewSession.id == session_id
    ).first()
    
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    
    is_owner = session.initiator_id == current_user.id
    is_peer = db.query(models.PeerReviewer).filter(
        models.PeerReviewer.session_id == session_id,
        models.PeerReviewer.user_id == current_user.id,
        models.PeerReviewer.status == "accepted"
    ).first()
    
    if not is_owner and not is_peer:
        raise HTTPException(status_code=403, detail="Access denied")
    
    # Get all files
    files = db.query(models.FileBlob).filter(
        models.FileBlob.session_id == session_id
    ).order_by(models.FileBlob.id.desc()).all()
    
    return {
        "files": [{
            "id": f.id,
            "path": f.path,
            "content": f.content,
            "language": f.language,
            "submission_id": f.submission_id,  # ✅ ADDED
            "created_at": f.created_at.isoformat() if hasattr(f, 'created_at') else None  # ✅ ADDED
        } for f in files]
    }

@app.delete("/api/sessions/{session_id}")
def delete_session(
    session_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    """Delete a session and all its related data"""
    # Verify the session belongs to the current user
    session = db.query(models.ReviewSession).filter(
        models.ReviewSession.id == session_id,
        models.ReviewSession.initiator_id == current_user.id
    ).first()
    
    if not session:
        raise HTTPException(status_code=404, detail="Session not found or unauthorized")
    
    # Delete all related data
    db.query(models.Suggestion).filter(models.Suggestion.session_id == session_id).delete()
    db.query(models.ReviewResult).filter(models.ReviewResult.session_id == session_id).delete()  # ADD THIS
    db.query(models.FileBlob).filter(models.FileBlob.session_id == session_id).delete()
    db.query(models.CodeSubmission).filter(models.CodeSubmission.session_id == session_id).delete()
    db.query(models.PeerReviewer).filter(models.PeerReviewer.session_id == session_id).delete()
    
    # Delete the session itself
    db.delete(session)
    db.commit()
    
    return {"message": "Session deleted successfully"}
# Add after the existing peer reviewer endpoints

# ============= TEAM MANAGEMENT ENDPOINTS =============
@app.get("/api/teams/members")
async def get_team_members_with_rejection_breakdown(
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Get team members with detailed rejection breakdown for team leader
    """
    # Get team where current user is leader
    team = crud.get_team_by_leader(db, current_user.id)
    
    if not team:
        return {"team": None, "members": []}
    
    # Get all team members
    members = crud.get_team_members(db, team.id)
    
    member_data = []
    for member in members:
        user = member.user
        
        # Get all sessions for this user
        user_sessions = db.query(models.ReviewSession).filter(
            models.ReviewSession.initiator_id == user.id
        ).all()
        
        session_ids = [s.id for s in user_sessions]
        
        # Count accepted suggestions
        accepted_count = db.query(func.count(models.Suggestion.id)).filter(
            models.Suggestion.session_id.in_(session_ids),
            models.Suggestion.state == models.SuggestionState.accepted
        ).scalar() or 0
        
        # Count rejected suggestions
        rejected_count = db.query(func.count(models.Suggestion.id)).filter(
            models.Suggestion.session_id.in_(session_ids),
            models.Suggestion.state == models.SuggestionState.rejected
        ).scalar() or 0
        
        # ✅ NEW: Get rejection reason breakdown
        rejection_stats = db.query(
            models.Suggestion.rejection_reason,
            func.count(models.Suggestion.id).label('count')
        ).filter(
            models.Suggestion.session_id.in_(session_ids),
            models.Suggestion.state == models.SuggestionState.rejected,
            models.Suggestion.rejection_reason.isnot(None)
        ).group_by(models.Suggestion.rejection_reason).all()
        
        # Convert rejection stats to dictionary
        rejection_breakdown = {}
        for stat in rejection_stats:
            # Convert enum to string value
            reason_key = stat.rejection_reason.value if hasattr(stat.rejection_reason, 'value') else str(stat.rejection_reason)
            rejection_breakdown[reason_key] = stat.count
        
        member_data.append({
            "id": member.id,
            "user_id": user.id,
            "name": user.full_name or user.username,
            "email": user.email,
            "status": member.status,
            "joined_at": member.joined_at.isoformat(),
            "accepted": accepted_count,
            "rejected": rejected_count,
            "total_sessions": len(user_sessions),
            "rejection_breakdown": rejection_breakdown  # ✅ THIS IS NEW
        })
    
    return {
        "team": {
            "id": team.id,
            "name": team.name,
            "leader": {
                "name": current_user.full_name or current_user.username,
                "email": current_user.email
            }
        },
        "members": member_data
    }
@app.post("/api/teams/invite")
def invite_team_members(
    payload: dict = Body(...),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    """Invite multiple members to team"""
    emails = payload.get("emails", [])
    
    if not emails:
        raise HTTPException(status_code=400, detail="No emails provided")
    
    # Get or create team
    team = crud.get_team_by_leader(db, current_user.id)
    
    if not team:
        team = crud.create_team(
            db,
            f"{current_user.username}'s Team",
            current_user.id
        )
    
    invited_members = []
    failed_invites = []
    
    for email in emails:
        if not email or not email.strip():
            continue
            
        user = crud.get_user_by_email(db, email.strip())
        
        if not user:
            failed_invites.append({
                "email": email,
                "reason": "User not found. They need to sign up first."
            })
            continue
        
        if user.id == current_user.id:
            failed_invites.append({
                "email": email,
                "reason": "Cannot invite yourself"
            })
            continue
        
        # Check if already invited
        existing = db.query(models.TeamMember).filter(
            models.TeamMember.team_id == team.id,
            models.TeamMember.user_id == user.id
        ).first()
        
        if existing:
            failed_invites.append({
                "email": email,
                "reason": "Already invited",
                "status": existing.status
            })
            continue
        
        # Create team member invitation
        crud.add_team_member(db, team.id, user.id, "pending")
        
        # Send email invitation (optional)
        try:
            send_team_invitation_email(user.email, current_user.username, team.name)
        except Exception as e:
            print(f"Failed to send email to {email}: {e}")
        
        invited_members.append({
            "email": email,
            "user_id": user.id,
            "name": user.full_name or user.username
        })
    
    return {
        "invited": invited_members,
        "failed": failed_invites,
        "team_id": team.id
    }

@app.get("/api/teams/my-team")
def get_my_team(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    """Get team where user is leader"""
    team = crud.get_team_by_leader(db, current_user.id)
    
    if not team:
        return {"team": None, "members": []}
    
    members = crud.get_team_members(db, team.id)
    
    member_data = []
    for member in members:
        user = member.user
        
        # Get metrics for this user
        total_sessions = db.query(func.count(models.ReviewSession.id)).filter(
            models.ReviewSession.initiator_id == user.id
        ).scalar()
        
        accepted = db.query(func.count(models.Suggestion.id)).filter(
            models.Suggestion.user_id == user.id,
            models.Suggestion.state == models.SuggestionState.accepted
        ).scalar()
        
        rejected = db.query(func.count(models.Suggestion.id)).filter(
            models.Suggestion.user_id == user.id,
            models.Suggestion.state == models.SuggestionState.rejected
        ).scalar()
        
        member_data.append({
            "id": member.id,
            "user_id": user.id,
            "name": user.full_name or user.username,
            "email": user.email,
            "status": member.status,
            "joined_at": member.joined_at.isoformat(),
            "accepted": accepted or 0,
            "rejected": rejected or 0,
            "total_sessions": total_sessions or 0
        })
    
    return {
        "team": {
            "id": team.id,
            "name": team.name,
            "leader": {
                "name": current_user.full_name or current_user.username,
                "email": current_user.email
            }
        },
        "members": member_data
    }

@app.get("/api/teams/invitations")
def get_team_invitations(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    """Get pending team invitations for current user"""
    invitations = crud.get_user_team_invitations(db, current_user.id)
    
    invitation_data = []
    for inv in invitations:
        team = inv.team
        leader = team.leader
        
        invitation_data.append({
            "id": inv.id,
            "team_id": team.id,
            "team_name": team.name,
            "leader_name": leader.full_name or leader.username,
            "leader_email": leader.email,
            "invited_at": inv.joined_at.isoformat()
        })
    
    return {"invitations": invitation_data}

@app.post("/api/teams/invitations/{invitation_id}/accept")
def accept_team_invitation(
    invitation_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    """Accept team invitation"""
    invitation = db.query(models.TeamMember).filter(
        models.TeamMember.id == invitation_id,
        models.TeamMember.user_id == current_user.id
    ).first()
    
    if not invitation:
        raise HTTPException(status_code=404, detail="Invitation not found")
    
    crud.update_team_member_status(db, invitation_id, "accepted")
    
    return {"message": "Invitation accepted"}

@app.post("/api/teams/invitations/{invitation_id}/reject")
def reject_team_invitation(
    invitation_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    """Reject team invitation"""
    invitation = db.query(models.TeamMember).filter(
        models.TeamMember.id == invitation_id,
        models.TeamMember.user_id == current_user.id
    ).first()
    
    if not invitation:
        raise HTTPException(status_code=404, detail="Invitation not found")
    
    db.delete(invitation)
    db.commit()
    
    return {"message": "Invitation rejected"}

@app.delete("/api/teams/members/{member_id}")
def remove_team_member(
    member_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    """Remove member from team (leader only)"""
    member = db.query(models.TeamMember).filter(
        models.TeamMember.id == member_id
    ).first()
    
    if not member:
        raise HTTPException(status_code=404, detail="Member not found")
    
    # Verify current user is team leader
    if member.team.leader_id != current_user.id:
        raise HTTPException(status_code=403, detail="Only team leader can remove members")
    
    crud.remove_team_member(db, member_id)
    
    return {"message": "Member removed"}

@app.get("/api/teams/members/{user_id}/metrics")
def get_member_metrics(
    user_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    """Get detailed metrics for a team member"""
    team = crud.get_team_by_leader(db, current_user.id)
    
    if not team:
        raise HTTPException(status_code=403, detail="Not a team leader")
    
    # Verify user is in team
    member = db.query(models.TeamMember).filter(
        models.TeamMember.team_id == team.id,
        models.TeamMember.user_id == user_id,
        models.TeamMember.status == "accepted"
    ).first()
    
    if not member:
        raise HTTPException(status_code=404, detail="Member not found in team")
    
    user = member.user
    
    # Get metrics
    accepted = db.query(func.count(models.Suggestion.id)).filter(
        models.Suggestion.user_id == user_id,
        models.Suggestion.state == models.SuggestionState.accepted
    ).scalar()
    
    rejected = db.query(func.count(models.Suggestion.id)).filter(
        models.Suggestion.user_id == user_id,
        models.Suggestion.state == models.SuggestionState.rejected
    ).scalar()
    
    pending = db.query(func.count(models.Suggestion.id)).filter(
        models.Suggestion.user_id == user_id,
        models.Suggestion.state == models.SuggestionState.pending
    ).scalar()
    
    total_sessions = db.query(func.count(models.ReviewSession.id)).filter(
        models.ReviewSession.initiator_id == user_id
    ).scalar()
    
    return {
        "user": {
            "id": user.id,
            "name": user.full_name or user.username,
            "email": user.email
        },
        "metrics": {
            "total_sessions": total_sessions or 0,
            "accepted_count": accepted or 0,
            "rejected_count": rejected or 0,
            "pending_count": pending or 0,
            "acceptance_rate": round(accepted / (accepted + rejected) * 100, 2) if (accepted + rejected) > 0 else 0
        }
    }
# Add this endpoint in your main.py (after the team endpoints)

@app.get("/api/invitations")
def get_user_invitations_count(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    """Get count of pending invitations for current user (for badge display)"""
    # Count peer reviewer invitations
    peer_invitations = db.query(models.PeerReviewer).filter(
        models.PeerReviewer.user_id == current_user.id,
        models.PeerReviewer.status == "pending"
    ).count()
    
    # Count team invitations
    team_invitations = db.query(models.TeamMember).filter(
        models.TeamMember.user_id == current_user.id,
        models.TeamMember.status == "pending"
    ).count()
    
    return {
        "count": peer_invitations + team_invitations,
        "peer_invitations": peer_invitations,
        "team_invitations": team_invitations
    }
# Email utility for team invitations
# Email utility for team invitations
def send_team_invitation_email(email: str, leader_name: str, team_name: str) -> bool:
    """Send team invitation email using SendGrid"""
    try:
        message = Mail(
            from_email=(os.getenv('SENDGRID_FROM_EMAIL', 'lohitha.kunduru28@gmail.com'), 'CodeCritic'),
            to_emails=email,
            subject=f'Team Invitation from {leader_name}',
            html_content=f'''
            <html>
            <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333;">
                <div style="max-width: 600px; margin: 0 auto; padding: 20px;">
                    <h2 style="color: #4f46e5;">You've been invited to join a team!</h2>
                    <p><strong>{leader_name}</strong> has invited you to join their team: <strong>{team_name}</strong></p>
                    <p style="margin: 30px 0;">
                        <a href="{FRONTEND_URL}/invitations" 
                           style="display: inline-block; padding: 12px 24px; background: #4f46e5; color: white; text-decoration: none; border-radius: 6px; font-weight: bold;">
                           View Invitation
                        </a>
                    </p>
                    <p style="color: #666; font-size: 14px;">
                        Please log in to CodeCritic to accept or decline this invitation.
                    </p>
                    <hr style="border: none; border-top: 1px solid #eee; margin: 30px 0;">
                    <p style="color: #999; font-size: 12px;">
                        CodeCritic - Code Review Platform
                    </p>
                </div>
            </body>
            </html>
            '''
        )
        
        sg = SendGridAPIClient(os.getenv('SENDGRID_API_KEY'))
        response = sg.send(message)
        
        if response.status_code == 202:
            print(f"✅ Team invitation sent to {email}")
            return True
        else:
            print(f"⚠️ SendGrid returned status: {response.status_code}")
            return False
            
    except Exception as e:
        print(f"❌ Error sending team invitation: {e}")
        return False
# ============= SUGGESTION ACTION ENDPOINTS =============

@app.post("/api/suggestions/{suggestion_id}/accept")
async def accept_suggestion(
    suggestion_id: int,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Accept a suggestion and update learning patterns"""
    suggestion = db.query(models.Suggestion).filter(
        models.Suggestion.id == suggestion_id
    ).first()
    
    if not suggestion:
        raise HTTPException(status_code=404, detail="Suggestion not found")
    
    # Apply acceptance
    crud.apply_suggestion_action(
        db=db,
        suggestion_id=suggestion_id,
        user_id=current_user.id,
        action='accepted'
    )
    
    # ✅ UPDATE LEARNING PATTERN
    suggestion_dict = {
        "severity": suggestion.severity,
        "message": suggestion.message,
        "pattern_fingerprint": suggestion.pattern_fingerprint
    }
    
    crud.update_user_feedback_pattern(
        db=db,
        user_id=current_user.id,
        suggestion=suggestion_dict,
        action='accepted'
    )
    
    return {"status": "accepted", "message": "Suggestion accepted and preferences updated"}


@app.post("/api/suggestions/{suggestion_id}/reject")
async def reject_suggestion(
    suggestion_id: int,
    data: dict = Body(...),
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Reject a suggestion and learn from it"""
    suggestion = db.query(models.Suggestion).filter(
        models.Suggestion.id == suggestion_id
    ).first()
    
    if not suggestion:
        raise HTTPException(status_code=404, detail="Suggestion not found")
    
    # Apply rejection
    reject_reason = data.get("reason")
    crud.apply_suggestion_action(
        db=db,
        suggestion_id=suggestion_id,
        user_id=current_user.id,
        action='rejected',
        reject_reason=reject_reason
    )
    
    # ✅ UPDATE LEARNING PATTERN - THIS IS KEY!
    suggestion_dict = {
        "severity": suggestion.severity,
        "message": suggestion.message,
        "pattern_fingerprint": suggestion.pattern_fingerprint
    }
    
    crud.update_user_feedback_pattern(
        db=db,
        user_id=current_user.id,
        suggestion=suggestion_dict,
        action='rejected'
    )
    
    return {
        "status": "rejected", 
        "message": "Suggestion rejected and preferences learned",
        "learning_active": True
    }


# ============= WEBSOCKET NOTIFICATION ENDPOINTS =============

@app.post("/api/worker/notify-suggestion")
async def notify_suggestion(payload: dict = Body(...)):
    """
    Endpoint for worker to notify frontend of new suggestions via WebSocket
    """
    session_id = str(payload.get("session_id"))
    suggestion = payload.get("suggestion")
    
    await manager.send_to_session(session_id, {
        "type": "new_suggestion",
        "suggestion": suggestion
    })
    
    return {"status": "notified"}

@app.post("/api/worker/notify-review")
async def notify_review(payload: dict = Body(...)):
    """
    Endpoint for worker to notify frontend of completed review via WebSocket
    """
    session_id = str(payload.get("session_id"))
    file_id = payload.get("file_id")
    review_text = payload.get("review_text")
    
    if not session_id or not review_text:
        raise HTTPException(status_code=400, detail="session_id and review_text are required")
    
    await manager.send_to_session(session_id, {
        "type": "new_suggestion",
        "file_id": file_id,
        "review_text": review_text
    })
    
    return {"status": "notified", "session_id": session_id}
# Add this new endpoint to your app/main.py

@app.post("/api/sessions/{session_id}/apply-modifications")
async def apply_modifications(
    session_id: int,
    payload: dict = Body(...),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    """
    Apply accepted/rejected suggestions and get modified code for a specific file
    """
    file_id = payload.get('file_id')
    accepted_suggestions = payload.get('accepted_suggestions', [])
    rejected_suggestions = payload.get('rejected_suggestions', [])
    
    if not file_id:
        raise HTTPException(status_code=400, detail="file_id is required")
    
    # Get the original file
    file_blob = db.query(models.FileBlob).filter(
        models.FileBlob.id == file_id,
        models.FileBlob.session_id == session_id
    ).first()
    
    if not file_blob:
        raise HTTPException(status_code=404, detail="File not found")
    
    # If no accepted suggestions, return original code
    if not accepted_suggestions:
        return {
            "original_code": file_blob.content,
            "modified_code": file_blob.content,
            "accepted_count": 0,
            "rejected_count": len(rejected_suggestions)
        }
    
    # Prepare suggestions for modification
    from app.gemini_client import get_modified_code
    
    accepted_for_api = [
        {
            "message": s.get('message', ''),
            "line_number": s.get('line_number', 1),
            "explanation": s.get('explanation', '')
        }
        for s in accepted_suggestions
    ]
    
    rejected_for_api = [
        {
            "message": s.get('message', ''),
            "line_number": s.get('line_number', 1),
            "explanation": s.get('explanation', '')
        }
        for s in rejected_suggestions
    ]
    
    # Generate modified code
    modified_code = get_modified_code(
        original_code=file_blob.content,
        language=file_blob.language,
        accepted_suggestions=accepted_for_api,
        rejected_suggestions=rejected_for_api
    )
    
    return {
        "original_code": file_blob.content,
        "modified_code": modified_code,
        "accepted_count": len(accepted_suggestions),
        "rejected_count": len(rejected_suggestions),
        "file_path": file_blob.path,
        "language": file_blob.language
    }


@app.get("/api/sessions/{session_id}/code")
def get_session_code(
    session_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    """
    Get all code files for a session
    """
    files = db.query(models.FileBlob).filter(
        models.FileBlob.session_id == session_id
    ).all()
    
    return {
        "files": [{
            "id": f.id,
            "path": f.path,
            "content": f.content,
            "language": f.language,
            "lines_count": f.lines_count
        } for f in files]
    }


@app.post("/api/reviews/start-folder")
async def start_review_folder(
    project_id: int = Form(...),
    branch: str = Form("main"),
    session_id: int = Form(...),
    files: List[UploadFile] = File(...),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    """Start review with multiple files from a folder"""
    if not files:
        raise HTTPException(status_code=400, detail="No files provided")
    
    session = db.query(models.ReviewSession).filter(
        models.ReviewSession.id == session_id
    ).first()
    
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    
    # ✅ CREATE SUBMISSION RECORD (THIS WAS MISSING!)
    submission = models.CodeSubmission(
        session_id=session_id,
        submission_type="folder",
        submission_order=1,
        submission_metadata={"file_count": len(files)}
    )
    db.add(submission)
    db.commit()
    db.refresh(submission)
    
    file_ids = []
    
    for file in files:
        if not is_supported_file(file.filename):
            continue
            
        language = detect_language_from_extension(file.filename)
        
        try:
            contents = await file.read()
            file_blob = crud.add_file_blob(
                db,
                session.id,
                file.filename,
                language,
                contents.decode("utf-8", "ignore"),
                lines_count=len(contents.splitlines()),
                submission_id=submission.id  # ✅ LINK TO SUBMISSION
            )
            file_ids.append(file_blob.id)
        except Exception as e:
            print(f"Error processing file {file.filename}: {e}")
            continue
    
    if not file_ids:
        raise HTTPException(status_code=400, detail="No valid files could be processed")
    
    db.commit()
    process_review_task.delay(session.id)  # This will now find the submission
    
    return {
        "success": True,
        "session_id": session.id,
        "submission_id": submission.id,  # ✅ RETURN SUBMISSION ID
        "file_ids": file_ids,
        "files_processed": len(file_ids),
        "message": f"{len(file_ids)} files submitted for review"
    }
@app.post("/api/reviews/validate-github")
async def validate_github_repo(
    payload: dict = Body(...),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    """
    Validate GitHub repository URL before cloning
    """
    repo_url = payload.get("repo_url")
    
    if not repo_url:
        raise HTTPException(status_code=400, detail="Repository URL is required")
    
    # Basic URL validation
    if not repo_url.startswith(('https://github.com/', 'http://github.com/')):
        raise HTTPException(
            status_code=400, 
            detail="Please provide a valid GitHub repository URL"
        )
    
    try:
        # Test if repository is accessible
        response = http_requests.get(repo_url, timeout=10)
        if response.status_code == 404:
            raise HTTPException(status_code=400, detail="Repository not found")
        elif response.status_code != 200:
            raise HTTPException(
                status_code=400, 
                detail=f"Repository might be private or inaccessible (HTTP {response.status_code})"
            )
            
        return {
            "valid": True,
            "message": "Repository URL is valid and accessible"
        }
        
    except http_requests.exceptions.RequestException as e:
        raise HTTPException(
            status_code=400, 
            detail=f"Cannot access repository: {str(e)}"
        )
@app.post("/api/reviews/start-github")
async def start_review_github(
    payload: dict = Body(...),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    """
    Start review with GitHub repository - with proper Windows support and background cleanup
    """
    repo_url = payload.get("repo_url") or payload.get("github_url") or payload.get("githubUrl")
    project_id = payload.get("project_id")
    branch = payload.get("branch", "main")
    session_id = payload.get("session_id")

    if not repo_url:
        raise HTTPException(status_code=400, detail="GitHub URL is required")
    
    if not session_id:
        raise HTTPException(status_code=400, detail="Session ID is required")

    session = db.query(models.ReviewSession).filter(
        models.ReviewSession.id == session_id
    ).first()
    
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    
    # ✅ CREATE SUBMISSION RECORD
    submission = models.CodeSubmission(
        session_id=session_id,
        submission_type="repo",
        submission_order=1,
        submission_metadata={"repo_url": repo_url, "branch": branch}
    )
    db.add(submission)
    db.commit()
    db.refresh(submission)

    temp_dir = None
    try:
        from app.services.review_service import cleanup_service
        base_temp_dir = ensure_temp_dir()
        temp_dir = base_temp_dir / str(session.id)
        
        if temp_dir.exists():
            old_dir = temp_dir.parent / f"{session.id}_old_{int(datetime.now().timestamp())}"
            try:
                temp_dir.rename(old_dir)
                cleanup_service.schedule_cleanup(str(old_dir))
            except Exception as e:
                print(f"Warning: Could not rename old directory: {e}")
                cleanup_service.schedule_cleanup(str(temp_dir))
            temp_dir.mkdir(parents=True, exist_ok=True)
        
        print(f"Cloning repository {repo_url} to {temp_dir}")
        git.Repo.clone_from(repo_url, str(temp_dir), branch=branch)
        
        file_count = 0
        file_ids = []
        
        for root, dirs, files in os.walk(str(temp_dir)):
            dirs[:] = [d for d in dirs if not d.startswith('.') and d not in ['node_modules', 'venv', '__pycache__', '.git']]
            
            for file in files:
                if is_supported_file(file):
                    file_path = os.path.join(root, file)
                    relative_path = os.path.relpath(file_path, str(temp_dir))
                    language = detect_language_from_extension(file)
                    
                    try:
                        with open(file_path, 'r', encoding='utf-8', errors='ignore') as f:
                            file_content = f.read()
                        
                        # ✅ LINK TO SUBMISSION
                        file_blob = crud.add_file_blob(
                            db,
                            session_id=session.id,
                            path=relative_path,
                            language=language,
                            content=file_content,
                            lines_count=len(file_content.splitlines()),
                            submission_id=submission.id  # ✅ IMPORTANT
                        )
                        file_ids.append(file_blob.id)
                        file_count += 1
                    except Exception as e:
                        print(f"Error processing file {relative_path}: {e}")
                        continue
        
        db.commit()
        
        if file_count == 0:
            raise HTTPException(status_code=400, detail="No supported code files found in repository")
        
        process_review_task.delay(session.id)

        return {
            "success": True,
            "session_id": session.id,
            "file_ids": file_ids,
            "files_processed": file_count,
            "message": f"GitHub repository cloned successfully. {file_count} files queued for review."
        }
        
    except git.exc.GitCommandError as e:
        error_msg = str(e)
        if "Access is denied" in error_msg or "Permission denied" in error_msg:
            detail = "Permission denied when accessing repository."
        elif "not found" in error_msg.lower():
            detail = "Repository not found."
        elif "authentication" in error_msg.lower():
            detail = "Authentication failed."
        else:
            detail = f"Failed to clone repository: {error_msg}"
        
        if temp_dir and temp_dir.exists():
            cleanup_service.schedule_cleanup(str(temp_dir))
        raise HTTPException(status_code=400, detail=detail)
        
    except Exception as e:
        if temp_dir and temp_dir.exists():
            cleanup_service.schedule_cleanup(str(temp_dir))
        raise HTTPException(status_code=500, detail=f"An unexpected error occurred: {str(e)}")
        
    else:
        if temp_dir and temp_dir.exists():
            cleanup_service.schedule_cleanup(str(temp_dir))
@app.get("/api/teams/my-memberships")
def get_my_memberships(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    """Get all teams where current user is a member (not leader)"""
    
    # Get all team memberships for current user
    memberships = db.query(models.TeamMember).filter(
        models.TeamMember.user_id == current_user.id
    ).all()
    
    membership_data = []
    for member in memberships:
        team = member.team
        leader = team.leader
        
        # Skip if user is the leader (shown in "My Team" instead)
        if leader.id == current_user.id:
            continue
        
        membership_data.append({
            "id": member.id,
            "team_id": team.id,
            "team_name": team.name,
            "leader_name": leader.full_name or leader.username,
            "leader_email": leader.email,
            "status": member.status,
            "joined_at": member.joined_at.isoformat()
        })
    
    return {
        "memberships": membership_data,
        "count": len(membership_data)
    }
# Add these endpoints to your main.py

# ============= PEER REVIEW HISTORY ENDPOINTS =============

@app.get("/api/peer-reviews/my-reviews")
async def get_my_peer_reviews(
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Get all peer review sessions for current user (active and completed)
    """
    # Get all peer reviewer records for current user
    peer_reviews = db.query(models.PeerReviewer).filter(
        models.PeerReviewer.user_id == current_user.id,
        models.PeerReviewer.status == "accepted"  # Only accepted invitations
    ).all()
    
    active_reviews = []
    completed_reviews = []
    
    for peer_review in peer_reviews:
        session = peer_review.session
        
        # Count suggestions
        total_suggestions = db.query(func.count(models.Suggestion.id)).filter(
            models.Suggestion.session_id == session.id
        ).scalar()
        
        pending_suggestions = db.query(func.count(models.Suggestion.id)).filter(
            models.Suggestion.session_id == session.id,
            models.Suggestion.state == models.SuggestionState.pending
        ).scalar()
        
        # Count suggestions reviewed by this user
        reviewed_by_me = db.query(func.count(models.Suggestion.id)).filter(
            models.Suggestion.session_id == session.id,
            models.Suggestion.user_id == current_user.id
        ).scalar()
        
        review_data = {
            "peer_review_id": peer_review.id,
            "session_id": session.id,
            "session_name": session.session_name or f"Session {session.id}",
            "owner": {
                "id": session.initiator.id,
                "username": session.initiator.username,
                "email": session.initiator.email,
                "name": session.initiator.full_name or session.initiator.username
            },
            "branch": session.branch,
            "status": session.status.value,
            "total_suggestions": total_suggestions or 0,
            "pending_suggestions": pending_suggestions or 0,
            "reviewed_by_me": reviewed_by_me or 0,
            "accepted_at": peer_review.added_at.isoformat(),
            "last_activity": session.updated_at.isoformat() if session.updated_at else session.created_at.isoformat()
        }
        
        # Determine if review is active or completed
        if pending_suggestions > 0 or session.status == models.SessionStatus.ACTIVE:
            active_reviews.append(review_data)
        else:
            completed_reviews.append(review_data)
    
    return {
        "active_reviews": active_reviews,
        "completed_reviews": completed_reviews,
        "total_active": len(active_reviews),
        "total_completed": len(completed_reviews)
    }


@app.post("/api/peer-reviews/{peer_review_id}/leave")
async def leave_peer_review(
    peer_review_id: int,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Leave a peer review session (mark as completed/inactive)
    """
    peer_review = db.query(models.PeerReviewer).filter(
        models.PeerReviewer.id == peer_review_id,
        models.PeerReviewer.user_id == current_user.id
    ).first()
    
    if not peer_review:
        raise HTTPException(status_code=404, detail="Peer review not found")
    
    # Instead of deleting, mark as "left"
    peer_review.status = "left"
    db.commit()
    
    # Notify session owner
    session = peer_review.session
    await manager.send_personal_message(
        {
            "type": "peer_reviewer_left",
            "session_id": session.id,
            "reviewer": current_user.username,
            "message": f"{current_user.username} has left the review session"
        },
        session.initiator_id
    )
    
    return {
        "message": "Successfully left the review session",
        "session_id": session.id
    }


@app.post("/api/peer-reviews/{peer_review_id}/rejoin")
async def rejoin_peer_review(
    peer_review_id: int,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Rejoin a peer review session that was previously left
    """
    peer_review = db.query(models.PeerReviewer).filter(
        models.PeerReviewer.id == peer_review_id,
        models.PeerReviewer.user_id == current_user.id
    ).first()
    
    if not peer_review:
        raise HTTPException(status_code=404, detail="Peer review not found")
    
    if peer_review.status != "left":
        raise HTTPException(status_code=400, detail="You haven't left this review")
    
    # Rejoin
    peer_review.status = "accepted"
    db.commit()
    
    # Notify session owner
    session = peer_review.session
    await manager.send_personal_message(
        {
            "type": "peer_reviewer_rejoined",
            "session_id": session.id,
            "reviewer": current_user.username,
            "message": f"{current_user.username} has rejoined the review session"
        },
        session.initiator_id
    )
    
    return {
        "message": "Successfully rejoined the review session",
        "session_id": session.id
    }


@app.get("/api/peer-reviews/session/{session_id}/details")
async def get_peer_review_session_details(
    session_id: int,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Get detailed information about a peer review session
    """
    # Verify peer reviewer access
    peer_review = db.query(models.PeerReviewer).filter(
        models.PeerReviewer.session_id == session_id,
        models.PeerReviewer.user_id == current_user.id,
        models.PeerReviewer.status.in_(["accepted", "left"])
    ).first()
    
    if not peer_review:
        raise HTTPException(
            status_code=403,
            detail="You don't have access to this review session"
        )
    
    session = db.query(models.ReviewSession).filter(
        models.ReviewSession.id == session_id
    ).first()
    
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    
    # Get file count
    total_files = db.query(func.count(models.FileBlob.id)).filter(
        models.FileBlob.session_id == session_id
    ).scalar()
    
    # Get suggestion counts
    total_suggestions = db.query(func.count(models.Suggestion.id)).filter(
        models.Suggestion.session_id == session_id
    ).scalar()
    
    pending_suggestions = db.query(func.count(models.Suggestion.id)).filter(
        models.Suggestion.session_id == session_id,
        models.Suggestion.state == models.SuggestionState.pending
    ).scalar()
    
    accepted_suggestions = db.query(func.count(models.Suggestion.id)).filter(
        models.Suggestion.session_id == session_id,
        models.Suggestion.state == models.SuggestionState.accepted
    ).scalar()
    
    rejected_suggestions = db.query(func.count(models.Suggestion.id)).filter(
        models.Suggestion.session_id == session_id,
        models.Suggestion.state == models.SuggestionState.rejected
    ).scalar()
    
    # Get suggestions reviewed by current user
    my_reviews = db.query(func.count(models.Suggestion.id)).filter(
        models.Suggestion.session_id == session_id,
        models.Suggestion.user_id == current_user.id
    ).scalar()
    
    # Get all peer reviewers
    peer_reviewers = db.query(models.PeerReviewer).filter(
        models.PeerReviewer.session_id == session_id,
        models.PeerReviewer.status.in_(["accepted", "left"])
    ).all()
    
    reviewers_data = []
    for pr in peer_reviewers:
        user = pr.user
        # Count suggestions reviewed by this reviewer
        reviewed_count = db.query(func.count(models.Suggestion.id)).filter(
            models.Suggestion.session_id == session_id,
            models.Suggestion.user_id == user.id
        ).scalar()
        
        reviewers_data.append({
            "id": user.id,
            "username": user.username,
            "email": user.email,
            "name": user.full_name or user.username,
            "status": pr.status,
            "reviewed_count": reviewed_count or 0,
            "is_me": user.id == current_user.id
        })
    
    return {
        "session": {
            "id": session.id,
            "name": session.session_name or f"Session {session.id}",
            "branch": session.branch,
            "status": session.status.value,
            "created_at": session.created_at.isoformat(),
            "owner": {
                "id": session.initiator.id,
                "username": session.initiator.username,
                "email": session.initiator.email,
                "name": session.initiator.full_name or session.initiator.username
            }
        },
        "statistics": {
            "total_files": total_files or 0,
            "total_suggestions": total_suggestions or 0,
            "pending_suggestions": pending_suggestions or 0,
            "accepted_suggestions": accepted_suggestions or 0,
            "rejected_suggestions": rejected_suggestions or 0,
            "reviewed_by_me": my_reviews or 0
        },
        "peer_reviewers": reviewers_data,
        "my_status": peer_review.status
    }


@app.get("/api/peer-reviews/stats")
async def get_peer_review_stats(
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Get overall peer review statistics for current user
    """
    # Total reviews participated in
    total_reviews = db.query(func.count(models.PeerReviewer.id)).filter(
        models.PeerReviewer.user_id == current_user.id,
        models.PeerReviewer.status.in_(["accepted", "left"])
    ).scalar()
    
    # Active reviews
    active_peer_reviews = db.query(models.PeerReviewer).filter(
        models.PeerReviewer.user_id == current_user.id,
        models.PeerReviewer.status == "accepted"
    ).all()
    
    active_count = 0
    for pr in active_peer_reviews:
        pending = db.query(func.count(models.Suggestion.id)).filter(
            models.Suggestion.session_id == pr.session_id,
            models.Suggestion.state == models.SuggestionState.pending
        ).scalar()
        if pending > 0:
            active_count += 1
    
    # Total suggestions reviewed
    total_reviewed = db.query(func.count(models.Suggestion.id)).filter(
        models.Suggestion.user_id == current_user.id
    ).scalar()
    
    # Accepted by me
    accepted_by_me = db.query(func.count(models.Suggestion.id)).filter(
        models.Suggestion.user_id == current_user.id,
        models.Suggestion.state == models.SuggestionState.accepted
    ).scalar()
    
    # Rejected by me
    rejected_by_me = db.query(func.count(models.Suggestion.id)).filter(
        models.Suggestion.user_id == current_user.id,
        models.Suggestion.state == models.SuggestionState.rejected
    ).scalar()
    
    return {
        "total_reviews": total_reviews or 0,
        "active_reviews": active_count,
        "completed_reviews": (total_reviews or 0) - active_count,
        "total_suggestions_reviewed": total_reviewed or 0,
        "suggestions_accepted": accepted_by_me or 0,
        "suggestions_rejected": rejected_by_me or 0,
        "acceptance_rate": round((accepted_by_me / total_reviewed * 100), 2) if total_reviewed else 0
    }
@app.get("/api/metrics/global")
def get_global_metrics(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    """
    Get aggregated metrics across ALL sessions for current user
    """
    # Total sessions created
    total_sessions = db.query(func.count(models.ReviewSession.id)).filter(
        models.ReviewSession.initiator_id == current_user.id
    ).scalar()
    
    # Active sessions
    active_sessions = db.query(func.count(models.ReviewSession.id)).filter(
        models.ReviewSession.initiator_id == current_user.id,
        models.ReviewSession.status == models.SessionStatus.ACTIVE
    ).scalar()
    
    # Get all suggestions across ALL user sessions
    user_session_ids = db.query(models.ReviewSession.id).filter(
        models.ReviewSession.initiator_id == current_user.id
    ).subquery()
    
    # Total suggestions
    total_suggestions = db.query(func.count(models.Suggestion.id)).filter(
        models.Suggestion.session_id.in_(user_session_ids)
    ).scalar()
    
    # Accepted suggestions
    accepted_suggestions = db.query(func.count(models.Suggestion.id)).filter(
        models.Suggestion.session_id.in_(user_session_ids),
        models.Suggestion.state == models.SuggestionState.accepted
    ).scalar()
    
    # Rejected suggestions
    rejected_suggestions = db.query(func.count(models.Suggestion.id)).filter(
        models.Suggestion.session_id.in_(user_session_ids),
        models.Suggestion.state == models.SuggestionState.rejected
    ).scalar()
    
    # Pending suggestions
    pending_suggestions = db.query(func.count(models.Suggestion.id)).filter(
        models.Suggestion.session_id.in_(user_session_ids),
        models.Suggestion.state == models.SuggestionState.pending
    ).scalar()
    
    # Total files reviewed
    total_files = db.query(func.count(models.FileBlob.id)).filter(
        models.FileBlob.session_id.in_(user_session_ids)
    ).scalar()
    
    # Calculate acceptance rate
    total_reviewed = accepted_suggestions + rejected_suggestions
    acceptance_rate = round((accepted_suggestions / total_reviewed * 100), 2) if total_reviewed > 0 else 0
    
    # Get peer reviewers count (unique users who have reviewed)
    peer_reviewer_count = db.query(func.count(func.distinct(models.PeerReviewer.user_id))).filter(
        models.PeerReviewer.session_id.in_(user_session_ids),
        models.PeerReviewer.status == "accepted"
    ).scalar()
    
    # ✅ MAKE SURE YOU HAVE THIS SEVERITY BREAKDOWN SECTION
    severity_counts = {}
    for severity in ['critical', 'major', 'minor', 'info']:
        count = db.query(func.count(models.Suggestion.id)).filter(
            models.Suggestion.session_id.in_(user_session_ids),
            models.Suggestion.severity == severity
        ).scalar()
        severity_counts[severity] = count or 0
    
    return {
        "overview": {
            "total_sessions": total_sessions or 0,
            "active_sessions": active_sessions or 0,
            "completed_sessions": (total_sessions or 0) - (active_sessions or 0),
            "total_files": total_files or 0,
            "peer_reviewers": peer_reviewer_count or 0
        },
        "suggestions": {
            "total": total_suggestions or 0,
            "accepted": accepted_suggestions or 0,
            "rejected": rejected_suggestions or 0,
            "pending": pending_suggestions or 0,
            "acceptance_rate": acceptance_rate
        },
        "severity_breakdown": severity_counts  # ✅ THIS MUST BE HERE
    }

# ============================================================================
# ✅ FEATURE 3: NEW ENDPOINT - View User's Learned Preferences
# ============================================================================
@app.get("/api/users/me/learning-stats")
async def get_my_learning_stats(
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Get user's learned preferences and patterns.
    Shows which suggestion types the user likes/dislikes.
    """
    stats = crud.get_user_learning_stats(db, current_user.id)
    
    return {
        "user_id": current_user.id,
        "learning_active": True,
        "stats": stats
    }
# ============================================================================
# ✅ FEATURE 1: SESSION RENAME ENDPOINT
# ============================================================================
@app.patch("/api/sessions/{session_id}/rename")
async def rename_session_endpoint(
    session_id: int,
    payload: dict = Body(...),
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Rename a session's display name.
    Backend continues using session_id everywhere.
    
    Payload: {"name": "My Custom Session Name"}
    """
    # Get the session
    session = db.query(models.ReviewSession).filter(
        models.ReviewSession.id == session_id,
        models.ReviewSession.initiator_id == current_user.id  # Only owner can rename
    ).first()
    
    if not session:
        raise HTTPException(status_code=404, detail="Session not found or unauthorized")
    
    # Update display name
    new_name = payload.get("name", "").strip()
    session.session_name = new_name[:100] if new_name else None  # Max 100 chars or null
    
    db.commit()
    db.refresh(session)
    
    return {
        "id": session.id,
        "session_name": session.session_name,
        "message": "Session renamed successfully"
    }


# ============================================================================
# ✅ FEATURE 2: ERROR METRICS ENDPOINT
# ============================================================================
@app.get("/api/metrics/errors")
async def get_error_metrics_endpoint(
    days: int = Query(30, description="Number of days to look back"),
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Get error metrics for the current user.
    Returns error type breakdown for bar chart in metrics page.
    
    Example response:
    {
        "error_counts": [
            {"error_type": "RESOURCE_EXHAUSTED", "count": 15},
            {"error_type": "TIMEOUT", "count": 8}
        ],
        "total_errors": 23,
        "period_days": 30
    }
    """
    error_data = crud.get_error_metrics(db, current_user.id, days)
    
    total_errors = sum(e['count'] for e in error_data)
    
    return {
        "error_counts": error_data,
        "total_errors": total_errors,
        "period_days": days
    }
@app.get("/api/metrics/rejected-by-error-type")
async def get_rejected_by_error_type(
    days: int = 30,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    from datetime import datetime, timedelta
    from sqlalchemy import func
    
    # ✅ FIX: Extract user_id properly
    user_id = current_user.id if hasattr(current_user, 'id') else current_user.get('id')
    
    cutoff_date = datetime.utcnow() - timedelta(days=days)
    
    # Query rejected suggestions grouped by error_code
    results = db.query(
        models.Suggestion.error_code,
        func.count(models.Suggestion.id).label('rejection_count')
    ).filter(
        models.Suggestion.user_id == user_id,  # ✅ FIXED!
        models.Suggestion.state == 'rejected',
        models.Suggestion.error_code.isnot(None),
        models.Suggestion.created_at >= cutoff_date
    ).group_by(
        models.Suggestion.error_code
    ).order_by(
        func.count(models.Suggestion.id).desc()
    ).all()
    
    rejection_data = [
        {
            "error_code": row.error_code,
            "count": row.rejection_count
        }
        for row in results
    ]
    
    return {
        "rejection_counts": rejection_data,
        "total_rejections": sum(r['count'] for r in rejection_data)
    }
@app.get("/api/metrics/accepted-by-error-type")
async def get_accepted_suggestions_by_error_type(
    days: int = 30,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Get count of accepted suggestions grouped by error_code for the user
    """
    from datetime import datetime, timedelta
    from sqlalchemy import func
    
    # Calculate cutoff date
    cutoff_date = datetime.utcnow() - timedelta(days=days)
    
    # Get all sessions for this user
    user_session_ids = db.query(models.ReviewSession.id).filter(
        models.ReviewSession.initiator_id == current_user.id
    ).subquery()
    
    # Query accepted suggestions grouped by error_code
    acceptance_counts = db.query(
        models.Suggestion.error_code,
        func.count(models.Suggestion.id).label('count')
    ).filter(
        models.Suggestion.session_id.in_(user_session_ids),
        models.Suggestion.state == models.SuggestionState.accepted,
        models.Suggestion.feedback_timestamp >= cutoff_date,
        models.Suggestion.error_code.isnot(None)  # Only count suggestions with error_code
    ).group_by(
        models.Suggestion.error_code
    ).order_by(
        func.count(models.Suggestion.id).desc()
    ).all()
    
    # Format results
    result = [
        {
            "error_code": row.error_code,
            "count": row.count
        }
        for row in acceptance_counts
    ]
    
    return {
        "acceptance_counts": result,
        "period_days": days
    }
@app.get("/api/supported-languages")
async def get_supported_languages():
    """
    Return list of all supported programming languages for code review.
    This endpoint provides the language list dynamically so frontend doesn't need hardcoded values.
    """
    from app import gemini_client
    
    # Generate sorted list of languages with proper display names
    languages = []
    for lang_key in sorted(gemini_client.LANGUAGE_EXTENSIONS.keys()):
        # Create user-friendly display name
        display_name = {
            'cpp': 'C++',
            'csharp': 'C#',
            'javascript': 'JavaScript',
            'typescript': 'TypeScript',
            'objective-c': 'Objective-C',
            'powershell': 'PowerShell',
            'vimscript': 'VimScript',
        }.get(lang_key, lang_key.title())
        
        languages.append({
            "value": lang_key,
            "label": display_name,
            "extensions": gemini_client.LANGUAGE_EXTENSIONS[lang_key]
        })
    
    return {
        "languages": languages,
        "total_count": len(languages)
    }


if __name__ == "__main__":
    uvicorn.run("app.main:app", host="localhost", port=8000, reload=True)