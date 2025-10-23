import React, { useState, useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { 
  ArrowLeft, 
  FileCode, 
  CheckCircle, 
  XCircle, 
  Clock,
  AlertCircle,
  RefreshCw,
  Loader2,
  ThumbsUp,
  ThumbsDown,
  MessageSquare,
  Eye,
  Code
} from 'lucide-react';

const API_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

const REJECTION_REASONS = [
  { value: 'incorrect_suggestion', label: 'Incorrect Suggestion' },
  { value: 'not_applicable', label: 'Not Applicable' },
  { value: 'prefer_current_code', label: 'Prefer Current Implementation' },
  { value: 'style_preference', label: 'Style Preference' },
  { value: 'performance_concern', label: 'Performance Concern' },
  { value: 'false_positive', label: 'False Positive' },
  { value: 'other', label: 'Other' },
];

interface Suggestion {
  id: number;
  line_number: number;
  message: string;
  severity: string;
  state: string;
  original_code?: string;
  suggested_code?: string;
  explanation?: string;
  created_at: string;
  file_id?: number;
  reviewed_by?: {
    id: number;
    username: string;
    email: string;
  };
  reviewed_at?: string;
  rejection_reason?: string;
  rejection_comment?: string;
}

interface CodeFile {
  id: number;
  path: string;
  content: string;
  language: string;
  lines_count: number;
}

interface SessionDetails {
  session: {
    id: number;
    name: string;
    branch: string;
    status: string;
    created_at: string;
    owner: {
      id: number;
      username: string;
      email: string;
      name: string;
    };
  };
  statistics: {
    total_files: number;
    total_suggestions: number;
    pending_suggestions: number;
    accepted_suggestions: number;
    rejected_suggestions: number;
    reviewed_by_me: number;
  };
  peer_reviewers: Array<{
    id: number;
    username: string;
    email: string;
    name: string;
    status: string;
    reviewed_count: number;
    is_me: boolean;
  }>;
  my_status: string;
}

const PeerReviewSession: React.FC = () => {
  const sessionId = window.location.pathname.split('/').pop() || '1';
  const wsRef = useRef<WebSocket | null>(null);

  const [sessionDetails, setSessionDetails] = useState<SessionDetails | null>(null);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [codeFiles, setCodeFiles] = useState<CodeFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'pending' | 'reviewed' | 'code'>('pending');
  const [selectedFile, setSelectedFile] = useState<CodeFile | null>(null);
  const [reviewingId, setReviewingId] = useState<number | null>(null);
  const [expandedFileView, setExpandedFileView] = useState<number | null>(null);
  
  // Rejection state
  const [rejectingId, setRejectingId] = useState<number | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [rejectionComment, setRejectionComment] = useState('');

  useEffect(() => {
    loadSessionData();
    connectWebSocket();

    return () => {
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, [sessionId]);

  const connectWebSocket = () => {
    const token = localStorage.getItem('token');
    const wsUrl = `${API_URL.replace('http', 'ws')}/ws/${sessionId}?token=${token}`;
    
    try {
      const ws = new WebSocket(wsUrl);
      
      ws.onopen = () => {
        console.log('WebSocket connected');
      };
      
      ws.onmessage = (event) => {
        const data = JSON.parse(event.data);
        
        if (data.type === 'new_code_submission') {
          loadSessionData();
        } else if (data.type === 'suggestions' || data.type === 'new_suggestions_available') {
          loadSuggestions();
        } else if (data.type === 'suggestion_update') {
          loadSuggestions();
        }
      };
      
      ws.onerror = (error) => {
        console.error('WebSocket error:', error);
      };
      
      wsRef.current = ws;
    } catch (error) {
      console.error('WebSocket connection failed:', error);
    }
  };

  const loadSessionData = async () => {
    try {
      setLoading(true);
      await Promise.all([
        loadSessionDetails(),
        loadSuggestions(),
        loadCodeFiles()
      ]);
    } catch (error) {
      console.error('Error loading session data:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadSessionDetails = async () => {
    const token = localStorage.getItem('token');
    const response = await fetch(
      `${API_URL}/api/peer-reviews/session/${sessionId}/details`,
      {
        headers: { 'Authorization': `Bearer ${token}` }
      }
    );

    if (!response.ok) throw new Error('Failed to load session details');
    const data = await response.json();
    setSessionDetails(data);
  };

  const loadSuggestions = async () => {
    const token = localStorage.getItem('token');
    const response = await fetch(
      `${API_URL}/api/sessions/${sessionId}/suggestions-with-reviewers`,
      {
        headers: { 'Authorization': `Bearer ${token}` }
      }
    );

    if (!response.ok) throw new Error('Failed to load suggestions');
    const data = await response.json();
    setSuggestions(data.suggestions || []);
  };

  const loadCodeFiles = async () => {
    const token = localStorage.getItem('token');
    const response = await fetch(
      `${API_URL}/api/sessions/${sessionId}/code`,
      {
        headers: { 'Authorization': `Bearer ${token}` }
      }
    );

    if (!response.ok) throw new Error('Failed to load code files');
    const data = await response.json();
    setCodeFiles(data.files || []);
    if (data.files && data.files.length > 0) {
      setSelectedFile(data.files[0]);
    }
  };

  const handleAcceptSuggestion = async (suggestionId: number) => {
    try {
      setReviewingId(suggestionId);
      const token = localStorage.getItem('token');
      const response = await fetch(
        `${API_URL}/api/suggestions/${suggestionId}/peer-accept`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          }
        }
      );

      if (!response.ok) throw new Error('Failed to accept suggestion');
      
      await loadSuggestions();
      await loadSessionDetails();
    } catch (error) {
      console.error('Error accepting suggestion:', error);
      alert('Failed to accept suggestion');
    } finally {
      setReviewingId(null);
    }
  };

  const handleStartReject = (suggestionId: number) => {
    setRejectingId(suggestionId);
    setRejectionReason('');
    setRejectionComment('');
  };

  const handleCancelReject = () => {
    setRejectingId(null);
    setRejectionReason('');
    setRejectionComment('');
  };

  const handleConfirmReject = async (suggestionId: number) => {
    if (!rejectionReason) {
      alert('Please select a rejection reason');
      return;
    }

    try {
      setReviewingId(suggestionId);
      const token = localStorage.getItem('token');
      const response = await fetch(
        `${API_URL}/api/suggestions/${suggestionId}/peer-reject`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            reason: rejectionReason,
            comment: rejectionComment
          })
        }
      );

      if (!response.ok) throw new Error('Failed to reject suggestion');
      
      await loadSuggestions();
      await loadSessionDetails();
      
      setRejectingId(null);
      setRejectionReason('');
      setRejectionComment('');
    } catch (error) {
      console.error('Error rejecting suggestion:', error);
      alert('Failed to reject suggestion');
    } finally {
      setReviewingId(null);
    }
  };

  const getFileForSuggestion = (suggestion: Suggestion): CodeFile | null => {
    if (!suggestion.file_id) return null;
    return codeFiles.find(f => f.id === suggestion.file_id) || null;
  };

  const getCodeContext = (file: CodeFile, lineNumber: number, contextLines: number = 5): string => {
    const lines = file.content.split('\n');
    const startLine = Math.max(0, lineNumber - contextLines - 1);
    const endLine = Math.min(lines.length, lineNumber + contextLines);
    
    const contextCode = lines.slice(startLine, endLine)
      .map((line, idx) => {
        const actualLineNum = startLine + idx + 1;
        const prefix = actualLineNum === lineNumber ? '→ ' : '  ';
        return `${prefix}${actualLineNum.toString().padStart(4, ' ')} | ${line}`;
      })
      .join('\n');
    
    return contextCode;
  };

  const getSeverityColor = (severity: string) => {
    switch (severity.toLowerCase()) {
      case 'critical': return 'bg-red-100 text-red-800 border-red-300';
      case 'major': return 'bg-orange-100 text-orange-800 border-orange-300';
      case 'minor': return 'bg-yellow-100 text-yellow-800 border-yellow-300';
      default: return 'bg-blue-100 text-blue-800 border-blue-300';
    }
  };

  const pendingSuggestions = suggestions.filter(s => s.state === 'pending');
  const reviewedSuggestions = suggestions.filter(s => s.state !== 'pending');
  const myReviews = reviewedSuggestions.filter(s => s.reviewed_by);

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin" />
      </div>
    );
  }

  if (!sessionDetails) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Card className="max-w-md">
          <CardContent className="py-12 text-center">
            <AlertCircle className="w-16 h-16 mx-auto text-muted-foreground mb-4" />
            <h3 className="text-lg font-semibold mb-2">Session Not Found</h3>
            <p className="text-muted-foreground mb-4">
              Unable to load review session details
            </p>
            <Button onClick={() => window.history.back()}>
              Back to Invitations
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-card">
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-4">
              <Button variant="outline" size="sm" onClick={() => window.history.back()}>
                <ArrowLeft className="w-4 h-4 mr-2" />
                Back
              </Button>
              <div>
                <h1 className="text-xl font-semibold">{sessionDetails.session.name}</h1>
                <p className="text-sm text-muted-foreground">
                  by {sessionDetails.session.owner.name} • Branch: {sessionDetails.session.branch}
                </p>
              </div>
            </div>
            <Button variant="outline" size="sm" onClick={loadSessionData}>
              <RefreshCw className="w-4 h-4 mr-2" />
              Refresh
            </Button>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
          <Card>
            <CardHeader className="pb-3">
              <CardDescription>Total Suggestions</CardDescription>
              <CardTitle className="text-3xl">{sessionDetails.statistics.total_suggestions}</CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-3">
              <CardDescription>Pending Review</CardDescription>
              <CardTitle className="text-3xl text-yellow-600">
                {sessionDetails.statistics.pending_suggestions}
              </CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-3">
              <CardDescription>My Reviews</CardDescription>
              <CardTitle className="text-3xl text-blue-600">
                {sessionDetails.statistics.reviewed_by_me}
              </CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-3">
              <CardDescription>Code Files</CardDescription>
              <CardTitle className="text-3xl text-purple-600">
                {sessionDetails.statistics.total_files}
              </CardTitle>
            </CardHeader>
          </Card>
        </div>

        <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as any)}>
          <TabsList className="mb-6">
            <TabsTrigger value="pending">
              <Clock className="w-4 h-4 mr-2" />
              Pending ({pendingSuggestions.length})
            </TabsTrigger>
            <TabsTrigger value="reviewed">
              <CheckCircle className="w-4 h-4 mr-2" />
              My Reviews ({myReviews.length})
            </TabsTrigger>
            <TabsTrigger value="code">
              <FileCode className="w-4 h-4 mr-2" />
              Code Files ({codeFiles.length})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="pending">
            {pendingSuggestions.length === 0 ? (
              <Card>
                <CardContent className="py-12 text-center">
                  <CheckCircle className="w-16 h-16 mx-auto text-muted-foreground mb-4" />
                  <h3 className="text-lg font-semibold mb-2">All Caught Up!</h3>
                  <p className="text-muted-foreground">
                    No pending suggestions to review
                  </p>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-4">
                {pendingSuggestions.map((suggestion) => {
                  const file = getFileForSuggestion(suggestion);
                  const isExpanded = expandedFileView === suggestion.id;
                  const isRejecting = rejectingId === suggestion.id;
                  
                  return (
                    <Card key={suggestion.id} className="border-l-4 border-l-yellow-500">
                      <CardHeader>
                        <div className="flex items-start justify-between">
                          <div className="flex-1">
                            <div className="flex items-center gap-2 mb-2 flex-wrap">
                              <Badge className={getSeverityColor(suggestion.severity)}>
                                {suggestion.severity}
                              </Badge>
                              <span className="text-sm text-muted-foreground">
                                Line {suggestion.line_number}
                              </span>
                              {file && (
                                <Badge variant="outline" className="text-xs">
                                  <FileCode className="w-3 h-3 mr-1" />
                                  {file.path}
                                </Badge>
                              )}
                            </div>
                            <CardTitle className="text-lg">{suggestion.message}</CardTitle>
                            {suggestion.explanation && (
                              <CardDescription className="mt-2">
                                {suggestion.explanation}
                              </CardDescription>
                            )}
                          </div>
                        </div>
                      </CardHeader>
                      <CardContent className="space-y-4">
                        {file && (
                          <div>
                            <div className="flex items-center justify-between mb-2">
                              <p className="text-sm font-medium">Code Context:</p>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setExpandedFileView(isExpanded ? null : suggestion.id)}
                              >
                                {isExpanded ? (
                                  <>
                                    <Eye className="w-4 h-4 mr-2" />
                                    Hide Full File
                                  </>
                                ) : (
                                  <>
                                    <Code className="w-4 h-4 mr-2" />
                                    View Full File
                                  </>
                                )}
                              </Button>
                            </div>
                            
                            {!isExpanded ? (
                              <pre className="bg-slate-900 text-slate-100 p-3 rounded text-xs overflow-x-auto">
                                <code>{getCodeContext(file, suggestion.line_number)}</code>
                              </pre>
                            ) : (
                              <pre className="bg-slate-900 text-slate-100 p-4 rounded text-xs overflow-x-auto max-h-[500px] overflow-y-auto">
                                <code>{file.content}</code>
                              </pre>
                            )}
                          </div>
                        )}
                        
                        {suggestion.original_code && (
                          <div>
                            <p className="text-sm font-medium mb-2">Original Code:</p>
                            <pre className="bg-muted p-3 rounded text-sm overflow-x-auto">
                              <code>{suggestion.original_code}</code>
                            </pre>
                          </div>
                        )}
                        {suggestion.suggested_code && (
                          <div>
                            <p className="text-sm font-medium mb-2">Suggested Fix:</p>
                            <pre className="bg-green-50 p-3 rounded text-sm overflow-x-auto border border-green-200">
                              <code>{suggestion.suggested_code}</code>
                            </pre>
                          </div>
                        )}

                        <div className="border-t pt-4">
                          {!isRejecting ? (
                            <div className="flex gap-2">
                              <Button
                                onClick={() => handleAcceptSuggestion(suggestion.id)}
                                disabled={reviewingId === suggestion.id}
                                className="flex-1"
                              >
                                {reviewingId === suggestion.id ? (
                                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                ) : (
                                  <ThumbsUp className="w-4 h-4 mr-2" />
                                )}
                                Accept
                              </Button>
                              <Button
                                variant="outline"
                                onClick={() => handleStartReject(suggestion.id)}
                                disabled={reviewingId === suggestion.id}
                                className="flex-1"
                              >
                                <ThumbsDown className="w-4 h-4 mr-2" />
                                Reject
                              </Button>
                            </div>
                          ) : (
                            <div className="space-y-3">
                              <div>
                                <label className="text-sm font-medium mb-2 block">Rejection Reason *</label>
                                <Select value={rejectionReason} onValueChange={setRejectionReason}>
                                  <SelectTrigger>
                                    <SelectValue placeholder="Select a reason" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {REJECTION_REASONS.map((reason) => (
                                      <SelectItem key={reason.value} value={reason.value}>
                                        {reason.label}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </div>
                              
                              <div>
                                <label className="text-sm font-medium mb-2 block">Additional Comment (Optional)</label>
                                <Textarea
                                  value={rejectionComment}
                                  onChange={(e) => setRejectionComment(e.target.value)}
                                  placeholder="Explain why you're rejecting this suggestion..."
                                  rows={3}
                                />
                              </div>

                              <div className="flex gap-2">
                                <Button
                                  onClick={() => handleConfirmReject(suggestion.id)}
                                  disabled={!rejectionReason || reviewingId === suggestion.id}
                                  variant="destructive"
                                  className="flex-1"
                                >
                                  {reviewingId === suggestion.id ? (
                                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                  ) : (
                                    <XCircle className="w-4 h-4 mr-2" />
                                  )}
                                  Confirm Reject
                                </Button>
                                <Button
                                  variant="outline"
                                  onClick={handleCancelReject}
                                  disabled={reviewingId === suggestion.id}
                                >
                                  Cancel
                                </Button>
                              </div>
                            </div>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </TabsContent>

          <TabsContent value="reviewed">
            {myReviews.length === 0 ? (
              <Card>
                <CardContent className="py-12 text-center">
                  <MessageSquare className="w-16 h-16 mx-auto text-muted-foreground mb-4" />
                  <h3 className="text-lg font-semibold mb-2">No Reviews Yet</h3>
                  <p className="text-muted-foreground">
                    Start reviewing pending suggestions
                  </p>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-4">
                {myReviews.map((suggestion) => (
                  <Card key={suggestion.id} className={`border-l-4 ${
                    suggestion.state === 'accepted' ? 'border-l-green-500' : 'border-l-red-500'
                  }`}>
                    <CardHeader>
                      <div className="flex items-start justify-between">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-2">
                            <Badge className={getSeverityColor(suggestion.severity)}>
                              {suggestion.severity}
                            </Badge>
                            <Badge variant={suggestion.state === 'accepted' ? 'default' : 'destructive'}>
                              {suggestion.state === 'accepted' ? <CheckCircle className="w-3 h-3 mr-1" /> : <XCircle className="w-3 h-3 mr-1" />}
                              {suggestion.state}
                            </Badge>
                            <span className="text-sm text-muted-foreground">
                              Line {suggestion.line_number}
                            </span>
                          </div>
                          <CardTitle className="text-lg">{suggestion.message}</CardTitle>
                          {suggestion.explanation && (
                            <CardDescription className="mt-2">
                              {suggestion.explanation}
                            </CardDescription>
                          )}
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent>
                      {suggestion.rejection_comment && (
                        <div className="bg-muted p-3 rounded mb-3">
                          <p className="text-sm font-medium mb-1">Your Comment:</p>
                          <p className="text-sm">{suggestion.rejection_comment}</p>
                        </div>
                      )}
                      <p className="text-xs text-muted-foreground">
                        Reviewed on {new Date(suggestion.reviewed_at || '').toLocaleString()}
                      </p>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="code">
            {codeFiles.length === 0 ? (
              <Card>
                <CardContent className="py-12 text-center">
                  <FileCode className="w-16 h-16 mx-auto text-muted-foreground mb-4" />
                  <h3 className="text-lg font-semibold mb-2">No Code Files</h3>
                  <p className="text-muted-foreground">
                    Waiting for code to be submitted
                  </p>
                </CardContent>
              </Card>
            ) : (
              <div className="grid grid-cols-12 gap-6">
                <div className="col-span-3 space-y-2">
                  <h3 className="font-semibold mb-4">Files ({codeFiles.length})</h3>
                  {codeFiles.map((file) => (
                    <Button
                      key={file.id}
                      variant={selectedFile?.id === file.id ? 'default' : 'outline'}
                      className="w-full justify-start text-left h-auto py-3 px-3"
                      onClick={() => setSelectedFile(file)}
                    >
                      <FileCode className="w-4 h-4 mr-2 flex-shrink-0" />
                      <div className="overflow-hidden">
                        <div className="truncate text-sm font-medium">{file.path}</div>
                        <div className="text-xs text-muted-foreground">{file.language}</div>
                      </div>
                    </Button>
                  ))}
                </div>

                <div className="col-span-9">
                  {selectedFile && (
                    <Card>
                      <CardHeader>
                        <CardTitle className="text-lg">{selectedFile.path}</CardTitle>
                        <CardDescription>
                          {selectedFile.language} • {selectedFile.lines_count} lines
                        </CardDescription>
                      </CardHeader>
                      <CardContent>
                        <pre className="bg-slate-950 text-slate-50 p-4 rounded overflow-x-auto max-h-[600px] overflow-y-auto text-sm">
                          <code>{selectedFile.content}</code>
                        </pre>
                      </CardContent>
                    </Card>
                  )}
                </div>
              </div>
            )}
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
};

export default PeerReviewSession;
