# app/code_analysis.py
import ast
import subprocess
import json
import tempfile
import os
from typing import List, Dict, Any

def run_pylint(code: str) -> List[Dict[str, Any]]:
    """Runs Pylint on a code string and returns formatted suggestions."""
    suggestions = []
    # Use a temporary file to run Pylint on
    with tempfile.NamedTemporaryFile(mode='w', suffix='.py', delete=False) as temp_file:
        temp_file.write(code)
        temp_file_path = temp_file.name

    try:
        # Run Pylint via a subprocess and capture JSON output
        result = subprocess.run(
            ['pylint', '--output-format=json', temp_file_path],
            capture_output=True,
            text=True,
            check=True
        )
        pylint_output = json.loads(result.stdout)
        
        for item in pylint_output:
            suggestions.append({
                "line_number": item["line"],
                "message": f"Pylint ({item['symbol']}): {item['message']}",
                "severity": "warning" if item["type"] in ["warning", "error", "fatal"] else "info",
                "tool": "pylint"
            })
    except (subprocess.CalledProcessError, json.JSONDecodeError) as e:
        print(f"Pylint analysis failed: {e}")
    finally:
        os.remove(temp_file_path)

    return suggestions

class DangerousFunctionVisitor(ast.NodeVisitor):
    """AST visitor to find dangerous functions."""
    def __init__(self):
        self.suggestions = []

    def visit_Call(self, node):
        if isinstance(node.func, ast.Name) and node.func.id in ['exec', 'eval']:
            self.suggestions.append({
                "line_number": node.lineno,
                "message": f"AST: Found a potentially dangerous call to '{node.func.id}'.",
                "severity": "critical",
                "tool": "ast"
            })
        self.generic_visit(node)

def analyze_ast(code: str) -> List[Dict[str, Any]]:
    """Analyzes code using AST for dangerous functions."""
    suggestions = []
    try:
        tree = ast.parse(code)
        visitor = DangerousFunctionVisitor()
        visitor.visit(tree)
        suggestions.extend(visitor.suggestions)
    except SyntaxError as e:
        suggestions.append({
            "line_number": e.lineno,
            "message": f"AST: Syntax error in code: {e.msg}",
            "severity": "error",
            "tool": "ast"
        })
    return suggestions

def perform_static_analysis(code: str, language: str) -> List[Dict[str, Any]]:
    """
    Combines analysis from Pylint and AST to provide a comprehensive list of suggestions.
    """
    suggestions = []
    if language == 'python':
        print("Running Pylint analysis...")
        suggestions.extend(run_pylint(code))
        
        print("Running AST analysis...")
        suggestions.extend(analyze_ast(code))
    
    return suggestions