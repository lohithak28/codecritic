import os
from pathlib import Path
from dotenv import load_dotenv
import google.generativeai as genai
from typing import Optional

# --- 1. CONFIGURATION ---
# Load environment variables
env_path = Path(__file__).resolve().parents[2] / ".env"
load_dotenv(dotenv_path=env_path)

api_key = os.getenv("GOOGLE_API_KEY")
if not api_key:
    raise RuntimeError("❌ GOOGLE_API_KEY not set. Add it to your .env file.")

genai.configure(api_key=api_key)

# Use Gemini model
model = genai.GenerativeModel("gemini-1.5-flash")


# --- 2. REVIEW FUNCTION ---
def run_code_review(code: str, instruction: Optional[str] = None, language: str = "unknown") -> str:
    """
    Run a smart multi-language code review with optional modification instructions.
    Returns a human-readable review with code + explanations.
    """

    language_context = f"This is {language} code. " if language != "unknown" else ""

    if instruction:
        prompt = f"""
        You are a code critic and modifier specialized in {language}.
        {language_context}Modify the following code according to these instructions:
        {instruction}

        Then:
        1. Provide the modified code with proper {language} syntax.
        2. Provide a short review summary of what was changed.
        3. Mention if any potential issues remain.
        4. Follow {language}-specific best practices.

        Code:
        {language}
        {code}
        
        """
    else:
        prompt = f"""
        You are a code critic specialized in {language}.
        {language_context}Analyze the following code for:

        1. Syntax errors and bugs
        2. Security vulnerabilities  
        3. Performance issues
        4. Code style and best practices for {language}
        5. Logic errors or edge cases

        Provide:
        1. A comprehensive review summary
        2. If issues found: corrected/improved code with explanations
        3. If no issues: "No modifications required" with brief analysis
        4. Severity level for each issue (Critical/Warning/Info)

        Code:
        {language}
        {code}
        
        """

    try:
        response = model.generate_content(prompt)
        return response.text.strip() if response and response.text else "⚠ No review generated."
    except Exception as e:
        return f"❌ Error analyzing {language} code: {e}"


# --- 3. ENTRY POINT ---
def review_submission(submission: dict) -> dict:
    """
    Handles different submission types: snippet, file (future: folder, repo).
    Runs code review and returns human-readable feedback.
    """
    submission_type = submission.get("type")
    content = submission.get("content", "")
    language = submission.get("language", "unknown")
    instruction = submission.get("instruction")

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

    if code_content:
        review = run_code_review(code_content, instruction, language)
        return {"status": "ok", "review": review, "source": submission_type}

    return {"status": "error", "message": "No code content extracted for review."}