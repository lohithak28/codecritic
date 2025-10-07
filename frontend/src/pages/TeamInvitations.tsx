//TeamInvitations.tsx
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ArrowLeft, Check, X, Mail, Users, Clock, Loader2, AlertCircle } from 'lucide-react';
import { teamAPI } from '../services/api';

interface TeamInvitation {
  id: number;
  team_id: number;
  team_name: string;
  leader_name: string;
  leader_email: string;
  invited_at: string;
}

const TeamInvitations: React.FC = () => {
  const navigate = useNavigate();
  const [invitations, setInvitations] = useState<TeamInvitation[]>([]);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<number | null>(null);
  const [toastMessage, setToastMessage] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  useEffect(() => {
    loadInvitations();
  }, []);

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToastMessage({ message, type });
    setTimeout(() => setToastMessage(null), 3000);
  };

  const loadInvitations = async () => {
    try {
      setLoading(true);
      const data = await teamAPI.getInvitations();
      setInvitations(data.invitations || []);
    } catch (error: any) {
      console.error('Failed to load invitations:', error);
      showToast(error.message || 'Failed to load invitations', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleAccept = async (invitationId: number) => {
    try {
      setProcessingId(invitationId);
      await teamAPI.acceptInvitation(invitationId);
      
      showToast("You've successfully joined the team!", 'success');
      
      // Remove from list
      setInvitations(prev => prev.filter(inv => inv.id !== invitationId));
      
      // Optionally redirect to teams page after acceptance
      setTimeout(() => {
        navigate('/teams');
      }, 1500);
      
    } catch (error: any) {
      console.error('Failed to accept invitation:', error);
      showToast(error.message || 'Failed to accept invitation', 'error');
    } finally {
      setProcessingId(null);
    }
  };

  const handleReject = async (invitationId: number) => {
    if (!confirm('Are you sure you want to decline this invitation?')) {
      return;
    }

    try {
      setProcessingId(invitationId);
      await teamAPI.rejectInvitation(invitationId);
      
      showToast("You've declined the team invitation", 'success');
      
      // Remove from list
      setInvitations(prev => prev.filter(inv => inv.id !== invitationId));
      
    } catch (error: any) {
      console.error('Failed to reject invitation:', error);
      showToast(error.message || 'Failed to reject invitation', 'error');
    } finally {
      setProcessingId(null);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="flex items-center gap-2">
          <Loader2 className="w-6 h-6 animate-spin" />
          <span>Loading invitations...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Toast Notification */}
      {toastMessage && (
        <div className={`fixed bottom-4 right-4 p-4 rounded-lg shadow-lg ${
          toastMessage.type === 'error' ? 'bg-red-500' : 'bg-green-500'
        } text-white z-50`}>
          <div className="flex items-center gap-2">
            <AlertCircle className="w-5 h-5" />
            <span>{toastMessage.message}</span>
            <button onClick={() => setToastMessage(null)} className="ml-4 text-white hover:text-gray-200">×</button>
          </div>
        </div>
      )}

      {/* Header */}
      <header className="border-b border-border bg-card">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center space-x-4">
            <Button variant="outline" size="sm" onClick={() => navigate('/dashboard')}>
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to Dashboard
            </Button>
            <div className="flex items-center space-x-2">
              <Mail className="w-6 h-6 text-primary" />
              <h1 className="text-xl font-semibold">Team Invitations</h1>
            </div>
          </div>
          <Badge variant="secondary" className="text-sm">
            {invitations.length} {invitations.length === 1 ? 'Invitation' : 'Invitations'}
          </Badge>
        </div>
      </header>

      {/* Main Content */}
      <main className="container mx-auto px-4 py-8 max-w-4xl">
        <div className="mb-8">
          <h2 className="text-2xl font-bold text-foreground mb-2">Pending Team Invitations</h2>
          <p className="text-muted-foreground">
            Review and respond to team invitations you've received
          </p>
        </div>

        {invitations.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center">
              <Mail className="w-16 h-16 mx-auto text-muted-foreground mb-4" />
              <h3 className="text-lg font-semibold mb-2">No Pending Invitations</h3>
              <p className="text-muted-foreground mb-4">
                You don't have any team invitations at the moment
              </p>
              <Button onClick={() => navigate('/dashboard')}>
                Go to Dashboard
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            {invitations.map((invitation) => (
              <Card key={invitation.id} className="hover:shadow-md transition-shadow">
                <CardHeader>
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <CardTitle className="text-lg flex items-center gap-2">
                        <Users className="w-5 h-5 text-primary" />
                        {invitation.team_name}
                      </CardTitle>
                      <CardDescription className="mt-2">
                        Invited by <span className="font-medium text-foreground">{invitation.leader_name}</span>
                        <span className="text-xs ml-1">({invitation.leader_email})</span>
                      </CardDescription>
                    </div>
                    <Badge variant="outline" className="flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {new Date(invitation.invited_at).toLocaleDateString()}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    <div className="p-3 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg">
                      <div className="flex items-start gap-2">
                        <AlertCircle className="w-4 h-4 text-blue-600 dark:text-blue-400 mt-0.5" />
                        <p className="text-sm text-blue-800 dark:text-blue-300">
                          You've been invited to join <strong>{invitation.team_name}</strong>. 
                          By accepting, you'll be able to collaborate on code reviews with your team members.
                        </p>
                      </div>
                    </div>

                    <div className="flex gap-3">
                      <Button
                        onClick={() => handleAccept(invitation.id)}
                        disabled={processingId === invitation.id}
                        className="flex-1 bg-green-600 hover:bg-green-700"
                      >
                        {processingId === invitation.id ? (
                          <>
                            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                            Accepting...
                          </>
                        ) : (
                          <>
                            <Check className="w-4 h-4 mr-2" />
                            Accept Invitation
                          </>
                        )}
                      </Button>
                      <Button
                        variant="destructive"
                        onClick={() => handleReject(invitation.id)}
                        disabled={processingId === invitation.id}
                        className="flex-1"
                      >
                        {processingId === invitation.id ? (
                          <>
                            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                            Declining...
                          </>
                        ) : (
                          <>
                            <X className="w-4 h-4 mr-2" />
                            Decline
                          </>
                        )}
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </main>
    </div>
  );
};

export default TeamInvitations;