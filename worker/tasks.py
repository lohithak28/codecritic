from celery import Celery
import os
from dotenv import load_dotenv
import requests

# ----------------- PATH FIX START -----------------
import sys
# Get the absolute path of the directory containing this script (worker)
worker_dir = os.path.dirname(os.path.abspath(__file__))
# Add the parent directory (project root) to sys.path so 'app' can be imported
sys.path.append(os.path.join(worker_dir, '..'))
# ----------------- PATH FIX END -----------------

load_dotenv()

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
    Creates individual suggestion records for each issue found
    """
    from app.database import SessionLocal
    from app import crud, models
    
    # Force reload BOTH modules
    import importlib
    from app import gemini_client
    from app.services import review_service
    importlib.reload(gemini_client)
    importlib.reload(review_service)  # ADD THIS LINE
    
    # Now import the function after reload
    from app.services.review_service import review_submission
    
    db = SessionLocal()

    try:
        print(f"\n{'='*60}")
        print(f"Processing Review Session: {session_id}")
        print(f"{'='*60}\n")

        session = db.query(models.ReviewSession).filter(
            models.ReviewSession.id == session_id
        ).first()
        if not session:
            print(f"Session {session_id} not found")
            return {'error': 'Session not found'}

        user_feedback_patterns = crud.get_user_feedback_patterns(db, session.initiator_id)
        submissions = crud.get_session_submissions(db, session_id)

        if not submissions:
            print(f"⚠ No submissions found")
            return {'error': 'No submissions found'}

        total_suggestions_created = 0

        for submission in submissions:
            print(f"\n Processing submission {submission.id} ({submission.submission_type})")

            files = db.query(models.FileBlob).filter(
                models.FileBlob.submission_id == submission.id
            ).all()

            for file_blob in files:
                print(f"  Reviewing file: {file_blob.path}")

                if not file_blob.content or not file_blob.content.strip():
                    print(f"   Skipping empty file")
                    continue

                submission_data = {
                    'type': 'snippet',
                    'content': file_blob.content,
                    'language': file_blob.language
                }

                # Get list of suggestions
                suggestions_list = review_submission(submission_data, user_feedback_patterns)
                
                print(f"  Found {len(suggestions_list)} suggestions")

                # Create individual database records for each suggestion
                for sug in suggestions_list:
                    suggestion = models.Suggestion(
                        file_id=file_blob.id,
                        submission_id=submission.id,
                        session_id=session_id,
                        line_number=sug.get('line_number', 1),
                        message=sug.get('message', 'No message'),
                        severity=sug.get('severity', 'info'),
                        original_code=sug.get('original_code'),
                        suggested_code=sug.get('suggested_code'),
                        explanation=sug.get('explanation'),
                        error_code=sug.get('error_code'),
                        state = models.SuggestionState.pending

                    )
                    db.add(suggestion)
                    db.flush() # Get the ID without committing
                    
                    total_suggestions_created += 1

                    # Notify via WebSocket for each suggestion
                    try:
                        notify_payload = {
                            'session_id': session_id,
                            'suggestion': {
                                'id': suggestion.id,
                                'file_id': file_blob.id,
                                'line_number': suggestion.line_number,
                                'message': suggestion.message,
                                'severity': suggestion.severity,
                                'state': 'pending',
                                'original_code': suggestion.original_code,
                                'suggested_code': suggestion.suggested_code,
                                'explanation': suggestion.explanation
                            }
                        }
                        requests.post(
                            f'{API_BASE_URL}/api/worker/notify-suggestion',
                            json=notify_payload,
                            timeout=2
                        )
                    except Exception as e:
                        print(f" Failed to notify WebSocket: {e}")

                db.commit() # Commit all suggestions for this file

        # Mark session as completed
        session.status = models.SessionStatus.COMPLETED
        db.commit()

        print(f"\n Review completed. Total suggestions: {total_suggestions_created}")
        print(f"{'='*60}\n")
        return {
            'status': 'completed',
            'session_id': session_id,
            'suggestions_created': total_suggestions_created
        }

    except Exception as e:
        print(f"\n Error processing session {session_id}: {e}")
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
# -----------------------------------------------------------
# ML Feedback Task
# -----------------------------------------------------------
@celery_app.task(name='train_on_rejection', bind=True)
def train_on_rejection(self, suggestion_id: int, reason: str, user_id: int):
    """
    Background task to process rejected suggestions and feed them into the ML model.
    """
    print(f"\n{'~'*60}")
    print(f" ML Feedback: Suggestion {suggestion_id} rejected by User {user_id}")
    print(f"Reason: {reason}")
    print(f"{'~'*60}\n")
    
    # In a real application, you would connect to the database here 
    # to fetch the suggestion's code/context and log the feedback for training.
    
    return {'status': 'feedback_logged', 'suggestion_id': suggestion_id}