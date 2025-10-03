// src/services/api.ts
// API service layer for CodeCritic frontend

const API_BASE_URL = 'http://127.0.0.1:8000/api';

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

  const response = await fetch(url, {
    ...options,
    headers,
  });

  if (response.status === 401) {
    // Token expired or invalid
    localStorage.removeItem('token');
    window.location.href = '/login';
    throw new Error('Unauthorized');
  }

  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: 'Unknown error' }));
    throw new Error(error.detail || error.message || 'Request failed');
  }

  return response.json();
};


// ============= AUTH APIs =============

export const authAPI = {
  signup: async (data: { name: string; email: string; password: string; confirmPassword: string; username: string }) => {
    const response = await fetch(`${API_BASE_URL}/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return response.json();
  },

  verifyEmail: async (email: string, code: string) => {
    const response = await fetch(`${API_BASE_URL}/verify-email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, code }),
    });
    return response.json();
  },

  login: async (email: string, password: string) => {
    const response = await fetch(`${API_BASE_URL}/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    return response.json();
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

  activateSession: async (sessionId: number) => {
    return authFetch(`${API_BASE_URL}/sessions/${sessionId}/activate`, {
      method: 'POST',
    });
  },

  getSuggestions: async (sessionId: number) => {
    return authFetch(`${API_BASE_URL}/sessions/${sessionId}/suggestions`);
  },
};


// ============= REVIEW APIs =============

export const reviewAPI = {
  submitReview: async (data: {
    session_id: number;
    type: 'file' | 'folder' | 'repo';
    content: string;
    metadata?: { fileName?: string; language?: string };
  }) => {
    return authFetch(`${API_BASE_URL}/reviews/submit`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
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