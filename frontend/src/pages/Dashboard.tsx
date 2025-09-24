import React, { useState, useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { MessageSquare, LogOut, Users, UserCircle, RefreshCw, Loader2, Check, X, Upload, FolderOpen, Github } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { useAuth } from '@/pages/AuthContext';

const API_BASE_URL = 'http://127.0.0.1:8000/api';

// Mock auth context since we don't have the actual one


const Dashboard = () => {
  const { user, token, logout, loading: authLoading } = useAuth();

  const [projects, setProjects] = useState([]);
  const [loadingProjects, setLoadingProjects] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const [codeInput, setCodeInput] = useState('');
  const [currentProjectId, setCurrentProjectId] = useState<number | ''>('');
  const [currentBranch, setCurrentBranch] = useState('main');

  const [sessionId, setSessionId] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [messages, setMessages] = useState([]);
  const [files, setFiles] = useState([]);
  const [repoUrl, setRepoUrl] = useState('');

  // Project creation state
  const [isCreatingProject, setIsCreatingProject] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');
  const [projectCreationError, setProjectCreationError] = useState('');
  const [projectCreationSuccess, setProjectCreationSuccess] = useState('');

  // File upload states
  const [uploadType, setUploadType] = useState(''); // 'file', 'folder', 'repo'
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [folderZip, setFolderZip] = useState(null);

  const wsRef = useRef(null);
  const fileInputRef = useRef(null);
  const folderInputRef = useRef(null);
  
  // Mock projects data for demonstration
  useEffect(() => {
    // Simulate loading projects
    setTimeout(() => {
      setProjects([
        { id: 1, name: 'Sample Project', repo_url: '', created_at: '2024-01-01' },
        { id: 2, name: 'Another Project', repo_url: 'https://github.com/user/repo', created_at: '2024-01-02' }
      ]);
      setCurrentProjectId(1);
      setLoadingProjects(false);
    }, 1000);
  }, []);

  // Mock sessions data
  useEffect(() => {
    if (currentProjectId) {
      setSessions([
        { id: 1, status: 'completed', created_at: '2024-01-01T10:00:00Z' },
        { id: 2, status: 'pending', created_at: '2024-01-02T10:00:00Z' },
        { id: 3, status: 'in_progress', created_at: '2024-01-03T10:00:00Z' }
      ]);
    }
  }, [currentProjectId]);

  // WebSocket connection simulation
  const connectWebSocket = (session_id) => {
    if (wsRef.current) wsRef.current.close();
    
    // Mock WebSocket connection
    console.log(`Connecting to WebSocket for session ${session_id}`);
    setSessionId(session_id);
    
    // Simulate receiving messages
    setTimeout(() => {
      setMessages([
        {
          id: 1,
          line: 15,
          message: "Consider using list comprehension for better performance",
          severity: "warning",
          state: null,
          suggested_code: "[x for x in items if x.active]"
        },
        {
          id: 2,
          line: 23,
          message: "This variable is declared but never used",
          severity: "error",
          state: null
        }
      ]);
    }, 1500);
  };

  // Handle file selection
  const handleFileSelect = (event) => {
    const files = Array.from(event.target.files);
    setSelectedFiles(files);
    setUploadType('file');
  };

  // Handle folder upload (as zip)
  const handleFolderSelect = (event) => {
    const file = event.target.files[0];
    if (file && file.name.endsWith('.zip')) {
      setFolderZip(file);
      setUploadType('folder');
    } else {
      setError('Please select a ZIP file for folder upload');
    }
  };

  // Start review based on type
  const startReview = async (type = 'text') => {
    if (!currentProjectId || !currentBranch) {
      setError('Please select project and branch');
      return;
    }
    setSubmitting(true);
    setError('');

    try {
      let mockSessionId;
      
      switch (type) {
        case 'text':
          if (!codeInput.trim()) {
            setError('Please enter some code to review');
            return;
          }
          console.log('Starting text review...', { code: codeInput, project_id: currentProjectId });
          mockSessionId = Math.floor(Math.random() * 1000) + 100;
          break;
          
        case 'file':
          if (selectedFiles.length === 0) {
            setError('Please select files to upload');
            return;
          }
          console.log('Starting file review...', { files: selectedFiles.map(f => f.name) });
          mockSessionId = Math.floor(Math.random() * 1000) + 200;
          break;
          
        case 'folder':
          if (!folderZip) {
            setError('Please select a ZIP file');
            return;
          }
          console.log('Starting folder review...', { zip: folderZip.name });
          mockSessionId = Math.floor(Math.random() * 1000) + 300;
          break;
          
        case 'repo':
          if (!repoUrl.trim()) {
            setError('Please enter a GitHub repository URL');
            return;
          }
          console.log('Starting repo review...', { repo: repoUrl });
          mockSessionId = Math.floor(Math.random() * 1000) + 400;
          break;
          
        default:
          setError('Invalid review type');
          return;
      }

      // Simulate API call delay
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      // Connect to mock WebSocket
      connectWebSocket(mockSessionId);
      
      // Add new session to list
      const newSession = {
        id: mockSessionId,
        status: 'in_progress',
        created_at: new Date().toISOString()
      };
      setSessions(prev => [newSession, ...prev]);
      
      // Clear inputs
      setCodeInput('');
      setSelectedFiles([]);
      setFolderZip(null);
      setRepoUrl('');
      setUploadType('');
      
      if (fileInputRef.current) fileInputRef.current.value = '';
      if (folderInputRef.current) folderInputRef.current.value = '';
      
    } catch (err) {
      console.error(err);
      setError('Failed to start review. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  // Handle suggestion actions
  const handleSuggestionAction = async (suggestionId, action) => {
    try {
      console.log(`${action} suggestion ${suggestionId}`);
      
      // Update local state
      setMessages(prev =>
        prev.map(m => (m.id === suggestionId ? { ...m, state: action } : m))
      );
      
      // Simulate API call
      await new Promise(resolve => setTimeout(resolve, 500));
      
    } catch (err) {
      console.error(err);
      setError('Failed to update suggestion');
    }
  };

  // Create new project
  const createProject = async () => {
    if (!newProjectName.trim()) {
      setProjectCreationError('Project name cannot be empty');
      return;
    }
    
    try {
      console.log('Creating project:', newProjectName);
      
      // Simulate API call
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      const newProject = {
        id: Date.now(),
        name: newProjectName,
        repo_url: '',
        created_at: new Date().toISOString()
      };
      
      setProjects(prev => [...prev, newProject]);
      setProjectCreationSuccess(`Project "${newProjectName}" created successfully!`);
      setNewProjectName('');
      setIsCreatingProject(false);
      setProjectCreationError('');
      
      // Clear success message after 3 seconds
      setTimeout(() => setProjectCreationSuccess(''), 3000);
      
    } catch (err) {
      console.error(err);
      setProjectCreationError('Failed to create project');
    }
  };

  if (authLoading || loadingProjects) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-10 w-10 animate-spin text-indigo-600" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-violet-200 via-pink-100 to-fuchsia-100">
      {/* Header */}
      <header className="border-b-2 border-white bg-gradient-to-br from-violet-200 via-pink-100 to-fuchsia-100">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center">
              <span className="text-white font-bold text-sm">CC</span>
            </div>
            <h1 className="text-xl font-semibold">CodeCritic</h1>
          </div>
          <div className="flex items-center space-x-4">
            <div className="flex items-center space-x-2 bg-blue-400/20 px-3 py-1.5 rounded-lg shadow text-blue-900">
              <UserCircle className="w-5 h-5 text-blue-800/90" />
              <span className="text-xs font-mono">{user?.email || 'user@example.com'}</span>
            </div>
            <Button className="bg-violet-100 hover:bg-violet-200 text-violet-700 border-0" size="sm">
              <Users className="w-4 h-4 mr-2" />
              Team Management
            </Button>
            <Button className="bg-violet-100 hover:bg-violet-200 text-violet-700 border-0" size="sm" onClick={logout}>
              <LogOut className="w-4 h-4 mr-2" />
              Logout
            </Button>
          </div>
        </div>
      </header>

      <div className="flex flex-1 min-h-0">
        {/* Sidebar */}
        <aside className="hidden md:flex flex-col w-64 bg-transparent border-r border-violet-100 py-6 px-4 min-h-full shadow-lg space-y-4">
          <div>
            <h2 className="text-lg font-semibold text-violet-700">Projects</h2>
            <select
              value={currentProjectId}
              onChange={(e) => setCurrentProjectId(Number(e.target.value))}
              className="w-full p-2 mt-2 rounded-md border text-sm"
            >
              <option value="">Select a project</option>
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                </option>
              ))}
            </select>
            <Button size="sm" className="mt-2 w-full" onClick={() => setIsCreatingProject(!isCreatingProject)}>
              + Create Project
            </Button>
            {isCreatingProject && (
              <div className="mt-2 space-y-2">
                <Input
                  placeholder="Project Name"
                  value={newProjectName}
                  onChange={(e) => setNewProjectName(e.target.value)}
                />
                <Button size="sm" onClick={createProject}>
                  Create
                </Button>
                {projectCreationError && <div className="text-red-600 text-sm">{projectCreationError}</div>}
                {projectCreationSuccess && <div className="text-green-600 text-sm">{projectCreationSuccess}</div>}
              </div>
            )}
          </div>

          <div>
            <h2 className="text-lg font-semibold text-violet-700">Sessions</h2>
            <div className="flex flex-col mt-2 space-y-2 max-h-64 overflow-y-auto">
              {sessions.map((s) => (
                <Button
                  key={s.id}
                  size="sm"
                  variant={s.id === sessionId ? 'default' : 'outline'}
                  onClick={() => connectWebSocket(s.id)}
                  className="text-left justify-start"
                >
                  <div>
                    <div className="font-medium">{s.status}</div>
                    <div className="text-xs opacity-70">{new Date(s.created_at).toLocaleDateString()}</div>
                  </div>
                </Button>
              ))}
            </div>
          </div>
        </aside>

        {/* Main Content */}
        <main className="flex-1 container mx-auto px-4 py-8 bg-transparent space-y-6">
          {error && (
            <Alert className="mb-4 border-red-200 bg-red-50">
              <AlertDescription className="text-red-700">
                {error}
              </AlertDescription>
            </Alert>
          )}

          {/* Code Submission */}
          <Card className="bg-white/50 backdrop-blur-sm border-0 shadow-lg">
            <CardHeader className="flex flex-row items-center justify-between">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-5 h-5" />
                Code Submission
              </div>
              <div className="flex gap-2 items-center">
                <Input
                  type="text"
                  placeholder="Branch"
                  className="w-24 text-sm"
                  value={currentBranch}
                  onChange={(e) => setCurrentBranch(e.target.value)}
                />
              </div>
            </CardHeader>

            <CardContent className="space-y-4">
              {/* Upload Options */}
              <div className="flex flex-wrap gap-2 mb-4">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={submitting}
                >
                  <Upload className="w-4 h-4 mr-2" />
                  Upload Files
                </Button>
                
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => folderInputRef.current?.click()}
                  disabled={submitting}
                >
                  <FolderOpen className="w-4 h-4 mr-2" />
                  Upload Folder (ZIP)
                </Button>
                
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setUploadType('repo')}
                  disabled={submitting}
                >
                  <Github className="w-4 h-4 mr-2" />
                  GitHub Repo
                </Button>
              </div>

              {/* Hidden file inputs */}
              <input
                ref={fileInputRef}
                type="file"
                multiple
                onChange={handleFileSelect}
                style={{ display: 'none' }}
              />
              <input
                ref={folderInputRef}
                type="file"
                accept=".zip"
                onChange={handleFolderSelect}
                style={{ display: 'none' }}
              />

              {/* Selected files display */}
              {selectedFiles.length > 0 && (
                <div className="p-3 bg-blue-50 border border-blue-200 rounded-md">
                  <h4 className="font-medium text-sm mb-2">Selected Files:</h4>
                  <ul className="text-xs space-y-1">
                    {selectedFiles.map((file, idx) => (
                      <li key={idx}>{file.name} ({(file.size / 1024).toFixed(1)} KB)</li>
                    ))}
                  </ul>
                  <Button 
                    size="sm" 
                    className="mt-2" 
                    onClick={() => startReview('file')} 
                    disabled={submitting}
                  >
                    {submitting ? <RefreshCw className="h-4 w-4 animate-spin mr-2" /> : 'Start File Review'}
                  </Button>
                </div>
              )}

              {/* Folder ZIP display */}
              {folderZip && (
                <div className="p-3 bg-green-50 border border-green-200 rounded-md">
                  <h4 className="font-medium text-sm mb-2">Selected Folder:</h4>
                  <p className="text-xs">{folderZip.name} ({(folderZip.size / 1024).toFixed(1)} KB)</p>
                  <Button 
                    size="sm" 
                    className="mt-2" 
                    onClick={() => startReview('folder')} 
                    disabled={submitting}
                  >
                    {submitting ? <RefreshCw className="h-4 w-4 animate-spin mr-2" /> : 'Start Folder Review'}
                  </Button>
                </div>
              )}

              {/* GitHub repo input */}
              {uploadType === 'repo' && (
                <div className="p-3 bg-purple-50 border border-purple-200 rounded-md">
                  <h4 className="font-medium text-sm mb-2">GitHub Repository:</h4>
                  <Input
                    type="text"
                    placeholder="https://github.com/username/repository"
                    className="mb-2"
                    value={repoUrl}
                    onChange={(e) => setRepoUrl(e.target.value)}
                  />
                  <div className="flex gap-2">
                    <Button 
                      size="sm" 
                      onClick={() => startReview('repo')} 
                      disabled={submitting}
                    >
                      {submitting ? <RefreshCw className="h-4 w-4 animate-spin mr-2" /> : 'Start Repo Review'}
                    </Button>
                    <Button 
                      variant="outline" 
                      size="sm" 
                      onClick={() => {
                        setUploadType('');
                        setRepoUrl('');
                      }}
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              )}

              {/* Code text input */}
              <div className="space-y-2">
                <label htmlFor="code-input" className="text-sm font-medium">
                  Or paste your code here
                </label>
                <textarea
                  id="code-input"
                  placeholder="// Paste your code here for review..."
                  className="w-full h-64 p-3 border border-gray-300 rounded-md bg-white/50 backdrop-blur-sm font-mono text-sm resize-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value)}
                />
              </div>
              
              <div className="flex justify-end">
                <Button 
                  size="sm" 
                  className="px-6" 
                  onClick={() => startReview('text')} 
                  disabled={submitting || !codeInput.trim()}
                >
                  {submitting ? <RefreshCw className="h-4 w-4 animate-spin mr-2" /> : 'Submit for Review'}
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Live Messages / Suggestions */}
          {sessionId && (
            <Card className="bg-white/50 backdrop-blur-sm shadow-lg">
              <CardHeader>
                <div className="flex items-center gap-2">
                  <MessageSquare className="w-5 h-5" />
                  Live Suggestions (Session {sessionId})
                </div>
              </CardHeader>
              <CardContent className="max-h-64 overflow-y-auto space-y-2">
                {messages.length === 0 ? (
                  <div className="text-center py-8 text-gray-500">
                    <Loader2 className="h-6 w-6 animate-spin mx-auto mb-2" />
                    Analyzing code and generating suggestions...
                  </div>
                ) : (
                  messages.map((msg, idx) => (
                    <div key={idx} className="p-3 border rounded-md bg-white/70 flex justify-between items-start">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="font-medium">Line {msg.line || '-'}</span>
                          <span className={`text-xs px-2 py-1 rounded ${
                            msg.severity === 'error' ? 'bg-red-100 text-red-700' :
                            msg.severity === 'warning' ? 'bg-yellow-100 text-yellow-700' :
                            'bg-blue-100 text-blue-700'
                          }`}>
                            {msg.severity}
                          </span>
                          {msg.state && (
                            <span className="text-xs px-2 py-1 rounded bg-gray-100 text-gray-600">
                              {msg.state}
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-gray-700 mb-2">{msg.message}</p>
                        {msg.suggested_code && (
                          <div className="bg-gray-50 p-2 rounded text-xs font-mono">
                            <div className="text-gray-600 mb-1">Suggested:</div>
                            <code>{msg.suggested_code}</code>
                          </div>
                        )}
                      </div>
                      {!msg.state && (
                        <div className="flex gap-2 ml-4">
                          <Button 
                            size="sm"
                            variant="outline"
                            className="text-green-600 hover:bg-green-50 border-green-300"
                            onClick={() => handleSuggestionAction(msg.id, 'accepted')}
                          >
                            <Check className="h-3 w-3" />
                          </Button>
                          <Button 
                            size="sm"
                            variant="outline" 
                            className="text-red-600 hover:bg-red-50 border-red-300"
                            onClick={() => handleSuggestionAction(msg.id, 'rejected')}
                          >
                            <X className="h-3 w-3" />
                          </Button>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          )}
        </main>
      </div>
    </div>
  );
};

export default Dashboard;