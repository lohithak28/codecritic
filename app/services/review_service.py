# app/services/review_service.py
import os
import tempfile
import shutil
from pathlib import Path
from typing import List, Dict
import subprocess
import time
import atexit
import threading
from datetime import datetime, timedelta
# At the top of worker/tasks.py, in the imports section
import importlib
from app.gemini_client import get_code_review
from app.code_analysis import run_pylint, analyze_ast, check_complexity, check_security_issues

SUPPORTED_EXTENSIONS = ['.py', '.c', '.cpp', '.java', '.js', '.jsx', '.ts', '.tsx', '.html', '.css']

# Background cleanup service
class CleanupService:
    _instance = None
    _cleanup_queue = set()
    _lock = threading.Lock()
    _running = True
    
    def __new__(cls):
        if cls._instance is None:
            cls._instance = super(CleanupService, cls).__new__(cls)
            cls._instance._start_cleanup_thread()
        return cls._instance
    
    def _start_cleanup_thread(self):
        def cleanup_worker():
            while self._running:
                time.sleep(60)  # Check every minute
                self._cleanup_old_directories()
        
        thread = threading.Thread(target=cleanup_worker, daemon=True)
        thread.start()
    
    def schedule_cleanup(self, path: str):
        """Schedule a directory for background cleanup - NO IMMEDIATE CLEANUP"""
        with self._lock:
            self._cleanup_queue.add(path)
        print(f"[CLEANUP] Scheduled for background cleanup: {path}")
    
    def _cleanup_old_directories(self):
        """Clean up directories that are older than 1 hour"""
        temp_parent = Path(tempfile.gettempdir()) / "codecritic_repos"
        if not temp_parent.exists():
            return
        
        try:
            current_time = datetime.now()
            for dir_path in temp_parent.iterdir():
                if dir_path.is_dir():
                    # Check if directory is older than 1 hour
                    dir_time = datetime.fromtimestamp(dir_path.stat().st_mtime)
                    if current_time - dir_time > timedelta(hours=1):
                        self._safe_remove_tree(str(dir_path))
        except Exception as e:
            print(f"[CLEANUP] Error cleaning old directories: {e}")
    
    def _safe_remove_tree(self, path: str):
        """Safely remove directory tree without crashing"""
        if not os.path.exists(path):
            return
        
        try:
            # Method 1: Simple rmtree
            shutil.rmtree(path, ignore_errors=True)
            if not os.path.exists(path):
                return
            
            # Method 2: Individual file removal with retries
            for attempt in range(3):
                try:
                    for root, dirs, files in os.walk(path, topdown=False):
                        for file in files:
                            file_path = os.path.join(root, file)
                            try:
                                os.chmod(file_path, 0o777)
                                os.unlink(file_path)
                            except Exception:
                                pass
                        for dir in dirs:
                            dir_path = os.path.join(root, dir)
                            try:
                                os.chmod(dir_path, 0o777)
                                os.rmdir(dir_path)
                            except Exception:
                                pass
                    os.rmdir(path)
                    break
                except Exception:
                    time.sleep(2)
            
            if os.path.exists(path):
                print(f"[CLEANUP WARN] Could not remove {path}, will retry later")
            else:
                print(f"[CLEANUP] Successfully removed: {path}")
                
        except Exception as e:
            print(f"[CLEANUP ERROR] Failed to remove {path}: {e}")

# Global cleanup service
cleanup_service = CleanupService()

def review_git_repo(repo_url: str, branch: str = "main", user_id: int = None, db_session = None) -> List[Dict]:
    """
    Clone a Git repo and review all files - NO CLEANUP DURING REQUEST
    NOW WITH: User context for pattern learning.
    """
    # Create temp directory with timestamp to avoid conflicts
    timestamp = int(time.time())
    temp_parent = Path(tempfile.gettempdir()) / "codecritic_repos"
    temp_parent.mkdir(exist_ok=True)
    temp_dir = temp_parent / f"repo_{timestamp}_{os.getpid()}"
    temp_dir.mkdir(parents=True)
    
    suggestions: List[Dict] = []

    try:
        print(f"[DEBUG] Cloning repo {repo_url} into {temp_dir} ...")
        
        # Clone with minimal footprint
        result = subprocess.run(
            ["git", "clone", "--branch", branch, "--single-branch", 
             "--depth", "1", "--quiet", repo_url, str(temp_dir)],
            check=True, 
            stdout=subprocess.PIPE, 
            stderr=subprocess.PIPE,
            timeout=300
        )
        
        print(f"[DEBUG] Clone successful, starting review...")

        # ✅ PASS user_id and db_session to review function
        suggestions = review_folder_skip_git(str(temp_dir), user_id, db_session)
        
        print(f"[DEBUG] Review completed, found {len(suggestions)} suggestions")

    except subprocess.TimeoutExpired:
        print(f"[ERROR] Git clone timed out for {repo_url}")
        cleanup_service.schedule_cleanup(str(temp_dir))
        return [{"type": "error", "message": f"Git clone timed out for {repo_url}"}]
        
    except subprocess.CalledProcessError as e:
        error_msg = e.stderr.decode('utf-8', errors='ignore') if e.stderr else str(e)
        print(f"[ERROR] Git clone failed: {error_msg}")
        cleanup_service.schedule_cleanup(str(temp_dir))
        return [{"type": "error", "message": f"Git clone failed: {error_msg}"}]
        
    except Exception as e:
        print(f"[ERROR] Git repo review failed: {e}")
        cleanup_service.schedule_cleanup(str(temp_dir))
        return [{"type": "error", "message": f"Review failed: {str(e)}"}]
    
    else:
        # SUCCESS: Schedule cleanup but don't wait for it
        cleanup_service.schedule_cleanup(str(temp_dir))
        return suggestions


def review_folder_skip_git(folder_path: str, user_id: int = None, db_session = None) -> List[Dict]:
    """
    Recursively review all files in a folder, explicitly skipping .git folders.
    NOW WITH: User context for pattern learning.
    """
    all_suggestions = []
    
    for root, dirs, files in os.walk(folder_path):
        # Remove .git from directories to traverse
        if '.git' in dirs:
            dirs.remove('.git')
        
        # Also skip any other git-related directories
        git_dirs = [d for d in dirs if '.git' in d]
        for git_dir in git_dirs:
            dirs.remove(git_dir)
        
        for file in files:
            file_path = os.path.join(root, file)
            # Double-check: Skip any files in .git directories
            if '.git' in file_path.split(os.path.sep):
                continue
            
            # ✅ PASS user_id and db_session
            file_suggestions = review_file(file_path, user_id, db_session)
            all_suggestions.extend(file_suggestions)
    
    return all_suggestions


def run_full_review(
    code: str, 
    language: str, 
    filename: str = "code.txt",
    user_id: int = None,      # ✅ NEW: For pattern learning
    db_session = None          # ✅ NEW: For database access
) -> List[Dict]:
    """
    Returns a list of suggestion dictionaries for the code snippet.
    NOW WITH: Pattern learning - filters suggestions based on user preferences.
    """
    all_suggestions = []

    # Gemini AI review WITH user-specific filtering
    try:
        print(f"[DEBUG] Calling Gemini API for {language}...")
        gemini_suggestions = get_code_review(
            code, 
            language, 
            filename,
            user_id=user_id,      # ✅ PASS user_id for filtering
            db_session=db_session  # ✅ PASS db for pattern lookup
        )
        
        # ✅ NEW: Check if response contains API errors
        for sug in gemini_suggestions:
            if sug.get("state") == "error" and "error_details" in sug:
                sug["is_api_error"] = True  # Flag for error logging
        
        all_suggestions.extend(gemini_suggestions)
    except Exception as e:
        print(f"[ERROR] Gemini review failed: {e}")
        # Return error as a suggestion
        all_suggestions.append({
            "line_number": 1,
            "severity": "UNKNOWN_ERROR",
            "message": "Unexpected error during AI review",
            "explanation": str(e)[:300],
            "suggested_code": "",
            "state": "error",
            "file": filename,
            "is_api_error": True
        })

    # Normalize language
    lang_lower = language.lower()
    if lang_lower in ['js', 'jsx', 'ts', 'tsx']:
        lang_name = 'javascript'
    elif lang_lower == 'html':
        lang_name = 'html'
    elif lang_lower == 'css':
        lang_name = 'css'
    else:
        lang_name = lang_lower

    # Python-only static analysis
    if lang_name == 'python':
        try:
            pylint_results = run_pylint(code)
            all_suggestions.extend(pylint_results)
        except Exception as e:
            print(f"[ERROR] Pylint analysis failed: {e}")

        try:
            ast_results = analyze_ast(code)
            all_suggestions.extend(ast_results)
        except Exception as e:
            print(f"[ERROR] AST analysis failed: {e}")

    # Complexity & Security checks for all languages
    try:
        complexity_results = check_complexity(code, lang_name)
        all_suggestions.extend(complexity_results)
    except Exception as e:
        print(f"[ERROR] Complexity check failed: {e}")

    try:
        security_results = check_security_issues(code, lang_name)
        all_suggestions.extend(security_results)
    except Exception as e:
        print(f"[ERROR] Security check failed: {e}")

    return all_suggestions


def review_file(file_path: str, user_id: int = None, db_session = None) -> List[Dict]:
    """
    Review a single file.
    NOW WITH: User context for pattern learning.
    """
    file_ext = Path(file_path).suffix
    if file_ext not in SUPPORTED_EXTENSIONS:
        return []

    try:
        with open(file_path, 'r', encoding='utf-8') as f:
            code = f.read()
    except Exception as e:
        print(f"[ERROR] Failed to read {file_path}: {e}")
        return []

    language = file_ext.lstrip('.')
    filename = os.path.basename(file_path)
    
    # ✅ PASS user_id and db_session
    return run_full_review(code, language, filename, user_id, db_session)


def review_folder(folder_path: str, user_id: int = None, db_session = None) -> List[Dict]:
    """
    Recursively review all files in a folder.
    NOW WITH: User context for pattern learning.
    """
    all_suggestions = []
    for root, dirs, files in os.walk(folder_path):
        if '.git' in dirs:
            dirs.remove('.git')
        
        for file in files:
            file_path = os.path.join(root, file)
            # ✅ PASS user_id and db_session
            all_suggestions.extend(review_file(file_path, user_id, db_session))
    
    return all_suggestions


def review_submission(
    submission: Dict, 
    user_id: int = None,      # ✅ NEW: For pattern learning
    db_session = None          # ✅ NEW: For database access
) -> List[Dict]:
    """
    Returns a list of suggestions for a submission: snippet, file, folder, or repo.
    NOW WITH: Pattern learning and error tracking.
    """
    sub_type = submission.get('type')
    content = submission.get('content')
    language = submission.get('language', 'python')
    
    # Get filename from submission
    filename = submission.get('filename') or submission.get('path') or f'snippet.{language}'

    if not content or (isinstance(content, str) and not content.strip()):
        return [{"type": "warning", "message": "Submission content is empty"}]

    try:
        if sub_type == 'snippet':
            # ✅ PASS user_id and db_session
            return run_full_review(content, language, filename, user_id, db_session)
        
        elif sub_type == 'file':
            # ✅ PASS user_id and db_session
            return review_file(content, user_id, db_session)
        
        elif sub_type == 'folder':
            # ✅ PASS user_id and db_session
            return review_folder(content, user_id, db_session)
        
        elif sub_type == 'repo':
            # ✅ PASS user_id and db_session
            branch = submission.get('branch', 'main')
            return review_git_repo(content, branch, user_id, db_session)
        
        else:
            return [{"type": "error", "message": f"Unknown submission type: {sub_type}"}]
    
    except Exception as e:
        print(f"[ERROR] Review submission failed: {e}")
        return [{"type": "error", "message": f"Review failed: {str(e)}"}]
