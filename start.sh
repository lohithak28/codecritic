#!/bin/bash

echo "🚀 Starting CodeCritic Backend..."

# Start Celery worker in background
celery -A worker.celery_app worker --loglevel=info --pool=solo &

echo "✅ Celery worker started"

# Start FastAPI web server
uvicorn app.main:app --host 0.0.0.0 --port $PORT