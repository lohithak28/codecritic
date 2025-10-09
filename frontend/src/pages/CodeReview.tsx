import React, { useState, useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ArrowLeft, Upload, Github, Folder, Code, Send, ThumbsUp, ThumbsDown, AlertCircle } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { sessionAPI, submissionAPI, suggestionAPI, APIError } from '../services/api';

interface Suggestion {
  id: number;
  line_number: number;
  message: string;
  severity: string;
  suggested_code?: string;
  original_code?: string;
  explanation?: string;
  state: string;
  reviewed_by?: {  // ✅ ADD THIS
    id: number;
    username: string;
    email: string;
  };
  reviewed_at?: string;  // ✅ ADD THIS
}
const API_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";
const CodeReview = () => {
  const { sessionId } = useParams();
  const [code, setCode] = useState('');
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [activeSession, setActiveSession] = useState<number | null>(
    sessionId ? parseInt(sessionId) : null
  );
  const [error, setError] = useState<string | null>(null);
  const { toast } = useToast();

  // Create session on mount if no sessionId from URL
  useEffect(() => {
  if (!activeSession) return;
  
  // ✅ Connect to WebSocket
  const wsUrl = API_URL.replace('http', 'ws');
  const token = localStorage.getItem('token');
  const ws = new WebSocket(`${wsUrl}/ws/${activeSession}?token=${token}`);
  
  ws.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data);
      
      if (data.type === 'peer_reviewed_suggestion') {
        fetchSuggestions(); // Reload suggestions
        // Show toast notification
      } else if (data.type === 'suggestions') {
        fetchSuggestions();
      }
    } catch (error) {
      console.error('WebSocket error:', error);
    }
  };
  
  return () => ws.close();
}, [activeSession]);
   

  const createNewSession = async () => {
    try {
      const response = await sessionAPI.createSession();
      setActiveSession(response.id);
    } catch (err) {
      if (err instanceof APIError) {
        setError(err.detail);
        toast({
          title: "Session Error",
          description: err.detail,
          variant: "destructive",
        });
      }
    }
  };

  const handleSubmit = async () => {
    if (!code.trim()) {
      toast({
        title: "No Code Provided",
        description: "Please enter some code to review",
        variant: "destructive",
      });
      return;
    }

    if (!activeSession) {
      toast({
        title: "No Active Session",
        description: "Creating a new session...",
      });
      await createNewSession();
      return;
    }

    setIsLoading(true);
    setError(null);
    setSuggestions([]);

    try {
      // Submit code for review using submissionAPI
      const response = await submissionAPI.submitSnippet({
        code: code,
        language: 'python',
        filename: 'code.py',
        project_id: 1
      });

      toast({
        title: "Code Submitted",
        description: "Your code is being reviewed. Suggestions will appear shortly.",
      });

      // Update to the new session ID
      setActiveSession(response.session_id);

      // Poll for suggestions
      setTimeout(() => fetchSuggestions(), 3000);

    } catch (err) {
      setIsLoading(false);
      
      if (err instanceof APIError) {
        setError(err.detail);
        toast({
          title: "Submission Failed",
          description: err.detail,
          variant: "destructive",
        });
      } else {
        setError("An unexpected error occurred");
        toast({
          title: "Submission Failed",
          description: "An unexpected error occurred. Please try again.",
          variant: "destructive",
        });
      }
    }
  };

  const fetchSuggestions = async () => {
    if (!activeSession) return;

    try {
      const response = await sessionAPI.getSuggestionsWithReviewers(activeSession);
      setSuggestions(response.suggestions);
      setIsLoading(false);

      if (response.length === 0) {
        toast({
          title: "Review Complete",
          description: "No issues found in your code!",
        });
      } else {
        toast({
          title: "Review Complete",
          description: `Found ${response.length} suggestion(s)`,
        });
      }
    } catch (err) {
      setIsLoading(false);
      
      if (err instanceof APIError) {
        setError(err.detail);
        toast({
          title: "Failed to Load Suggestions",
          description: err.detail,
          variant: "destructive",
        });
      }
    }
  };

  const handleAcceptSuggestion = async (suggestionId: number) => {
    try {
      await suggestionAPI.acceptSuggestion(suggestionId);
      
      setSuggestions(prev => 
        prev.map(s => s.id === suggestionId ? { ...s, state: 'accepted' } : s)
      );

      toast({
        title: "Suggestion Accepted",
        description: "The suggestion has been accepted and logged",
      });
    } catch (err) {
      if (err instanceof APIError) {
        toast({
          title: "Action Failed",
          description: err.detail,
          variant: "destructive",
        });
      }
    }
  };

  const handleRejectSuggestion = async (suggestionId: number) => {
    try {
      await suggestionAPI.rejectSuggestion(suggestionId, 'not_applicable');
      
      setSuggestions(prev => 
        prev.map(s => s.id === suggestionId ? { ...s, state: 'rejected' } : s)
      );

      toast({
        title: "Suggestion Rejected",
        description: "The suggestion has been rejected and logged",
      });
    } catch (err) {
      if (err instanceof APIError) {
        toast({
          title: "Action Failed",
          description: err.detail,
          variant: "destructive",
        });
      }
    }
  };

  const getSeverityColor = (severity: string) => {
    switch (severity.toLowerCase()) {
      case 'error':
      case 'critical':
        return 'border-red-500';
      case 'warning':
        return 'border-orange-500';
      case 'info':
        return 'border-blue-500';
      default:
        return 'border-gray-500';
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-card">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center space-x-4">
            <Link to="/dashboard">
              <Button variant="outline" size="sm">
                <ArrowLeft className="w-4 h-4 mr-2" />
                Back
              </Button>
            </Link>
            <div className="flex items-center space-x-2">
              <div className="w-8 h-8 bg-primary rounded-lg flex items-center justify-center">
                <span className="text-primary-foreground font-bold text-sm">CC</span>
              </div>
              <h1 className="text-xl font-semibold">
                Code Review {activeSession && `- Session ${activeSession}`}
              </h1>
            </div>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8 max-w-6xl">
        {error && (
          <Card className="mb-6 border-red-500">
            <CardContent className="pt-6">
              <div className="flex items-start space-x-3">
                <AlertCircle className="w-5 h-5 text-red-500 mt-0.5" />
                <div className="flex-1">
                  <h3 className="font-semibold text-red-700">Error</h3>
                  <p className="text-sm text-red-600">{error}</p>
                </div>
                <Button 
                  variant="ghost" 
                  size="sm"
                  onClick={() => setError(null)}
                >
                  Dismiss
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        <div className="grid lg:grid-cols-2 gap-8">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center space-x-2">
                <Code className="w-5 h-5" />
                <span>Submit Code for Review</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              <Tabs defaultValue="paste" className="w-full">
                <TabsList className="grid w-full grid-cols-4">
                  <TabsTrigger value="paste">Paste Code</TabsTrigger>
                  <TabsTrigger value="file">Upload File</TabsTrigger>
                  <TabsTrigger value="folder">Upload Folder</TabsTrigger>
                  <TabsTrigger value="github">GitHub Repo</TabsTrigger>
                </TabsList>
                
                <TabsContent value="paste" className="space-y-4">
                  <Textarea
                    placeholder="Paste your code here..."
                    className="min-h-[400px] font-mono text-sm"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                  />
                </TabsContent>
                
                <TabsContent value="file" className="space-y-4">
                  <div className="border-2 border-dashed border-border rounded-lg p-8 text-center">
                    <Upload className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
                    <p className="text-muted-foreground">Click to upload files or drag and drop</p>
                    <Button variant="outline" className="mt-4">
                      Choose Files
                    </Button>
                  </div>
                </TabsContent>
                
                <TabsContent value="folder" className="space-y-4">
                  <div className="border-2 border-dashed border-border rounded-lg p-8 text-center">
                    <Folder className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
                    <p className="text-muted-foreground">Upload entire project folder</p>
                    <Button variant="outline" className="mt-4">
                      Choose Folder
                    </Button>
                  </div>
                </TabsContent>
                
                <TabsContent value="github" className="space-y-4">
                  <div className="space-y-4">
                    <div className="flex items-center space-x-2">
                      <Github className="w-5 h-5" />
                      <span className="font-medium">GitHub Repository</span>
                    </div>
                    <input
                      type="url"
                      placeholder="https://github.com/username/repository"
                      className="w-full px-3 py-2 border border-border rounded-md"
                    />
                  </div>
                </TabsContent>
              </Tabs>

              <Button 
                onClick={handleSubmit} 
                className="w-full" 
                disabled={isLoading || !activeSession}
              >
                {isLoading ? (
                  <div className="flex items-center space-x-2">
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Analyzing...</span>
                  </div>
                ) : (
                  <div className="flex items-center space-x-2">
                    <Send className="w-4 h-4" />
                    <span>Submit for Review</span>
                  </div>
                )}
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Review Results</CardTitle>
            </CardHeader>
            <CardContent>
              {suggestions.length === 0 ? (
                <div className="text-center py-12">
                  <Code className="w-16 h-16 mx-auto mb-4 text-muted-foreground" />
                  <p className="text-muted-foreground">
                    {isLoading ? "Analyzing your code..." : "Submit code to see AI review results"}
                  </p>
                </div>
              ) : (
                <div className="space-y-6">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="text-center">
                      <div className="text-2xl font-bold text-primary">{suggestions.length}</div>
                      <div className="text-sm text-muted-foreground">Suggestions</div>
                    </div>
                    <div className="text-center">
                      <div className="text-2xl font-bold text-green-500">
                        {suggestions.filter(s => s.state === 'accepted').length}
                      </div>
                      <div className="text-sm text-muted-foreground">Accepted</div>
                    </div>
                  </div>

                  <div className="space-y-4">
                    <h3 className="font-semibold">Suggestions ({suggestions.length})</h3>
                    {suggestions.map((suggestion) => (
                      <Card 
                        key={suggestion.id} 
                        className={`border-l-4 ${getSeverityColor(suggestion.severity)}`}
                      >
                        <CardContent className="p-4">
                          <div className="flex items-start justify-between">
                            <div className="flex-1">
                              <div className="flex items-center space-x-2 mb-2">
                                <span className="text-sm font-medium text-orange-600">
                                  Line {suggestion.line_number}
                                </span>
                                <span className="text-xs bg-orange-100 text-orange-700 px-2 py-1 rounded">
                                  {suggestion.severity}
                                </span>
                                {suggestion.state !== 'pending' && (
                                  <span className={`text-xs px-2 py-1 rounded ${
                                    suggestion.state === 'accepted' 
                                      ? 'bg-green-100 text-green-700' 
                                      : 'bg-red-100 text-red-700'
                                  }`}>
                                    {suggestion.state}
                                  </span>
                                )}
                              </div>
                              <p className="text-sm text-foreground mb-2">{suggestion.message}</p>
                              {suggestion.explanation && (
                                <p className="text-sm text-muted-foreground italic">
                                  {suggestion.explanation}
                                </p>
                              )}
                            </div>
                          </div>
                          
                          {suggestion.state === 'pending' && (
                            <div className="flex items-center space-x-2 mt-4">
                              <Button 
                                size="sm" 
                                variant="outline"
                                onClick={() => handleAcceptSuggestion(suggestion.id)}
                              >
                                <ThumbsUp className="w-4 h-4 mr-1" />
                                Accept
                              </Button>
                              <Button 
                                size="sm" 
                                variant="outline"
                                onClick={() => handleRejectSuggestion(suggestion.id)}
                              >
                                <ThumbsDown className="w-4 h-4 mr-1" />
                                Reject
                              </Button>
                            </div>
                          )}
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
};

export default CodeReview;