import os
import json
import re
from dotenv import load_dotenv
import google.generativeai as genai
from typing import List, Optional

# Load env
load_dotenv()
GOOGLE_API_KEY = os.getenv("GOOGLE_API_KEY")

# Configure Gemini globally
genai.configure(api_key=GOOGLE_API_KEY)

# Supported languages and their file extensions
LANGUAGE_EXTENSIONS = {
    'python': ['.py'],
    'javascript': ['.js', '.jsx', '.mjs'],
    'typescript': ['.ts', '.tsx'],
    'java': ['.java'],
    'cpp': ['.cpp', '.cc', '.cxx', '.hpp', '.h'],
    'c': ['.c', '.h'],
    'csharp': ['.cs'],
    'go': ['.go'],
    'rust': ['.rs'],
    'ruby': ['.rb'],
    'php': ['.php'],
    'swift': ['.swift'],
    'kotlin': ['.kt', '.kts'],
    'scala': ['.scala'],
    'r': ['.r', '.R'],
    'perl': ['.pl', '.pm'],
    'shell': ['.sh', '.bash'],
    'sql': ['.sql'],
    'html': ['.html', '.htm'],
    'css': ['.css', '.scss', '.sass'],
    'json': ['.json'],
    'yaml': ['.yaml', '.yml'],
    'xml': ['.xml'],
}

def detect_language_from_extension(filename: str) -> str:
    """
    Detect programming language from file extension.
    Returns 'unknown' if not found.
    """
    ext = os.path.splitext(filename)[1].lower()
    
    for lang, extensions in LANGUAGE_EXTENSIONS.items():
        if ext in extensions:
            return lang
    
    return 'unknown'

def get_supported_extensions() -> List[str]:
    """
    Get all supported file extensions as a flat list.
    """
    extensions = []
    for exts in LANGUAGE_EXTENSIONS.values():
        extensions.extend(exts)
    return extensions

def is_supported_file(filename: str) -> bool:
    """
    Check if a file is supported for code review.
    """
    ext = os.path.splitext(filename)[1].lower()
    return ext in get_supported_extensions()

def sanitize_code(code: str) -> str:
    """
    Remove sensitive tokens/passwords from code before sending to Gemini.
    """
    code = re.sub(r"(?i)password\s*=\s*['\"].{6,}['\"]", "password='REDACTED'", code)
    code = re.sub(r"(?i)api[_-]?key\s*=\s*['\"].{6,}['\"]", "api_key='REDACTED'", code)
    code = re.sub(r"(?i)secret\s*=\s*['\"].{6,}['\"]", "secret='REDACTED'", code)
    code = re.sub(r"([A-Za-z0-9+/]{100,}={0,2})", "<REDACTED_BLOB>", code)
    return code

def get_analysis(prompt: str, max_tokens: int = 2048) -> str:
    """
    Calls Gemini API and returns raw text output.
    """
    try:
        model = genai.GenerativeModel("models/gemini-2.0-flash")
        response = model.generate_content(
            prompt,
            generation_config={
                "max_output_tokens": max_tokens,
                "temperature": 0.3
            }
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
    idx = line_number - 1
    start = max(0, idx - window)
    end = min(len(lines), idx + window + 1)

    return "\n".join(lines[start:end]).strip()

def get_code_review(code: str, language: str) -> list:
    if not code or not code.strip():
        print("Empty code snippet")
        return []

    sanitized_code = sanitize_code(code)
    
    prompt = f"""
Review this {language} code. For EACH error/issue you find:
- State the line number
- Explain the problem in 1-2 sentences
- Keep it simple and direct

Format each issue like this:
Line X: [Brief description of the problem]

Code:
{sanitized_code}
"""

    raw_text = get_analysis(prompt)
    print(f"Gemini response: {raw_text[:200]}")
    
    if not raw_text:
        return []

    # Parse line-by-line issues
    suggestions = []
    lines = raw_text.split('\n')
    
    for line in lines:
        if line.strip().startswith('Line'):
            # Extract line number and message
            try:
                parts = line.split(':', 2)
                line_num_part = parts[0].replace('Line', '').strip()
                line_num = int(line_num_part) if line_num_part.isdigit() else 1
                message = parts[1].strip() if len(parts) > 1 else line.strip()
                
                suggestions.append({
                    "message": message,
                    "severity": "error",
                    "line_number": line_num,
                    "snippet": None,
                    "explanation": message
                })
            except:
                continue
    
    # If parsing fails, return the whole text as one suggestion
    if not suggestions:
        return [{
            "message": "Code Review",
            "severity": "info",
            "line_number": 1,
            "snippet": None,
            "explanation": raw_text
        }]
    
    return suggestions


def get_modified_code(
    original_code: str,
    language: str,
    accepted_suggestions: List[dict],
    rejected_suggestions: List[dict]
) -> str:
    """
    PHASE 2: Apply accepted suggestions and return modified code.
    
    Args:
        original_code: The original code
        language: Programming language
        accepted_suggestions: List of suggestions the user accepted
        rejected_suggestions: List of suggestions the user rejected
    
    Returns:
        Modified code as a string
    """
    if not accepted_suggestions:
        return original_code
    
    # Normalize language name
    language = language.lower() if language else 'unknown'
    
    # Build a description of what to change
    changes_text = "\n".join([
        f"{i+1}. {sug['message']} (Line {sug.get('line_number', 'N/A')}): {sug.get('explanation', '')}"
        for i, sug in enumerate(accepted_suggestions)
    ])
    
    rejected_text = "\n".join([
        f"- {sug['message']}"
        for sug in rejected_suggestions
    ]) if rejected_suggestions else "None"
    
    prompt = f"""
You are a code modifier specializing in {language}. Apply ONLY the accepted changes to the code below.

Original {language} Code:
{original_code}

ACCEPTED Changes (apply these):
{changes_text}

REJECTED Changes (DO NOT apply these):
{rejected_text}

Return ONLY the complete modified code, nothing else. Do not include explanations or markdown code blocks.
Maintain the original code style and formatting conventions.
"""
    
    modified_code = get_analysis(prompt, max_tokens=4096)
    
    # Clean up markdown code blocks if Gemini adds them
    modified_code = re.sub(r'^```\w*\n', '', modified_code)
    modified_code = re.sub(r'\n```$', '', modified_code)
    
    return modified_code.strip()