# app/review_service.py
import os
import tempfile
import subprocess
import json
import ast
import shutil
from typing import List, Dict
from pathlib import Path
import git  # pip install GitPython

from .gemini_client import get_code_review
from .code_analysis import run_pylint, analyze_ast

SUPPORTED_EXTENSIONS = ['.py']  # Currently only Python is supported

def run_full_review(code: str, language: str) -> List[Dict]:
    """
    Run Gemini, AST, and Pylint analysis on a code string.
    """
    suggestions = []

    # Gemini review
    try:
        print("Calling Gemini API...")
        gemini_suggestions = get_code_review(code, language)
        for s in gemini_suggestions:
            s['tool'] = 'gemini'
        suggestions.extend(gemini_suggestions)
    except Exception as e:
        print(f"Gemini review failed: {e}")

    # Static analysis
    if language == 'python':
        print("Running Pylint analysis...")
        suggestions.extend(run_pylint(code))

        print("Running AST analysis...")
        suggestions.extend(analyze_ast(code))

    # Assign unique IDs to each suggestion
    for idx, s in enumerate(suggestions):
        s['id'] = idx + 1

    return suggestions

def review_file(file_path: str) -> List[Dict]:
    """
    Review a single file.
    """
    file_ext = Path(file_path).suffix
    if file_ext not in SUPPORTED_EXTENSIONS:
        print(f"Skipping unsupported file: {file_path}")
        return []

    with open(file_path, 'r', encoding='utf-8') as f:
        code = f.read()
    language = 'python'  # Currently only Python supported
    return run_full_review(code, language)

def review_folder(folder_path: str) -> List[Dict]:
    """
    Review all supported files in a folder recursively.
    """
    all_suggestions = []
    for root, dirs, files in os.walk(folder_path):
        for file in files:
            file_path = os.path.join(root, file)
            all_suggestions.extend(review_file(file_path))
    return all_suggestions

def review_git_repo(repo_url: str, branch: str = 'main') -> List[Dict]:
    """
    Clone a Git repository and review all supported files.
    """
    temp_dir = tempfile.mkdtemp()
    suggestions = []
    try:
        print(f"Cloning repo {repo_url}...")
        repo = git.Repo.clone_from(repo_url, temp_dir, branch=branch)
        suggestions = review_folder(temp_dir)
    except Exception as e:
        print(f"Git repo review failed: {e}")
    finally:
        shutil.rmtree(temp_dir)
    return suggestions

def review_submission(submission: Dict) -> List[Dict]:
    """
    Main entry point for reviewing a user submission.
    submission dict format:
    {
        "type": "snippet" | "file" | "folder" | "repo",
        "content": "<code or path or repo_url>",
        "language": "python"  # optional for files/folders, required for snippet
    }
    """
    sub_type = submission.get('type')
    content = submission.get('content')
    language = submission.get('language', 'python')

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
