import { useState, useEffect } from 'react';
import { Session, Review, Suggestion, PeerReviewer, User } from 'src/types/dashboard';

const STORAGE_KEYS = {
  SESSIONS: 'codecritic_sessions',
  REVIEWS: 'codecritic_reviews',
  SUGGESTIONS: 'codecritic_suggestions',
  PEER_REVIEWERS: 'codecritic_peer_reviewers',
  CURRENT_USER: 'codecritic_current_user',
  ACTIVE_SESSION: 'codecritic_active_session',
};

export const useDashboardStore = () => {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [peerReviewers, setPeerReviewers] = useState<PeerReviewer[]>([]);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);

  useEffect(() => {
    loadFromStorage();
  }, []);

  const loadFromStorage = () => {
    const storedSessions = localStorage.getItem(STORAGE_KEYS.SESSIONS);
    const storedReviews = localStorage.getItem(STORAGE_KEYS.REVIEWS);
    const storedSuggestions = localStorage.getItem(STORAGE_KEYS.SUGGESTIONS);
    const storedPeerReviewers = localStorage.getItem(STORAGE_KEYS.PEER_REVIEWERS);
    const storedUser = localStorage.getItem(STORAGE_KEYS.CURRENT_USER);
    const storedActiveSession = localStorage.getItem(STORAGE_KEYS.ACTIVE_SESSION);

    if (storedSessions) setSessions(JSON.parse(storedSessions));
    if (storedReviews) setReviews(JSON.parse(storedReviews));
    if (storedSuggestions) setSuggestions(JSON.parse(storedSuggestions));
    if (storedPeerReviewers) setPeerReviewers(JSON.parse(storedPeerReviewers));
    if (storedUser) setCurrentUser(JSON.parse(storedUser));
    if (storedActiveSession) setActiveSessionId(storedActiveSession);
  };

  const saveToStorage = (key: string, data: any) => {
    localStorage.setItem(key, JSON.stringify(data));
  };

  const createSession = () => {
    const newSession: Session = {
      id: crypto.randomUUID(),
      userId: currentUser?.id || '',
      createdAt: new Date().toISOString(),
      isActive: true,
    };

    const updatedSessions = sessions.map(s => ({ ...s, isActive: false }));
    const allSessions = [...updatedSessions, newSession];
    
    setSessions(allSessions);
    setActiveSessionId(newSession.id);
    saveToStorage(STORAGE_KEYS.SESSIONS, allSessions);
    saveToStorage(STORAGE_KEYS.ACTIVE_SESSION, newSession.id);
    
    return newSession;
  };

  const setActiveSession = (sessionId: string) => {
    const updatedSessions = sessions.map(s => ({
      ...s,
      isActive: s.id === sessionId,
    }));
    setSessions(updatedSessions);
    setActiveSessionId(sessionId);
    saveToStorage(STORAGE_KEYS.SESSIONS, updatedSessions);
    saveToStorage(STORAGE_KEYS.ACTIVE_SESSION, sessionId);
  };

  const addReview = (review: Omit<Review, 'id' | 'createdAt'>) => {
    const newReview: Review = {
      ...review,
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
    };
    const updatedReviews = [...reviews, newReview];
    setReviews(updatedReviews);
    saveToStorage(STORAGE_KEYS.REVIEWS, updatedReviews);
    return newReview;
  };

  const addSuggestions = (reviewId: string, suggestionsData: Array<Omit<Suggestion, 'id' | 'reviewId' | 'createdAt' | 'status'>>) => {
    const newSuggestions: Suggestion[] = suggestionsData.map(s => ({
      ...s,
      id: crypto.randomUUID(),
      reviewId,
      status: 'pending' as const,
      createdAt: new Date().toISOString(),
    }));
    const updatedSuggestions = [...suggestions, ...newSuggestions];
    setSuggestions(updatedSuggestions);
    saveToStorage(STORAGE_KEYS.SUGGESTIONS, updatedSuggestions);
    return newSuggestions;
  };

  const updateSuggestionStatus = (suggestionId: string, status: 'accepted' | 'rejected', rejectionReason?: string) => {
    const updatedSuggestions = suggestions.map(s =>
      s.id === suggestionId ? { ...s, status, rejectionReason } : s
    );
    setSuggestions(updatedSuggestions);
    saveToStorage(STORAGE_KEYS.SUGGESTIONS, updatedSuggestions);
  };

  const invitePeerReviewer = (sessionId: string, email: string) => {
    const newPeerReviewer: PeerReviewer = {
      id: crypto.randomUUID(),
      sessionId,
      email,
      status: 'pending',
      invitedAt: new Date().toISOString(),
    };
    const updatedPeerReviewers = [...peerReviewers, newPeerReviewer];
    setPeerReviewers(updatedPeerReviewers);
    saveToStorage(STORAGE_KEYS.PEER_REVIEWERS, updatedPeerReviewers);
    return newPeerReviewer;
  };

  const removePeerReviewer = (reviewerId: string) => {
    const updatedPeerReviewers = peerReviewers.filter(pr => pr.id !== reviewerId);
    setPeerReviewers(updatedPeerReviewers);
    saveToStorage(STORAGE_KEYS.PEER_REVIEWERS, updatedPeerReviewers);
  };

  const initializeUser = (user: User) => {
    setCurrentUser(user);
    saveToStorage(STORAGE_KEYS.CURRENT_USER, user);
  };

  return {
    sessions,
    reviews,
    suggestions,
    peerReviewers,
    currentUser,
    activeSessionId,
    createSession,
    setActiveSession,
    addReview,
    addSuggestions,
    updateSuggestionStatus,
    invitePeerReviewer,
    removePeerReviewer,
    initializeUser,
  };
};