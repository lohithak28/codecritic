import { useState, useEffect } from 'react';
import { FileCode, Upload, FolderOpen, Github, Code, ThumbsUp, ThumbsDown, Check, X, LogOut, UserPlus, Download, Clock, ArrowLeft, Home } from 'lucide-react';
import { sessionAPI, submissionAPI, suggestionAPI, APIError } from '../services/api';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { AlertCircle } from 'lucide-react';
const API_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";
type SubmissionMethod = 'snippet' | 'file' | 'folder' | 'github';
import { SearchableLanguageSelect } from '../components/SearchableLanguageSelect';

// ✅ ADDED: LocalStorage key for persistence
const SUBMISSION_STATE_KEY = 'codecritic_submission_state';

interface Suggestion {
  id: number;
  line_number?: number;
  message: string;
  severity?: string;
  error_code?: string;
  suggested_code?: string;
  original_code?: string;
  explanation?: string;
  state: string;
  file_id?: number;
  submission_id?: number;
  created_at?: string;
  owner?: {
    id: number;
    username: string;
  };
  reviewed_by?: {
    id: number;
    username: string;
  };
}

interface User {
  id: number;
  username: string;
  email: string;
}

interface FileReview {
  file_id: number;
  file_path: string;
  language: string;
  original_code: string;
  modified_code?: string;
  suggestions: Suggestion[];
}

interface Session {
  id: number;
  created_at: string;
  is_active: boolean;
}

const REJECTION_REASONS = [
  { value: 'incorrect_suggestion', label: 'Incorrect Suggestion' },
  { value: 'not_applicable', label: 'Not Applicable' },
  { value: 'prefer_current_code', label: 'Prefer Current Implementation' },
  { value: 'style_preference', label: 'Style Preference' },
  { value: 'performance_concern', label: 'Performance Concern' },
  { value: 'readability_issue', label: 'Readability Issue' },
  { value: 'context_missing', label: 'Missing Context' },
  { value: 'false_positive', label: 'False Positive' },
];

// ✅ ADDED: Type for persisted state
interface SubmissionState {
  sessionId: number;
  submittedCode: string;
  isMultiFileSubmission: boolean;
  currentSubmissionId: number | null;
  timestamp: number;
}

export default function SubmitCode() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const urlSessionId = searchParams.get('session');
  
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [activeMethod, setActiveMethod] = useState<SubmissionMethod>('snippet');
  const [toast, setToast] = useState<{ message: string; type: 'info' | 'success' | 'error' } | null>(null);
  const [sessionId, setSessionId] = useState<number | null>(urlSessionId ? parseInt(urlSessionId) : null);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [submittedCode, setSubmittedCode] = useState<string>('');
  const [singleFileModifiedCode, setSingleFileModifiedCode] = useState<string | null>(null);
  const [fileReviews, setFileReviews] = useState<FileReview[]>([]);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const [isMultiFileSubmission, setIsMultiFileSubmission] = useState(false);
  const hasPendingSuggestions = suggestions.some(s => s.state === 'pending');
  const [rejectDialogOpen, setRejectDialogOpen] = useState(false);
  const [rejectingSuggestionId, setRejectingSuggestionId] = useState<number | null>(null);
  const [selectedReason, setSelectedReason] = useState('');
  const [rejectComment, setRejectComment] = useState('');
  const [languages, setLanguages] = useState<Array<{value: string; label: string}>>([]);
  const [languagesLoading, setLanguagesLoading] = useState(true);
  const [currentSubmissionId, setCurrentSubmissionId] = useState<number | null>(null);

  const Toast = ({ message, type = 'info', onClose }: {
    message: string;
    type?: 'info' | 'success' | 'error';
    onClose: () => void;
  }) => (
    <div className={`fixed bottom-4 right-4 p-4 rounded-lg shadow-lg ${
      type === 'error' ? 'bg-red-500' : type === 'success' ? 'bg-green-500' : 'bg-blue-500'
    } text-white z-50`}>
      <div className="flex items-center gap-2">
        <AlertCircle className="w-5 h-5" />
        <span>{message}</span>
        <button onClick={onClose} className="ml-4 text-white hover:text-gray-200">×</button>
      </div>
    </div>
  );

  // ✅ NEW: Save state to localStorage
  const saveSubmissionState = (state: Partial<SubmissionState>) => {
    const currentState = loadSubmissionState();
    const newState: SubmissionState = {
      sessionId: state.sessionId ?? currentState?.sessionId ?? 0,
      submittedCode: state.submittedCode ?? currentState?.submittedCode ?? '',
      isMultiFileSubmission: state.isMultiFileSubmission ?? currentState?.isMultiFileSubmission ?? false,
      currentSubmissionId: state.currentSubmissionId ?? currentState?.currentSubmissionId ?? null,
      timestamp: Date.now()
    };
    localStorage.setItem(SUBMISSION_STATE_KEY, JSON.stringify(newState));
  };

  // ✅ NEW: Load state from localStorage
  const loadSubmissionState = (): SubmissionState | null => {
    try {
      const stored = localStorage.getItem(SUBMISSION_STATE_KEY);
      if (!stored) return null;
      
      const state = JSON.parse(stored) as SubmissionState;
      // Only restore if less than 24 hours old
      const twentyFourHours = 24 * 60 * 60 * 1000;
      if (Date.now() - state.timestamp > twentyFourHours) {
        localStorage.removeItem(SUBMISSION_STATE_KEY);
        return null;
      }
      return state;
    } catch {
      return null;
    }
  };

  // ✅ NEW: Clear state from localStorage
  const clearSubmissionState = () => {
    localStorage.removeItem(SUBMISSION_STATE_KEY);
  };

  useEffect(() => {
    loadSessions();
    loadUserData();
  }, []);

  // ✅ NEW: Restore state on page load
  useEffect(() => {
    const restoredState = loadSubmissionState();
    if (restoredState && restoredState.sessionId) {
      console.log('🔄 Restoring submission state from localStorage', restoredState);
      setSessionId(restoredState.sessionId);
      setSubmittedCode(restoredState.submittedCode);
      setIsMultiFileSubmission(restoredState.isMultiFileSubmission);
      setCurrentSubmissionId(restoredState.currentSubmissionId);
      setShowResults(true);
      
      // Reload the suggestions and file reviews
      pollForSuggestions(restoredState.sessionId, restoredState.currentSubmissionId);
    }
  }, []);

  useEffect(() => {
    if (!sessionId && sessions.length === 0) {
      createSession();
    }
  }, [sessions]);

  useEffect(() => {
    const loadSupportedLanguages = async () => {
      try {
        const response = await fetch(`${API_URL}/api/supported-languages`);
        const data = await response.json();
        setLanguages(data.languages);
      } catch (error) {
        console.error('Failed to load supported languages:', error);
        setLanguages([
          { value: 'python', label: 'Python' },
          { value: 'java', label: 'Java' },
          { value: 'javascript', label: 'JavaScript' },
        ]);
      } finally {
        setLanguagesLoading(false);
      }
    };

    loadSupportedLanguages();
  }, []);

  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (hasPendingSuggestions) {
        e.preventDefault();
        e.returnValue = 'You have pending suggestions. Please accept or reject all suggestions before leaving.';
        return e.returnValue;
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasPendingSuggestions]);

  const loadSessions = async () => {
    try {
      const response = await sessionAPI.listSessions();
      setSessions(response.sessions || []);
    } catch (error) {
      console.error('Failed to load sessions:', error);
    }
  };

  const loadUserData = async () => {
    try {
      const token = localStorage.getItem('token');
      const userRes = await fetch(`${API_URL}/api/users/me`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const userData = await userRes.json();
      setCurrentUser(userData.user);
    } catch (error) {
      console.error('Failed to load user:', error);
    }
  };

  const createSession = async () => {
    try {
      const response = await sessionAPI.createSession();
      setSessionId(response.id);
      loadSessions();
    } catch (error) {
      console.error('Failed to create session:', error);
    }
  };

  const handleSelectSession = (selectedSessionId: number) => {
    if (hasPendingSuggestions) {
      alert('Please accept or reject all pending suggestions before switching sessions.');
      return;
    }
    setSessionId(selectedSessionId);
    setShowResults(false);
    setSubmittedCode('');
    setSuggestions([]);
    setFileReviews([]);
    setSingleFileModifiedCode(null);
    clearSubmissionState(); // ✅ Clear saved state when switching sessions
  };

  const handleSubmissionComplete = async (
    code: string, 
    newSessionId: number, 
    fileId?: number, 
    isMultiFile: boolean = false
  ) => {
    setSubmittedCode(code);
    setSessionId(newSessionId);
    setIsMultiFileSubmission(isMultiFile);
    setLoading(true);
    setShowResults(true);
    
    // Clear previous data
    setSuggestions([]);
    setFileReviews([]);
    setSingleFileModifiedCode(null);
    setCurrentSubmissionId(null);
    
    console.log('✅ New submission started - fileId:', fileId, 'isMultiFile:', isMultiFile);
    
    // Only fetch submission_id for SINGLE file submissions
    if (!isMultiFile && fileId) {
      try {
        const token = localStorage.getItem('token');
        const fileResponse = await fetch(`${API_URL}/api/sessions/${newSessionId}/code`, {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        
        if (fileResponse.ok) {
          const fileData = await fileResponse.json();
          const currentFile = fileData.files.find((f: any) => f.id === fileId);
          const submissionId = currentFile?.submission_id || fileId;
          setCurrentSubmissionId(submissionId);
          console.log('✅ Single file - tracking submission_id:', submissionId);
          
          // ✅ Save state to localStorage
          saveSubmissionState({
            sessionId: newSessionId,
            submittedCode: code,
            isMultiFileSubmission: false,
            currentSubmissionId: submissionId
          });
        }
      } catch (error) {
        console.error('Failed to get submission_id:', error);
        setCurrentSubmissionId(fileId);
      }
    } else {
      console.log('✅ Multi-file submission - skipping submission_id fetch');
      
      // ✅ Save state for multi-file submission
      saveSubmissionState({
        sessionId: newSessionId,
        submittedCode: code,
        isMultiFileSubmission: true,
        currentSubmissionId: null
      });
    }
    
    // Wait 5 seconds before first poll
    setTimeout(() => pollForSuggestions(newSessionId, fileId), 5000);
  };

  const getModifiedCodeForSingleFile = async (sid: number, fileId: number, currentSuggestions: Suggestion[]) => {
    try {
      const token = localStorage.getItem('token');
      
      const acceptedSuggestions = currentSuggestions.filter(s => s.state === 'accepted' && s.suggested_code);
      const rejectedSuggestions = currentSuggestions.filter(s => s.state === 'rejected');

      if (currentSuggestions.length > 0) {
        const modifiedCodeResponse = await fetch(`${API_URL}/api/sessions/${sid}/apply-modifications`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            file_id: fileId,
            accepted_suggestions: acceptedSuggestions,
            rejected_suggestions: rejectedSuggestions
          })
        });
        
        if (modifiedCodeResponse.ok) {
          const data = await modifiedCodeResponse.json();
          setSingleFileModifiedCode(data.modified_code);
        } else {
          console.error('Failed to fetch modified code for single file:', modifiedCodeResponse.statusText);
          setSingleFileModifiedCode(submittedCode);
        }
      } else {
        setSingleFileModifiedCode(submittedCode);
      }
    } catch (error) {
      console.error('Failed to get modified code for single file:', error);
      setSingleFileModifiedCode(submittedCode);
    }
  };

  // ✅ FIXED: Poll for ALL files in session
  const pollForSuggestions = async (sid: number, fileId?: number | null, attempts: number = 0) => {
    try {
      const token = localStorage.getItem('token');
      
      // ✅ FIX: Fetch ALL files for the session
      const filesResponse = await fetch(`${API_URL}/api/sessions/${sid}/code`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      
      if (!filesResponse.ok) {
        throw new Error('Failed to fetch files');
      }
      
      const filesData = await filesResponse.json();
      const allFiles = filesData.files || [];
      
      console.log(`📁 Found ${allFiles.length} files in session ${sid}`);
      
      if (allFiles.length === 0) {
        if (attempts < 39) {
          setTimeout(() => pollForSuggestions(sid, fileId, attempts + 1), 2000);
        } else {
          setLoading(false);
        }
        return;
      }
      
      // ✅ Process ALL files
      const allReviews: FileReview[] = [];
      const allSuggestions: Suggestion[] = [];
      let hasProcessing = false;
      
      for (const file of allFiles) {
        try {
          const suggestionsResponse = await fetch(
            `${API_URL}/api/sessions/${sid}/suggestions?file_id=${file.id}`,
            { headers: { 'Authorization': `Bearer ${token}` } }
          );
          
          if (suggestionsResponse.ok) {
            const suggestionsData = await suggestionsResponse.json();
            const fileSuggestions = suggestionsData.suggestions || [];
            
            if (fileSuggestions.length > 0) {
              // Check if still processing
              const stillProcessing = fileSuggestions.some(s => !s.state || s.state === 'pending');
              if (stillProcessing) hasProcessing = true;
              
              allReviews.push({
                file_id: file.id,
                file_path: file.file_path || file.path || 'Unknown file',
                language: file.language || 'unknown',
                original_code: file.code || file.content || '',
                modified_code: file.modified_code,
                suggestions: fileSuggestions
              });
              
              allSuggestions.push(...fileSuggestions);
            }
          }
        } catch (error) {
          console.error(`Error fetching suggestions for file ${file.id}:`, error);
        }
      }
      
      console.log(`✅ Processed ${allReviews.length} files with suggestions`);
      
      // Update state with ALL files
      if (allReviews.length > 0) {
        setFileReviews(allReviews);
        setSuggestions(allSuggestions);
        
        // For single file, also set modified code
        if (!isMultiFileSubmission && fileId && allFiles.length === 1) {
          const singleFile = allFiles[0];
          setSingleFileModifiedCode(singleFile.modified_code || null);
        }
        
        setLoading(false);
      }
      
      // Continue polling if still processing
      if (allSuggestions.length === 0 || hasProcessing) {
        if (attempts < 39) {
          setTimeout(() => pollForSuggestions(sid, fileId, attempts + 1), 2000);
        } else {
          setLoading(false);
          console.log('⏹️ Polling timeout after 80 seconds');
        }
      }
      
    } catch (error) {
      console.error('Polling error:', error);
      if (attempts < 39) {
        setTimeout(() => pollForSuggestions(sid, fileId, attempts + 1), 2000);
      } else {
        setLoading(false);
      }
    }
  };

  const populateFileInfo = async (sid: number, suggestions: Suggestion[]) => {
    try {
      const token = localStorage.getItem('token');
      const filesResponse = await fetch(`${API_URL}/api/sessions/${sid}/code`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const filesData = await filesResponse.json();
      
      const fileReviewsMap: { [fileId: number]: FileReview } = {};
      
      suggestions.forEach(sug => {
        if (sug.file_id && !fileReviewsMap[sug.file_id]) {
          const fileInfo = filesData.files.find(f => f.id === sug.file_id);
          
          if (fileInfo) {
            fileReviewsMap[sug.file_id] = {
              file_id: sug.file_id,
              file_path: fileInfo?.path || 'Unknown',
              language: fileInfo?.language || 'unknown',
              original_code: fileInfo?.content || '',
              suggestions: []
            };
          }
        }
      });
      
      setFileReviews(Object.values(fileReviewsMap));
    } catch (error) {
      console.error('Failed to fetch file info:', error);
    }
  };

  const groupSuggestionsByFile = async (sid: number, allSuggestions: Suggestion[]) => {
    try {
      const token = localStorage.getItem('token');
      const filesResponse = await fetch(`${API_URL}/api/sessions/${sid}/code`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const filesData = await filesResponse.json();
      
      const fileReviewsMap: { [fileId: number]: FileReview } = {};
      
      allSuggestions.forEach(sug => {
        if (sug.file_id) {
          if (!fileReviewsMap[sug.file_id]) {
            const fileInfo = filesData.files.find(f => f.id === sug.file_id);
            
            if (fileInfo) {
              fileReviewsMap[sug.file_id] = {
                file_id: sug.file_id,
                file_path: fileInfo?.path || 'Unknown',
                language: fileInfo?.language || 'unknown',
                original_code: fileInfo?.content || '',
                suggestions: []
              };
            }
          }
          if (fileReviewsMap[sug.file_id]) {
            fileReviewsMap[sug.file_id].suggestions.push(sug);
          }
        }
      });

      for (const fileReview of Object.values(fileReviewsMap)) {
        const acceptedSuggestions = fileReview.suggestions.filter(s => s.state === 'accepted' && s.suggested_code);
        const rejectedSuggestions = fileReview.suggestions.filter(s => s.state === 'rejected');
        
        if (fileReview.suggestions.length > 0) { 
          try {
            const modifiedCodeResponse = await fetch(`${API_URL}/api/sessions/${sid}/apply-modifications`, {
              method: 'POST',
              headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
              },
              body: JSON.stringify({
                file_id: fileReview.file_id,
                accepted_suggestions: acceptedSuggestions,
                rejected_suggestions: rejectedSuggestions
              })
            });
            
            if (modifiedCodeResponse.ok) {
              const data = await modifiedCodeResponse.json();
              fileReview.modified_code = data.modified_code;
            } else {
              fileReview.modified_code = fileReview.original_code;
            }
          } catch (error) {
            console.error('Failed to get modified code:', error);
            fileReview.modified_code = fileReview.original_code;
          }
        }
      }

      setFileReviews(Object.values(fileReviewsMap).filter(fr => fr.suggestions.length > 0));
      setSuggestions(allSuggestions);
    } catch (error) {
      console.error('Failed to group suggestions:', error);
      setSuggestions(allSuggestions);
    }
  };

  const handleAcceptSuggestion = async (suggestionId: number) => {
    try {
      await suggestionAPI.acceptSuggestion(suggestionId);
      
      const updatedSuggestions = suggestions.map(s => 
        s.id === suggestionId ? { ...s, state: 'accepted' } : s
      );
      setSuggestions(updatedSuggestions);
      
      if (isMultiFileSubmission && sessionId) {
        await groupSuggestionsByFile(sessionId, updatedSuggestions);
      } else if (sessionId && updatedSuggestions.length > 0 && updatedSuggestions[0].file_id) { 
        await getModifiedCodeForSingleFile(sessionId, updatedSuggestions[0].file_id, updatedSuggestions); 
      }
    } catch (error) {
      console.error('Failed to accept suggestion:', error);
    }
  };

  const handleRejectClick = (suggestionId: number) => {
    setRejectingSuggestionId(suggestionId);
    setRejectDialogOpen(true);
  };

  const handleRejectConfirm = async () => {
    if (!rejectingSuggestionId || !selectedReason) {
      alert('Please select a reason');
      return;
    }
    
    try {
      await suggestionAPI.rejectSuggestion(rejectingSuggestionId, selectedReason, rejectComment);
      
      const updatedSuggestions = suggestions.map(s => 
        s.id === rejectingSuggestionId ? { ...s, state: 'rejected' } : s
      );
      setSuggestions(updatedSuggestions);
      
      setRejectDialogOpen(false);
      setRejectingSuggestionId(null);
      setSelectedReason('');
      setRejectComment('');
      
      if (isMultiFileSubmission && sessionId) {
        await groupSuggestionsByFile(sessionId, updatedSuggestions);
      } else if (sessionId && updatedSuggestions.length > 0 && updatedSuggestions[0].file_id) {
        await getModifiedCodeForSingleFile(sessionId, updatedSuggestions[0].file_id, updatedSuggestions);
      }
    } catch (error) {
      console.error('Failed to reject suggestion:', error);
    }
  };

  const handleRejectCancel = () => {
    setRejectDialogOpen(false);
    setRejectingSuggestionId(null);
    setSelectedReason('');
    setRejectComment('');
  };

  const handleNewReview = () => {
    if (hasPendingSuggestions) {
      alert('Please accept or reject all pending suggestions before starting a new review.');
      return;
    }
    
    setShowResults(false);
    setSubmittedCode('');
    setSuggestions([]);
    setFileReviews([]);
    setSingleFileModifiedCode(null);
    setIsMultiFileSubmission(false);
    clearSubmissionState(); // ✅ Clear saved state
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    navigate('/login');
  };

  const downloadModifiedCode = (filename: string, code: string) => {
    const blob = new Blob([code], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `modified_${filename}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const methods = [
    {
      id: 'snippet' as const,
      icon: Code,
      title: 'Code Snippet',
      description: 'Paste code directly for quick review',
      color: 'bg-blue-500'
    },
    {
      id: 'file' as const,
      icon: FileCode,
      title: 'Single File',
      description: 'Upload a single file from your system',
      color: 'bg-green-500'
    },
    {
      id: 'folder' as const,
      icon: FolderOpen,
      title: 'Folder',
      description: 'Upload multiple files from a folder',
      color: 'bg-purple-500'
    },
    {
      id: 'github' as const,
      icon: Github,
      title: 'GitHub Repo',
      description: 'Import from a GitHub repository',
      color: 'bg-orange-500'
    }
  ];

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      {toast && (
        <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />
      )}

      <header className="border-b border-gray-200 bg-white">
        <div className="max-w-7xl mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <button
                onClick={() => navigate('/dashboard')}
                className="flex items-center gap-2 px-3 py-2 text-sm text-gray-700 border border-gray-300 rounded-md hover:bg-gray-50 transition font-medium"
              >
                <ArrowLeft className="w-4 h-4" />
                Back
              </button>

              <div className="flex items-center gap-2">
                <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center">
                  <span className="text-white font-bold text-sm">CC</span>
                </div>
                <h1 className="text-xl font-semibold">CodeCritic</h1>
              </div>
            </div>

            <button
              onClick={() => navigate('/dashboard')}
              className="flex items-center gap-2 px-4 py-2 text-sm text-white bg-blue-600 rounded-md hover:bg-blue-700 transition font-medium"
            >
              <Home className="w-4 h-4" />
              Dashboard
            </button>
          </div>
        </div>
      </header>

      <div className="flex-1 flex overflow-hidden">
        <main className="flex-1 overflow-y-auto max-w-7xl mx-auto w-full">
          {showResults ? (
            <div className="py-8 px-4">
              <div className="max-w-4xl mx-auto">
                <div className="mb-6 flex items-center justify-between">
                  <div>
                    <h2 className="text-3xl font-bold text-gray-900">Review Results</h2>
                    <p className="text-gray-600">Session ID: {sessionId}</p>
                  </div>
                  <button
                    onClick={handleNewReview}
                    disabled={hasPendingSuggestions}
                    className={`px-4 py-2 rounded-lg font-semibold transition ${
                      hasPendingSuggestions 
                        ? 'bg-gray-300 text-gray-500 cursor-not-allowed' 
                        : 'bg-blue-600 text-white hover:bg-blue-700'
                    }`}
                    title={hasPendingSuggestions ? 'Accept or reject all suggestions first' : ''}
                  >
                    {hasPendingSuggestions ? 'Handle Suggestions First' : 'New Review'}
                  </button>
                </div>

                {!isMultiFileSubmission ? (
                  <>
                    <div className="bg-white rounded-lg shadow-lg p-6 mb-6">
                      <h3 className="text-xl font-semibold mb-4">Your Code</h3>
                      <pre className="bg-gray-900 text-green-400 p-4 rounded-lg overflow-x-auto">
                        <code>{submittedCode}</code>
                      </pre>
                    </div>

                    {singleFileModifiedCode && singleFileModifiedCode !== submittedCode && (
                      <div className="bg-white rounded-lg shadow-lg p-6 mb-6">
                        <div className="flex items-center justify-between mb-4">
                          <h3 className="text-xl font-semibold">Modified Code</h3>
                          <button
                            onClick={() => downloadModifiedCode('code', singleFileModifiedCode)}
                            className="flex items-center gap-2 px-3 py-1.5 bg-blue-600 text-white text-sm rounded hover:bg-blue-700"
                          >
                            <Download className="w-4 h-4" />
                            Download
                          </button>
                        </div>
                        <pre className="bg-gray-900 text-blue-400 p-4 rounded-lg overflow-x-auto">
                          <code>{singleFileModifiedCode}</code>
                        </pre>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="space-y-6 mb-6">
                    {fileReviews.map((fileReview) => (
                      <div key={fileReview.file_id} className="bg-white rounded-lg shadow-lg p-6">
                        <div className="flex items-center justify-between mb-4">
                          <div>
                            <h3 className="text-xl font-semibold">{fileReview.file_path}</h3>
                            <span className="text-sm text-gray-500">{fileReview.language}</span>
                          </div>
                          {fileReview.modified_code && fileReview.modified_code !== fileReview.original_code && (
                            <button
                              onClick={() => downloadModifiedCode(fileReview.file_path, fileReview.modified_code!)}
                              className="flex items-center gap-2 px-3 py-1.5 bg-blue-600 text-white text-sm rounded hover:bg-blue-700"
                            >
                              <Download className="w-4 h-4" />
                              Download Modified
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div>
                            <h4 className="text-sm font-semibold mb-2">Original Code</h4>
                            <pre className="bg-gray-900 text-green-400 p-4 rounded-lg overflow-x-auto text-xs max-h-96">
                              <code>{fileReview.original_code}</code>
                            </pre>
                          </div>

                          {fileReview.modified_code && (
                            <div>
                              <h4 className="text-sm font-semibold mb-2">Modified Code</h4>
                              <pre className="bg-gray-900 text-blue-400 p-4 rounded-lg overflow-x-auto text-xs max-h-96">
                                <code>{fileReview.modified_code}</code>
                              </pre>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="bg-white rounded-lg shadow-lg p-6">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-xl font-semibold">
                      Suggestions ({suggestions.length})
                    </h3>
                    {hasPendingSuggestions && (
                      <div className="flex items-center gap-2 px-3 py-1 bg-orange-100 border border-orange-300 rounded-lg">
                        <span className="w-2 h-2 bg-orange-500 rounded-full animate-pulse"></span>
                        <span className="text-sm font-medium text-orange-700">
                          {suggestions.filter(s => s.state === 'pending').length} pending
                        </span>
                      </div>
                    )}
                  </div>
                  
                  {loading ? (
                    <div className="flex items-center justify-center py-12">
                      <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
                      <span className="ml-3 text-gray-600">Analyzing your code...</span>
                    </div>
                  ) : suggestions.length === 0 ? (
                    <div className="text-center py-12">
                      <Check className="w-16 h-16 mx-auto text-green-500 mb-4" />
                      <p className="text-gray-600">No issues found! Your code looks great.</p>
                    </div>
                  ) : (
                    <div className="space-y-8">
                      {Object.entries(
                        suggestions.reduce<{ [key: number]: Suggestion[] }>((grouped, sug) => {
                          const fileId = sug.file_id || 0;
                          if (!grouped[fileId]) grouped[fileId] = [];
                          grouped[fileId].push(sug);
                          return grouped;
                        }, {})
                      )
                      .sort(([a], [b]) => Number(b) - Number(a))
                      .map(([fileId, fileSuggestions]) => {
                        const pendingCount = fileSuggestions.filter(s => s.state === 'pending').length;
                        const acceptedCount = fileSuggestions.filter(s => s.state === 'accepted').length;
                        const rejectedCount = fileSuggestions.filter(s => s.state === 'rejected').length;
                        const fileName = fileReviews.find(fr => fr.file_id === Number(fileId))?.file_path || `File #${fileId}`;
                        
                        return (
                          <div key={fileId} className="border-2 border-gray-200 rounded-xl overflow-hidden mb-6">
                            <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border-b border-gray-200 px-6 py-4">
                              <div className="flex items-center justify-between">
                                <div>
                                  <h3 className="text-xl font-semibold text-gray-900">
                                    {fileName} - {fileSuggestions.length} suggestions
                                  </h3>
                                </div>
                                
                                <div className="flex gap-3">
                                  {pendingCount > 0 && (
                                    <div className="flex items-center gap-1 px-3 py-1 bg-yellow-100 text-yellow-800 rounded-full text-sm font-medium">
                                      <Clock className="w-4 h-4" />
                                      {pendingCount} Pending
                                    </div>
                                  )}
                                  {acceptedCount > 0 && (
                                    <div className="flex items-center gap-1 px-3 py-1 bg-green-100 text-green-800 rounded-full text-sm font-medium">
                                      <Check className="w-4 h-4" />
                                      {acceptedCount} Accepted
                                    </div>
                                  )}
                                  {rejectedCount > 0 && (
                                    <div className="flex items-center gap-1 px-3 py-1 bg-red-100 text-red-800 rounded-full text-sm font-medium">
                                      <X className="w-4 h-4" />
                                      {rejectedCount} Rejected
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="p-6 space-y-4">
                              {fileSuggestions.map((suggestion) => (
                                <div
                                  key={suggestion.id}
                                  className={`border-l-4 rounded-lg p-4 ${
                                    suggestion.state === 'accepted'
                                      ? 'bg-green-50 border-green-500'
                                      : suggestion.state === 'rejected'
                                      ? 'bg-red-50 border-red-500'
                                      : 'bg-yellow-50 border-yellow-500'
                                  }`}
                                >
                                  <div className="flex justify-between items-start">
                                    <div className="flex-1">
                                      <div className="flex items-center gap-2 mb-2">
                                        {suggestion.line_number && (
                                          <span className="px-2 py-0.5 bg-gray-200 text-gray-700 rounded text-xs font-mono">
                                            Line {suggestion.line_number}
                                          </span>
                                        )}
                                        {suggestion.severity && (
                                          <span className={`px-2 py-0.5 rounded text-xs font-semibold ${
                                            suggestion.severity === 'error'
                                              ? 'bg-red-200 text-red-800'
                                              : suggestion.severity === 'warning'
                                              ? 'bg-yellow-200 text-yellow-800'
                                              : 'bg-blue-200 text-blue-800'
                                          }`}>
                                            {suggestion.severity}
                                          </span>
                                        )}
                                        {suggestion.state === 'accepted' && suggestion.reviewed_by && (
                                          <span className="text-xs text-green-700">
                                            • reviewed by @{suggestion.reviewed_by.username}
                                          </span>
                                        )}
                                      </div>
                                      <p className="text-sm font-medium text-gray-900 mb-2">
                                        {suggestion.message}
                                      </p>
                                      {suggestion.explanation && (
                                        <p className="text-sm text-gray-600">
                                          {suggestion.explanation}
                                        </p>
                                      )}
                                    </div>
                                  </div>

                                  {suggestion.state === 'pending' && (
                                    <div className="flex gap-2 mt-4">
                                      <button
                                        onClick={() => handleAcceptSuggestion(suggestion.id)}
                                        className="flex items-center gap-1 px-3 py-1.5 bg-green-600 text-white text-sm rounded hover:bg-green-700"
                                      >
                                        <ThumbsUp className="w-4 h-4" />
                                        Accept
                                      </button>
                                      <button
                                        onClick={() => handleRejectClick(suggestion.id)}
                                        className="flex items-center gap-1 px-3 py-1.5 bg-red-600 text-white text-sm rounded hover:bg-red-700"
                                      >
                                        <ThumbsDown className="w-4 h-4" />
                                        Reject
                                      </button>
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="py-8 px-4">
              <div className="max-w-4xl mx-auto">
                <div className="text-center mb-8">
                  <h2 className="text-4xl font-bold text-gray-900 mb-2">
                    Submit Code for Review
                  </h2>
                  <p className="text-gray-600">
                    Session ID: {sessionId || 'Creating...'}
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
                  {methods.map((method) => {
                    const Icon = method.icon;
                    const isActive = activeMethod === method.id;
                    
                    return (
                      <button
                        key={method.id}
                        onClick={() => setActiveMethod(method.id)}
                        className={`
                          p-6 rounded-lg border-2 transition-all text-left
                          ${isActive 
                            ? 'border-blue-500 bg-blue-50 shadow-lg' 
                            : 'border-gray-200 bg-white hover:border-gray-300 hover:shadow-md'
                          }
                        `}
                      >
                        <div className={`
                          w-12 h-12 rounded-lg flex items-center justify-center mb-4
                          ${isActive ? method.color : 'bg-gray-100'}
                        `}>
                          <Icon className={`w-6 h-6 ${isActive ? 'text-white' : 'text-gray-600'}`} />
                        </div>
                        <h3 className="font-semibold text-gray-900 mb-1">
                          {method.title}
                        </h3>
                        <p className="text-sm text-gray-600">
                          {method.description}
                        </p>
                      </button>
                    );
                  })}
                </div>

                <div className="bg-white rounded-lg shadow-lg p-8">
                  {activeMethod === 'snippet' && (
                    <CodeSnippetForm 
                      sessionId={sessionId} 
                      onComplete={handleSubmissionComplete}
                      hasPendingSuggestions={hasPendingSuggestions}
                      languages={languages}
                      languagesLoading={languagesLoading}
                    />
                  )}

                  {activeMethod === 'file' && (
                    <FileUploadForm 
                      sessionId={sessionId} 
                      onComplete={handleSubmissionComplete}
                      hasPendingSuggestions={hasPendingSuggestions}
                    />
                  )}
                  {activeMethod === 'folder' && (
                    <FolderUploadForm 
                      sessionId={sessionId} 
                      onComplete={handleSubmissionComplete}
                      hasPendingSuggestions={hasPendingSuggestions}
                    />
                  )}
                  {activeMethod === 'github' && (
                    <GitHubForm 
                      sessionId={sessionId} 
                      onComplete={handleSubmissionComplete}
                      hasPendingSuggestions={hasPendingSuggestions}
                    />
                  )}
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {rejectDialogOpen && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4">
            <h3 className="text-lg font-semibold mb-4">Why are you rejecting this suggestion?</h3>
            
            <div className="space-y-3 mb-4">
              {REJECTION_REASONS.map((reason) => (
                <label key={reason.value} className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="rejection-reason"
                    value={reason.value}
                    checked={selectedReason === reason.value}
                    onChange={(e) => setSelectedReason(e.target.value)}
                    className="w-4 h-4"
                  />
                  <span className="text-sm">{reason.label}</span>
                </label>
              ))}
            </div>

            <div className="mb-4">
              <label className="block text-sm font-medium mb-2">
                Additional Comment (Optional)
              </label>
              <textarea
                value={rejectComment}
                onChange={(e) => setRejectComment(e.target.value)}
                placeholder="Any additional notes..."
                className="w-full px-3 py-2 border border-gray-300 rounded text-sm"
                rows={3}
              />
            </div>

            <div className="flex gap-2">
              <button
                onClick={handleRejectConfirm}
                disabled={!selectedReason}
                className="flex-1 px-4 py-2 bg-red-600 text-white rounded hover:bg-red-700 disabled:bg-gray-400"
              >
                Confirm Rejection
              </button>
              <button
                onClick={handleRejectCancel}
                className="flex-1 px-4 py-2 bg-gray-200 text-gray-800 rounded hover:bg-gray-300"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function CodeSnippetForm({ 
  sessionId, 
  onComplete, 
  hasPendingSuggestions,
  languages,
  languagesLoading
}: { 
  sessionId: number | null; 
  onComplete: (code: string, sessionId: number, fileId?: number, isMultiFile?: boolean) => void;
  hasPendingSuggestions: boolean;
  languages: Array<{value: string; label: string}>;
  languagesLoading: boolean;
}) {

  const [code, setCode] = useState('');
  const [language, setLanguage] = useState('python');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!code.trim()) {
      setError('Please enter some code to review');
      return;
    }

    if (!sessionId) {
      setError('Session not ready. Please wait...');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const result = await submissionAPI.submitSnippet({
        code,
        language,
        filename: `snippet.${language}`,
        project_id: 1,
        session_id: sessionId
      });

      if (result.success) {
        onComplete(code, result.session_id, result.file_id, false);
      }
    } catch (err: any) {
      if (err instanceof APIError) {
        setError(err.detail);
      } else {
        setError('Failed to submit code snippet');
      }
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {hasPendingSuggestions && (
        <div className="flex items-center gap-2 p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
          <AlertCircle className="w-5 h-5 text-yellow-600" />
          <p className="text-sm text-yellow-800">
            You have pending suggestions. Review them before submitting new code.
          </p>
        </div>
      )}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Code Snippet
        </label>
        <textarea
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="Paste your code here..."
          rows={15}
          className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 font-mono text-sm"
          required
        />
      </div>
    
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Language
        </label>
        <SearchableLanguageSelect
          languages={languages}
          value={language}
          onChange={setLanguage}
          disabled={languagesLoading}
          loading={languagesLoading}
        />
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-red-700">
          {error}
        </div>
      )}

      <button
        type="submit"
        disabled={loading || !code.trim() || !sessionId}
        className="w-full py-3 px-6 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 text-white font-semibold rounded-lg"
      >
        {loading ? 'Submitting...' : 'Submit for Review'}
      </button>
    </form>
  );
}

function FileUploadForm({ sessionId, onComplete, hasPendingSuggestions }: { 
  sessionId: number | null; 
  onComplete: (code: string, sessionId: number, fileId?: number, isMultiFile?: boolean) => void;
  hasPendingSuggestions: boolean;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setFile(e.target.files[0]);
      setError('');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!file) {
      setError('Please select a file');
      return;
    }

    if (!sessionId) {
      setError('Session not ready. Please wait...');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const code = await file.text();
      const result = await submissionAPI.submitFile({
        file,
        project_id: 1,
        session_id: sessionId
      });

      if (result.success) {
        onComplete(code, result.session_id, result.file_id, false);
      }
    } catch (err: any) {
      if (err instanceof APIError) {
        setError(err.detail);
      } else {
        setError('Failed to upload file');
      }
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Select File
        </label>
        <input
          type="file"
          onChange={handleFileChange}
          className="w-full px-4 py-2 border border-gray-300 rounded-lg"
        />
        {file && (
          <p className="mt-2 text-sm text-gray-600">
            Selected: {file.name} ({(file.size / 1024).toFixed(2)} KB)
          </p>
        )}
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-red-700">
          {error}
        </div>
      )}

      <button
        type="submit"
        disabled={loading || !file || !sessionId || hasPendingSuggestions}
        className="w-full py-3 px-6 bg-green-600 hover:bg-green-700 disabled:bg-gray-400 disabled:cursor-not-allowed text-white font-semibold rounded-lg"
      >
        {hasPendingSuggestions 
          ? 'Handle all suggestions first' 
          : loading 
          ? 'Uploading...' 
          : 'Upload & Review'}
      </button>

      {hasPendingSuggestions && (
        <p className="text-sm text-orange-600 text-center mt-2">
          You must accept or reject all suggestions before submitting new code
        </p>
      )}
    </form>
  );
}

function FolderUploadForm({ sessionId, onComplete, hasPendingSuggestions }: { 
  sessionId: number | null; 
  onComplete: (code: string, sessionId: number, fileId?: number, isMultiFile?: boolean) => void;
  hasPendingSuggestions: boolean;
}) {
  const [files, setFiles] = useState<File[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [folderName, setFolderName] = useState('');

  const handleFilesChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const uploadedFiles = Array.from(e.target.files);
      setFiles(uploadedFiles);
      setError('');
      
      const firstFile = uploadedFiles[0] as any;
      if (uploadedFiles.length > 0 && firstFile.webkitRelativePath) {
        const parts = firstFile.webkitRelativePath.split('/');
        setFolderName(parts[0]);
      } else if (uploadedFiles.length > 0) {
        setFolderName(`Uploaded (${uploadedFiles.length} files)`);
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (files.length === 0) {
      setError('Please select files from a folder');
      return;
    }

    if (!sessionId) {
      setError('Session not ready. Please wait...');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const formData = new FormData();
      formData.append('project_id', '1');
      formData.append('branch', 'main');
      formData.append('session_id', String(sessionId));

      files.forEach(file => {
        const path = (file as any).webkitRelativePath || file.name;
        formData.append('files', file, path);
      });

      const token = localStorage.getItem('token');
      const response = await fetch(`${API_URL}/api/reviews/start-folder`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
        body: formData
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.detail || 'Folder upload failed');
      }

      const result = await response.json();

      if (result.success) {
        onComplete(
          `Submitted ${result.files_processed} files from folder: ${folderName}`, 
          result.session_id, 
          undefined, 
          true
        );
      } else {
        setError(result.message || 'Folder upload failed');
      }
    } catch (err: any) {
      setError(`Upload Error: ${err.message || 'Unknown error'}`);
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Select Folder
        </label>
        <input
          type="file"
          {...{ webkitdirectory: 'true', directory: 'true' } as any}
          multiple
          onChange={handleFilesChange}
          className="w-full px-4 py-2 border border-gray-300 rounded-lg"
        />
        {files.length > 0 && (
          <p className="mt-2 text-sm text-gray-600">
            Selected folder: <strong>{folderName}</strong> containing {files.length} file(s)
          </p>
        )}
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-red-700">
          {error}
        </div>
      )}

      <button
        type="submit"
        disabled={loading || files.length === 0 || !sessionId || hasPendingSuggestions}
        className="w-full py-3 px-6 bg-purple-600 hover:bg-purple-700 disabled:bg-gray-400 disabled:cursor-not-allowed text-white font-semibold rounded-lg"
      >
        {hasPendingSuggestions 
          ? 'Handle all suggestions first' 
          : loading 
          ? 'Uploading...' 
          : `Upload ${files.length} File(s)`}
      </button>

      {hasPendingSuggestions && (
        <p className="text-sm text-orange-600 text-center mt-2">
          You must accept or reject all suggestions before submitting new code
        </p>
      )}
    </form>
  );
}

function GitHubForm({ sessionId, onComplete, hasPendingSuggestions }: { 
  sessionId: number | null; 
  onComplete: (code: string, sessionId: number, fileId?: number, isMultiFile?: boolean) => void;
  hasPendingSuggestions: boolean;
}) {
  const [repoUrl, setRepoUrl] = useState('');
  const [branch, setBranch] = useState('main');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!repoUrl.trim()) {
      setError('Please enter a repository URL');
      return;
    }

    if (!sessionId) {
      setError('Session not ready. Please wait...');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const result = await submissionAPI.submitGitHubRepo({
        repo_url: repoUrl,
        branch,
        project_id: 1,
        session_id: sessionId
      });

      if (result.success) {
        onComplete(`GitHub: ${repoUrl}`, result.session_id, undefined, true);
      }
    } catch (err: any) {
      if (err instanceof APIError) {
        setError(err.detail);
      } else {
        setError('Failed to submit repository');
      }
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Repository URL
        </label>
        <input
          type="text"
          value={repoUrl}
          onChange={(e) => setRepoUrl(e.target.value)}
          placeholder="https://github.com/username/repository"
          className="w-full px-4 py-2 border border-gray-300 rounded-lg"
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Branch
        </label>
        <input
          type="text"
          value={branch}
          onChange={(e) => setBranch(e.target.value)}
          placeholder="main"
          className="w-full px-4 py-2 border border-gray-300 rounded-lg"
        />
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-red-700">
          {error}
        </div>
      )}

      <button
        type="submit"
        disabled={loading || !repoUrl.trim() || !sessionId || hasPendingSuggestions}
        className="w-full py-3 px-6 bg-orange-600 hover:bg-orange-700 disabled:bg-gray-400 disabled:cursor-not-allowed text-white font-semibold rounded-lg"
      >
        {hasPendingSuggestions 
          ? 'Handle all suggestions first' 
          : loading 
          ? 'Cloning...' 
          : 'Clone & Review'}
      </button>

      {hasPendingSuggestions && (
        <p className="text-sm text-orange-600 text-center mt-2">
          You must accept or reject all suggestions before submitting new code
        </p>
      )}
    </form>
  );
}