export interface User {
  id: string;
  email: string;
  name: string;
}

export interface Session {
  id: string;
  userId: string;
  createdAt: string;
  isActive: boolean;
}

export interface Review {
  id: string;
  sessionId: string;
  type: 'file' | 'folder' | 'repo';
  content: string;
  fileName?: string;
  language?: string;
  createdAt: string;
}

export interface Suggestion {
  id: string;
  reviewId: string;
  code: string;
  suggestion: string;
  line?: number;
  status: 'pending' | 'accepted' | 'rejected';
  rejectionReason?: string;
  createdAt: string;
}

export interface PeerReviewer {
  id: string;
  sessionId: string;
  email: string;
  status: 'pending' | 'accepted';
  invitedAt: string;
  acceptedAt?: string;
}

export interface RejectionReason {
  value: string;
  label: string;
}

export const REJECTION_REASONS: RejectionReason[] = [
  { value: 'incorrect_suggestion', label: 'Incorrect Suggestion' },
  { value: 'not_applicable', label: 'Not Applicable to My Code' },
  { value: 'breaks_functionality', label: 'Would Break Functionality' },
  { value: 'performance_concern', label: 'Performance Concerns' },
  { value: 'style_preference', label: 'Style Preference' },
  { value: 'other', label: 'Other Reason' },
];