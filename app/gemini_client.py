import os
import json
import re
from dotenv import load_dotenv
from google import genai  # correct SDK

load_dotenv()
GOOGLE_API_KEY = os.getenv("GOOGLE_API_KEY")

# Initialize Gemini client
client = genai.Client(api_key=GOOGLE_API_KEY)

def sanitize_code(code: str) -> str:
    """
    Remove sensitive tokens/passwords from code before sending to Gemini.
    """
    code = re.sub(r"(?i)password\s*=\s*['\"].{6,}['\"]", "password='REDACTED'", code)
    code = re.sub(r"([A-Za-z0-9+/]{100,}={0,2})", "<REDACTED_BLOB>", code)
    return code

def get_analysis(prompt: str, max_tokens: int = 2048) -> str:
    """
    Calls Gemini API and returns raw text output.
    """
    try:
        from google.genai import types
        
        response = client.models.generate_content(
            model="gemini-1.5-flash-002",  # ✅ Correct model name
            contents=prompt,
            config=types.GenerateContentConfig(
                max_output_tokens=max_tokens,
                temperature=0.3  # More consistent output
            )
        )
        return response.text
    except Exception as e:
        print(f"Error calling Gemini API: {e}")
        return ""
def extract_snippet_from_code(code: str, line_number: int, window: int = 3) -> str:
    """
    Extract a few lines of context around a line number from the code.
    """
    if not line_number:
        return None

    lines = code.splitlines()
    idx = line_number - 1  # Convert to 0-based index
    start = max(0, idx - window)
    end = min(len(lines), idx + window + 1)

    snippet = "\n".join(lines[start:end])
    return snippet.strip()

def get_code_review(code: str, language: str) -> list:
    """
    Ask Gemini to review code and return structured list of suggestions.
    Each suggestion has: message, severity, line_number, snippet, explanation.
    """
    if not code or not code.strip():
        print("⚠️ Empty code snippet")
        return []

    sanitized_code = sanitize_code(code)
    prompt = f"""
You are an expert code reviewer. Review the following {language} code.

Return your response as a JSON array. Each suggestion should have:
- message: short description
- severity: "error" | "warning" | "info"
- line_number: integer (best guess, e.g. starting line)
- snippet: small relevant code snippet
- explanation: detailed reasoning

Code:
{sanitized_code}
"""

    raw_text = get_analysis(prompt)
    if not raw_text:
        return []

    try:
        suggestions = json.loads(raw_text)

        normalized = []
        for s in suggestions:
            line_number = s.get("line_number") or s.get("line_start")
            snippet = s.get("snippet") or s.get("suggested_code")

            # 🔥 Auto-extract snippet if missing
            if not snippet and line_number:
                snippet = extract_snippet_from_code(code, int(line_number))

            normalized.append({
                "message": s.get("message", "No message"),
                "severity": s.get("severity", "info"),
                "line_number": line_number,
                "snippet": snippet,
                "explanation": s.get("explanation", "")
            })

        return normalized

    except json.JSONDecodeError as e:
        print(f"Error parsing Gemini response JSON: {e}")
        return [{
            "message": raw_text,
            "severity": "info",
            "line_number": None,
            "snippet": None,
            "explanation": "Unstructured Gemini output"
        }]
