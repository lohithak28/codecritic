import asyncio
from typing import Dict, Any

from .celery_app import celery_app
from app import crud, notify, models
from app.database import SessionLocal
from app.gemini_client import get_code_review as gemini_get_code_review
from app.code_analysis import perform_static_analysis  # <-- Import the new module
import requests
import json

@celery_app.task(name="worker.tasks.process_review_task", bind=True)
def process_review_task(self, session_id: int):
    db = SessionLocal()
    try:
        session = db.query(models.ReviewSession).filter_by(id=session_id).first()
        if not session:
            print(f"Session with ID {session_id} not found.")
            return

        print(f"Processing review for session {session_id}")

        all_suggestions = []
        for file_blob in session.files:
            print(f"  - Reviewing file: {file_blob.path}")
            
            # 1. Get suggestions from Gemini
            try:
                gemini_suggestions = gemini_get_code_review(file_blob.content, file_blob.language)
                for s in gemini_suggestions:
                    s["tool"] = "gemini"
                all_suggestions.extend(gemini_suggestions)
            except Exception as e:
                print(f"  - Error calling Gemini for file {file_blob.path}: {e}")
            
            # 2. Get suggestions from Pylint and AST
            try:
                static_suggestions = perform_static_analysis(file_blob.content, file_blob.language)
                all_suggestions.extend(static_suggestions)
            except Exception as e:
                print(f"  - Error performing static analysis for file {file_blob.path}: {e}")

            print(f"  - Generated {len(gemini_suggestions) if 'gemini_suggestions' in locals() else 0} Gemini suggestions.")
            print(f"  - Generated {len(static_suggestions) if 'static_suggestions' in locals() else 0} static analysis suggestions.")

        if all_suggestions:
            # Add file_id to all suggestions before bulk creation
            for suggestion in all_suggestions:
                suggestion["file_id"] = file_blob.id

            inserted_suggestions = crud.bulk_create_suggestions(db, all_suggestions)
            print(f"  - Stored {len(inserted_suggestions)} combined suggestions.")
        else:
            print("  - No suggestions generated from any tool.")
        
        # Notify the frontend via WebSocket. The notify manager handles async internally.
        requests.post(
            f"http://localhost:8000/api/worker/notify",
            json={"session_id": session_id, "suggestions": [s for s in all_suggestions if s.get('tool')]}
        )
        print(f"Finished processing session {session_id}. Notification sent.")

    except Exception as e:
        print(f"An error occurred in Celery task for session {session_id}: {e}")
    finally:
        db.close()