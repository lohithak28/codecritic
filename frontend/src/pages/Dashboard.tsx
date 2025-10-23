import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { LogOut, Plus, Clock, Check, X, Code, AlertCircle, Users, Edit2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { PeerInviteDialog } from './Invitations';
import { invitationAPI } from '../services/api';
import GlobalMetrics from '../components/GlobalMetrics';


const API_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";
const API_BASE_URL = `${API_URL}/api`;


const getAuthToken = (): string | null => localStorage.getItem('token');


const authFetch = async (url: string, options: RequestInit = {}) => {
  const token = getAuthToken();
  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    ...(token && { Authorization: `Bearer ${token}` }),
    ...(options.headers || {})
  };
  
  const response = await fetch(url, {
    ...options,
    headers
  });
  
  if (response.status === 401) {
    localStorage.removeItem('token');
    window.location.href = '/login';
    throw new Error('Unauthorized');
  }


  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: 'Unknown error' }));
    throw new Error(error.detail || 'Request failed');
  }


  return response.json();
};


type ToastType = 'info' | 'success' | 'error';


interface ToastProps {
  message: string;
  type?: ToastType;
  onClose: () => void;
}


interface Session {
  id: number;
  session_name?: string | null;
  created_at: string;
  is_active?: boolean;
  status?: string;
}


// ✅ FIXED: Added submission_id and created_at
interface Suggestion {
  id: number;
  line_number?: number;
  state: string;
  message: string;
  severity?: string;
  error_code?: string;
  original_code?: string;
  suggested_code?: string;
  explanation?: string;
  rejection_reason?: string;
  file_id?: number;
  submission_id?: number;  // ✅ ADDED
  created_at?: string;     // ✅ ADDED
  reviewed_by?: {
    id: number;
    username: string;
    email: string;
  };
  reviewed_at?: string;
}


interface CurrentUser {
  id: number;
  email?: string;
  username?: string;
  name?: string;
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


const Toast: React.FC<ToastProps> = ({ message, type = 'info', onClose }) => (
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


const SessionList: React.FC<{
  sessions: Session[];
  activeSessionId: number | null;
  onSelectSession: (id: number) => void;
  onCreateSession: () => void;
  onRenameSession: (id: number, newName: string) => void;
}> = ({ sessions, activeSessionId, onSelectSession, onCreateSession, onRenameSession }) => {
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editName, setEditName] = useState("");


  const handleStartEdit = (session: Session, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingId(session.id);
    setEditName(session.session_name || `Session ${String(session.id).slice(0, 8)}`);
  };


  const handleSaveRename = async (sessionId: number, e: React.MouseEvent) => {
    e.stopPropagation();
    
    const trimmedName = editName.trim();
    if (trimmedName) {
      await onRenameSession(sessionId, trimmedName);
    }
    
    setEditingId(null);
  };


  const handleCancelEdit = (e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingId(null);
    setEditName("");
  };


  const handleKeyDown = (e: React.KeyboardEvent, sessionId: number) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const trimmedName = editName.trim();
      if (trimmedName) {
        onRenameSession(sessionId, trimmedName);
      }
      setEditingId(null);
    } else if (e.key === 'Escape') {
      setEditingId(null);
      setEditName("");
    }
  };


  return (
    <div className="w-64 border-r border-gray-200 bg-white p-4 flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Sessions</h2>
        <Button size="sm" onClick={onCreateSession}>
          <Plus className="w-4 h-4 mr-1" />
          New
        </Button>
      </div>


      <div className="flex-1 overflow-y-auto space-y-2">
        {sessions.length === 0 ? (
          <p className="text-sm text-gray-500 text-center py-8">
            No sessions yet. Create one to start reviewing code.
          </p>
        ) : (
          sessions.map((session) => (
            <Card
              key={session.id}
              className={`p-3 cursor-pointer transition-colors hover:bg-gray-50 group ${
                session.id === activeSessionId ? 'bg-blue-50 border-blue-500' : ''
              }`}
              onClick={() => editingId !== session.id && onSelectSession(session.id)}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex-1 min-w-0">
                  {editingId === session.id ? (
                    <div className="flex items-center gap-1 mb-2" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        onKeyDown={(e) => handleKeyDown(e, session.id)}
                        className="flex-1 px-2 py-1 text-sm border border-blue-400 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
                        maxLength={100}
                        autoFocus
                      />
                      <button
                        onClick={(e) => handleSaveRename(session.id, e)}
                        className="p-1 text-green-600 hover:bg-green-50 rounded"
                        title="Save"
                      >
                        <Check className="w-4 h-4" />
                      </button>
                      <button
                        onClick={handleCancelEdit}
                        className="p-1 text-red-600 hover:bg-red-50 rounded"
                        title="Cancel"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 mb-1">
                      <p className="text-sm font-medium truncate flex-1">
                        {session.session_name || `Session ${String(session.id).slice(0, 8)}`}
                      </p>
                      <button
                        onClick={(e) => handleStartEdit(session, e)}
                        className="p-1 opacity-0 group-hover:opacity-100 hover:bg-gray-200 rounded transition-opacity"
                        title="Rename session"
                      >
                        <Edit2 className="w-3 h-3 text-gray-600" />
                      </button>
                    </div>
                  )}
                  
                  <div className="flex items-center gap-1">
                    <Clock className="w-3 h-3 text-gray-400" />
                    <p className="text-xs text-gray-500">
                      {new Date(session.created_at).toLocaleDateString()}
                    </p>
                  </div>
                </div>
                {(session.is_active || session.status === 'active') && (
                  <div className="w-2 h-2 bg-green-500 rounded-full mt-1" />
                )}
              </div>
            </Card>
          ))
        )}
      </div>
    </div>
  );
};


const ReviewSubmission: React.FC<{ sessionId: number | null }> = ({ sessionId }) => {
  const navigate = useNavigate();
  
  return (
    <Card>
      <CardHeader>
        <CardTitle>Code Review</CardTitle>
      </CardHeader>
      <CardContent className="text-center py-8">
        <div className="space-y-4">
          <Code className="w-16 h-16 mx-auto text-blue-600" />
          <p className="text-gray-600">Ready to submit your code for AI-powered review?</p>
          <Button 
            size="lg"
            onClick={() => navigate(`/submit?session=${sessionId}`)}
            className="bg-blue-600 hover:bg-blue-700"
          >
            <Code className="w-5 h-5 mr-2" />
            Start Reviewing Code
          </Button>
        </div>
      </CardContent>
    </Card>
  );
};


const SuggestionCard: React.FC<{
  suggestion: Suggestion;
  onAccept: (id: number) => void;
  onReject: (id: number, reason: string) => void;
}> = ({ suggestion, onAccept, onReject }) => {
  const [showRejectDropdown, setShowRejectDropdown] = useState(false);
  const [selectedReason, setSelectedReason] = useState('');


  const handleReject = () => {
    if (selectedReason) {
      onReject(suggestion.id, selectedReason);
      setShowRejectDropdown(false);
      setSelectedReason('');
    }
  };


  return (
    <Card>
      <CardContent className="pt-6 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1 space-y-3">
            <div className="flex items-center gap-2 flex-wrap">
              <Code className="w-4 h-4 text-gray-400" />
              <span className="text-xs text-gray-500">
                ID: {String(suggestion.id).slice(0, 8)}
              </span>
              {suggestion.line_number && (
                <Badge variant="outline" className="text-xs">
                  Line {suggestion.line_number}
                </Badge>
              )}

              {suggestion.severity && (
                <Badge
                  variant={
                    suggestion.severity === 'error' ? 'destructive' :
                    suggestion.severity === 'warning' ? 'default' : 'secondary'
                  }
                  className="text-xs font-mono"
                >
                  {suggestion.severity === 'error' && suggestion.error_code
                    ? suggestion.error_code
                    : suggestion.severity.toUpperCase()
                  }
                </Badge>
              )}

              <Badge
                variant={
                  suggestion.state === 'accepted' ? 'default' :
                  suggestion.state === 'rejected' ? 'destructive' : 'secondary'
                }
              >
                {suggestion.state}
              </Badge>
              
              {suggestion.reviewed_by && (
                <div className="flex items-center gap-2 p-2 bg-green-50 border border-green-200 rounded-md">
                  <Users className="w-4 h-4 text-green-600" />
                  <div className="flex-1">
                    <p className="text-sm font-medium text-green-900">
                      Reviewed by: {suggestion.reviewed_by.username}
                    </p>
                    {suggestion.reviewed_at && (
                      <p className="text-xs text-green-600">
                        {new Date(suggestion.reviewed_at).toLocaleDateString()} at{' '}
                        {new Date(suggestion.reviewed_at).toLocaleTimeString()}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <p className="text-sm font-medium">Suggestion:</p>
              <p className="text-sm text-gray-600">{suggestion.message}</p>
            </div>

            {suggestion.original_code && (
              <div className="space-y-2">
                <p className="text-sm font-medium">Original code:</p>
                <pre className="p-3 bg-gray-100 rounded-md text-xs overflow-x-auto">
                  <code>{suggestion.original_code}</code>
                </pre>
              </div>
            )}

            {suggestion.suggested_code && (
              <div className="space-y-2">
                <p className="text-sm font-medium">Suggested code:</p>
                <pre className="p-3 bg-green-50 rounded-md text-xs overflow-x-auto">
                  <code>{suggestion.suggested_code}</code>
                </pre>
              </div>
            )}

            {suggestion.explanation && (
              <div className="space-y-1">
                <p className="text-sm font-medium">Explanation:</p>
                <p className="text-sm text-gray-600">{suggestion.explanation}</p>
              </div>
            )}

            {suggestion.state === 'rejected' && suggestion.rejection_reason && (
              <div className="space-y-1">
                <p className="text-sm font-medium text-red-600">Rejection Reason:</p>
                <p className="text-sm text-gray-600">
                  {REJECTION_REASONS.find(r => r.value === suggestion.rejection_reason)?.label}
                </p>
              </div>
            )}
          </div>
        </div>

        {suggestion.state === 'pending' && (
          <div className="flex gap-2 pt-2">
            {!showRejectDropdown ? (
              <>
                <Button size="sm" onClick={() => onAccept(suggestion.id)} className="flex-1">
                  <Check className="w-4 h-4 mr-1" />
                  Accept
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() => setShowRejectDropdown(true)}
                  className="flex-1"
                >
                  <X className="w-4 h-4 mr-1" />
                  Reject
                </Button>
              </>
            ) : (
              <div className="flex gap-2 w-full">
                <Select value={selectedReason} onValueChange={setSelectedReason}>
                  <SelectTrigger className="flex-1">
                    <SelectValue placeholder="Select reason for rejection" />
                  </SelectTrigger>
                  <SelectContent>
                    {REJECTION_REASONS.map((reason) => (
                      <SelectItem key={reason.value} value={reason.value}>
                        {reason.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button size="sm" onClick={handleReject} disabled={!selectedReason}>
                  Confirm
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setShowRejectDropdown(false);
                    setSelectedReason('');
                  }}
                >
                  Cancel
                </Button>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
};


const Dashboard: React.FC = () => {
  const groupSuggestionsBySubmission = (suggestions: Suggestion[]) => {
  const grouped = new Map<number, { 
    submissionId: number; 
    fileId: number;
    suggestions: Suggestion[];
    timestamp: string;
  }>();
  
  suggestions.forEach(sug => {
    // ✅ STRICT: Only use submission_id, skip if missing
    const submissionId = sug.submission_id;
    
    // Skip suggestions without a valid submission_id
    if (!submissionId || submissionId === 0) {
      console.warn(`⚠️ Skipping suggestion ${sug.id} - no submission_id`);
      return;
    }
    
    if (!grouped.has(submissionId)) {
      grouped.set(submissionId, { 
        submissionId,
        fileId: sug.file_id || 0,
        suggestions: [],
        timestamp: sug.created_at || new Date().toISOString()
      });
    }
    
    grouped.get(submissionId)!.suggestions.push(sug);
  });
  
  // Sort by submission_id descending (newest first)
  const sorted = Array.from(grouped.values()).sort((a, b) => b.submissionId - a.submissionId);
  
  console.log(`📊 Dashboard grouped ${suggestions.length} suggestions into ${sorted.length} submissions`);
  if (sorted.length > 0) {
    console.log(`📊 Submissions found:`, sorted.map(s => ({
      id: s.submissionId,
      count: s.suggestions.length
    })));
  }
  
  return sorted;
};


  const navigate = useNavigate();
  const [sessions, setSessions] = useState<Session[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<number | null>(null);
  const [submissionGroups, setSubmissionGroups] = useState<Array<{
    submissionId: number;
    fileId: number;
    suggestions: Suggestion[];
    timestamp: string;
  }>>([]);
  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);
  const [toast, setToast] = useState<{ message: string; type: ToastType } | null>(null);
  const [activeTab, setActiveTab] = useState<'sessions' | 'metrics'>('sessions');
  const [invitationCount, setInvitationCount] = useState(0);
  
  const showToast = (message: string, type: ToastType = 'info') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  useEffect(() => {
    loadCurrentUser();
    loadSessions();
    loadInvitationCount();
  }, []);

  useEffect(() => {
    if (activeSessionId) {
      loadSuggestions(activeSessionId);
    }
  }, [activeSessionId]);

  const loadCurrentUser = async () => {
    try {
      const data = await authFetch(`${API_BASE_URL}/users/me`);
      setCurrentUser(data.user);
    } catch (error) {
      console.error('Failed to load user:', error);
    }
  };

  const loadSessions = async () => {
    try {
      const data = await authFetch(`${API_BASE_URL}/sessions`);
      setSessions(data.sessions || []);
      if (data.sessions?.length > 0 && !activeSessionId) {
        setActiveSessionId(data.sessions[0].id);
      }
    } catch (error) {
      console.error('Failed to load sessions:', error);
      showToast('Failed to load sessions', 'error');
    }
  };

  const loadInvitationCount = async () => {
    try {
      const data = await invitationAPI.getUserInvitations();
      setInvitationCount(data.count || 0);
    } catch (error) {
      console.error('Failed to load invitation count:', error);
    }
  };

  // ✅ NEW: Show ALL submissions grouped separately
  // ✅ FIXED: Show ONLY the latest submission
const loadSuggestions = async (sessionId: number) => {
  try {
    const data = await authFetch(`${API_BASE_URL}/sessions/${sessionId}/suggestions-with-reviewers`);
    console.log("📦 Loaded suggestions:", data.suggestions);
    
    if (data.suggestions && data.suggestions.length > 0) {
      const grouped = groupSuggestionsBySubmission(data.suggestions);
      
      // ✅ SHOW ONLY THE LATEST SUBMISSION (first one after sorting)
      if (grouped.length > 0) {
        const latestSubmission = grouped[0]; // Already sorted by newest first
        setSubmissionGroups([latestSubmission]); // Only show this one
        console.log(`✅ Dashboard showing latest submission #${latestSubmission.submissionId} (${latestSubmission.suggestions.length} suggestions)`);
      } else {
        setSubmissionGroups([]);
      }
    } else {
      setSubmissionGroups([]);
    }
  } catch (error) {
    console.error('Failed to load suggestions:', error);
    setSubmissionGroups([]);
  }
};


  const handleCreateSession = async () => {
    try {
      const data = await authFetch(`${API_BASE_URL}/sessions/create`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      
      await loadSessions();
      setActiveSessionId(data.id);
      showToast('New session created', 'success');
    } catch (error) {
      console.error('Failed to create session:', error);
      showToast('Failed to create session', 'error');
    }
  };

  const handleSelectSession = (sessionId: number) => {
    setActiveSessionId(sessionId);
  };

  const handleRenameSession = async (sessionId: number, newName: string) => {
    try {
      await authFetch(`${API_BASE_URL}/sessions/${sessionId}/rename`, {
        method: 'PATCH',
        body: JSON.stringify({ name: newName }),
      });
      
      setSessions(prev =>
        prev.map(s => s.id === sessionId ? { ...s, session_name: newName } : s)
      );
      
      showToast('Session renamed successfully', 'success');
    } catch (error) {
      console.error('Failed to rename session:', error);
      showToast('Failed to rename session', 'error');
    }
  };

  const handleAcceptSuggestion = async (suggestionId: number) => {
    try {
      await authFetch(`${API_BASE_URL}/suggestions/${suggestionId}/accept`, {
        method: 'POST',
      });
      
      setSubmissionGroups(prev =>
        prev.map(group => ({
          ...group,
          suggestions: group.suggestions.map(s =>
            s.id === suggestionId ? { ...s, state: 'accepted' } : s
          )
        }))
      );
      
      showToast('Suggestion accepted', 'success');
    } catch (error) {
      console.error('Failed to accept suggestion:', error);
      showToast('Failed to accept suggestion', 'error');
    }
  };

  const handleRejectSuggestion = async (suggestionId: number, reason: string) => {
    try {
      await authFetch(`${API_BASE_URL}/suggestions/${suggestionId}/reject`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      });
      
      setSubmissionGroups(prev =>
        prev.map(group => ({
          ...group,
          suggestions: group.suggestions.map(s =>
            s.id === suggestionId ? { ...s, state: 'rejected', rejection_reason: reason } : s
          )
        }))
      );
      
      showToast('Suggestion rejected', 'success');
    } catch (error) {
      console.error('Failed to reject suggestion:', error);
      showToast('Failed to reject suggestion', 'error');
    }
  };

  const handleInvitePeer = async (email: string, continueToNext: boolean) => {
    if (!activeSessionId) {
      throw new Error('No active session');
    }
    
    try {
      const response = await invitationAPI.invitePeerReviewer(
        activeSessionId,
        email,
        continueToNext
      );
      
      showToast(
        `Invitation sent to ${email}. ${response.email_sent ? 'Email delivered successfully.' : 'Check email configuration.'}`,
        'success'
      );
      
      await loadInvitationCount();
    } catch (error: any) {
      console.error('Failed to invite peer:', error);
      throw error;
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    window.location.href = '/login';
  };

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

      {/* ✅ FULL HEADER WITH ALL NAVIGATION */}
      <header className="border-b border-gray-200 bg-white">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center">
              <span className="text-white font-bold text-sm">CC</span>
            </div>
            <h1 className="text-xl font-semibold">CodeCritic</h1>
          </div>

          <div className="flex items-center gap-2">
            {currentUser && (
              <div className="flex items-center gap-2 px-3 py-2 text-sm text-gray-700">
                <svg className="w-4 h-4 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                </svg>
                <span className="font-medium text-gray-900">
                  {currentUser.email || currentUser.username || currentUser.name || 'User'}
                </span>
              </div>
            )}

            <button 
              className="flex items-center gap-2 px-3 py-1.5 text-sm text-gray-700 border border-gray-300 rounded-md hover:bg-gray-50 transition font-medium"
              onClick={() => navigate('/reviews-history')}
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              View All Reviews
            </button>

            <button 
              className="relative flex items-center gap-2 px-3 py-1.5 text-sm text-gray-700 border border-gray-300 rounded-md hover:bg-gray-50 transition font-medium"
              onClick={() => navigate('/invitations')}
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
              </svg>
              Invitations
              {invitationCount > 0 && (
                <span className="absolute -top-1 -right-1 flex items-center justify-center w-5 h-5 text-xs font-bold text-white bg-red-500 rounded-full">
                  {invitationCount}
                </span>
              )}
            </button>

            <button 
              className="flex items-center gap-2 px-3 py-1.5 text-sm text-gray-700 border border-gray-300 rounded-md hover:bg-gray-50 transition font-medium"
              onClick={() => navigate('/peer-reviews')}
            >
              <Users className="w-4 h-4" />
              My Peer Reviews
            </button>

            <PeerInviteDialog
              sessionId={activeSessionId}
              onInvite={handleInvitePeer}
            />

            <button 
              className="flex items-center gap-2 px-3 py-1.5 text-sm text-gray-700 border border-gray-300 rounded-md hover:bg-gray-50 transition font-medium"
              onClick={() => navigate('/teams')}
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
              </svg>
              Team
            </button>

            <button 
              className="flex items-center gap-2 px-3 py-1.5 text-sm text-gray-700 border border-gray-300 rounded-md hover:bg-gray-50 transition font-medium"
              onClick={handleLogout}
            >
              <LogOut className="w-4 h-4" />
              Logout
            </button>
          </div>
        </div>
      </header>
    
      <div className="flex-1 flex">
        <SessionList
          sessions={sessions}
          activeSessionId={activeSessionId}
          onSelectSession={handleSelectSession}
          onCreateSession={handleCreateSession}
          onRenameSession={handleRenameSession}  
        />
      
        <main className="flex-1 overflow-y-auto">
          <div className="container mx-auto px-4 py-8 max-w-6xl">
            <div className="flex gap-4 mb-6 border-b">
              <button
                onClick={() => setActiveTab('sessions')}
                className={`pb-2 px-4 font-medium ${
                  activeTab === 'sessions' 
                    ? 'border-b-2 border-blue-600 text-blue-600' 
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                Sessions
              </button>
              <button
                onClick={() => setActiveTab('metrics')}
                className={`pb-2 px-4 font-medium ${
                  activeTab === 'metrics' 
                    ? 'border-b-2 border-blue-600 text-blue-600' 
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                Metrics
              </button>
            </div>

            {activeTab === 'sessions' && (
              <div className="max-w-4xl mx-auto">
                {activeSessionId ? (
                  <div className="space-y-6">
                    <ReviewSubmission sessionId={activeSessionId} />
                    
                    {/* ✅ Display ALL submissions grouped separately */}
                    {submissionGroups.length > 0 && (
                      <div className="space-y-8">
                        <h2 className="text-2xl font-bold text-gray-900">
  Latest Review
</h2>

                        
                        {submissionGroups.map((group, index) => (
                          <div key={group.submissionId} className="border-2 border-gray-200 rounded-xl overflow-hidden">
                            <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border-b border-gray-200 px-6 py-4">
                              <div className="flex items-center justify-between">
                                <div>
                                  <h3 className="text-xl font-semibold text-gray-900">
  Latest Submission
</h3>

                                  <p className="text-sm text-gray-600 mt-1">
                                    {group.suggestions.length} suggestion{group.suggestions.length !== 1 ? 's' : ''} • {new Date(group.timestamp).toLocaleString()}
                                  </p>
                                </div>
                                
                                <div className="flex gap-3">
                                  {group.suggestions.filter(s => s.state === 'pending').length > 0 && (
                                    <div className="flex items-center gap-1 px-3 py-1 bg-yellow-100 text-yellow-800 rounded-full text-sm font-medium">
                                      <Clock className="w-4 h-4" />
                                      {group.suggestions.filter(s => s.state === 'pending').length} Pending
                                    </div>
                                  )}
                                  {group.suggestions.filter(s => s.state === 'accepted').length > 0 && (
                                    <div className="flex items-center gap-1 px-3 py-1 bg-green-100 text-green-800 rounded-full text-sm font-medium">
                                      <Check className="w-4 h-4" />
                                      {group.suggestions.filter(s => s.state === 'accepted').length} Accepted
                                    </div>
                                  )}
                                  {group.suggestions.filter(s => s.state === 'rejected').length > 0 && (
                                    <div className="flex items-center gap-1 px-3 py-1 bg-red-100 text-red-800 rounded-full text-sm font-medium">
                                      <X className="w-4 h-4" />
                                      {group.suggestions.filter(s => s.state === 'rejected').length} Rejected
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                            
                            <div className="p-6 space-y-4 bg-white">
                              {group.suggestions.map((suggestion) => (
                                <SuggestionCard
                                  key={suggestion.id}
                                  suggestion={suggestion}
                                  onAccept={handleAcceptSuggestion}
                                  onReject={handleRejectSuggestion}
                                />
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="flex items-center justify-center h-full py-12">
                    <p className="text-gray-500">Create a session to start reviewing code</p>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'metrics' && <GlobalMetrics />}
          </div>
        </main>
      </div>
    </div>
  );
};

export default Dashboard;
