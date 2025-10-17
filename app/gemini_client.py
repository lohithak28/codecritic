# app/gemini_client.py
import os
import json
import re
import hashlib
from dotenv import load_dotenv
import google.generativeai as genai
from typing import List, Dict, Optional, Tuple
from pathlib import Path

# Load environment variables
load_dotenv()
GOOGLE_API_KEY = os.getenv("GOOGLE_API_KEY")

# Configure Gemini globally
genai.configure(api_key=GOOGLE_API_KEY)

# Supported languages and their file extensions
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
    
    # ✅ ADD MORE LANGUAGES HERE:
    'dart': ['.dart'],                    # Flutter/Dart
    'lua': ['.lua'],                      # Lua
    'haskell': ['.hs'],                   # Haskell
    'elixir': ['.ex', '.exs'],           # Elixir
    'clojure': ['.clj', '.cljs'],        # Clojure
    'ocaml': ['.ml', '.mli'],            # OCaml
    'vim': ['.vim'],                      # VimScript
    'powershell': ['.ps1', '.psm1'],     # PowerShell
    'matlab': ['.m'],                     # MATLAB
    'vhdl': ['.vhd', '.vhdl'],           # VHDL
    'verilog': ['.v', '.vh'],            # Verilog
    'assembly': ['.asm', '.s'],          # Assembly
    'fortran': ['.f', '.f90', '.f95'],   # Fortran
    'cobol': ['.cob', '.cbl'],           # COBOL
    'lisp': ['.lisp', '.lsp'],           # Lisp
    'scheme': ['.scm', '.ss'],           # Scheme
    'prolog': ['.pl', '.pro'],           # Prolog
    'erlang': ['.erl', '.hrl'],          # Erlang
    'groovy': ['.groovy'],               # Groovy
    'julia': ['.jl'],                    # Julia
    'objective-c': ['.m', '.mm'],        # Objective-C
    'solidity': ['.sol'],                # Solidity (Smart Contracts)
    'vue': ['.vue'],                     # Vue.js
}


# Files/folders to ignore during review
IGNORE_PATTERNS = [
    'node_modules', 'venv', '__pycache__', '.git', '.idea',
    'dist', 'build', 'target', 'bin', 'obj', '.next',
    'coverage', '.pytest_cache', '.vscode', 'package-lock.json',
    'yarn.lock', '.env', '.DS_Store'
]


# ============================================================================
# ✅ FEATURE 2: ERROR PARSING - Parse Gemini API errors into structured types
# ============================================================================
def parse_gemini_error(exception: Exception) -> dict:
    """
    Parse Gemini API errors and return structured error info.
    Returns dict with error_type, error_code, and user_message.
    """
    error_str = str(exception)
    error_type = "UNKNOWN_ERROR"
    error_code = 500
    user_message = "An unexpected error occurred during code review."
    
    # Parse common Gemini API error patterns
    if "400" in error_str or "INVALID_ARGUMENT" in error_str:
        error_type = "INVALID_ARGUMENT"
        error_code = 400
        user_message = "Invalid code format or parameters. Please check your submission."
    
    elif "403" in error_str or "PERMISSION_DENIED" in error_str:
        error_type = "PERMISSION_DENIED"
        error_code = 403
        user_message = "API authentication failed. Please contact support."
    
    elif "429" in error_str or "RESOURCE_EXHAUSTED" in error_str:
        error_type = "RESOURCE_EXHAUSTED"
        error_code = 429
        user_message = "API rate limit exceeded. Please wait 60 seconds and try again."
    
    elif "500" in error_str or "INTERNAL" in error_str:
        error_type = "INTERNAL_ERROR"
        error_code = 500
        user_message = "Internal server error. The code may be too large. Try reducing size."
    
    elif "503" in error_str or "UNAVAILABLE" in error_str:
        error_type = "SERVICE_UNAVAILABLE"
        error_code = 503
        user_message = "AI service temporarily unavailable. Please retry in a moment."
    
    elif "504" in error_str or "DEADLINE_EXCEEDED" in error_str or "timeout" in error_str.lower():
        error_type = "TIMEOUT"
        error_code = 504
        user_message = "Request timeout. Code analysis took too long. Try smaller code snippets."
    
    elif "SAFETY" in error_str.upper():
        error_type = "SAFETY_BLOCK"
        error_code = 400
        user_message = "Content blocked due to safety filters."
    
    elif "RECITATION" in error_str.upper():
        error_type = "RECITATION_BLOCK"
        error_code = 400
        user_message = "Output blocked due to potential copyright similarity."
    
    elif "network" in error_str.lower() or "connection" in error_str.lower():
        error_type = "NETWORK_ERROR"
        error_code = 0
        user_message = "Network connection failed. Please check your internet connection."
    
    return {
        "error_type": error_type,
        "error_code": error_code,
        "user_message": user_message,
        "technical_details": error_str[:500]
    }


# ============================================================================
# ✅ FEATURE 3: PATTERN LEARNING - Categorize and fingerprint suggestions
# ============================================================================
def categorize_suggestion(message: str) -> str:
    """
    Categorize suggestions into types for pattern matching.
    This helps group similar suggestions together.
    """
    message_lower = message.lower()
    
    # Code style categories
    if any(word in message_lower for word in ['comprehension', 'list comprehension', 'dict comprehension']):
        return 'LIST_COMPREHENSION'
    elif any(word in message_lower for word in ['lambda', 'anonymous function']):
        return 'LAMBDA_USAGE'
    elif any(word in message_lower for word in ['type hint', 'typing', 'annotation']):
        return 'TYPE_HINTS'
    elif any(word in message_lower for word in ['docstring', 'documentation', 'comment']):
        return 'DOCUMENTATION'
    elif any(word in message_lower for word in ['exception', 'try', 'catch', 'error handling']):
        return 'ERROR_HANDLING'
    elif any(word in message_lower for word in ['null', 'none', 'undefined', 'null check']):
        return 'NULL_SAFETY'
    elif any(word in message_lower for word in ['loop', 'for', 'while', 'iterate']):
        return 'LOOP_STYLE'
    elif any(word in message_lower for word in ['variable name', 'naming', 'identifier']):
        return 'NAMING_CONVENTION'
    elif any(word in message_lower for word in ['import', 'unused', 'unused import']):
        return 'UNUSED_IMPORT'
    elif any(word in message_lower for word in ['async', 'await', 'promise']):
        return 'ASYNC_PATTERN'
    elif any(word in message_lower for word in ['performance', 'optimize', 'efficiency']):
        return 'PERFORMANCE'
    elif any(word in message_lower for word in ['security', 'vulnerability', 'injection']):
        return 'SECURITY'
    else:
        return 'GENERAL'

def infer_error_code_from_message(message: str, severity: str) -> str:
    """
    Infer error_code from the suggestion message text.
    Gemini doesn't reliably return error_code, so we extract it ourselves.
    """
    message_lower = message.lower()
    
    # Syntax and compilation errors
    if any(word in message_lower for word in ['semicolon', 'bracket', 'paren', 'parenthes', 'syntax', 'compilation', 'compile']):
        return 'SYNTAX_ERROR'
    
    # Null pointer issues
    if any(word in message_lower for word in ['null', 'nullpointer', 'null pointer', 'null check', 'nullptr', 'none', 'undefined']):
        return 'NULL_POINTER'
    
    # Division by zero
    if any(word in message_lower for word in ['division by zero', 'divide by zero', 'divisor', '/0', 'arithmeticexception']):
        return 'DIVISION_BY_ZERO'
    
    # Index errors
    if any(word in message_lower for word in ['index', 'bounds', 'arrayindexoutofbounds', 'arr[arr.length]', 'array access']):
        return 'INDEX_ERROR'
    
    # Memory and resource leaks
    if any(word in message_lower for word in ['memory leak', 'resource leak', 'unclosed', 'not closed', 'leak']):
        return 'MEMORY_LEAK'
    
    # Security issues
    if any(word in message_lower for word in ['injection', 'xss', 'security', 'vulnerability', 'exploit', 'unsafe']):
        return 'SECURITY_ISSUE'
    
    # Performance issues
    if any(word in message_lower for word in ['performance', 'slow', 'inefficient', 'optimize', 'complexity', 'o(n']):
        return 'PERFORMANCE_ISSUE'
    
    # Type errors
    if any(word in message_lower for word in ['type mismatch', 'type error', 'wrong type', 'cast', 'casting']):
        return 'TYPE_ERROR'
    
    # Logic errors
    if any(word in message_lower for word in ['logic error', 'incorrect logic', 'wrong algorithm', 'algorithm']):
        return 'LOGIC_ERROR'
    
    # Unused code
    if any(word in message_lower for word in ['unused', 'not used', 'never used', 'redundant']):
        return 'UNUSED_VARIABLE'
    
    # Concurrency issues
    if any(word in message_lower for word in ['race condition', 'thread', 'deadlock', 'concurrent', 'synchronization']):
        return 'CONCURRENCY_ISSUE'
    
    # Default based on severity
    if severity == 'error':
        return 'RUNTIME_ERROR'
    elif severity == 'warning':
        return 'CODE_SMELL'
    else:
        return 'STYLE_ISSUE'

def generate_suggestion_fingerprint(suggestion: dict) -> str:
    """
    Create a unique fingerprint for a suggestion pattern.
    Similar suggestions will have the same fingerprint.
    
    This is the KEY to pattern learning - we hash:
    - Severity level
    - Key words from the message
    - Category type
    """
    # Normalize suggestion characteristics
    pattern = {
        "severity": suggestion.get("severity", "").lower(),
        # Extract key words from message (first 5 significant words)
        "message_keywords": sorted([
            word.lower() for word in suggestion.get("message", "").split()[:5]
            if len(word) > 3  # Skip short words like "the", "is", etc.
        ]),
        # Category based on message content
        "category": categorize_suggestion(suggestion.get("message", ""))
    }
    
    # Create MD5 hash of the pattern
    pattern_str = json.dumps(pattern, sort_keys=True)
    return hashlib.md5(pattern_str.encode()).hexdigest()


def filter_suggestions_by_user_patterns(
    suggestions: List[dict],
    user_id: int,
    db_session
) -> List[dict]:
    """
    Filter out suggestions that match user's rejection patterns.
    Only filters if user has rejected this pattern 2+ times with low acceptance.
    
    This is where the MAGIC happens - suggestions the user doesn't like
    are automatically filtered out!
    """
    from app.models import UserFeedbackPattern
    
    # Get user's rejection patterns (rejected 2+ times with low acceptance rate)
    rejected_patterns = db_session.query(UserFeedbackPattern).filter(
        UserFeedbackPattern.user_id == user_id,
        UserFeedbackPattern.rejected_count >= 2,  # Rejected at least twice
        UserFeedbackPattern.acceptance_rate < 30  # Less than 30% acceptance
    ).all()
    
    # Create set of rejected pattern hashes for fast lookup
    rejected_hashes = {pattern.pattern_hash for pattern in rejected_patterns}
    
    # Filter suggestions
    filtered_suggestions = []
    filtered_count = 0
    
    for suggestion in suggestions:
        fingerprint = generate_suggestion_fingerprint(suggestion)
        
        if fingerprint in rejected_hashes:
            filtered_count += 1
            print(f"[LEARNING] Filtered suggestion for user {user_id}: {suggestion.get('message', '')[:50]}...")
        else:
            filtered_suggestions.append(suggestion)
    
    if filtered_count > 0:
        print(f"[LEARNING] Filtered {filtered_count} suggestions based on user preferences")
    
    return filtered_suggestions


# ============================================================================
# UTILITY FUNCTIONS
# ============================================================================
def detect_language_from_extension(filename: str) -> str:
    """Detect programming language from file extension."""
    ext = os.path.splitext(filename)[1].lower()
    
    for lang, extensions in LANGUAGE_EXTENSIONS.items():
        if ext in extensions:
            return lang
    
    return 'unknown'


def get_supported_extensions() -> List[str]:
    """Get all supported file extensions as a flat list."""
    extensions = []
    for exts in LANGUAGE_EXTENSIONS.values():
        extensions.extend(exts)
    return extensions


def is_supported_file(filename: str) -> bool:
    """Check if a file is supported for code review."""
    ext = os.path.splitext(filename)[1].lower()
    return ext in get_supported_extensions()


def should_ignore(path: str) -> bool:
    """Check if a path should be ignored."""
    path_parts = Path(path).parts
    for part in path_parts:
        if part in IGNORE_PATTERNS or part.startswith('.'):
            return True
    return False


def sanitize_code(code: str) -> str:
    """Remove sensitive tokens/passwords from code before sending to Gemini."""
    code = re.sub(r"(?i)password\s*=\s*['\"].{6,}['\"]", "password='REDACTED'", code)
    code = re.sub(r"(?i)api[_-]?key\s*=\s*['\"].{6,}['\"]", "api_key='REDACTED'", code)
    code = re.sub(r"(?i)secret\s*=\s*['\"].{6,}['\"]", "secret='REDACTED'", code)
    code = re.sub(r"([A-Za-z0-9+/]{100,}={0,2})", "<REDACTED_BLOB>", code)
    return code


def extract_snippet_from_code(code: str, line_number: int, window: int = 3) -> str:
    """Extract a few lines of context around a line number from the code."""
    if not line_number:
        return None

    lines = code.splitlines()
    idx = line_number - 1
    start = max(0, idx - window)
    end = min(len(lines), idx + window + 1)

    return "\n".join(lines[start:end]).strip()


# ============================================================================
# ✅ MAIN FUNCTION: Get Code Review (ALL 3 FEATURES INTEGRATED)
# ============================================================================
def get_code_review(
    code: str, 
    language: str, 
    filename: str,
    user_id: int = None,      # ✅ FEATURE 3: For pattern filtering
    db_session = None          # ✅ FEATURE 3: Database access
) -> List[dict]:
    """
    Get detailed code review from Gemini AI with language-specific analysis.
    
    Returns a list of structured suggestions OR error object if API fails.
    Automatically filters suggestions based on user's learned patterns.
    
    Features:
    - Feature 2: Returns structured error objects with specific error types
    - Feature 3: Filters out suggestions user has rejected 2+ times
    """
    if not code or not code.strip():
        print(f"[SKIP] Empty code in {filename}")
        return []

    sanitized_code = sanitize_code(code)
    
    # Language-specific guidelines for better reviews
    language_hints = {
        'java': 'Focus on: null pointer exceptions, resource leaks (unclosed streams/connections), inefficient collections usage, missing error handling, thread safety issues, proper exception handling, memory management.',
        'javascript': 'Focus on: == vs ===, var vs let/const, callback hell, memory leaks, async/await misuse, undefined checks, promise handling, proper event listener cleanup.',
        'python': 'Focus on: PEP 8 violations, mutable default arguments, exception handling best practices, type hints, proper resource management (context managers), list comprehension misuse.',
        'cpp': 'Focus on: memory leaks, buffer overflows, uninitialized variables, raw pointer usage, RAII violations, proper destructor implementation, const correctness.',
        'typescript': 'Focus on: any type usage, missing null checks, improper type assertions, interface vs type usage, proper generic usage.',
        'go': 'Focus on: error handling, goroutine leaks, channel misuse, defer placement, interface implementation.',
        'rust': 'Focus on: ownership violations, lifetime issues, unsafe code blocks, proper error propagation, mutex usage.',
        'csharp': 'Focus on: IDisposable implementation, async/await misuse, LINQ performance, null reference exceptions, proper exception handling.',
    }
    
    specific_hint = language_hints.get(language.lower(), 'Check for common bugs, performance issues, and best practice violations specific to this language.')
    
    prompt = f"""You are an expert {language} code reviewer analyzing: {filename}

{specific_hint}

Analyze this code and identify ONLY REAL, CRITICAL issues that exist in the code.

STRICT RULES:
- Only report issues that would cause bugs, crashes, or serious problems
- Do NOT report style issues, minor improvements, or generic advice
- If the code is functionally correct, return an empty array []
- Each issue must reference a specific line number where the problem exists

For EACH CRITICAL issue found, provide:
1. **line_number**: The EXACT line number where the issue occurs (count from 1)
2. **message**: One-sentence description (MAX 150 characters)
3. **explanation**: Why this causes a problem (MAX 400 characters)
4. **suggested_code**: Fixed code snippet (MAX 15 LINES - be concise!)
5. **severity**: 
   - "error" for bugs that will cause crashes or data corruption
   - "warning" for performance issues or security vulnerabilities
   - "info" ONLY for readability issues that significantly impact maintainability
6. **error_code**: Specific error type (e.g., SYNTAX_ERROR, NULL_POINTER, UNUSED_VARIABLE, MEMORY_LEAK, SECURITY_ISSUE)


CRITICAL:
- Keep suggested_code under 15 lines
- No padding, excessive comments, or repeated lines
- Show only the relevant code that needs fixing
- Ensure all JSON strings are properly closed
- If no critical issues exist, return: []

Code to review ({language}):

```{language}
{sanitized_code}
```


Return ONLY a valid JSON array (or empty [] if no issues):
"""
    
    try:
        print(f"[DEBUG] Calling Gemini API for {filename} ({language})...")
        model = genai.GenerativeModel("models/gemini-flash-latest")
        response = model.generate_content(
            prompt,
            generation_config=genai.GenerationConfig(
                response_mime_type="application/json",
                response_schema={
    "type": "array",
    "items": {
        "type": "object",
        "properties": {
            "line_number": {"type": "integer"},
            "severity": {"type": "string", "enum": ["error", "warning", "info"]},
            "message": {"type": "string"},
            "explanation": {"type": "string"},
            "suggested_code": {"type": "string"},
            "error_code": {"type": "string"}  # ✅ ADD THIS LINE!
        },
        "required": ["line_number", "severity", "message", "explanation", "suggested_code"]

    }
},

                temperature=0.2,
                max_output_tokens=3072
            )
        )
        
        suggestions_data = json.loads(response.text)

        # Add metadata to each suggestion and infer missing fields
        for sug in suggestions_data:
            sug["state"] = "pending"
            sug["file"] = filename
            sug["original_code"] = extract_snippet_from_code(code, sug.get("line_number"), window=2)

            # Infer error_code if Gemini didn't provide it
            if not sug.get("error_code"):
                sug["error_code"] = infer_error_code_from_message(
                    sug.get("message", ""),
                    sug.get("severity", "info")
                )

            # FEATURE 3: Generate fingerprint for pattern learning
            sug["pattern_fingerprint"] = generate_suggestion_fingerprint(sug)

        # FEATURE 3: Filter based on user rejection patterns
        if user_id and db_session:
            suggestions_data = filter_suggestions_by_user_patterns(
                suggestions_data,
                user_id,
                db_session
            )
        
        if suggestions_data:
            print(f"[FOUND] {len(suggestions_data)} issues in {filename}")
        else:
            print(f"[OK] No issues found in {filename}")
            
        return suggestions_data

    except json.JSONDecodeError as e:
        print(f"[ERROR] JSON parsing failed for {filename}: {e}")
        raw_response = response.text if 'response' in locals() else 'No response'
        print(f"Raw response preview: {raw_response[:500]}")
        
        # ✅ FEATURE 2: Return error as suggestion with specific type
        return [{
            "line_number": 1,
            "severity": "JSON_PARSE_ERROR",  # Specific error type
            "message": "Failed to parse AI response - invalid JSON format",
            "explanation": "The AI returned malformed JSON. This is usually temporary. Please try again.",
            "suggested_code": "",
            "state": "error",
            "file": filename,
            "is_api_error": True,
            "error_details": {
                "error_type": "JSON_PARSE_ERROR",
                "error_code": 422,
                "user_message": "AI response format error. Please retry.",
                "technical_details": str(e)[:200]
            }
        }]
            
    except Exception as e:
        print(f"[ERROR] Gemini API call failed for {filename}: {e}")
        import traceback
        traceback.print_exc()
        
        # ✅ FEATURE 2: Parse error and return structured error object
        error_info = parse_gemini_error(e)
        
        return [{
            "line_number": 1,
            "severity": error_info["error_type"],  # e.g., "RESOURCE_EXHAUSTED"
            "message": error_info["user_message"],
            "explanation": f"Error Code: {error_info['error_code']}. {error_info['technical_details'][:200]}",
            "suggested_code": "",
            "state": "error",
            "file": filename,
            "is_api_error": True,
            "error_details": error_info
        }]


def scan_directory(directory_path: str) -> List[Dict[str, str]]:
    """
    Recursively scan directory for supported code files.
    Returns list of dicts with file info.
    """
    files_to_review = []
    
    for root, dirs, files in os.walk(directory_path):
        # Remove ignored directories from dirs list (modifies in-place)
        dirs[:] = [d for d in dirs if not should_ignore(os.path.join(root, d))]
        
        for file in files:
            file_path = os.path.join(root, file)
            
            if should_ignore(file_path):
                continue
                
            if is_supported_file(file):
                relative_path = os.path.relpath(file_path, directory_path)
                language = detect_language_from_extension(file)
                
                files_to_review.append({
                    'absolute_path': file_path,
                    'relative_path': relative_path,
                    'filename': file,
                    'language': language
                })
    
    return files_to_review


def review_repository(repo_path: str, user_id: int = None, db_session = None) -> Dict[str, any]:
    """
    Review all code files in a repository.
    Returns only files that have issues.
    """
    print(f"\n{'='*60}")
    print(f"Starting code review for: {repo_path}")
    print(f"{'='*60}\n")
    
    # Scan for files
    files_to_review = scan_directory(repo_path)
    print(f"Found {len(files_to_review)} files to review\n")
    
    if not files_to_review:
        return {
            'total_files_scanned': 0,
            'files_with_issues': 0,
            'total_issues_found': 0,
            'results': []
        }
    
    # Review each file
    results_with_issues = []
    total_issues = 0
    
    for i, file_info in enumerate(files_to_review, 1):
        print(f"[{i}/{len(files_to_review)}] Reviewing {file_info['relative_path']}...")
        
        try:
            # Read file content
            with open(file_info['absolute_path'], 'r', encoding='utf-8', errors='ignore') as f:
                code = f.read()
            
            # Get review with user filtering
            issues = get_code_review(
                code=code,
                language=file_info['language'],
                filename=file_info['relative_path'],
                user_id=user_id,           # ✅ FEATURE 3
                db_session=db_session      # ✅ FEATURE 3
            )
            
            # Only add to results if issues were found
            if issues:
                results_with_issues.append({
                    'file': file_info['relative_path'],
                    'language': file_info['language'],
                    'issue_count': len(issues),
                    'issues': issues
                })
                total_issues += len(issues)
        
        except Exception as e:
            print(f"[ERROR] Failed to review {file_info['relative_path']}: {e}")
            continue
    
    print(f"\n{'='*60}")
    print(f"Review Complete!")
    print(f"{'='*60}")
    print(f"Total files scanned: {len(files_to_review)}")
    print(f"Files with issues: {len(results_with_issues)}")
    print(f"Total issues found: {total_issues}")
    print(f"{'='*60}\n")
    
    return {
        'total_files_scanned': len(files_to_review),
        'files_with_issues': len(results_with_issues),
        'total_issues_found': total_issues,
        'results': results_with_issues
    }


def get_modified_code(
    original_code: str,
    language: str,
    accepted_suggestions: List[dict],
    rejected_suggestions: List[dict]
) -> str:
    """
    Apply accepted suggestions and return modified code.
    Uses Gemini AI to intelligently merge the changes.
    """
    if not accepted_suggestions:
        return original_code
    
    language = language.lower() if language else 'unknown'
    
    # Prepare detailed change instructions
    changes_text = ""
    for i, sug in enumerate(accepted_suggestions, 1):
        suggested_code = sug.get('suggested_code', '')
        line_num = sug.get('line_number', 'N/A')
        
        changes_text += f"--- Change {i} (Line {line_num}) ---\n"
        changes_text += f"Issue: {sug.get('message', '')}\n"
        changes_text += f"Reason: {sug.get('explanation', '')}\n"
        changes_text += f"Apply this fix:\n``````\n\n"
    
    rejected_text = ""
    if rejected_suggestions:
        rejected_text = "REJECTED Changes (DO NOT apply these):\n"
        for sug in rejected_suggestions:
            rejected_text += f"- Line {sug.get('line_number', 'N/A')}: {sug.get('message', '')}\n"
    
    prompt = f"""You are a precise code modification assistant. Apply ONLY the accepted changes to the code.

RULES:
1. Return ONLY the complete modified code - no explanations or markdown fences
2. Apply ALL changes from the "ACCEPTED Changes" section
3. Do NOT modify code related to rejected changes
4. Maintain all original formatting, comments, and structure outside the modified areas
5. Ensure the resulting code is syntactically correct

Original {language} Code:

```{language}
{original_code}
```

ACCEPTED Changes (APPLY ALL OF THESE):
{changes_text}

{rejected_text}

Modified Code (return the complete file):
"""
    
    try:
        model = genai.GenerativeModel("models/gemini-flash-latest")
        response = model.generate_content(
            prompt,
            generation_config=genai.GenerationConfig(
                temperature=0.1,
                max_output_tokens=8192
            )
        )
        
        modified_code = response.text
        
        # Remove any markdown code fences if present
        modified_code = re.sub(r'^```[a-zA-Z]*\n', '', modified_code) 
        modified_code = re.sub(r'\n```$', '', modified_code)
        modified_code = modified_code.strip()
        
        # Validate that we got actual code back
        if len(modified_code) < len(original_code) * 0.5:
            print("[WARN] Modified code seems too short, returning original")
            return original_code
            
        return modified_code
        
    except Exception as e:
        print(f"Error generating modified code: {e}")
        return original_code


# Example usage
if __name__ == "__main__":
    # Test with a repository path
    test_repo_path = "./test_code"
    
    results = review_repository(test_repo_path)
    
    # Print results
    print("\n" + "="*60)
    print("FILES WITH ISSUES:")
    print("="*60)
    
    for file_result in results['results']:
        print(f"\n📁 {file_result['file']} ({file_result['language']})")
        print(f"   Issues found: {file_result['issue_count']}")
        
        for issue in file_result['issues']:
            severity_icon = "🔴" if issue['severity'] == 'error' else "🟡" if issue['severity'] == 'warning' else "🔵"
            print(f"\n   {severity_icon} Line {issue['line_number']}: {issue['message']}")
            print(f"      {issue['explanation']}")
    
    # Save results to JSON
    with open('review_results.json', 'w') as f:
        json.dump(results, f, indent=2)
    
    print(f"\n✅ Results saved to review_results.json")
