import os
from sqlalchemy import create_engine, text
from dotenv import load_dotenv
from app.database import Base # Import Base from your app
from app import models       # Import your models to register them

# Load environment variables from .env file
load_dotenv()

DATABASE_URL = os.getenv("DATABASE_URL")
if not DATABASE_URL:
    raise RuntimeError("❌ DATABASE_URL is not set in the .env file")

engine = create_engine(DATABASE_URL)

def reset_database():
    """Drops all tables and recreates them based on the current models."""
    print("⚠️  This will delete all data in the database!")
    confirm = input('To proceed, type "yes": ')

    if confirm.lower() != "yes":
        print("❌ Operation cancelled.")
        return

    try:
        print("🔄 Connecting to the database...")
        with engine.connect() as connection:
            print("🗑️  Dropping all existing tables...")
            # This drops all tables that Base knows about
            Base.metadata.drop_all(bind=engine)
            print("✨ All tables dropped successfully.")
            
            print("🏗️  Creating new tables from models...")
            # This creates all tables that Base knows about
            Base.metadata.create_all(bind=engine)
            print("✅ All tables created successfully!")
            
        print("\n🎉 Database has been reset successfully!")
        print("You can now restart your server: uvicorn app.main:app --reload")

    except Exception as e:
        print(f"\n❌ An error occurred: {e}")
        print("Please check your DATABASE_URL in the .env file and ensure the database server is running.")

if __name__ == "__main__":
    reset_database()
