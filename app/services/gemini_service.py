# app/utils/review_utils.py

import os
from pathlib import Path
from dotenv import load_dotenv
import google.generativeai as genai
from typing import Optional

# ✅ Load environment variables from app/.env
env_path = Path(__file__).resolve().parents[1] / ".env"
load_dotenv(dotenv_path=env_path)

# ✅ Configure Gemini API
api_key = os.getenv("GOOGLE_API_KEY")
if not api_key:
    raise RuntimeError("❌ GOOGLE_API_KEY not set. Add it to your .env file.")

genai.configure(api_key=api_key)

# ✅ Use Gemini model
model = genai.GenerativeModel("gemini-1.5-flash")


def smart_code_review(code: str, instruction: Optional[str] = None, language: str = "unknown") -> str:
    """
    Run a smart code review with optional instructions and language context.
    """
    
    # Build language-aware prompt
    language_context = f"This is {language} code. " if language != "unknown" else ""
    
    if instruction:
        prompt = f"""
        You are a code critic and modifier specialized in {language} programming.
        {language_context}Modify the following code according to these instructions:
        {instruction}

        Then:
        1. Provide the modified code with proper {language} syntax.
        2. Provide a short review summary of what was changed.
        3. Mention if any potential issues remain.
        4. Follow {language}-specific best practices.

        Code:
        ```{language}
        {code}
        ```
        """
    else:
        prompt = f"""
        You are a code critic specialized in {language} programming.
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
        ```{language}
        {code}
        ```
        """

    try:
        response = model.generate_content(prompt)
        return response.text.strip() if response and response.text else "⚠ No response generated."
    except Exception as e:
        return f"❌ Error analyzing {language} code: {e}"