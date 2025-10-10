// src/services/api.ts
const API_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";
const API_BASE_URL = `${API_URL}/api`;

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

// Helper for authenticated requests (Using the provided implementation)
const authFetch = async (url: string, options: RequestInit = {}) => {
  const token = getAuthToken();

  const headers = {
    'Content-Type': 'application/json',
    ...(token && { Authorization: `Bearer ${token}` }),
    ...((options.headers as any) || {}),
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
        // Handle common FastAPI error structure { "detail": "message" }
        errorDetail = errorData.detail || errorData.message || JSON.stringify(errorData);
      } catch (e) {
        errorDetail = response.statusText || `Request failed with status ${response.status}`;
      }

      throw new APIError(response.status, errorDetail);
    }

    // Handle 204 No Content response
    if (response.status === 204 || response.headers.get('content-length') === '0') {
      return {};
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
  // ... (Auth API methods remain the same)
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
  // ... (Session API methods remain the same)
  createSession: async (data?: { project_id?: number; branch?: string }) => {
    return authFetch(`${API_BASE_URL}/sessions/create`, {
      method: 'POST',
      body: JSON.stringify(data || {}),
    });
  },
  getSuggestionsWithReviewers: async (sessionId: number) => {
    const token = localStorage.getItem('token');
    const response = await fetch(`${API_URL}/api/sessions/${sessionId}/suggestions-with-reviewers`, {
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });
    if (!response.ok) throw new Error('Failed to load suggestions');
    return response.json();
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
  
  // New/Modified endpoint methods
  applyModifications: async (sessionId: number, fileId: number, acceptedSuggestions: any[], rejectedSuggestions: any[]) => {
    return authFetch(`${API_BASE_URL}/sessions/${sessionId}/apply-modifications`, {
      method: 'POST',
      body: JSON.stringify({ file_id: fileId, accepted_suggestions: acceptedSuggestions, rejected_suggestions: rejectedSuggestions }),
    });
  },

  getSessionCode: async (sessionId: number) => {
    return authFetch(`${API_BASE_URL}/sessions/${sessionId}/code`);
  },

  getMetrics: async (sessionId: number) => {
    return authFetch(`${API_BASE_URL}/sessions/${sessionId}/metrics`);
  }
};


// ============= SUBMISSION APIs (COMPLETED) =============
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
  submitFile: async (data: {
    file: File;
    project_id: number;
    session_id?: number;
  }) => {
    let sessionId = data.session_id;
    
    if (!sessionId) {
      const session = await sessionAPI.createSession({ project_id: data.project_id });
      sessionId = session.id;
    }
    
    // NOTE: This assumes the file is small enough to read into memory and send via JSON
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

  // Folder/Multiple files submission (Uses multiple calls to /reviews/submit)
  // In services/api.ts - Update the submitFolder method
submitFolder: async (data: {
  files: File[];
  project_id: number;
  session_id: number;
}) => {
  const token = getAuthToken();
  const formData = new FormData();
  
  formData.append('project_id', data.project_id.toString());
  formData.append('branch', 'main');
  formData.append('session_id', data.session_id.toString());

  // Add all files with their paths
  data.files.forEach(file => {
    const path = (file as any).webkitRelativePath || file.name;
    formData.append('files', file, path);
  });

  const response = await fetch(`${API_BASE_URL}/reviews/start-folder`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      // Don't set Content-Type for FormData - browser will set it with boundary
    },
    body: formData
  });

  if (!response.ok) {
    const errorData = await response.json();
    throw new APIError(response.status, errorData.detail || 'Folder upload failed');
  }

  return response.json();
},

  // GitHub repository submission
  submitGitHubRepo: async (data: {
    repo_url: string;
    branch?: string;
    project_id?: number;
    session_id: number;
  }) => {
    const token = getAuthToken();
    
    // Use the dedicated GitHub endpoint
    const response = await fetch(`${API_BASE_URL}/reviews/start-github`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        repo_url: data.repo_url,
        branch: data.branch || 'main',
        session_id: data.session_id
      })
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new APIError(response.status, errorData.detail || 'Failed to submit GitHub repository');
    }

    return response.json();
  },

  // Preview folder files (used by frontend to show selectable files)
  previewFolderFiles: async (fileList: File[] | FileList) => {
    try {
      const formData = new FormData();
      Array.from(fileList as any).forEach((f: File) => formData.append('files', f));
      const token = getAuthToken();
      const response = await fetch(`${API_BASE_URL}/reviews/preview-folder`, {
        method: 'POST',
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: formData,
      });
      if (!response.ok) return { files: [] };
      return response.json();
    } catch (e) {
      return { files: [] };
    }
  },

  // List files in a GitHub repo (used by GitHubSubmit)
  getGitHubFiles: async (repoUrl: string, branch = 'main') => {
    return authFetch(`${API_BASE_URL}/reviews/github-files?repo=${encodeURIComponent(repoUrl)}&branch=${encodeURIComponent(branch)}`);
  }
};


// ============= SUGGESTION APIs =============
export const suggestionAPI = {
  acceptSuggestion: async (suggestionId: number) => {
    return authFetch(`${API_BASE_URL}/suggestions/${suggestionId}/accept`, {
      method: 'POST',
      body: JSON.stringify({}) // Explicitly send empty body if backend expects JSON POST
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
  const wsUrl = `ws://${API_URL}/ws/${sessionId}${token ? `?token=${token}` : ''}`;
  
  return new WebSocket(wsUrl);

};

// Invitation APIs (frontend convenience wrapper)
export const invitationAPI = {
  getUserInvitations: async () => {
    return authFetch(`${API_BASE_URL}/invitations`);
  },

  invitePeerReviewer: async (sessionId: number, email: string, continueToNext: boolean = false) => {
    return authFetch(`${API_BASE_URL}/sessions/${sessionId}/peers/invite`, {
      method: 'POST',
      body: JSON.stringify({ email, continue_to_next: continueToNext }),
    });
  },
};
// Add at the end of api.ts

// ============= TEAM APIs =============
export const teamAPI = {
  inviteMembers: async (emails: string[]) => {
    return authFetch(`${API_BASE_URL}/teams/invite`, {
      method: 'POST',
      body: JSON.stringify({ emails })
    });
  },

  getMyTeam: async () => {
    return authFetch(`${API_BASE_URL}/teams/my-team`);
  },

  getInvitations: async () => {
    return authFetch(`${API_BASE_URL}/teams/invitations`);
  },
  getTeamMembersWithBreakdown: async () => {
    return authFetch(`${API_BASE_URL}/teams/members`);
  },
  acceptInvitation: async (invitationId: number) => {
    return authFetch(`${API_BASE_URL}/teams/invitations/${invitationId}/accept`, {
      method: 'POST'
    });
  },

  rejectInvitation: async (invitationId: number) => {
    return authFetch(`${API_BASE_URL}/teams/invitations/${invitationId}/reject`, {
      method: 'POST'
    });
  },
  
  removeMember: async (memberId: number) => {
    return authFetch(`${API_BASE_URL}/teams/members/${memberId}`, {
      method: 'DELETE'
    });
  },
  async getMyMemberships() {
    const response = await fetch(`${API_URL}/api/teams/my-memberships`, {
      headers: {
        'Authorization': `Bearer ${localStorage.getItem('token')}`
      }
    });
    
    if (!response.ok) {
      throw new Error('Failed to fetch memberships');
    }
    
    return response.json();
  },
  getMemberMetrics: async (userId: number) => {
    return authFetch(`${API_BASE_URL}/teams/members/${userId}/metrics`);
  }
};