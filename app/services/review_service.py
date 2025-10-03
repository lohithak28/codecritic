# app/services/review_service.py
import os
import tempfile
import shutil
from pathlib import Path
from typing import List, Dict
import git

# Import Gemini client & other analysis tools
from app.gemini_client import get_code_review
from app.code_analysis import run_pylint, analyze_ast, check_complexity, check_security_issues

SUPPORTED_EXTENSIONS = ['.py', '.c', '.cpp', '.java']  # Support multiple languages

# -------------------------
# Merge suggestions into human-readable string
# -------------------------
def format_suggestions(suggestions: List[Dict]) -> str:
    if not suggestions:
        return "✅ No issues found.\n"

    # Sort suggestions by starting line number
    suggestions = sorted(suggestions, key=lambda x: x.get('line_start', 0))

    output = ""
    for sug in suggestions:
        line_start = sug.get('line_start', sug.get('line_number', 0))
        line_end = sug.get('line_end', line_start)
        severity = sug.get('severity', 'info')
        message = sug.get('message', '')
        original = sug.get('original_code')
        suggested = sug.get('suggested_code')
        explanation = sug.get('explanation', '')

        emoji = "ℹ️"
        if severity.lower() == "warning":
            emoji = "⚠️"
        elif severity.lower() == "critical":
            emoji = "❌"

        output += f"{emoji} {severity.capitalize()} — Line {line_start}"
        if line_end != line_start:
            output += f" to {line_end}"
        output += f"\n- Problem: {message}\n"

        if original:
            output += f"- Current:\n```{original}```\n"
        if suggested:
            output += f"- Suggested Fix:\n```{suggested}```\n"
        if explanation:
            output += f"- Why? → {explanation}\n"

        output += "\n"

    return output

# -------------------------
# Full review of a code string
# -------------------------
def run_full_review(code: str, language: str) -> str:
    all_suggestions = []

    # Gemini review
    try:
        print("Calling Gemini API...")
        gemini_suggestions = get_code_review(code, language)
        all_suggestions.extend(gemini_suggestions)
    except Exception as e:
        print(f"Gemini review failed: {e}")

    # Static analysis
    if language.lower() == 'python':
        print("Running Pylint analysis...")
        all_suggestions.extend(run_pylint(code))

        print("Running AST analysis...")
        all_suggestions.extend(analyze_ast(code))

    # Complexity, Security, etc.
    all_suggestions.extend(check_complexity(code, language))
    all_suggestions.extend(check_security_issues(code, language))

    # Assign IDs (optional)
    for idx, s in enumerate(all_suggestions):
        s['id'] = idx + 1

    # Return **formatted human-readable string**
    return format_suggestions(all_suggestions)

# -------------------------
# Review a single file
# -------------------------
def review_file(file_path: str) -> str:
    file_ext = Path(file_path).suffix
    if file_ext not in SUPPORTED_EXTENSIONS:
        print(f"Skipping unsupported file: {file_path}")
        return f"⚠️ Skipped unsupported file: {file_path}\n"

    try:
        with open(file_path, 'r', encoding='utf-8') as f:
            code = f.read()
    except Exception as e:
        print(f"Failed to read {file_path}: {e}")
        return f"⚠️ Failed to read file: {file_path}\n"

    language = file_ext.lstrip('.')
    return run_full_review(code, language)

# -------------------------
# Review all files in folder
# -------------------------
def review_folder(folder_path: str) -> str:
    output = ""
    for root, dirs, files in os.walk(folder_path):
        for file in files:
            file_path = os.path.join(root, file)
            output += f"\n=== File: {file_path} ===\n"
            output += review_file(file_path)
    return output

# -------------------------
# Review a Git repo
# -------------------------
def review_git_repo(repo_url: str, branch: str = 'main') -> str:
    temp_dir = tempfile.mkdtemp()
    output = ""
    try:
        print(f"Cloning repo {repo_url}...")
        git.Repo.clone_from(repo_url, temp_dir, branch=branch)
        output = review_folder(temp_dir)
    except Exception as e:
        print(f"Git repo review failed: {e}")
        output += f"❌ Git repo review failed: {e}\n"
    finally:
        shutil.rmtree(temp_dir)
    return output

# -------------------------
# Main review entry
# -------------------------
def review_submission(submission: Dict, user_feedback_patterns: List[Dict] = None) -> str:
    sub_type = submission.get('type')
    content = submission.get('content')
    language = submission.get('language', 'python')

    if not content or (isinstance(content, str) and not content.strip()):
        print("⚠️ Submission content is empty")
        return "⚠️ Submission content is empty\n"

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
