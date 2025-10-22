import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { sessionAPI, APIError } from '../services/api';
import { ArrowLeft, Calendar, FileText, Eye, EyeOff, Trash2, Code, Check, X, Clock } from 'lucide-react';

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
  reviewed_by?: {
    id: number;
    username: string;
    email: string;
  };
  reviewed_at?: string;
}

interface FileData {
  id: number;
  path: string;
  content: string;
  language: string;
  submission_id?: number;
  created_at?: string;
}

interface SubmissionGroup {
  submission_id: number;
  files: FileData[];
  suggestions: Suggestion[];
  timestamp: string;
  type: string;
}

interface Session {
  id: number;
  session_name?: string | null;
  created_at: string;
}

export default function ReviewsHistory() {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [selectedSession, setSelectedSession] = useState<number | null>(null);
  const [submissionGroups, setSubmissionGroups] = useState<SubmissionGroup[]>([]);
  const [expandedSubmissions, setExpandedSubmissions] = useState<Set<number>>(new Set());
  const navigate = useNavigate();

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
      // Load suggestions
      const sugResponse = await sessionAPI.getSuggestions(sessionId);
      const suggestions: Suggestion[] = sugResponse;
      
      // Load files
      const codeResponse = await sessionAPI.getSessionCode(sessionId);
      const files: FileData[] = codeResponse.files || [];
      
      console.log("📦 Files:", files);
      console.log("📦 Suggestions:", suggestions);
      
      // Group by submission_id
      const grouped = new Map<number, SubmissionGroup>();
      
      // First, add all files to their submissions
      files.forEach(file => {
        const submissionId = file.submission_id || 0;
        if (!grouped.has(submissionId)) {
          grouped.set(submissionId, {
            submission_id: submissionId,
            files: [],
            suggestions: [],
            timestamp: file.created_at || new Date().toISOString(),
            type: 'unknown'
          });
        }
        grouped.get(submissionId)!.files.push(file);
      });
      
      // Determine type based on file count
      grouped.forEach((group, submissionId) => {
        if (group.files.length === 1) {
          group.type = 'snippet';
        } else if (group.files.length > 1) {
          group.type = 'folder';
        }
      });
      
      // Then, add suggestions to their submissions
      suggestions.forEach(sug => {
        const submissionId = sug.submission_id || 0;
        
        if (!grouped.has(submissionId)) {
          // Create group for suggestions without files
          grouped.set(submissionId, {
            submission_id: submissionId,
            files: [],
            suggestions: [],
            timestamp: sug.created_at || new Date().toISOString(),
            type: 'snippet'
          });
        }
        
        grouped.get(submissionId)!.suggestions.push(sug);
      });
      
      // Convert to array and sort by submission_id (newest first)
      const sortedGroups = Array.from(grouped.values())
        .filter(group => group.submission_id > 0)  // Filter out invalid submissions
        .sort((a, b) => b.submission_id - a.submission_id);
      
      setSubmissionGroups(sortedGroups);
      setSelectedSession(sessionId);
      
      console.log(`✅ Loaded ${sortedGroups.length} submissions for session ${sessionId}`);
    } catch (error) {
      console.error('Failed to load session data:', error);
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
            <div className="space-y-2">
              {sessions.map((session) => (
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
              ))}
            </div>
          </div>

          {/* Submissions Display */}
          <div className="md:col-span-2 bg-white rounded-lg shadow p-4">
            {selectedSession && submissionGroups.length > 0 ? (
              <div className="space-y-6">
                <h2 className="text-xl font-bold">
                  Review History ({submissionGroups.length} submission{submissionGroups.length !== 1 ? 's' : ''})
                </h2>
                
                {/* ✅ EACH SUBMISSION IS A SEPARATE BOX */}
                {submissionGroups.map((group, index) => {
                  const isExpanded = expandedSubmissions.has(group.submission_id);
                  const pendingCount = group.suggestions.filter(s => s.state === 'pending').length;
                  const acceptedCount = group.suggestions.filter(s => s.state === 'accepted').length;
                  const rejectedCount = group.suggestions.filter(s => s.state === 'rejected').length;
                  
                  return (
                    <div key={group.submission_id} className="border-2 border-gray-200 rounded-xl overflow-hidden">
                      {/* Submission Header */}
                      <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border-b border-gray-200 px-6 py-4">
                        <div className="flex items-center justify-between">
                          <div>
                            <h3 className="text-lg font-semibold text-gray-900">
                              Submission #{submissionGroups.length - index} 
                              <span className="text-sm text-gray-600 ml-2">
                                ({group.type} • {group.files.length} file{group.files.length !== 1 ? 's' : ''})
                              </span>
                            </h3>
                            <p className="text-xs text-gray-500 mt-1">
                              {new Date(group.timestamp).toLocaleString()} • {group.suggestions.length} suggestions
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
                      
                      {/* Submission Content (Expandable) */}
                      {isExpanded && (
                        <div className="p-6 space-y-6 bg-white">
                          {/* Code Files */}
                          {group.files.length > 0 && (
                            <div>
                              <h4 className="font-semibold mb-3 flex items-center gap-2">
                                <Code className="w-4 h-4" />
                                Code Files ({group.files.length})
                              </h4>
                              {group.files.map((file) => (
                                <div key={file.id} className="mb-4">
                                  <div className="text-sm text-gray-600 mb-2 font-mono bg-gray-100 px-3 py-1 rounded">
                                    {file.path} ({file.language})
                                  </div>
                                  <pre className="bg-gray-900 text-green-400 p-4 rounded overflow-x-auto text-sm">
                                    <code>{file.content}</code>
                                  </pre>
                                </div>
                              ))}
                            </div>
                          )}
                          
                          {/* Suggestions */}
                          {group.suggestions.length > 0 && (
                            <div>
                              <h4 className="font-semibold mb-3">
                                Suggestions ({group.suggestions.length})
                              </h4>
                              <div className="space-y-3">
                                {group.suggestions.map((sug) => (
                                  <div
                                    key={sug.id}
                                    className="border-l-4 border-blue-500 bg-blue-50 p-4 rounded"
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
                                    </div>
                                    
                                    <p className="text-sm font-medium mb-2">{sug.message}</p>
                                    
                                    {sug.explanation && (
                                      <div className="prose prose-sm max-w-none bg-white p-3 rounded border border-gray-200 mt-2">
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
                                  </div>
                                ))}
                              </div>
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
