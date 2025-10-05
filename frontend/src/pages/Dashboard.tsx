import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { LogOut, Plus, Clock, Check, X, Code, UserPlus, AlertCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import ReviewMetrics from './ReviewMetrics';

// API Configuration
const API_BASE_URL = 'http://127.0.0.1:8000/api';

const getAuthToken = () => localStorage.getItem('token');

const authFetch = async (url, options = {}) => {
  const token = getAuthToken();
  const opts = { ...options };
  let mergedHeaders = {
    'Content-Type': 'application/json',
    ...(token && { Authorization: `Bearer ${token}` })
  };
  if (options && typeof options.headers === 'object' && !Array.isArray(options.headers)) {
    mergedHeaders = { ...mergedHeaders, ...options.headers };
  }
  opts.headers = mergedHeaders;
  const response = await fetch(url, opts);
  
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

// Rejection reasons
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

// Toast notification component
const Toast = ({ message, type = 'info', onClose }) => (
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

// SessionList Component
const SessionList = ({ sessions, activeSessionId, onSelectSession, onCreateSession }) => {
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
              className={`p-3 cursor-pointer transition-colors hover:bg-gray-50 ${
                session.id === activeSessionId ? 'bg-blue-50 border-blue-500' : ''
              }`}
              onClick={() => onSelectSession(session.id)}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">
                    Session {String(session.id).slice(0, 8)}
                  </p>
                  <div className="flex items-center gap-1 mt-1">
                    <Clock className="w-3 h-3 text-gray-400" />
                    <p className="text-xs text-gray-500">
                      {new Date(session.created_at).toLocaleDateString()}
                    </p>
                  </div>
                </div>
                {session.is_active && (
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

// ReviewSubmission Component with "Start Reviewing Code" button
const ReviewSubmission = ({ sessionId }) => {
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

// SuggestionCard Component
const SuggestionCard = ({ suggestion, onAccept, onReject }) => {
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
            <div className="flex items-center gap-2">
              <Code className="w-4 h-4 text-gray-400" />
              <span className="text-xs text-gray-500">
                ID: {String(suggestion.id).slice(0, 8)}
              </span>
              {suggestion.line_number && (
                <Badge variant="outline" className="text-xs">
                  Line {suggestion.line_number}
                </Badge>
              )}
              <Badge
                variant={
                  suggestion.state === 'accepted'
                    ? 'default'
                    : suggestion.state === 'rejected'
                    ? 'destructive'
                    : 'secondary'
                }
              >
                {suggestion.state}
              </Badge>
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
                <Button
                  size="sm"
                  onClick={() => onAccept(suggestion.id)}
                  className="flex-1"
                >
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
                <Button
                  size="sm"
                  onClick={handleReject}
                  disabled={!selectedReason}
                >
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

// PeerReviewerDialog Component
const PeerReviewerDialog = ({ sessionId, peerReviewers, onInvite, onRemove }) => {
  const [email, setEmail] = useState('');
  const [open, setOpen] = useState(false);

  const handleInvite = () => {
    if (!email.trim() || !email.includes('@')) {
      alert('Please enter a valid email');
      return;
    }
    onInvite(email);
    setEmail('');
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <UserPlus className="w-4 h-4 mr-2" />
          Peer Reviewer
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Manage Peer Reviewers</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="email">Invite by Email</Label>
            <div className="flex gap-2">
              <Input
                id="email"
                type="email"
                placeholder="colleague@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleInvite()}
              />
              <Button onClick={handleInvite}>Invite</Button>
            </div>
          </div>

          {peerReviewers.length > 0 && (
            <div className="space-y-2">
              <Label>Current Peer Reviewers</Label>
              <div className="space-y-2">
                {peerReviewers.map((reviewer) => (
                  <div
                    key={reviewer.id}
                    className="flex items-center justify-between p-2 border rounded-md"
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-sm">{reviewer.email}</span>
                      <Badge
                        variant={reviewer.status === 'accepted' ? 'default' : 'secondary'}
                      >
                        {reviewer.status}
                      </Badge>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => onRemove(reviewer.id)}
                    >
                      <X className="w-4 h-4" />
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};

// Main Dashboard Component
const Dashboard = () => {
  const navigate = useNavigate();
  const [sessions, setSessions] = useState([]);
  const [activeSessionId, setActiveSessionId] = useState(null);
  const [suggestions, setSuggestions] = useState([]);
  const [peerReviewers, setPeerReviewers] = useState([]);
  const [currentUser, setCurrentUser] = useState(null);
  const [toast, setToast] = useState(null);
  const [ws, setWs] = useState(null);
  const [activeTab, setActiveTab] = useState<'sessions' | 'metrics'>('sessions');

  const showToast = (message, type = 'info') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  useEffect(() => {
    loadCurrentUser();
    loadSessions();
  }, []);

  
  const setupWebSocket = (sessionId) => {
    try {
      const token = getAuthToken();
      const wsUrl = `ws://127.0.0.1:8000/ws/${sessionId}${token ? `?token=${token}` : ''}`;
      const websocket = new WebSocket(wsUrl);

      websocket.onopen = () => {
        console.log('WebSocket connected');
      };

      websocket.onmessage = (event) => {
        const data = JSON.parse(event.data);
        console.log('WebSocket message:', data);
        
        if (data.type === 'new_suggestion' && data.suggestion) {
          setSuggestions(prev => [...prev, data.suggestion]);
          showToast('New suggestion received!', 'success');
        }
      };

      websocket.onerror = (error) => {
        console.error('WebSocket error:', error);
      };

      setWs(websocket);
    } catch (error) {
      console.error('Failed to setup WebSocket:', error);
    }
  };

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
      if (data.sessions && data.sessions.length > 0 && !activeSessionId) {
        setActiveSessionId(data.sessions[0].id);
      }
    } catch (error) {
      console.error('Failed to load sessions:', error);
      showToast('Failed to load sessions', 'error');
    }
  };

  const loadSuggestions = async (sessionId) => {
    try {
      const data = await authFetch(`${API_BASE_URL}/sessions/${sessionId}/suggestions`);
      setSuggestions(data || []);
    } catch (error) {
      console.error('Failed to load suggestions:', error);
    }
  };

  const loadPeerReviewers = async (sessionId) => {
    try {
      const data = await authFetch(`${API_BASE_URL}/sessions/${sessionId}/peers`);
      setPeerReviewers(data.peers || []);
    } catch (error) {
      console.error('Failed to load peer reviewers:', error);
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

  const handleSelectSession = (sessionId) => {
    setActiveSessionId(sessionId);
  };

  const handleAcceptSuggestion = async (suggestionId) => {
    try {
      await authFetch(`${API_BASE_URL}/suggestions/${suggestionId}/accept`, {
        method: 'POST',
      });

      setSuggestions(prev =>
        prev.map(s => s.id === suggestionId ? { ...s, state: 'accepted' } : s)
      );
      showToast('Suggestion accepted', 'success');
    } catch (error) {
      console.error('Failed to accept suggestion:', error);
      showToast('Failed to accept suggestion', 'error');
    }
  };

  const handleRejectSuggestion = async (suggestionId, reason) => {
    try {
      await authFetch(`${API_BASE_URL}/suggestions/${suggestionId}/reject`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      });

      setSuggestions(prev =>
        prev.map(s =>
          s.id === suggestionId
            ? { ...s, state: 'rejected', rejection_reason: reason }
            : s
        )
      );
      showToast('Suggestion rejected', 'success');
    } catch (error) {
      console.error('Failed to reject suggestion:', error);
      showToast('Failed to reject suggestion', 'error');
    }
  };

  const handleInvitePeer = async (email) => {
    try {
      await authFetch(`${API_BASE_URL}/sessions/${activeSessionId}/peers/invite`, {
        method: 'POST',
        body: JSON.stringify({ email }),
      });

      await loadPeerReviewers(activeSessionId);
      showToast(`Invited ${email}`, 'success');
    } catch (error) {
      console.error('Failed to invite peer:', error);
      showToast(error.message || 'Failed to invite peer', 'error');
    }
  };

  const handleRemovePeer = async (peerId) => {
    try {
      await authFetch(`${API_BASE_URL}/sessions/${activeSessionId}/peers/${peerId}`, {
        method: 'DELETE',
      });

      await loadPeerReviewers(activeSessionId);
      showToast('Peer reviewer removed', 'success');
    } catch (error) {
      console.error('Failed to remove peer:', error);
      showToast('Failed to remove peer', 'error');
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    window.location.href = '/login';
  };

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      {toast && (
        <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />
      )}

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
                    <span className="font-medium text-gray-900">{currentUser.email || currentUser.username}</span>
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
                  className="flex items-center gap-2 px-3 py-1.5 text-sm text-gray-700 border border-gray-300 rounded-md hover:bg-gray-50 transition font-medium"
                  onClick={() => navigate('/invitations')}
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
                  </svg>
                  Invitations
                </button>
      
                <button
                  className="flex items-center gap-2 px-3 py-1.5 text-sm text-gray-700 border border-gray-300 rounded-md hover:bg-gray-50 transition font-medium"
                  onClick={() => navigate('/dashboard')}
                >
                  <UserPlus className="w-4 h-4" />
                  Peer Reviewers
                </button>
      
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
        />

        <main className="flex-1 overflow-y-auto">
  <div className="container mx-auto px-4 py-8 max-w-6xl">
    {/* Tab Navigation */}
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

    {/* Content - Sessions Tab */}
    {activeTab === 'sessions' && (
      <div className="max-w-4xl mx-auto">
        {activeSessionId ? (
          <div className="space-y-6">
            <ReviewSubmission sessionId={activeSessionId} />
            
            {suggestions.length > 0 && (
              <div className="space-y-4">
                <h3 className="text-lg font-semibold">
                  Suggestions ({suggestions.length})
                </h3>
                {suggestions.map((suggestion) => (
                  <SuggestionCard
                    key={suggestion.id}
                    suggestion={suggestion}
                    onAccept={handleAcceptSuggestion}
                    onReject={handleRejectSuggestion}
                  />
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="flex items-center justify-center h-full">
            <p className="text-gray-500">Create a session to start reviewing code</p>
          </div>
        )}
      </div>
    )}

    {/* Content - Metrics Tab */}
    {activeTab === 'metrics' && (
      activeSessionId ? (
        <ReviewMetrics sessionId={activeSessionId} />
      ) : (
        <div className="flex items-center justify-center h-full">
          <p className="text-gray-500">Select a session to view metrics</p>
        </div>
      )
    )}
  </div>
</main>
      </div>
    </div>
  );
};

export default Dashboard;