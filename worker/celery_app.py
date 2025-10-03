# worker/celery_app.py
from celery import Celery
import os
from dotenv import load_dotenv

load_dotenv()
BROKER_URL = os.getenv("CELERY_BROKER_URL", "amqp://guest:guest@localhost:5672//")
RESULT_BACKEND = os.getenv("CELERY_RESULT_BACKEND", "rpc://")

celery_app = Celery("codecritic_worker", broker=BROKER_URL, backend=RESULT_BACKEND)

celery_app.conf.task_routes = {
    "worker.tasks.process_review_task": {"queue": "ai_reviews"}
}

celery_app.conf.task_serializer = "json"
celery_app.conf.result_serializer = "json"
celery_app.conf.accept_content = ["json"]
celery_app.conf.timezone = "UTC"

# ✅ Import tasks so Celery registers them
import worker.tasks
