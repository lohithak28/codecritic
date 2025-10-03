import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { LogOut, Users, ChevronDown, Plus, Clock, FileCode, FolderCode, Github, Check, X, Code, UserPlus, AlertCircle } from 'lucide-react';

// API Configuration
const API_BASE_URL = 'http://127.0.0.1:8000/api';

const getAuthToken = () => localStorage.getItem('token');

const authFetch = async (url, options = {} as RequestInit & { headers?: Record<string, string> }) => {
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

// ReviewSubmission Component
const ReviewSubmission = ({ sessionId, onSubmit, isLoading }) => {
  const [code, setCode] = useState('');
  const [fileName, setFileName] = useState('');
  const [repoUrl, setRepoUrl] = useState('');
  const [activeTab, setActiveTab] = useState('file');

  const handleSubmit = async (type) => {
    if (type === 'file' && !code.trim()) {
      alert('Please paste your code');
      return;
    }
    if (type === 'repo' && !repoUrl.trim()) {
      alert('Please enter repository URL');
      return;
    }

    const content = type === 'repo' ? repoUrl : code;
    await onSubmit(type, content, { fileName });
    
    setCode('');
    setFileName('');
    setRepoUrl('');
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Submit Code for Review</CardTitle>
      </CardHeader>
      <CardContent>
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="file">
              <FileCode className="w-4 h-4 mr-2" />
              File
            </TabsTrigger>
            <TabsTrigger value="folder">
              <FolderCode className="w-4 h-4 mr-2" />
              Folder
            </TabsTrigger>
            <TabsTrigger value="repo">
              <Github className="w-4 h-4 mr-2" />
              Repository
            </TabsTrigger>
          </TabsList>

          <TabsContent value="file" className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="filename">File Name (optional)</Label>
              <Input
                id="filename"
                placeholder="example.py"
                value={fileName}
                onChange={(e) => setFileName(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="code">Code</Label>
              <Textarea
                id="code"
                placeholder="Paste your code here..."
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className="font-mono h-64 resize-none"
              />
            </div>
            <Button 
              onClick={() => handleSubmit('file')} 
              className="w-full"
              disabled={isLoading || !sessionId}
            >
              {isLoading ? 'Analyzing...' : 'Submit for Review'}
            </Button>
          </TabsContent>

          <TabsContent value="folder" className="space-y-4">
            <div className="p-4 bg-yellow-50 border border-yellow-200 rounded-md">
              <p className="text-sm text-yellow-800">
                Folder upload not yet implemented. Please use file or repository submission.
              </p>
            </div>
          </TabsContent>

          <TabsContent value="repo" className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="repo-url">Repository URL</Label>
              <Input
                id="repo-url"
                placeholder="https://github.com/username/repo"
                value={repoUrl}
                onChange={(e) => setRepoUrl(e.target.value)}
              />
            </div>
            <Button 
              onClick={() => handleSubmit('repo')} 
              className="w-full"
              disabled={isLoading || !sessionId}
            >
              {isLoading ? 'Analyzing...' : 'Submit for Review'}
            </Button>
          </TabsContent>
        </Tabs>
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
  const [sessions, setSessions] = useState([]);
  const [activeSessionId, setActiveSessionId] = useState(null);
  const [suggestions, setSuggestions] = useState([]);
  const [peerReviewers, setPeerReviewers] = useState([]);
  const [currentUser, setCurrentUser] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [toast, setToast] = useState(null);
  const [ws, setWs] = useState(null);

  const showToast = (message, type = 'info') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  // Load user data
  useEffect(() => {
    loadCurrentUser();
    loadSessions();
  }, []);

  // Setup WebSocket when session changes
  useEffect(() => {
    if (activeSessionId) {
      loadSuggestions(activeSessionId);
      loadPeerReviewers(activeSessionId);
      setupWebSocket(activeSessionId);
    }
    return () => {
      if (ws) ws.close();
    };
  }, [activeSessionId]);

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
  if (data.type === 'new_suggestion') {
    const newSuggestion = {
      id: data.file_id, // use file_id as unique ID
      message: data.review_text, // human-readable merged review
      state: 'pending'
    };
    setSuggestions(prev => [...prev, newSuggestion]);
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

  const handleReviewSubmit = async (type, content, metadata) => {
    if (!activeSessionId) {
      showToast('Please create a session first', 'error');
      return;
    }

    setIsLoading(true);

    try {
      await authFetch(`${API_BASE_URL}/reviews/submit`, {
        method: 'POST',
        body: JSON.stringify({
          session_id: activeSessionId,
          type,
          content,
          metadata,
        }),
      });

      showToast('Code submitted for review!', 'success');
    } catch (error) {
      console.error('Review submission failed:', error);
      showToast(error.message || 'Review failed', 'error');
    } finally {
      setIsLoading(false);
    }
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
          <div className="flex items-center space-x-2">
            <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center">
              <span className="text-white font-bold text-sm">CC</span>
            </div>
            <h1 className="text-xl font-semibold">CodeCritic</h1>
          </div>

          <div className="flex items-center gap-2">
            {activeSessionId && (
              <PeerReviewerDialog
                sessionId={activeSessionId}
                peerReviewers={peerReviewers}
                onInvite={handleInvitePeer}
                onRemove={handleRemovePeer}
              />
            )}

            <Button variant="outline" size="sm" onClick={handleLogout}>
              <LogOut className="w-4 h-4 mr-2" />
              Logout
            </Button>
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
          <div className="container mx-auto px-4 py-8 max-w-4xl">
            {activeSessionId ? (
              <div className="space-y-6">
                <ReviewSubmission
                  sessionId={activeSessionId}
                  onSubmit={handleReviewSubmit}
                  isLoading={isLoading}
                />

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
        </main>
      </div>
    </div>
  );
};

export default Dashboard;