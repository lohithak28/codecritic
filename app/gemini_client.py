import os
import time
import json
import requests
from dotenv import load_dotenv

load_dotenv()
GOOGLE_API_KEY = os.getenv("GOOGLE_API_KEY")

def sanitize_code(code: str) -> str:
    import re
    code = re.sub(r"(?i)password\s*=\s*['\"].{6,}['\"]", "password='REDACTED'", code)
    code = re.sub(r"([A-Za-z0-9+/]{100,}={0,2})", "<REDACTED_BLOB>", code)
    return code

def call_gemini_analyze(prompt: str, max_tokens: int = 2048) -> dict:
    url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-pro:generateContent?key={GOOGLE_API_KEY}"
    headers = {
        "Content-Type": "application/json",
    }
    body = {
        "contents": [
            {
                "parts": [
                    {"text": prompt}
                ]
            }
        ],
        "generationConfig": {
            "maxOutputTokens": max_tokens
        }
    }
    start = time.time()
    resp = requests.post(url, headers=headers, json=body, timeout=60)
    elapsed = int((time.time() - start) * 1000)
    if resp.status_code != 200:
        raise RuntimeError(f"Gemini API error {resp.status_code}: {resp.text}")
    data = resp.json()
    return {"raw": data, "response_time_ms": elapsed}

def get_code_review(code: str, language: str) -> list:
    sanitized_code = sanitize_code(code)
    prompt = f"""
    Please provide a code review for the following {language} code.
    Identify potential bugs, security vulnerabilities, and suggestions for improvement.
    Respond in a structured JSON format with a list of suggestions.
    Each suggestion object must have the following keys:
    "message": A short description of the issue.
    "severity": "critical", "warning", or "info".
    "line_start": The starting line number (integer).
    "line_end": The ending line number (integer).
    "suggested_code": (Optional) The corrected code snippet.
    "explanation": A detailed explanation of the issue.

    Code to review:
    ```
    {sanitized_code}
    ```
    """
    try:
        response_data = call_gemini_analyze(prompt)
        raw_text = response_data['raw']['candidates'][0]['content']['parts'][0]['text']
        if raw_text.startswith('```json'):
            raw_text = raw_text.strip('`').lstrip('json').strip()
        return json.loads(raw_text)
    except (json.JSONDecodeError, KeyError) as e:
        print(f"Error parsing Gemini API response: {e}")
        return []
    except Exception as e:
        print(f"Error in Gemini client: {e}")
        return []