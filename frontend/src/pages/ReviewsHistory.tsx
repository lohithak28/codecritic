import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { sessionAPI, APIError } from '../services/api';
import { ArrowLeft, Calendar, FileText, Eye, EyeOff, Trash2 } from 'lucide-react';

export default function ReviewsHistory() {
  const [sessionCode, setSessionCode] = useState([]);
  const [showCode, setShowCode] = useState(false);
  const navigate = useNavigate();
  const [sessions, setSessions] = useState([]);
  const [selectedSession, setSelectedSession] = useState(null);
  const [suggestions, setSuggestions] = useState([]);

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

  const loadSessionSuggestions = async (sessionId) => {
    try {
      const sugResponse = await sessionAPI.getSuggestions(sessionId);
      const codeResponse = await sessionAPI.getSessionCode(sessionId);
      
      setSuggestions(sugResponse);
      setSessionCode(codeResponse.files || []);
      setSelectedSession(sessionId);
      setShowCode(false);
    } catch (error) {
      console.error('Failed to load session:', error);
    }
  };

  const handleDeleteSession = async (sessionId) => {
    if (!window.confirm('Are you sure you want to delete this session? This cannot be undone.')) {
      return;
    }
    
    try {
      await sessionAPI.deleteSession(sessionId);
      
      if (selectedSession === sessionId) {
        setSelectedSession(null);
        setSuggestions([]);
        setSessionCode([]);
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
                    onClick={() => loadSessionSuggestions(session.id)}
                    className={`flex-1 text-left p-3 rounded border ${
                      selectedSession === session.id
                        ? 'border-blue-500 bg-blue-50'
                        : 'border-gray-200 hover:bg-gray-50'
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <FileText className="w-4 h-4" />
                      {/* ✅ Show session_name if available, fallback to ID */}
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

          {/* Suggestions and Code Display */}
          <div className="md:col-span-2 bg-white rounded-lg shadow p-4">
            {selectedSession ? (
              <>
                {/* Code Toggle Button */}
                {sessionCode.length > 0 && (
                  <div className="mb-4">
                    <button
                      onClick={() => setShowCode(!showCode)}
                      className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 transition"
                    >
                      {showCode ? (
                        <>
                          <EyeOff className="w-4 h-4" />
                          Hide Code
                        </>
                      ) : (
                        <>
                          <Eye className="w-4 h-4" />
                          View Code
                        </>
                      )}
                    </button>
                    
                    {/* Code Display */}
                    {showCode && (
                      <div className="mt-3">
                        <h3 className="font-semibold mb-2">Original Code</h3>
                        {sessionCode.map((file) => (
                          <div key={file.id} className="mb-3">
                            <div className="text-sm text-gray-600 mb-1">{file.path}</div>
                            <pre className="bg-gray-900 text-green-400 p-4 rounded overflow-x-auto text-sm">
                              <code>{file.content}</code>
                            </pre>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Suggestions */}
                <h2 className="font-semibold mb-4">
                  {/* ✅ Show session name in header */}
                  Suggestions for {sessions.find(s => s.id === selectedSession)?.session_name || `Session ${selectedSession}`} ({suggestions.length})
                </h2>
                <div className="space-y-3">
                  {suggestions.map((sug) => (
                    <div
                      key={sug.id}
                      className="border-l-4 border-blue-500 bg-blue-50 p-4 rounded"
                    >
                      <div className="flex items-center gap-2 mb-2 flex-wrap">
                        <span className="text-sm font-medium">Line {sug.line_number}</span>
                        
                        {/* ✅ Show error_code for errors, severity for others */}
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
                        
                        {/* State badge */}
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
              </>
            ) : (
              <div className="text-center py-12 text-gray-500">
                Select a session to view its reviews
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
