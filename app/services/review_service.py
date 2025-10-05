# app/services/review_service.py
import os
import tempfile
import shutil
from pathlib import Path
from typing import List, Dict
import git

from app.gemini_client import get_code_review
from app.code_analysis import run_pylint, analyze_ast, check_complexity, check_security_issues

SUPPORTED_EXTENSIONS = ['.py', '.c', '.cpp', '.java']

def run_full_review(code: str, language: str) -> List[Dict]:
    """
    Returns a list of suggestion dictionaries instead of formatted string
    """
    all_suggestions = []

    # Gemini review
    try:
        print("Calling Gemini API...")
        gemini_suggestions = get_code_review(code, language)
        all_suggestions.extend(gemini_suggestions)
    except Exception as e:
        print(f"Gemini review failed: {e}")

    # Static analysis for Python only
    if language.lower() == 'python':
        # Pylint analysis with error handling
        try:
            print("Running Pylint analysis...")
            pylint_results = run_pylint(code)
            all_suggestions.extend(pylint_results)
        except (UnicodeEncodeError, UnicodeDecodeError, SyntaxError) as e:
            print(f"Pylint analysis failed: {e}")
        except Exception as e:
            print(f"Pylint analysis failed: {e}")

        # AST analysis with error handling
        try:
            print("Running AST analysis...")
            ast_results = analyze_ast(code)
            all_suggestions.extend(ast_results)
        except (UnicodeEncodeError, UnicodeDecodeError, SyntaxError) as e:
            print(f"AST analysis failed: {e}")
        except Exception as e:
            print(f"AST analysis failed: {e}")

    # Complexity & Security with error handling
    try:
        complexity_results = check_complexity(code, language)
        all_suggestions.extend(complexity_results)
    except (UnicodeEncodeError, UnicodeDecodeError, SyntaxError) as e:
        print(f"Complexity check failed: {e}")
    except Exception as e:
        print(f"Complexity check failed: {e}")

    try:
        security_results = check_security_issues(code, language)
        all_suggestions.extend(security_results)
    except (UnicodeEncodeError, UnicodeDecodeError, SyntaxError) as e:
        print(f"Security check failed: {e}")
    except Exception as e:
        print(f"Security check failed: {e}")

    return all_suggestions


def review_file(file_path: str) -> List[Dict]:
    file_ext = Path(file_path).suffix
    if file_ext not in SUPPORTED_EXTENSIONS:
        print(f"Skipping unsupported file: {file_path}")
        return []

    try:
        with open(file_path, 'r', encoding='utf-8') as f:
            code = f.read()
    except Exception as e:
        print(f"Failed to read {file_path}: {e}")
        return []

    language = file_ext.lstrip('.')
    return run_full_review(code, language)


def review_folder(folder_path: str) -> List[Dict]:
    all_suggestions = []
    for root, dirs, files in os.walk(folder_path):
        for file in files:
            file_path = os.path.join(root, file)
            all_suggestions.extend(review_file(file_path))
    return all_suggestions


def review_git_repo(repo_url: str, branch: str = 'main') -> List[Dict]:
    temp_dir = tempfile.mkdtemp()
    all_suggestions = []
    try:
        print(f"Cloning repo {repo_url}...")
        git.Repo.clone_from(repo_url, temp_dir, branch=branch)
        all_suggestions = review_folder(temp_dir)
    except Exception as e:
        print(f"Git repo review failed: {e}")
    finally:
        shutil.rmtree(temp_dir)
    return all_suggestions


def review_submission(submission: Dict, user_feedback_patterns: List[Dict] = None) -> List[Dict]:
    """
    Returns list of suggestions instead of formatted string
    """
    sub_type = submission.get('type')
    content = submission.get('content')
    language = submission.get('language', 'python')

    if not content or (isinstance(content, str) and not content.strip()):
        print("Submission content is empty")
        return []

    if sub_type == 'snippet':
        return run_full_review(content, language)
    elif sub_type == 'file':
        return review_file(content)
    elif sub_type == 'folder':
        return review_folder(content)
    elif sub_type == 'repo':
        return review_git_repo(content)
    else:
        raise ValueError(f"Unknown submission type: {sub_type}")