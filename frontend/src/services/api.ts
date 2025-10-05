// src/services/api.ts
const API_BASE_URL = 'http://127.0.0.1:8000/api';

// Custom error class
export class APIError extends Error {
  status: number;
  detail: string;
  
  constructor(status: number, detail: string) {
    super(detail);
    this.name = 'APIError';
    this.status = status;
    this.detail = detail;
  }
}

// Helper to get auth token
const getAuthToken = (): string | null => {
  return localStorage.getItem('token');
};

// Helper for authenticated requests
const authFetch = async (url: string, options: RequestInit = {}) => {
  const token = getAuthToken();
  
  const headers = {
    'Content-Type': 'application/json',
    ...(token && { Authorization: `Bearer ${token}` }),
    ...options.headers,
  };

  try {
    const response = await fetch(url, {
      ...options,
      headers,
    });

    if (response.status === 401) {
      localStorage.removeItem('token');
      window.location.href = '/login';
      throw new APIError(401, 'Session expired. Please login again.');
    }

    if (!response.ok) {
      let errorDetail = 'Request failed';
      try {
        const errorData = await response.json();
        errorDetail = errorData.detail || errorData.message || JSON.stringify(errorData);
      } catch (e) {
        errorDetail = response.statusText || `Request failed with status ${response.status}`;
      }
      
      throw new APIError(response.status, errorDetail);
    }

    return response.json();
  } catch (error) {
    if (error instanceof APIError) {
      throw error;
    }
    
    if (error instanceof Error) {
      throw new APIError(0, error.message || 'Network error. Please check your connection.');
    }
    
    throw new APIError(0, 'An unexpected error occurred');
  }
};

// ============= AUTH APIs =============
export const authAPI = {
  signup: async (data: { name: string; email: string; password: string; confirmPassword: string; username: string }) => {
    try {
      const response = await fetch(`${API_BASE_URL}/signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      
      const result = await response.json();
      
      if (!response.ok) {
        throw new APIError(response.status, result.detail || 'Signup failed');
      }
      
      return result;
    } catch (error) {
      if (error instanceof APIError) throw error;
      throw new APIError(0, 'Network error during signup');
    }
  },

  verifyEmail: async (email: string, code: string) => {
    try {
      const response = await fetch(`${API_BASE_URL}/verify-email`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, code }),
      });
      
      const result = await response.json();
      
      if (!response.ok) {
        throw new APIError(response.status, result.detail || 'Verification failed');
      }
      
      return result;
    } catch (error) {
      if (error instanceof APIError) throw error;
      throw new APIError(0, 'Network error during verification');
    }
  },

  login: async (email: string, password: string) => {
    try {
      const response = await fetch(`${API_BASE_URL}/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      
      const result = await response.json();
      
      if (!response.ok) {
        throw new APIError(response.status, result.detail || 'Login failed');
      }
      
      return result;
    } catch (error) {
      if (error instanceof APIError) throw error;
      throw new APIError(0, 'Network error during login');
    }
  },

  getCurrentUser: async () => {
    return authFetch(`${API_BASE_URL}/users/me`);
  },
};

// ============= SESSION APIs =============
export const sessionAPI = {
  createSession: async (data?: { project_id?: number; branch?: string }) => {
    return authFetch(`${API_BASE_URL}/sessions/create`, {
      method: 'POST',
      body: JSON.stringify(data || {}),
    });
  },

  listSessions: async () => {
    return authFetch(`${API_BASE_URL}/sessions`);
  },

  deleteSession: async (sessionId: number) => {
    return authFetch(`${API_BASE_URL}/sessions/${sessionId}`, {
      method: 'DELETE',
    });
  },

  activateSession: async (sessionId: number) => {
    return authFetch(`${API_BASE_URL}/sessions/${sessionId}/activate`, {
      method: 'POST',
    });
  },

  getSuggestions: async (sessionId: number) => {
    return authFetch(`${API_BASE_URL}/sessions/${sessionId}/suggestions`);
  },
  
  applyModifications: async (sessionId: number) => {
    return authFetch(`${API_BASE_URL}/sessions/${sessionId}/apply-modifications`, {
      method: 'POST',
    });
  },
  getSessionCode: async (sessionId: number) => {
  return authFetch(`${API_BASE_URL}/sessions/${sessionId}/code`);
  },
  getMetrics: async (sessionId: number) => {
  return authFetch(`${API_BASE_URL}/sessions/${sessionId}/metrics`);
}
};


// ============= SUBMISSION APIs (NEW) =============
export const submissionAPI = {
  // Code snippet submission
  submitSnippet: async (data: {
  code: string;
  language: string;
  filename: string;
  project_id: number;
  session_id?: number;
}) => {
  let sessionId = data.session_id;
  
  if (!sessionId) {
    const session = await sessionAPI.createSession({ project_id: data.project_id });
    sessionId = session.id;
  }
  
  const result = await authFetch(`${API_BASE_URL}/reviews/submit`, {
    method: 'POST',
    body: JSON.stringify({
      session_id: sessionId,
      type: 'file',
      content: data.code,
      metadata: {
        fileName: data.filename,
        language: data.language,
      },
    }),
  });
  
  return {
    success: true,
    session_id: sessionId,
    ...result,
  };
},

  // Single file upload
  // In api.ts submissionAPI section, update these 3 methods:

submitFile: async (data: {
  file: File;
  project_id: number;
  session_id?: number; // ADD THIS
}) => {
  let sessionId = data.session_id;
  
  if (!sessionId) {
    const session = await sessionAPI.createSession({ project_id: data.project_id });
    sessionId = session.id;
  }
  
  const content = await data.file.text();
  
  const result = await authFetch(`${API_BASE_URL}/reviews/submit`, {
    method: 'POST',
    body: JSON.stringify({
      session_id: sessionId,
      type: 'file',
      content: content,
      metadata: {
        fileName: data.file.name,
        language: data.file.name.split('.').pop() || 'unknown',
      },
    }),
  });
  
  return {
    success: true,
    session_id: sessionId,
    ...result,
  };
},

submitFolder: async (data: {
  files: File[];
  project_id: number;
  selected_files: string[];
  session_id?: number; // ADD THIS
}) => {
  let sessionId = data.session_id;
  
  if (!sessionId) {
    const session = await sessionAPI.createSession({ project_id: data.project_id });
    sessionId = session.id;
  }
  
  const selectedFileObjects = data.files.filter(f => 
    data.selected_files.includes(f.name)
  );
  
  for (const file of selectedFileObjects) {
    const content = await file.text();
    
    await authFetch(`${API_BASE_URL}/reviews/submit`, {
      method: 'POST',
      body: JSON.stringify({
        session_id: sessionId,
        type: 'file',
        content: content,
        metadata: {
          fileName: file.name,
          language: file.name.split('.').pop() || 'unknown',
        },
      }),
    });
  }
  
  return {
    success: true,
    session_id: sessionId,
    files_submitted: selectedFileObjects.length,
  };
},

submitGitHubRepo: async (data: {
  repo_url: string;
  branch: string;
  project_id: number;
  selected_paths?: string[];
  session_id?: number; // ADD THIS
}) => {
  let sessionId = data.session_id;
  
  if (!sessionId) {
    const session = await sessionAPI.createSession({ project_id: data.project_id });
    sessionId = session.id;
  }
  
  const result = await authFetch(`${API_BASE_URL}/reviews/submit`, {
    method: 'POST',
    body: JSON.stringify({
      session_id: sessionId,
      type: 'repo',
      content: data.repo_url,
      metadata: {
        branch: data.branch,
        selected_paths: data.selected_paths,
      },
    }),
  });
  
  return {
    success: true,
    session_id: sessionId,
    ...result,
  };
},
};

// ============= SUGGESTION APIs =============
export const suggestionAPI = {
  acceptSuggestion: async (suggestionId: number) => {
    return authFetch(`${API_BASE_URL}/suggestions/${suggestionId}/accept`, {
      method: 'POST',
    });
  },

  rejectSuggestion: async (suggestionId: number, reason: string, comment?: string) => {
    return authFetch(`${API_BASE_URL}/suggestions/${suggestionId}/reject`, {
      method: 'POST',
      body: JSON.stringify({ reason, comment }),
    });
  },
};

// ============= PEER REVIEWER APIs =============
export const peerAPI = {
  getPeerReviewers: async (sessionId: number) => {
    return authFetch(`${API_BASE_URL}/sessions/${sessionId}/peers`);
  },

  invitePeerReviewer: async (sessionId: number, email: string) => {
    return authFetch(`${API_BASE_URL}/sessions/${sessionId}/peers/invite`, {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  },

  removePeerReviewer: async (sessionId: number, peerId: number) => {
    return authFetch(`${API_BASE_URL}/sessions/${sessionId}/peers/${peerId}`, {
      method: 'DELETE',
    });
  },
};

// ============= WEBSOCKET CONNECTION =============
export const createWebSocketConnection = (sessionId: number) => {
  const token = getAuthToken();
  const wsUrl = `ws://127.0.0.1:8000/ws/${sessionId}${token ? `?token=${token}` : ''}`;
  
  return new WebSocket(wsUrl);
};