from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session
from typing import Optional, List
from pathlib import Path
import tempfile
import shutil
import zipfile
import io

from app import models, schemas
from app.database import get_db
from app.services.review_service import review_submission, run_full_review
from app.services.github_service import GitHubService
from app.api.auth import get_current_user

router = APIRouter(prefix="/reviews", tags=["Code Reviews"])


# ---------------------------
# LANGUAGE DETECTION
# ---------------------------
def detect_language(filename: str = None, code: str = None) -> str:
    """Detect programming language from filename or code content"""
    if filename:
        ext_map = {
            ".py": "python", ".js": "javascript", ".jsx": "javascript",
            ".ts": "typescript", ".tsx": "typescript", ".java": "java",
            ".cpp": "cpp", ".c": "c", ".cs": "csharp", ".go": "go",
            ".rs": "rust", ".php": "php", ".rb": "ruby", ".html": "html",
            ".css": "css", ".sql": "sql", ".sh": "bash", ".yml": "yaml",
            ".json": "json", ".xml": "xml", ".kt": "kotlin", ".swift": "swift"
        }
        ext = Path(filename).suffix.lower()
        if ext in ext_map:
            return ext_map[ext]

    if code:
        if "def " in code and ("import " in code or "from " in code):
            return "python"
        elif ("function" in code or "const " in code) and "{" in code:
            return "javascript"
        elif "public class" in code and "static void main" in code:
            return "java"

    return "unknown"


# ---------------------------
# METHOD 1: CODE SNIPPET SUBMISSION
# ---------------------------
@router.post("/snippet")
async def review_code_snippet(
    code: str = Form(...),
    language: Optional[str] = Form(None),
    filename: Optional[str] = Form("snippet.txt"),
    project_id: int = Form(...),
    session_id: Optional[int] = Form(None),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    """
    Submit code as a text snippet for review
    Example: Paste code directly in a text area
    """
    try:
        # Detect language if not provided
        if not language:
            language = detect_language(filename=filename, code=code)

        # Create or get session
        if not session_id:
            session = models.ReviewSession(
                project_id=project_id,
                initiator_id=current_user.id,
                session_name=f"Snippet Review - {filename}"
            )
            db.add(session)
            db.commit()
            db.refresh(session)
            session_id = session.id

        # Create submission record
        submission = models.CodeSubmission(
            session_id=session_id,
            user_id=current_user.id,
            project_id=project_id,
            submission_type="snippet",
            submission_metadata={"filename": filename, "language": language}
        )
        db.add(submission)
        db.commit()
        db.refresh(submission)

        # Create file blob
        file_blob = models.FileBlob(
            session_id=session_id,
            submission_id=submission.id,
            path=filename,
            language=language,
            content=code,
            lines_count=len(code.split('\n')),
            file_size=len(code.encode('utf-8'))
        )
        db.add(file_blob)
        db.commit()
        db.refresh(file_blob)

        # Run review
        suggestions = run_full_review(code, language)

        # Store suggestions
        for idx, suggestion in enumerate(suggestions):
            db_suggestion = models.Suggestion(
                file_id=file_blob.id,
                submission_id=submission.id,
                session_id=session_id,
                user_id=current_user.id,
                line_number=suggestion.get('line', 0),
                message=suggestion.get('message', ''),
                severity=suggestion.get('severity', 'info'),
                suggested_code=suggestion.get('suggested_code'),
                original_code=suggestion.get('original_code'),
                explanation=suggestion.get('explanation'),
                error_code=suggestion.get('error_code')
            )
            db.add(db_suggestion)
        
        db.commit()

        return JSONResponse({
            "success": True,
            "session_id": session_id,
            "submission_id": submission.id,
            "file_id": file_blob.id,
            "suggestions_count": len(suggestions),
            "message": f"Reviewed {filename} - Found {len(suggestions)} suggestions"
        })

    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))


# ---------------------------
# METHOD 2: SINGLE FILE UPLOAD
# ---------------------------
@router.post("/file")
async def review_single_file(
    file: UploadFile = File(...),
    project_id: int = Form(...),
    session_id: Optional[int] = Form(None),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    """
    Upload a single file from your system for review
    Example: Browse and select a .py, .js, .java file
    """
    try:
        if not file.filename:
            raise HTTPException(status_code=400, detail="No filename provided")

        # Read file content
        content = await file.read()
        try:
            code = content.decode("utf-8")
        except UnicodeDecodeError:
            raise HTTPException(status_code=400, detail="File must be text-based")

        language = detect_language(filename=file.filename, code=code)

        # Create or get session
        if not session_id:
            session = models.ReviewSession(
                project_id=project_id,
                initiator_id=current_user.id,
                session_name=f"File Review - {file.filename}"
            )
            db.add(session)
            db.commit()
            db.refresh(session)
            session_id = session.id

        # Create submission
        submission = models.CodeSubmission(
            session_id=session_id,
            user_id=current_user.id,
            project_id=project_id,
            submission_type="file",
            submission_metadata={"filename": file.filename, "language": language}
        )
        db.add(submission)
        db.commit()
        db.refresh(submission)

        # Create file blob
        file_blob = models.FileBlob(
            session_id=session_id,
            submission_id=submission.id,
            path=file.filename,
            language=language,
            content=code,
            lines_count=len(code.split('\n')),
            file_size=len(code.encode('utf-8'))
        )
        db.add(file_blob)
        db.commit()
        db.refresh(file_blob)

        # Run review
        suggestions = run_full_review(code, language)

        # Store suggestions
        for suggestion in suggestions:
            db_suggestion = models.Suggestion(
                file_id=file_blob.id,
                submission_id=submission.id,
                session_id=session_id,
                user_id=current_user.id,
                line_number=suggestion.get('line', 0),
                message=suggestion.get('message', ''),
                severity=suggestion.get('severity', 'info'),
                suggested_code=suggestion.get('suggested_code'),
                original_code=suggestion.get('original_code'),
                explanation=suggestion.get('explanation'),
                error_code=suggestion.get('error_code')
            )
            db.add(db_suggestion)
        
        db.commit()

        return JSONResponse({
            "success": True,
            "session_id": session_id,
            "submission_id": submission.id,
            "file_id": file_blob.id,
            "filename": file.filename,
            "language": language,
            "suggestions_count": len(suggestions),
            "message": f"Reviewed {file.filename} - Found {len(suggestions)} suggestions"
        })

    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))


# ---------------------------
# METHOD 3: FOLDER/MULTIPLE FILES UPLOAD
# ---------------------------
@router.post("/folder")
async def review_folder(
    files: List[UploadFile] = File(...),
    project_id: int = Form(...),
    session_id: Optional[int] = Form(None),
    selected_files: Optional[str] = Form(None),  # Comma-separated list of filenames
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    """
    Upload multiple files or a folder for review
    You can select which files to review using selected_files parameter
    """
    try:
        # Parse selected files
        selected_list = []
        if selected_files:
            selected_list = [f.strip() for f in selected_files.split(',')]

        # Create or get session
        if not session_id:
            session = models.ReviewSession(
                project_id=project_id,
                initiator_id=current_user.id,
                session_name=f"Folder Review - {len(files)} files"
            )
            db.add(session)
            db.commit()
            db.refresh(session)
            session_id = session.id

        # Create submission
        submission = models.CodeSubmission(
            session_id=session_id,
            user_id=current_user.id,
            project_id=project_id,
            submission_type="folder",
            submission_metadata={
                "total_files": len(files),
                "selected_files": selected_list
            }
        )
        db.add(submission)
        db.commit()
        db.refresh(submission)

        results = []
        total_suggestions = 0

        for file in files:
            # Skip if file not in selected list (when list is provided)
            if selected_list and file.filename not in selected_list:
                continue

            try:
                content = await file.read()
                code = content.decode("utf-8")
                language = detect_language(filename=file.filename, code=code)

                # Create file blob
                file_blob = models.FileBlob(
                    session_id=session_id,
                    submission_id=submission.id,
                    path=file.filename,
                    language=language,
                    content=code,
                    lines_count=len(code.split('\n')),
                    file_size=len(code.encode('utf-8'))
                )
                db.add(file_blob)
                db.commit()
                db.refresh(file_blob)

                # Run review
                suggestions = run_full_review(code, language)
                
                # Store suggestions
                for suggestion in suggestions:
                    db_suggestion = models.Suggestion(
                        file_id=file_blob.id,
                        submission_id=submission.id,
                        session_id=session_id,
                        user_id=current_user.id,
                        line_number=suggestion.get('line', 0),
                        message=suggestion.get('message', ''),
                        severity=suggestion.get('severity', 'info'),
                        suggested_code=suggestion.get('suggested_code'),
                        original_code=suggestion.get('original_code'),
                        explanation=suggestion.get('explanation'),
                        error_code=suggestion.get('error_code')
                    )
                    db.add(db_suggestion)
                
                total_suggestions += len(suggestions)
                
                results.append({
                    "filename": file.filename,
                    "file_id": file_blob.id,
                    "language": language,
                    "suggestions_count": len(suggestions)
                })
                
            except UnicodeDecodeError:
                results.append({
                    "filename": file.filename,
                    "error": "Binary file - skipped"
                })
            except Exception as e:
                results.append({
                    "filename": file.filename,
                    "error": str(e)
                })

        db.commit()

        return JSONResponse({
            "success": True,
            "session_id": session_id,
            "submission_id": submission.id,
            "files_reviewed": len(results),
            "total_suggestions": total_suggestions,
            "results": results,
            "message": f"Reviewed {len(results)} files - Found {total_suggestions} total suggestions"
        })

    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))


# ---------------------------
# METHOD 4: GITHUB REPO SUBMISSION
# ---------------------------
@router.post("/github")
async def review_github_repo(
    repo_url: str = Form(...),
    branch: str = Form("main"),
    project_id: int = Form(...),
    session_id: Optional[int] = Form(None),
    selected_paths: Optional[str] = Form(None),  # Comma-separated file paths
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    """
    Submit a GitHub repository for review
    You can select specific files using selected_paths parameter
    """
    try:
        github_service = GitHubService()
        
        # Create or get session
        if not session_id:
            session = models.ReviewSession(
                project_id=project_id,
                initiator_id=current_user.id,
                branch=branch,
                session_name=f"GitHub Review - {repo_url}"
            )
            db.add(session)
            db.commit()
            db.refresh(session)
            session_id = session.id

        # Clone repository
        temp_dir = tempfile.mkdtemp()
        try:
            repo_files = github_service.clone_and_get_files(repo_url, branch, temp_dir)
            
            # Parse selected paths
            selected_list = []
            if selected_paths:
                selected_list = [p.strip() for p in selected_paths.split(',')]

            # Create submission
            submission = models.CodeSubmission(
                session_id=session_id,
                user_id=current_user.id,
                project_id=project_id,
                submission_type="github",
                submission_metadata={
                    "repo_url": repo_url,
                    "branch": branch,
                    "total_files": len(repo_files),
                    "selected_paths": selected_list
                }
            )
            db.add(submission)
            db.commit()
            db.refresh(submission)

            results = []
            total_suggestions = 0

            for file_path, file_content in repo_files.items():
                # Skip if not in selected list (when provided)
                if selected_list and file_path not in selected_list:
                    continue

                try:
                    language = detect_language(filename=file_path, code=file_content)
                    
                    # Create file blob
                    file_blob = models.FileBlob(
                        session_id=session_id,
                        submission_id=submission.id,
                        path=file_path,
                        language=language,
                        content=file_content,
                        lines_count=len(file_content.split('\n')),
                        file_size=len(file_content.encode('utf-8'))
                    )
                    db.add(file_blob)
                    db.commit()
                    db.refresh(file_blob)

                    # Run review
                    suggestions = run_full_review(file_content, language)
                    
                    # Store suggestions
                    for suggestion in suggestions:
                        db_suggestion = models.Suggestion(
                            file_id=file_blob.id,
                            submission_id=submission.id,
                            session_id=session_id,
                            user_id=current_user.id,
                            line_number=suggestion.get('line', 0),
                            message=suggestion.get('message', ''),
                            severity=suggestion.get('severity', 'info'),
                            suggested_code=suggestion.get('suggested_code'),
                            original_code=suggestion.get('original_code'),
                            explanation=suggestion.get('explanation'),
                            error_code=suggestion.get('error_code')
                        )
                        db.add(db_suggestion)
                    
                    total_suggestions += len(suggestions)
                    
                    results.append({
                        "filename": file_path,
                        "file_id": file_blob.id,
                        "language": language,
                        "suggestions_count": len(suggestions)
                    })
                    
                except Exception as e:
                    results.append({
                        "filename": file_path,
                        "error": str(e)
                    })

            db.commit()

            return JSONResponse({
                "success": True,
                "session_id": session_id,
                "submission_id": submission.id,
                "repo_url": repo_url,
                "branch": branch,
                "files_reviewed": len(results),
                "total_suggestions": total_suggestions,
                "results": results,
                "message": f"Reviewed {len(results)} files from GitHub - Found {total_suggestions} total suggestions"
            })

        finally:
            # Cleanup temp directory
            shutil.rmtree(temp_dir, ignore_errors=True)

    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))


# ---------------------------
# HELPER: Get files from GitHub repo (for frontend to show file tree)
# ---------------------------
@router.post("/github/files")
async def get_github_files(
    repo_url: str = Form(...),
    branch: str = Form("main"),
    current_user: models.User = Depends(get_current_user)
):
    """
    Get list of files from GitHub repo without reviewing
    This helps the frontend show a file tree for selection
    """
    try:
        github_service = GitHubService()
        temp_dir = tempfile.mkdtemp()
        
        try:
            files = github_service.get_file_tree(repo_url, branch, temp_dir)
            return JSONResponse({
                "success": True,
                "files": files,
                "message": f"Found {len(files)} files"
            })
        finally:
            shutil.rmtree(temp_dir, ignore_errors=True)
            
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ---------------------------
# HELPER: Get files from uploaded folder (for frontend file selection)
# ---------------------------
@router.post("/folder/preview")
async def preview_folder_files(
    files: List[UploadFile] = File(...),
    current_user: models.User = Depends(get_current_user)
):
    """
    Preview files in uploaded folder without reviewing
    Returns list of files for frontend selection
    """
    try:
        file_list = []
        for file in files:
            content = await file.read()
            try:
                code = content.decode("utf-8")
                language = detect_language(filename=file.filename, code=code)
                file_list.append({
                    "filename": file.filename,
                    "language": language,
                    "size": len(content),
                    "lines": len(code.split('\n'))
                })
            except UnicodeDecodeError:
                file_list.append({
                    "filename": file.filename,
                    "error": "Binary file"
                })
        
        return JSONResponse({
            "success": True,
            "files": file_list,
            "total": len(file_list)
        })
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))