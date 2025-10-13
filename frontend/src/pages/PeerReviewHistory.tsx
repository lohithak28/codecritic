// Create this as: frontend/src/pages/PeerReviewHistory.tsx

import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { 
  ArrowLeft, 
  Clock, 
  CheckCircle, 
  XCircle, 
  Users, 
  FileCode,
  TrendingUp,
  LogOut,
  RefreshCw,
  Loader2,
  Eye
} from 'lucide-react';

const API_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

interface PeerReview {
  peer_review_id: number;
  session_id: number;
  session_name: string;
  owner: {
    id: number;
    username: string;
    email: string;
    name: string;
  };
  branch: string;
  status: string;
  total_suggestions: number;
  pending_suggestions: number;
  reviewed_by_me: number;
  accepted_at: string;
  last_activity: string;
}

interface PeerReviewStats {
  total_reviews: number;
  active_reviews: number;
  completed_reviews: number;
  total_suggestions_reviewed: number;
  suggestions_accepted: number;
  suggestions_rejected: number;
  acceptance_rate: number;
}

const PeerReviewHistory: React.FC = () => {
  const navigate = useNavigate();
  const [activeReviews, setActiveReviews] = useState<PeerReview[]>([]);
  const [completedReviews, setCompletedReviews] = useState<PeerReview[]>([]);
  const [stats, setStats] = useState<PeerReviewStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [leavingSession, setLeavingSession] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState<'active' | 'completed'>('active');

  useEffect(() => {
    loadPeerReviews();
    loadStats();
  }, []);

  const loadPeerReviews = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem('token');
      const response = await fetch(`${API_URL}/api/peer-reviews/my-reviews`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (!response.ok) throw new Error('Failed to load reviews');

      const data = await response.json();
      setActiveReviews(data.active_reviews || []);
      setCompletedReviews(data.completed_reviews || []);
    } catch (error) {
      console.error('Error loading peer reviews:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadStats = async () => {
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`${API_URL}/api/peer-reviews/stats`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (!response.ok) throw new Error('Failed to load stats');

      const data = await response.json();
      setStats(data);
    } catch (error) {
      console.error('Error loading stats:', error);
    }
  };

  const handleLeaveReview = async (peerReviewId: number) => {
    if (!confirm('Are you sure you want to leave this review session?')) {
      return;
    }

    try {
      setLeavingSession(peerReviewId);
      const token = localStorage.getItem('token');
      const response = await fetch(`${API_URL}/api/peer-reviews/${peerReviewId}/leave`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (!response.ok) throw new Error('Failed to leave review');

      await loadPeerReviews();
      await loadStats();
    } catch (error) {
      console.error('Error leaving review:', error);
      alert('Failed to leave review');
    } finally {
      setLeavingSession(null);
    }
  };

  const handleRejoinReview = async (peerReviewId: number) => {
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`${API_URL}/api/peer-reviews/${peerReviewId}/rejoin`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (!response.ok) throw new Error('Failed to rejoin review');

      await loadPeerReviews();
      await loadStats();
    } catch (error) {
      console.error('Error rejoining review:', error);
      alert('Failed to rejoin review');
    }
  };

  const handleViewReview = (sessionId: number) => {
  navigate(`/peer-review-session/${sessionId}`);  // ✅ Goes to peer reviewer page
};

  const ReviewCard: React.FC<{ review: PeerReview; showLeaveButton: boolean }> = ({ 
    review, 
    showLeaveButton 
  }) => (
    <Card className="hover:shadow-md transition-shadow">
      <CardHeader>
        <div className="flex items-start justify-between">
          <div className="flex-1">
            <CardTitle className="text-lg">{review.session_name}</CardTitle>
            <CardDescription className="mt-1">
              by {review.owner.name} • Branch: {review.branch}
            </CardDescription>
          </div>
          <Badge variant={review.status === 'active' ? 'default' : 'secondary'}>
            {review.status}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-3 gap-4 text-center">
          <div>
            <p className="text-2xl font-bold text-blue-600">{review.total_suggestions}</p>
            <p className="text-xs text-muted-foreground">Total</p>
          </div>
          <div>
            <p className="text-2xl font-bold text-yellow-600">{review.pending_suggestions}</p>
            <p className="text-xs text-muted-foreground">Pending</p>
          </div>
          <div>
            <p className="text-2xl font-bold text-green-600">{review.reviewed_by_me}</p>
            <p className="text-xs text-muted-foreground">By Me</p>
          </div>
        </div>

        <div className="text-xs text-muted-foreground space-y-1">
          <p>Accepted: {new Date(review.accepted_at).toLocaleDateString()}</p>
          <p>Last Activity: {new Date(review.last_activity).toLocaleDateString()}</p>
        </div>

        <div className="flex gap-2">
          <Button
            size="sm"
            className="flex-1"
            onClick={() => handleViewReview(review.session_id)}
          >
            <Eye className="w-4 h-4 mr-1" />
            View Review
          </Button>
          {showLeaveButton && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => handleLeaveReview(review.peer_review_id)}
              disabled={leavingSession === review.peer_review_id}
            >
              {leavingSession === review.peer_review_id ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <LogOut className="w-4 h-4 mr-1" />
                  Leave
                </>
              )}
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border bg-card">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center space-x-4">
            <Button variant="outline" size="sm" onClick={() => navigate('/dashboard')}>
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back
            </Button>
            <div className="flex items-center space-x-2">
              <Users className="w-6 h-6 text-primary" />
              <h1 className="text-xl font-semibold">My Peer Reviews</h1>
            </div>
          </div>
          <Button variant="outline" size="sm" onClick={() => {
            loadPeerReviews();
            loadStats();
          }}>
            <RefreshCw className="w-4 h-4 mr-2" />
            Refresh
          </Button>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8">
        {/* Statistics Cards */}
        {stats && (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
            <Card>
              <CardHeader className="pb-3">
                <CardDescription>Total Reviews</CardDescription>
                <CardTitle className="text-3xl">{stats.total_reviews}</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-3">
                <CardDescription>Active Reviews</CardDescription>
                <CardTitle className="text-3xl text-blue-600">{stats.active_reviews}</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-3">
                <CardDescription>Suggestions Reviewed</CardDescription>
                <CardTitle className="text-3xl text-green-600">
                  {stats.total_suggestions_reviewed}
                </CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-3">
                <CardDescription>Acceptance Rate</CardDescription>
                <CardTitle className="text-3xl text-purple-600">
                  {stats.acceptance_rate}%
                </CardTitle>
              </CardHeader>
            </Card>
          </div>
        )}

        {/* Tabs */}
        <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as 'active' | 'completed')}>
          <TabsList className="mb-6">
            <TabsTrigger value="active">
              <Clock className="w-4 h-4 mr-2" />
              Active ({activeReviews.length})
            </TabsTrigger>
            <TabsTrigger value="completed">
              <CheckCircle className="w-4 h-4 mr-2" />
              Completed ({completedReviews.length})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="active">
            {activeReviews.length === 0 ? (
              <Card>
                <CardContent className="py-12 text-center">
                  <Clock className="w-16 h-16 mx-auto text-muted-foreground mb-4" />
                  <h3 className="text-lg font-semibold mb-2">No Active Reviews</h3>
                  <p className="text-muted-foreground">
                    You don't have any active peer review sessions
                  </p>
                </CardContent>
              </Card>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {activeReviews.map((review) => (
                  <ReviewCard key={review.peer_review_id} review={review} showLeaveButton={true} />
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="completed">
            {completedReviews.length === 0 ? (
              <Card>
                <CardContent className="py-12 text-center">
                  <CheckCircle className="w-16 h-16 mx-auto text-muted-foreground mb-4" />
                  <h3 className="text-lg font-semibold mb-2">No Completed Reviews</h3>
                  <p className="text-muted-foreground">
                    You haven't completed any peer reviews yet
                  </p>
                </CardContent>
              </Card>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {completedReviews.map((review) => (
                  <ReviewCard key={review.peer_review_id} review={review} showLeaveButton={false} />
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
};

export default PeerReviewHistory;