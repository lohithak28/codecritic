# worker/tasks.py
from celery import Celery
import os
from dotenv import load_dotenv
import requests

load_dotenv()

# Configure Celery
celery_app = Celery(
    'codecritic_worker',
    broker=os.getenv('CELERY_BROKER_URL', 'redis://localhost:6379/0'),
    backend=os.getenv('CELERY_RESULT_BACKEND', 'redis://localhost:6379/0')
)

celery_app.conf.update(
    task_serializer='json',
    accept_content=['json'],
    result_serializer='json',
    timezone='UTC',
    enable_utc=True,
)

API_BASE_URL = os.getenv('API_BASE_URL', 'http://localhost:8000')

@celery_app.task(name='process_review_task', bind=True)
def process_review_task(self, session_id: int):
    """
    Background task to process code review
    Creates actual suggestion records in the database
    """
    from app.database import SessionLocal
    from app import crud, models
    from app.services.review_service import review_submission

    db = SessionLocal()

    try:
        print(f"\n{'='*60}")
        print(f"📋 Processing Review Session: {session_id}")
        print(f"{'='*60}\n")

        # Get session
        session = db.query(models.ReviewSession).filter(
            models.ReviewSession.id == session_id
        ).first()
        if not session:
            print(f"❌ Session {session_id} not found")
            return {'error': 'Session not found'}

        # Feedback patterns
        user_feedback_patterns = crud.get_user_feedback_patterns(db, session.initiator_id)
        submissions = crud.get_session_submissions(db, session_id)

        if not submissions:
            print(f"⚠️  No submissions found")
            return {'error': 'No submissions found'}

        all_reviews_sent = 0

        for submission in submissions:
            print(f"\n📦 Processing submission {submission.id} ({submission.submission_type})")

            files = db.query(models.FileBlob).filter(
                models.FileBlob.submission_id == submission.id
            ).all()

            for file_blob in files:
                print(f"   📄 Reviewing file: {file_blob.path}")

                # Skip empty files
                if not file_blob.content or not file_blob.content.strip():
                    print(f"   ⚠️  Skipping empty file")
                    continue

                # Prepare data
                submission_data = {
                    'type': 'snippet',
                    'content': file_blob.content,
                    'language': file_blob.language
                }

                # Get unified review string
                review_text = review_submission(submission_data, user_feedback_patterns)

                # Save review_result
                crud.create_review_result(
                    db,
                    session_id=session_id,
                    submission_id=submission.id,
                    file_id=file_blob.id,
                    suggestions={},
                    review_text=review_text
                )

                # CREATE ACTUAL SUGGESTION IN DATABASE
                suggestion = models.Suggestion(
                    file_id=file_blob.id,
                    submission_id=submission.id,
                    session_id=session_id,
                    line_number=1,
                    message=review_text,
                    severity="info",
                    state=models.SuggestionState.PENDING
                )
                db.add(suggestion)
                db.commit()
                db.refresh(suggestion)

                all_reviews_sent += 1

                # Notify via WebSocket
                try:
                    notify_payload = {
                        'session_id': session_id,
                        'suggestion': {
                            'id': suggestion.id,
                            'message': review_text,
                            'severity': 'info',
                            'state': 'pending',
                            'line_number': 1,
                            'file_id': file_blob.id
                        }
                    }
                    requests.post(
                        f'{API_BASE_URL}/api/worker/notify-suggestion',
                        json=notify_payload,
                        timeout=2
                    )
                except Exception as e:
                    print(f"⚠️ Failed to notify WebSocket: {e}")

        # Mark session as completed
        session.status = models.SessionStatus.COMPLETED
        db.commit()

        print(f"\n✅ Review completed. Total files reviewed: {all_reviews_sent}")
        print(f"{'='*60}\n")
        return {'status': 'completed', 'session_id': session_id, 'files_reviewed': all_reviews_sent}

    except Exception as e:
        print(f"\n❌ Error processing session {session_id}: {e}")
        import traceback
        traceback.print_exc()
        try:
            if 'session' in locals() and session:
                session.status = models.SessionStatus.FAILED
                db.commit()
        except:
            pass
        return {'error': str(e), 'session_id': session_id}

    finally:
        db.close()