# app/code_analysis.py
import ast
import io
import sys
from pylint.lint import Run
from pylint.reporters.text import TextReporter
from typing import List, Dict
import hashlib

def generate_error_code(tool: str, line: int, message: str) -> str:
    """Generate unique error code for tracking"""
    hash_input = f"{tool}:{line}:{message[:30]}"
    return hashlib.md5(hash_input.encode()).hexdigest()[:8].upper()

def run_pylint(code: str) -> List[Dict]:
    """Run Pylint analysis on code"""
    suggestions = []
    try:
        # Write code to temporary buffer
        pylint_output = io.StringIO()
        reporter = TextReporter(pylint_output)
        
        # Create temporary file for pylint
        import tempfile
        with tempfile.NamedTemporaryFile(mode='w', suffix='.py', delete=False) as temp_file:
            temp_file.write(code)
            temp_file_path = temp_file.name
        
        try:
            # Run pylint
            Run([temp_file_path, '--disable=C0111,C0103'], reporter=reporter, exit=False)
            
            # Parse output
            output_lines = pylint_output.getvalue().split('\n')
            for line in output_lines:
                if ':' in line and ('.py:' in line or line.startswith('*')):
                    parts = line.split(':')
                    if len(parts) >= 3:
                        try:
                            line_num = int(parts[1].strip())
                            message_parts = ':'.join(parts[2:]).strip()
                            
                            # Extract severity
                            severity = "info"
                            if '[W' in message_parts or 'warning' in message_parts.lower():
                                severity = "warning"
                            elif '[E' in message_parts or 'error' in message_parts.lower():
                                severity = "error"
                            elif '[R' in message_parts:
                                severity = "info"
                            
                            # Extract original code at that line
                            code_lines = code.split('\n')
                            original_code = code_lines[line_num - 1] if line_num <= len(code_lines) else ""
                            
                            suggestions.append({
                                'tool': 'pylint',
                                'line_number': line_num,
                                'message': message_parts,
                                'severity': severity,
                                'original_code': original_code,
                                'explanation': f"Pylint detected: {message_parts}",
                                'error_code': generate_error_code('pylint', line_num, message_parts)
                            })
                        except (ValueError, IndexError):
                            continue
        finally:
            # Clean up temp file
            import os
            os.unlink(temp_file_path)
            
    except Exception as e:
        print(f"Pylint analysis failed: {e}")
    
    return suggestions

def analyze_ast(code: str) -> List[Dict]:
    """Perform AST-based code analysis"""
    suggestions = []
    try:
        tree = ast.parse(code)
        
        class CodeAnalyzer(ast.NodeVisitor):
            def __init__(self):
                self.suggestions = []
                self.code_lines = code.split('\n')
            
            def visit_FunctionDef(self, node):
                # Check for missing docstrings
                if not ast.get_docstring(node):
                    self.suggestions.append({
                        'tool': 'ast',
                        'line_number': node.lineno,
                        'message': f"Function '{node.name}' is missing a docstring",
                        'severity': 'info',
                        'original_code': self.get_line(node.lineno),
                        'suggested_code': f'def {node.name}(...):\n    """Add docstring here."""',
                        'explanation': "Docstrings improve code documentation and help other developers understand your function's purpose.",
                        'error_code': generate_error_code('ast', node.lineno, 'missing_docstring')
                    })
                
                # Check for too many arguments
                if len(node.args.args) > 5:
                    self.suggestions.append({
                        'tool': 'ast',
                        'line_number': node.lineno,
                        'message': f"Function '{node.name}' has {len(node.args.args)} parameters, consider refactoring",
                        'severity': 'warning',
                        'original_code': self.get_line(node.lineno),
                        'explanation': "Functions with many parameters are harder to understand and maintain. Consider using a configuration object or breaking into smaller functions.",
                        'error_code': generate_error_code('ast', node.lineno, 'too_many_params')
                    })
                
                self.generic_visit(node)
            
            def visit_Try(self, node):
                # Check for bare except clauses
                for handler in node.handlers:
                    if handler.type is None:
                        self.suggestions.append({
                            'tool': 'ast',
                            'line_number': handler.lineno,
                            'message': "Bare 'except' clause detected - catch specific exceptions",
                            'severity': 'warning',
                            'original_code': self.get_line(handler.lineno),
                            'suggested_code': 'except SpecificException as e:',
                            'explanation': "Catching all exceptions can hide bugs. Specify exception types you expect to handle.",
                            'error_code': generate_error_code('ast', handler.lineno, 'bare_except')
                        })
                
                self.generic_visit(node)
            
            def visit_For(self, node):
                # Check for range(len()) pattern
                if isinstance(node.iter, ast.Call):
                    if isinstance(node.iter.func, ast.Name) and node.iter.func.id == 'range':
                        if len(node.iter.args) > 0 and isinstance(node.iter.args[0], ast.Call):
                            if isinstance(node.iter.args[0].func, ast.Name) and node.iter.args[0].func.id == 'len':
                                self.suggestions.append({
                                    'tool': 'ast',
                                    'line_number': node.lineno,
                                    'message': "Consider using 'enumerate()' instead of 'range(len())'",
                                    'severity': 'info',
                                    'original_code': self.get_line(node.lineno),
                                    'suggested_code': 'for i, item in enumerate(collection):',
                                    'explanation': "Using enumerate() is more Pythonic and readable than range(len())",
                                    'error_code': generate_error_code('ast', node.lineno, 'range_len')
                                })
                
                self.generic_visit(node)
            
            def visit_Compare(self, node):
                # Check for comparison with True/False
                for comparator in node.comparators:
                    if isinstance(comparator, ast.Constant):
                        if comparator.value is True or comparator.value is False:
                            self.suggestions.append({
                                'tool': 'ast',
                                'line_number': node.lineno,
                                'message': "Avoid comparing with True/False using == or !=",
                                'severity': 'info',
                                'original_code': self.get_line(node.lineno),
                                'suggested_code': 'if condition:  # or: if not condition:',
                                'explanation': "Directly use the boolean value instead of comparing with True/False",
                                'error_code': generate_error_code('ast', node.lineno, 'bool_compare')
                            })
                
                self.generic_visit(node)
            
            def visit_Import(self, node):
                # Check for unused imports (basic check)
                for alias in node.names:
                    module_name = alias.name
                    # This is a simplified check - real implementation would need full scope analysis
                    if module_name.startswith('_'):
                        self.suggestions.append({
                            'tool': 'ast',
                            'line_number': node.lineno,
                            'message': f"Importing private module '{module_name}'",
                            'severity': 'warning',
                            'original_code': self.get_line(node.lineno),
                            'explanation': "Modules starting with underscore are typically private",
                            'error_code': generate_error_code('ast', node.lineno, 'private_import')
                        })
                
                self.generic_visit(node)
            
            def get_line(self, lineno):
                if 1 <= lineno <= len(self.code_lines):
                    return self.code_lines[lineno - 1]
                return ""
        
        analyzer = CodeAnalyzer()
        analyzer.visit(tree)
        suggestions.extend(analyzer.suggestions)
        
    except SyntaxError as e:
        suggestions.append({
            'tool': 'ast',
            'line_number': e.lineno or 1,
            'message': f"Syntax Error: {e.msg}",
            'severity': 'error',
            'original_code': '',
            'explanation': f"Python syntax error at line {e.lineno}: {e.msg}",
            'error_code': generate_error_code('ast', e.lineno or 1, 'syntax_error')
        })
    except Exception as e:
        print(f"AST analysis failed: {e}")
    
    return suggestions

def check_complexity(code: str, language: str = "python") -> List[Dict]:
    """Check code complexity metrics"""
    suggestions = []
    
    # Only analyze Python code
    if language.lower() != "python":
        return suggestions
    
    try:
        tree = ast.parse(code)
        
        for node in ast.walk(tree):
            if isinstance(node, ast.FunctionDef):
                # Count complexity (simplified cyclomatic complexity)
                complexity = 1  # Base complexity
                for child in ast.walk(node):
                    if isinstance(child, (ast.If, ast.While, ast.For, ast.ExceptHandler)):
                        complexity += 1
                
                if complexity > 10:
                    suggestions.append({
                        'tool': 'complexity',
                        'line_number': node.lineno,
                        'message': f"Function '{node.name}' has high complexity ({complexity})",
                        'severity': 'warning',
                        'original_code': '',
                        'explanation': f"Consider breaking this function into smaller, more manageable pieces. Current complexity: {complexity}",
                        'error_code': generate_error_code('complexity', node.lineno, 'high_complexity')
                    })
    except Exception as e:
        print(f"Complexity check failed: {e}")
    
    return suggestions


def check_security_issues(code: str, language: str = "python") -> List[Dict]:
    """Check for common security issues"""
    suggestions = []
    
    # Only analyze Python code for now
    if language.lower() != "python":
        return suggestions
    
    lines = code.split('\n')
    
    security_patterns = [
        ('eval(', 'Use of eval() can execute arbitrary code', 'critical'),
        ('exec(', 'Use of exec() can execute arbitrary code', 'critical'),
        ('pickle.loads(', 'Pickle can execute arbitrary code during deserialization', 'warning'),
        ('__import__', 'Dynamic imports can be dangerous', 'warning'),
        ('input(', 'Consider validating user input', 'info'),
        ('os.system(', 'Using os.system() can lead to command injection', 'critical'),
        ('subprocess.call(', 'Ensure subprocess calls use shell=False', 'warning'),
    ]
    
    for line_num, line in enumerate(lines, 1):
        for pattern, message, severity in security_patterns:
            if pattern in line:
                suggestions.append({
                    'tool': 'security',
                    'line_number': line_num,
                    'message': message,
                    'severity': severity,
                    'original_code': line.strip(),
                    'explanation': f"Security concern: {message}. Review this code carefully.",
                    'error_code': generate_error_code('security', line_num, pattern)
                })
    
    return suggestions