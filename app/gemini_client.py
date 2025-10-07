import os
import json
import re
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

# Files/folders to ignore during review
IGNORE_PATTERNS = [
    'node_modules', 'venv', '__pycache__', '.git', '.idea',
    'dist', 'build', 'target', 'bin', 'obj', '.next',
    'coverage', '.pytest_cache', '.vscode', 'package-lock.json',
    'yarn.lock', '.env', '.DS_Store'
]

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

def get_code_review(code: str, language: str, filename: str) -> List[dict]:
    """
    Get detailed code review from Gemini AI with language-specific analysis.
    Returns a list of structured suggestions. Returns empty list if no issues found.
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
                            "message": {"type": "string"},  # ✅ REMOVED maxLength
                            "explanation": {"type": "string"},  # ✅ REMOVED maxLength
                            "suggested_code": {"type": "string"}  # ✅ REMOVED maxLength
                        },
                        "required": ["line_number", "severity", "message", "explanation", "suggested_code"]
                    }
                },
                temperature=0.2,
                max_output_tokens=3072
            )
        )
        
        suggestions_data = json.loads(response.text)
        
        # Add metadata to each suggestion
        for sug in suggestions_data:
            sug["state"] = "pending"
            sug["file"] = filename
            sug["original_code"] = extract_snippet_from_code(code, sug["line_number"], window=2)
        
        if suggestions_data:
            print(f"[FOUND] {len(suggestions_data)} issues in {filename}")
        else:
            print(f"[OK] No issues found in {filename}")
            
        return suggestions_data

    except json.JSONDecodeError as e:
        print(f"[ERROR] JSON parsing failed for {filename}: {e}")
        raw_response = response.text if 'response' in locals() else 'No response'
        print(f"Raw response preview: {raw_response[:500]}")
        
        # Attempt to salvage partial data
        try:
            import re
            cleaned = re.sub(
                r'("suggested_code":\s*")((?:[^"\\]|\\.){800,})',
                r'\1[Truncated - check line number]',
                raw_response
            )
            suggestions_data = json.loads(cleaned)
            print(f"[RECOVERED] Got {len(suggestions_data)} suggestions after cleanup")
            
            for sug in suggestions_data:
                sug["state"] = "pending"
                sug["file"] = filename
                sug["original_code"] = extract_snippet_from_code(code, sug.get("line_number"), window=2)
            
            return suggestions_data
        except:
            print(f"[FAILED] Could not recover suggestions for {filename}")
            return []
            
    except Exception as e:
        print(f"[ERROR] Gemini API call failed for {filename}: {e}")
        import traceback
        traceback.print_exc()
        return []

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

def review_repository(repo_path: str) -> Dict[str, any]:
    """
    Review all code files in a repository.
    Returns only files that have issues.
    
    Returns:
    {
        'total_files_scanned': int,
        'files_with_issues': int,
        'total_issues_found': int,
        'results': [
            {
                'file': 'path/to/file.py',
                'language': 'python',
                'issue_count': 3,
                'issues': [...]
            }
        ]
    }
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
            
            # Get review
            issues = get_code_review(
                code=code,
                language=file_info['language'],
                filename=file_info['relative_path']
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
        'results': results_with_issues  # Only files with issues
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
        changes_text += f"Apply this fix:\n```\n{suggested_code}\n```\n\n"
    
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
        modified_code = re.sub(r'^```\w*\n', '', modified_code)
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
    test_repo_path = "./test_code"  # Change this to your repo path
    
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
    
    # Save results to JSON for frontend
    with open('review_results.json', 'w') as f:
        json.dump(results, f, indent=2)
    
    print(f"\n✅ Results saved to review_results.json")