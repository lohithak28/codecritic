from fastapi import FastAPI
from dotenv import load_dotenv
import os
import google.generativeai as genai

# Import routers
from app.api import reviews, auth, teams   # ✅ correct import # ✅ add teams

from app.database import SessionLocal, engine
from app import models

# Load environment variables
load_dotenv()

# Configure Gemini API
api_key = os.getenv("GOOGLE_API_KEY")
if not api_key:
    raise RuntimeError("❌ GOOGLE_API_KEY not set. Add it to your .env file.")
genai.configure(api_key=api_key)

# Create app
app = FastAPI(title="CodeCritic Backend")

# Include routers
app.include_router(auth.router)     # ✅ new auth routes
app.include_router(reviews.router)  # ✅ existing review routes
app.include_router(teams.router)    # ✅ add teams router


# DB dependency (already in app/database.py, but can stay here too)
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

# Create all tables (runs only once, if not exists)
models.Base.metadata.create_all(bind=engine)
