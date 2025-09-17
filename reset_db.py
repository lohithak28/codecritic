#!/usr/bin/env python3
"""
Database Reset Script
Run this to fix the foreign key constraint error
"""

from app.database import engine, Base
from app import models  # This imports all your models

def reset_database():
    """Drop all tables and recreate them with the correct foreign keys"""
    print("🔄 Dropping all existing tables...")
    Base.metadata.drop_all(bind=engine)
    
    print("✅ Creating all tables with correct schema...")
    Base.metadata.create_all(bind=engine)
    
    print("🎉 Database reset complete!")
    print("You can now run: uvicorn app.main:app --reload")

if __name__ == "__main__":
    reset_database()