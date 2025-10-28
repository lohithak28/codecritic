import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { sessionAPI, APIError } from '../services/api';
import { ArrowLeft, Calendar, FileText, Eye, EyeOff, Trash2, Code, Check, X, Clock, Download, Search } from 'lucide-react';

interface Suggestion {
  id: number;
  line_number?: number;
  message: string;
  severity?: string;
  error_code?: string;
  state: string;
  explanation?: string;
  submission_id?: number;
  file_id?: number;
  created_at?: string;
  suggested_code?: string;      // ✅ ADD THIS
  original_code?: string;        // ✅ ADD THIS
  reviewed_by?: {
    id: number;
    username: string;
    email: string;
  };
  reviewed_at?: string;
  rejection_reason?: string;     // ✅ ADD THIS
  rejection_comment?: string;    // ✅ ADD THIS
}

interface FileData {
  id: number;
  path: string;
  content: string;
  language: string;
  submission_id?: number;
  created_at?: string;
}

interface FileWithSuggestions {
  file: FileData;
  suggestions: Suggestion[];
  modifiedCode?: string;  // ✅ ADDED
}

interface SubmissionGroup {
  submission_id: number;
  filesWithSuggestions: FileWithSuggestions[];
  timestamp: string;
  type: string;
  totalSuggestions: number;
}

interface Session {
  id: number;
  session_name?: string | null;
  created_at: string;
}
const API_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

export default function ReviewsHistory() {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [selectedSession, setSelectedSession] = useState<number | null>(null);
  const [submissionGroups, setSubmissionGroups] = useState<SubmissionGroup[]>([]);
  const [expandedSubmissions, setExpandedSubmissions] = useState<Set<number>>(new Set());
  const [loadingModifiedCode, setLoadingModifiedCode] = useState<Set<number>>(new Set());
  const [rejectingId, setRejectingId] = useState<number | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [rejectionComment, setRejectionComment] = useState('');
  const [searchQuery, setSearchQuery] = useState('');  // ✅ NEW: Search state
  const navigate = useNavigate();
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

  useEffect(() => {
    loadSessions();
  }, []);

  const loadSessions = async () => {
    try {
      const response = await sessionAPI.listSessions();
      setSessions(response.sessions || []);
    } catch (error) {
      console.error('Failed to load sessions:', error);
    }
  };

  const loadSessionData = async (sessionId: number) => {
    try {
      // ✅ Use the endpoint that includes reviewer data
const token = localStorage.getItem('token');
const sugResponse = await fetch(
  `${API_URL}/api/sessions/${sessionId}/suggestions-with-reviewers`,
  {
    headers: { 'Authorization': `Bearer ${token}` }
  }
);

if (!sugResponse.ok) throw new Error('Failed to load suggestions');
const sugData = await sugResponse.json();
const suggestions: Suggestion[] = sugData.suggestions || [];

      
      const codeResponse = await sessionAPI.getSessionCode(sessionId);
      const files: FileData[] = codeResponse.files || [];
      
      console.log("📦 Files:", files);
      console.log("📦 Suggestions:", suggestions);
      
      const grouped = new Map<number, SubmissionGroup>();
      
      files.forEach(file => {
        const submissionId = file.submission_id || 0;
        if (!grouped.has(submissionId)) {
          grouped.set(submissionId, {
            submission_id: submissionId,
            filesWithSuggestions: [],
            timestamp: file.created_at || new Date().toISOString(),
            type: 'unknown',
            totalSuggestions: 0
          });
        }
        
        const fileSuggestions = suggestions.filter(s => s.file_id === file.id);
        
        grouped.get(submissionId)!.filesWithSuggestions.push({
          file,
          suggestions: fileSuggestions,
          modifiedCode: undefined  // ✅ Will be loaded on demand
        });
      });
      
      grouped.forEach((group) => {
        group.type = group.filesWithSuggestions.length === 1 ? 'snippet' : 'folder';
        group.totalSuggestions = group.filesWithSuggestions.reduce(
          (sum, fws) => sum + fws.suggestions.length, 
          0
        );
      });
      
      const sortedGroups = Array.from(grouped.values())
        .filter(group => group.submission_id > 0)
        .sort((a, b) => b.submission_id - a.submission_id);
      
      setSubmissionGroups(sortedGroups);
      setSelectedSession(sessionId);
      
      console.log(`✅ Loaded ${sortedGroups.length} submissions for session ${sessionId}`);
    } catch (error) {
      console.error('Failed to load session data:', error);
    }
  };
 
  // ✅ NEW: Load modified code for a specific file
  const loadModifiedCode = async (sessionId: number, fileId: number, fileSuggestions: Suggestion[]) => {
  setLoadingModifiedCode(prev => new Set(prev).add(fileId));
  
  try {
    const token = localStorage.getItem('token');
    
    // Filter accepted and rejected suggestions for this file
    const acceptedSuggestions = fileSuggestions
      .filter(s => s.state === 'accepted' && s.suggested_code);
    
    const rejectedSuggestions = fileSuggestions
      .filter(s => s.state === 'rejected');
    
    // Only fetch if there are accepted/rejected suggestions
    if (fileSuggestions.length === 0) {
      console.log('No suggestions to apply');
      return;
    }
    
    const response = await fetch(
      `${API_URL}/api/sessions/${sessionId}/apply-modifications`,
      {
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
      }
    );
    
    if (!response.ok) {
      throw new Error('Failed to fetch modified code');
    }
    
    const data = await response.json();
    
    // Update the specific file's modified code
    setSubmissionGroups(prev => prev.map(group => ({
      ...group,
      filesWithSuggestions: group.filesWithSuggestions.map(fws => 
        fws.file.id === fileId 
          ? { ...fws, modifiedCode: data.modified_code }
          : fws
      )
    })));
    
    console.log(`✅ Loaded modified code for file ${fileId}`);
  } catch (error) {
    console.error('Failed to load modified code:', error);
    alert('Failed to load modified code. Make sure some suggestions are accepted.');
  } finally {
    setLoadingModifiedCode(prev => {
      const newSet = new Set(prev);
      newSet.delete(fileId);
      return newSet;
    });
  }
};
// ✅ ADD: Accept/Reject handlers
const handleAcceptSuggestion = async (suggestionId: number) => {
  try {
    const token = localStorage.getItem('token');
    const response = await fetch(
      `${API_URL}/api/suggestions/${suggestionId}/accept`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      }
    );
    
    if (!response.ok) throw new Error('Failed to accept suggestion');
    
    // Update local state
    setSubmissionGroups(prev =>
      prev.map(group => ({
        ...group,
        filesWithSuggestions: group.filesWithSuggestions.map(fws => ({
          ...fws,
          suggestions: fws.suggestions.map(s =>
            s.id === suggestionId ? { ...s, state: 'accepted' } : s
          )
        }))
      }))
    );
    
    alert('Suggestion accepted!');
  } catch (error) {
    console.error('Failed to accept suggestion:', error);
    alert('Failed to accept suggestion');
  }
};

const handleRejectSuggestion = async (suggestionId: number, reason: string, comment?: string) => {  // ✅ Make comment optional
  try {
    const token = localStorage.getItem('token');
    const response = await fetch(
      `${API_URL}/api/suggestions/${suggestionId}/reject`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ 
          reason,
          comment: comment || ''  // ✅ Send empty string if no comment
        })
      }
    );
    
    if (!response.ok) throw new Error('Failed to reject suggestion');
    
    setSubmissionGroups(prev =>
      prev.map(group => ({
        ...group,
        filesWithSuggestions: group.filesWithSuggestions.map(fws => ({
          ...fws,
          suggestions: fws.suggestions.map(s =>
            s.id === suggestionId 
              ? { ...s, state: 'rejected', rejection_reason: reason } 
              : s
          )
        }))
      }))
    );
    
    alert('Suggestion rejected!');
  } catch (error) {
    console.error('Failed to reject suggestion:', error);
    alert('Failed to reject suggestion');
  }
};


  const toggleSubmission = (submissionId: number) => {
    setExpandedSubmissions(prev => {
      const newSet = new Set(prev);
      if (newSet.has(submissionId)) {
        newSet.delete(submissionId);
      } else {
        newSet.add(submissionId);
      }
      return newSet;
    });
  };

  const handleDeleteSession = async (sessionId: number) => {
    if (!window.confirm('Are you sure you want to delete this session? This cannot be undone.')) {
      return;
    }
    
    try {
      await sessionAPI.deleteSession(sessionId);
      
      if (selectedSession === sessionId) {
        setSelectedSession(null);
        setSubmissionGroups([]);
      }
      
      loadSessions();
    } catch (error) {
      console.error('Failed to delete session:', error);
      alert('Failed to delete session');
    }
  };

  // ✅ NEW: Filter sessions based on search query
  const filteredSessions = sessions.filter(session => {
    if (!searchQuery.trim()) return true;
    
    const query = searchQuery.toLowerCase();
    const sessionName = (session.session_name || '').toLowerCase();
    const sessionId = String(session.id).toLowerCase();
    
    return sessionName.includes(query) || sessionId.includes(query);
  });

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-200 p-4">
        <div className="max-w-7xl mx-auto flex items-center gap-4">
          <button
            onClick={() => navigate('/dashboard')}
            className="px-3 py-2 bg-gray-100 rounded hover:bg-gray-200"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <h1 className="text-2xl font-bold">Review History</h1>
        </div>
      </header>

      <div className="max-w-7xl mx-auto p-4">
        <div className="grid md:grid-cols-3 gap-4">
          {/* Sessions List */}
          <div className="bg-white rounded-lg shadow p-4">
            <h2 className="font-semibold mb-4">Your Sessions</h2>
            
            {/* ✅ NEW: Search Input */}
            <div className="mb-4 relative">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by session ID or name..."
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600"
                  title="Clear search"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Sessions list with search results info */}
            {searchQuery && (
              <p className="text-xs text-gray-600 mb-2">
                Found {filteredSessions.length} session{filteredSessions.length !== 1 ? 's' : ''}
              </p>
            )}
            
            <div className="space-y-2 max-h-[calc(100vh-300px)] overflow-y-auto">
              {filteredSessions.length > 0 ? (
                filteredSessions.map((session) => (
                <div key={session.id} className="flex items-center gap-2">
                  <button
                    onClick={() => loadSessionData(session.id)}
                    className={`flex-1 text-left p-3 rounded border ${
                      selectedSession === session.id
                        ? 'border-blue-500 bg-blue-50'
                        : 'border-gray-200 hover:bg-gray-50'
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <FileText className="w-4 h-4" />
                      <span className="font-medium truncate">
                        {session.session_name || `Session ${String(session.id).slice(0, 8)}`}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 text-xs text-gray-500">
                      <Calendar className="w-3 h-3" />
                      {new Date(session.created_at).toLocaleString()}
                    </div>
                  </button>
                  
                  <button
                    onClick={() => handleDeleteSession(session.id)}
                    className="p-2 text-red-600 hover:bg-red-100 rounded transition"
                    title="Delete session"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
              ) : (
                <div className="text-center py-8 text-gray-500">
                  <Search className="w-12 h-12 mx-auto mb-2 text-gray-400" />
                  <p className="text-sm">
                    {searchQuery 
                      ? 'No sessions match your search' 
                      : 'No sessions found'}
                  </p>
                  {searchQuery && (
                    <button
                      onClick={() => setSearchQuery('')}
                      className="mt-2 text-sm text-blue-600 hover:text-blue-700"
                    >
                      Clear search
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Submissions Display */}
          <div className="md:col-span-2 bg-white rounded-lg shadow p-4">
            {selectedSession && submissionGroups.length > 0 ? (
              <div className="space-y-6">
                <h2 className="text-xl font-bold">
                  Review History ({submissionGroups.length} submission{submissionGroups.length !== 1 ? 's' : ''})
                </h2>
                
                {submissionGroups.map((group, index) => {
                  const isExpanded = expandedSubmissions.has(group.submission_id);
                  
                  const allSuggestions = group.filesWithSuggestions.flatMap(fws => fws.suggestions);
                  const pendingCount = allSuggestions.filter(s => s.state === 'pending').length;
                  const acceptedCount = allSuggestions.filter(s => s.state === 'accepted').length;
                  const rejectedCount = allSuggestions.filter(s => s.state === 'rejected').length;
                  
                  return (
                    <div key={group.submission_id} className="border-2 border-gray-200 rounded-xl overflow-hidden">
                      {/* Submission Header */}
                      <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border-b border-gray-200 px-6 py-4">
                        <div className="flex items-center justify-between">
                          <div>
                            <h3 className="text-lg font-semibold text-gray-900">
                              Submission #{submissionGroups.length - index} 
                              <span className="text-sm text-gray-600 ml-2">
                                ({group.type} • {group.filesWithSuggestions.length} file{group.filesWithSuggestions.length !== 1 ? 's' : ''})
                              </span>
                            </h3>
                            <p className="text-xs text-gray-500 mt-1">
                              {new Date(group.timestamp).toLocaleString()} • {group.totalSuggestions} suggestions
                            </p>
                          </div>
                          
                          <div className="flex gap-2">
                            {pendingCount > 0 && (
                              <span className="px-3 py-1 bg-yellow-100 text-yellow-800 rounded-full text-xs font-medium">
                                {pendingCount} Pending
                              </span>
                            )}
                            {acceptedCount > 0 && (
                              <span className="px-3 py-1 bg-green-100 text-green-800 rounded-full text-xs font-medium">
                                {acceptedCount} Accepted
                              </span>
                            )}
                            {rejectedCount > 0 && (
                              <span className="px-3 py-1 bg-red-100 text-red-800 rounded-full text-xs font-medium">
                                {rejectedCount} Rejected
                              </span>
                            )}
                          </div>
                        </div>
                        
                        <button
                          onClick={() => toggleSubmission(group.submission_id)}
                          className="mt-3 flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 rounded hover:bg-gray-50 transition text-sm font-medium"
                        >
                          {isExpanded ? (
                            <>
                              <EyeOff className="w-4 h-4" />
                              Hide Details
                            </>
                          ) : (
                            <>
                              <Eye className="w-4 h-4" />
                              View Code & Suggestions
                            </>
                          )}
                        </button>
                      </div>
                      
                      {/* Each File with Its Suggestions */}
                      {isExpanded && (
                        <div className="p-6 space-y-6 bg-white">
                          {group.filesWithSuggestions.length > 0 ? (
                            group.filesWithSuggestions.map((fws, fileIndex) => (
                              <div key={fws.file.id} className="border-2 border-gray-300 rounded-lg overflow-hidden">
                                {/* File Header */}
                                <div className="bg-gray-100 px-4 py-3 border-b border-gray-300">
                                  <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2">
                                      <Code className="w-4 h-4 text-gray-600" />
                                      <h4 className="font-semibold text-gray-900">
                                        File {fileIndex + 1}: {fws.file.path}
                                      </h4>
                                      <span className="text-xs px-2 py-1 bg-blue-100 text-blue-800 rounded">
                                        {fws.file.language}
                                      </span>
                                      {fws.suggestions.length > 0 && (
                                        <span className="text-xs px-2 py-1 bg-purple-100 text-purple-800 rounded">
                                          {fws.suggestions.length} suggestion{fws.suggestions.length !== 1 ? 's' : ''}
                                        </span>
                                      )}
                                    </div>
                                    
                                    {/* ✅ NEW: Load Modified Code Button */}
                                    {fws.suggestions.length > 0 && selectedSession && (
                                      <button
                                        onClick={() => loadModifiedCode(selectedSession, fws.file.id, fws.suggestions)}
                                        disabled={loadingModifiedCode.has(fws.file.id) || !!fws.modifiedCode}
                                        className="flex items-center gap-2 px-3 py-1.5 text-xs bg-green-600 text-white rounded hover:bg-green-700 disabled:bg-gray-400 transition"
                                      >
                                        {loadingModifiedCode.has(fws.file.id) ? (
                                          <>
                                            <Clock className="w-3 h-3 animate-spin" />
                                            Loading...
                                          </>
                                        ) : fws.modifiedCode ? (
                                          <>
                                            <Check className="w-3 h-3" />
                                            Loaded
                                          </>
                                        ) : (
                                          <>
                                            <Download className="w-3 h-3" />
                                            Load Modified Code
                                          </>
                                        )}
                                      </button>
                                    )}
                                  </div>
                                </div>
                                
                                {/* Original Code */}
                                <div className="p-4 bg-white">
                                  <h5 className="text-sm font-semibold mb-2 text-gray-700">Original Code:</h5>
                                  <pre className="bg-gray-900 text-green-400 p-4 rounded overflow-x-auto text-sm">
                                    <code>{fws.file.content}</code>
                                  </pre>
                                </div>
                                
                                {/* ✅ NEW: Modified Code Section */}
                                {fws.modifiedCode && (
                                  <div className="p-4 bg-green-50 border-t-2 border-green-200">
                                    <h5 className="text-sm font-semibold mb-2 text-green-800 flex items-center gap-2">
                                      <Check className="w-4 h-4" />
                                      Modified Code (with accepted suggestions applied):
                                    </h5>
                                    <pre className="bg-gray-900 text-green-300 p-4 rounded overflow-x-auto text-sm border-2 border-green-500">
                                      <code>{fws.modifiedCode}</code>
                                    </pre>
                                  </div>
                                )}
                                
                                {/* Suggestions for This File */}
                                {/* Suggestions for This File */}
{fws.suggestions.length > 0 && (
  <div className="p-4 bg-gray-50 border-t border-gray-300">
    <h5 className="font-semibold mb-3 text-gray-900">
      Suggestions for this file ({fws.suggestions.length})
    </h5>
    <div className="space-y-3">
      {fws.suggestions.map((sug) => (
        <div
          key={sug.id}
          className="border-l-4 border-blue-500 bg-white p-4 rounded shadow-sm"
        >
          <div className="flex items-center gap-2 mb-2 flex-wrap">
            {sug.line_number && (
              <span className="text-sm font-medium">Line {sug.line_number}</span>
            )}
            
            <span className={`text-xs px-2 py-1 rounded font-mono ${
              sug.severity === 'error' ? 'bg-red-200 text-red-800' :
              sug.severity === 'warning' ? 'bg-yellow-200 text-yellow-800' :
              'bg-blue-200 text-blue-800'
            }`}>
              {sug.severity === 'error' && sug.error_code
                ? sug.error_code
                : sug.severity?.toUpperCase() || 'INFO'
              }
            </span>
            
            <span className={`text-xs px-2 py-1 rounded ${
              sug.state === 'accepted'
                ? 'bg-green-200 text-green-800'
                : sug.state === 'rejected'
                ? 'bg-red-200 text-red-800'
                : 'bg-gray-200 text-gray-800'
            }`}>
              {sug.state}
            </span>
            
            {sug.reviewed_by && (
              <div className="ml-2 flex items-center gap-1 px-2 py-1 bg-purple-100 text-purple-800 rounded text-xs">
                <span>👤</span>
                <span>{sug.reviewed_by.username}</span>
              </div>
            )}
          </div>
          
          <p className="text-sm font-medium mb-2">{sug.message}</p>
          {sug.state === "rejected" && (sug.rejection_reason || sug.rejection_comment) && (
      <div className="mt-2 p-3 bg-red-50 border-l-4 border-red-300 rounded text-xs text-red-800 font-semibold">
        {sug.rejection_reason && <div>Rejection Reason: {sug.rejection_reason.replace(/_/g, " ")}</div>}
        {sug.rejection_comment && <div>Comment: {sug.rejection_comment}</div>}
      </div>
    )}

          {sug.reviewed_at && (
            <p className="text-xs text-gray-500 mb-2">
              Reviewed by {sug.reviewed_by?.username} on {new Date(sug.reviewed_at).toLocaleDateString()} at {new Date(sug.reviewed_at).toLocaleTimeString()}
            </p>
          )}
          
          {sug.original_code && (
            <div className="mt-2">
              <p className="text-xs font-semibold text-gray-700 mb-1">Original code:</p>
              <pre className="bg-gray-100 p-2 rounded text-xs overflow-x-auto">
                <code>{sug.original_code}</code>
              </pre>
            </div>
          )}
          
          {sug.suggested_code && (
            <div className="mt-2">
              <p className="text-xs font-semibold text-gray-700 mb-1">Suggested code:</p>
              <pre className="bg-green-50 p-2 rounded text-xs overflow-x-auto">
                <code>{sug.suggested_code}</code>
              </pre>
            </div>
          )}
          
          {sug.explanation && (
            <div className="prose prose-sm max-w-none bg-blue-50 p-3 rounded border border-blue-200 mt-2">
              <div 
                className="text-gray-700 text-sm whitespace-pre-line"
                dangerouslySetInnerHTML={{ 
                  __html: sug.explanation
                    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
                    .replace(/\n/g, '<br/>')
                }}
              />
            </div>
          )}
          
          {/* ✅ Accept/Reject Buttons for Pending Suggestions */}
          {sug.state === 'pending' && (
  <div className="flex flex-col gap-2 pt-3 mt-3 border-t border-gray-200">
    {rejectingId !== sug.id ? (
      <div className="flex gap-2">
        <button
          onClick={() => handleAcceptSuggestion(sug.id)}
          className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-green-600 text-white rounded hover:bg-green-700 transition text-sm font-medium"
        >
          <Check className="w-4 h-4" />
          Accept
        </button>
        <button
          onClick={() => setRejectingId(sug.id)}
          className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-red-600 text-white rounded hover:bg-red-700 transition text-sm font-medium"
        >
          <X className="w-4 h-4" />
          Reject
        </button>
      </div>
    ) : (
      <>
        <select
          value={rejectionReason}
          onChange={(e) => setRejectionReason(e.target.value)}
          className="w-full px-3 py-2 border border-gray-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="">Select reason for rejection</option>
          {REJECTION_REASONS.map((reason) => (
            <option key={reason.value} value={reason.value}>
              {reason.label}
            </option>
          ))}
        </select>
        
        {/* ✅ NEW: Optional comment textarea */}
        <textarea
          value={rejectionComment}
          onChange={(e) => setRejectionComment(e.target.value)}
          placeholder="Optional: Add specific details about why you're rejecting this (helps improve AI learning)..."
          rows={3}
          className="w-full px-3 py-2 border border-gray-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
        />
        
        <div className="flex gap-2">
          <button
            onClick={() => {
              if (rejectionReason) {
                handleRejectSuggestion(sug.id, rejectionReason, rejectionComment);  // ✅ Pass comment
                setRejectingId(null);
                setRejectionReason('');
                setRejectionComment('');  // ✅ Clear comment
              }
            }}
            disabled={!rejectionReason}
            className="flex-1 px-4 py-2 bg-red-600 text-white rounded hover:bg-red-700 disabled:bg-gray-400 transition text-sm font-medium"
          >
            Confirm Rejection
          </button>
          <button
            onClick={() => {
              setRejectingId(null);
              setRejectionReason('');
              setRejectionComment('');  // ✅ Clear comment
            }}
            className="px-4 py-2 bg-gray-300 text-gray-700 rounded hover:bg-gray-400 transition text-sm font-medium"
          >
            Cancel
          </button>
        </div>
      </>
    )}
  </div>
)}

        </div>
      ))}
    </div>
  </div>
)}

{/* No Suggestions */}
{fws.suggestions.length === 0 && (
  <div className="p-4 bg-green-50 border-t border-gray-300 text-center">
    <Check className="w-6 h-6 mx-auto text-green-600 mb-2" />
    <p className="text-sm text-green-800 font-medium">No issues found in this file</p>
  </div>
)}

                              </div>
                            ))
                          ) : (
                            <div className="text-center py-8 text-gray-500">
                              No files found in this submission
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : selectedSession ? (
              <div className="text-center py-12 text-gray-500">
                No submissions found for this session
              </div>
            ) : (
              <div className="text-center py-12 text-gray-500">
                Select a session to view its review history
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}