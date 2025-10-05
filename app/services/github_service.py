import git
import os
from pathlib import Path
from typing import Dict, List

class GitHubService:
    """Service for handling GitHub repository operations"""
    
    SUPPORTED_EXTENSIONS = [
        '.py', '.js', '.jsx', '.ts', '.tsx', '.java', '.cpp', 
        '.c', '.cs', '.go', '.rs', '.php', '.rb', '.html', 
        '.css', '.sql', '.sh', '.yml', '.yaml', '.json', 
        '.xml', '.kt', '.swift', '.vue', '.svelte'
    ]
    
    IGNORED_DIRS = {
        'node_modules', '.git', '__pycache__', 'venv', 'env',
        '.venv', 'dist', 'build', 'target', '.idea', '.vscode',
        'coverage', '.pytest_cache', '.mypy_cache'
    }
    
    def clone_and_get_files(self, repo_url: str, branch: str, temp_dir: str) -> Dict[str, str]:
        """
        Clone a repository and return all code files as a dictionary
        Returns: {file_path: file_content}
        """
        try:
            # Clone the repository
            print(f"Cloning {repo_url} (branch: {branch})...")
            git.Repo.clone_from(repo_url, temp_dir, branch=branch, depth=1)
            
            # Get all files
            files_dict = {}
            for root, dirs, files in os.walk(temp_dir):
                # Remove ignored directories
                dirs[:] = [d for d in dirs if d not in self.IGNORED_DIRS]
                
                for file in files:
                    file_path = os.path.join(root, file)
                    relative_path = os.path.relpath(file_path, temp_dir)
                    
                    # Check if file has supported extension
                    if Path(file).suffix in self.SUPPORTED_EXTENSIONS:
                        try:
                            with open(file_path, 'r', encoding='utf-8') as f:
                                content = f.read()
                                files_dict[relative_path] = content
                        except (UnicodeDecodeError, PermissionError):
                            # Skip binary files or files we can't read
                            continue
            
            return files_dict
            
        except Exception as e:
            raise Exception(f"Failed to clone repository: {str(e)}")
    
    def get_file_tree(self, repo_url: str, branch: str, temp_dir: str) -> List[Dict]:
        """
        Get file tree structure without reading file contents
        Returns list of file metadata for frontend display
        """
        try:
            git.Repo.clone_from(repo_url, temp_dir, branch=branch, depth=1)
            
            file_tree = []
            for root, dirs, files in os.walk(temp_dir):
                dirs[:] = [d for d in dirs if d not in self.IGNORED_DIRS]
                
                for file in files:
                    file_path = os.path.join(root, file)
                    relative_path = os.path.relpath(file_path, temp_dir)
                    
                    if Path(file).suffix in self.SUPPORTED_EXTENSIONS:
                        try:
                            size = os.path.getsize(file_path)
                            file_tree.append({
                                "path": relative_path,
                                "name": file,
                                "extension": Path(file).suffix,
                                "size": size,
                                "directory": os.path.dirname(relative_path)
                            })
                        except:
                            continue
            
            return file_tree
            
        except Exception as e:
            raise Exception(f"Failed to get file tree: {str(e)}")
    
    def get_file_content(self, repo_url: str, branch: str, file_path: str, temp_dir: str) -> str:
        """Get content of a specific file from repository"""
        try:
            git.Repo.clone_from(repo_url, temp_dir, branch=branch, depth=1)
            full_path = os.path.join(temp_dir, file_path)
            
            with open(full_path, 'r', encoding='utf-8') as f:
                return f.read()
                
        except Exception as e:
            raise Exception(f"Failed to read file: {str(e)}")