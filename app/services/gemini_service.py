import os
from pathlib import Path
from dotenv import load_dotenv
import google.generativeai as genai
from typing import Optional, List, Dict

# --- 1. CONFIGURATION ---
# Load environment variables
env_path = Path(__file__).resolve().parents[2] / ".env"
load_dotenv(dotenv_path=env_path)

api_key = os.getenv("GOOGLE_API_KEY")
if not api_key:
    raise RuntimeError(" GOOGLE_API_KEY not set. Add it to your .env file.")

genai.configure(api_key=api_key)

# Use Gemini model
model = genai.GenerativeModel("gemini-1.5-flash")


# --- 2. REVIEW PHASE ---
def run_code_review_phase(code: str, language: str = "unknown") -> str:
    """
    Phase 1: Analyze the code and produce a review with suggestions,
    but do not modify the code yet.
    """

    language_context = f"This is {language} code. " if language != "unknown" else ""

    prompt = f"""
    You are a code reviewer specialized in {language}.
    {language_context}Analyze the following code.

    1. Give a review summary (syntax issues, bugs, performance, security, style).
    2. List clear, numbered suggestions (1,2,3...) that could improve the code.
    3. Do not rewrite the code yet.
    4. Keep the response in clear, human-understandable language.

    Code:
    {code}
    """

    try:
        response = model.generate_content(prompt)
        return response.text.strip() if response and response.text else "⚠ No review generated."
    except Exception as e:
        return f" Error analyzing {language} code: {e}"


# --- 3. MODIFICATION PHASE ---
def run_code_modification_phase(
    code: str,
    language: str,
    all_suggestions: str,
    accepted: List[int],
    rejected: List[int]
) -> str:
    """
    Phase 2: Apply only accepted suggestions to the original code
    and return the modified code with a short explanation.
    """

    language_context = f"This is {language} code. " if language != "unknown" else ""

    prompt = f"""
    You are a code modifier specialized in {language}.
    {language_context}

    Original Code:
    {code}

    Suggestions from the reviewer:
    {all_suggestions}

    The user accepted these suggestions: {accepted}
    The user rejected these suggestions: {rejected}

    Now:
    1. Rewrite the code by applying ONLY the accepted suggestions.
    2. Do NOT apply any rejected suggestions.
    3. Provide the full modified {language} code.
    4. At the end, explain briefly what was changed.
    """

    try:
        response = model.generate_content(prompt)
        return response.text.strip() if response and response.text else "⚠ No modified code generated."
    except Exception as e:
        return f" Error modifying {language} code: {e}"


# --- 4. ENTRY POINT ---
def review_submission(submission: dict, phase: str = "review", accepted: Optional[List[int]] = None,
                      rejected: Optional[List[int]] = None, all_suggestions: Optional[str] = None) -> dict:
    """
    Handles snippet/file submissions and runs either review or modification phase.

    Parameters:
        submission: dict with {type, content, language}
        phase: "review" or "modify"
        accepted: list of suggestion numbers accepted by user
        rejected: list of suggestion numbers rejected by user
        all_suggestions: string of all suggestions from phase 1 (needed for phase 2)

    Returns:
        dict with status + response
    """

    submission_type = submission.get("type")
    content = submission.get("content", "")
    language = submission.get("language", "unknown")

    code_content = ""

    if submission_type == "snippet":
        code_content = content

    elif submission_type == "file":
        try:
            with open(content, 'r', encoding='utf-8') as f:
                code_content = f.read()
        except Exception as e:
            return {"status": "error", "message": f"Could not read file content: {e}"}

    elif submission_type in ["folder", "repo"]:
        return {"status": "error", "message": f"Submission type '{submission_type}' not yet supported."}

    else:
        return {"status": "error", "message": f"Unsupported submission type: {submission_type}"}

    if not code_content:
        return {"status": "error", "message": "No code content extracted for review."}

    # Phase 1: Review & Suggestions
    if phase == "review":
        review = run_code_review_phase(code_content, language)
        return {"status": "ok", "phase": "review", "review": review, "source": submission_type}

    # Phase 2: Modification with accept/reject
    elif phase == "modify":
        if accepted is None or rejected is None or all_suggestions is None:
            return {"status": "error", "message": "Accepted/rejected lists and suggestions are required for modification phase."}

        modified = run_code_modification_phase(
            code_content, language, all_suggestions, accepted, rejected
        )
        return {"status": "ok", "phase": "modify", "modified_code": modified, "source": submission_type}

    else:
        return {"status": "error", "message": f"Unknown phase '{phase}'"}
