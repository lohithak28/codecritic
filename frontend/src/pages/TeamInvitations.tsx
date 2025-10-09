import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ArrowLeft, Check, X, Mail, Users, Clock, Loader2, AlertCircle, Code } from 'lucide-react';

const API_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";
const API_BASE = `${API_URL}/api`;

interface PeerInvitation {
  id: number;
  session_id: number;
  session_name: string;
  inviter: {
    id: number;
    username: string;
    email: string;
  };
  invited_at: string;
  status: string;
}

interface TeamInvitation {
  id: number;
  team_id: number;
  team_name: string;
  leader_name: string;
  leader_email: string;
  invited_at: string;
}

const TeamInvitations = () => {
  const navigate = useNavigate();
  const [peerInvitations, setPeerInvitations] = useState<PeerInvitation[]>([]);
  const [teamInvitations, setTeamInvitations] = useState<TeamInvitation[]>([]);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [activeTab, setActiveTab] = useState<'peer' | 'team'>('peer');

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToastMessage({ message, type });
    setTimeout(() => setToastMessage(null), 3000);
  };

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) {
      showToast('Please log in to view invitations', 'error');
      setTimeout(() => navigate('/login?redirect=/invitations'), 1500);
      return;
    }
    loadAllInvitations();
  }, [navigate]);

  const loadAllInvitations = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem('token');
      
      // Load peer invitations
      const peerResponse = await fetch(`${API_BASE}/peer-invitations`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      // Load team invitations
      const teamResponse = await fetch(`${API_BASE}/teams/invitations`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      if (!peerResponse.ok || !teamResponse.ok) {
        if (peerResponse.status === 401 || teamResponse.status === 401) {
          showToast('Session expired. Please log in again', 'error');
          setTimeout(() => navigate('/login?redirect=/invitations'), 1500);
          return;
        }
        throw new Error('Failed to load invitations');
      }

      const peerData = await peerResponse.json();
      const teamData = await teamResponse.json();
      
      console.log('Peer invitations:', peerData);
      console.log('Team invitations:', teamData);
      
      setPeerInvitations(peerData.invitations || []);
      setTeamInvitations(teamData.invitations || []);

      // Auto-switch to tab with invitations
      if ((peerData.invitations || []).length === 0 && (teamData.invitations || []).length > 0) {
        setActiveTab('team');
      }
    } catch (error) {
      console.error('Failed to load invitations:', error);
      showToast(error.message || 'Failed to load invitations', 'error');
    } finally {
      setLoading(false);
    }
  };

  // Peer invitation handlers
  const handleAcceptPeer = async (invitationId: number) => {
    try {
      setProcessingId(`peer-${invitationId}`);
      const token = localStorage.getItem('token');
      
      const response = await fetch(`${API_BASE}/peer-invitations/${invitationId}/accept`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) throw new Error('Failed to accept invitation');
      
      const data = await response.json();
      showToast("You've accepted the peer review invitation!", 'success');
      
      setPeerInvitations(prev => prev.filter(inv => inv.id !== invitationId));
      
      setTimeout(() => {
        navigate(`/review/${data.session_id}`);
      }, 1500);
      
    } catch (error) {
      console.error('Failed to accept peer invitation:', error);
      showToast(error.message || 'Failed to accept invitation', 'error');
    } finally {
      setProcessingId(null);
    }
  };

  const handleRejectPeer = async (invitationId: number) => {
    if (!confirm('Are you sure you want to decline this peer review invitation?')) {
      return;
    }

    try {
      setProcessingId(`peer-${invitationId}`);
      const token = localStorage.getItem('token');
      
      const response = await fetch(`${API_BASE}/peer-invitations/${invitationId}/reject`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) throw new Error('Failed to reject invitation');
      
      showToast("You've declined the peer review invitation", 'success');
      setPeerInvitations(prev => prev.filter(inv => inv.id !== invitationId));
      
    } catch (error) {
      console.error('Failed to reject peer invitation:', error);
      showToast(error.message || 'Failed to reject invitation', 'error');
    } finally {
      setProcessingId(null);
    }
  };

  // Team invitation handlers
  const handleAcceptTeam = async (invitationId: number) => {
    try {
      setProcessingId(`team-${invitationId}`);
      const token = localStorage.getItem('token');
      
      const response = await fetch(`${API_BASE}/teams/invitations/${invitationId}/accept`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) throw new Error('Failed to accept invitation');
      
      showToast("You've successfully joined the team!", 'success');
      setTeamInvitations(prev => prev.filter(inv => inv.id !== invitationId));
      
      setTimeout(() => {
        navigate('/teams');
      }, 1500);
      
    } catch (error) {
      console.error('Failed to accept team invitation:', error);
      showToast(error.message || 'Failed to accept invitation', 'error');
    } finally {
      setProcessingId(null);
    }
  };

  const handleRejectTeam = async (invitationId: number) => {
    if (!confirm('Are you sure you want to decline this team invitation?')) {
      return;
    }

    try {
      setProcessingId(`team-${invitationId}`);
      const token = localStorage.getItem('token');
      
      const response = await fetch(`${API_BASE}/teams/invitations/${invitationId}/reject`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) throw new Error('Failed to reject invitation');
      
      showToast("You've declined the team invitation", 'success');
      setTeamInvitations(prev => prev.filter(inv => inv.id !== invitationId));
      
    } catch (error) {
      console.error('Failed to reject team invitation:', error);
      showToast(error.message || 'Failed to reject invitation', 'error');
    } finally {
      setProcessingId(null);
    }
  };

  const totalCount = peerInvitations.length + teamInvitations.length;

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="flex items-center gap-2">
          <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
          <span className="text-gray-600">Loading invitations...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {toastMessage && (
        <div className={`fixed bottom-4 right-4 p-4 rounded-lg shadow-lg ${
          toastMessage.type === 'error' ? 'bg-red-500' : 'bg-green-500'
        } text-white z-50 animate-in slide-in-from-right`}>
          <div className="flex items-center gap-2">
            <AlertCircle className="w-5 h-5" />
            <span>{toastMessage.message}</span>
            <button onClick={() => setToastMessage(null)} className="ml-4 text-white hover:text-gray-200 text-xl">×</button>
          </div>
        </div>
      )}

      <header className="border-b bg-white shadow-sm">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center space-x-4">
            <Button variant="outline" size="sm" onClick={() => navigate('/dashboard')}>
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to Dashboard
            </Button>
            <div className="flex items-center space-x-2">
              <Mail className="w-6 h-6 text-blue-600" />
              <h1 className="text-xl font-semibold text-gray-800">All Invitations</h1>
            </div>
          </div>
          <Badge variant="secondary" className="text-sm">
            {totalCount} Total {totalCount === 1 ? 'Invitation' : 'Invitations'}
          </Badge>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8 max-w-4xl">
        <div className="mb-8">
          <h2 className="text-2xl font-bold text-gray-800 mb-2">Your Invitations</h2>
          <p className="text-gray-600">
            Review and respond to peer review and team invitations
          </p>
        </div>

        <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as 'peer' | 'team')} className="w-full">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="peer" className="flex items-center gap-2">
              <Code className="w-4 h-4" />
              Peer Reviews ({peerInvitations.length})
            </TabsTrigger>
            <TabsTrigger value="team" className="flex items-center gap-2">
              <Users className="w-4 h-4" />
              Teams ({teamInvitations.length})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="peer" className="mt-6">
            {peerInvitations.length === 0 ? (
              <Card className="shadow-md">
                <CardContent className="py-12 text-center">
                  <Code className="w-16 h-16 mx-auto text-gray-400 mb-4" />
                  <h3 className="text-lg font-semibold text-gray-800 mb-2">No Peer Review Invitations</h3>
                  <p className="text-gray-600 mb-4">
                    You don't have any peer review invitations at the moment
                  </p>
                  <Button onClick={() => navigate('/dashboard')} className="bg-blue-600 hover:bg-blue-700">
                    Go to Dashboard
                  </Button>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-4">
                {peerInvitations.map((invitation) => (
                  <Card key={invitation.id} className="hover:shadow-lg transition-shadow bg-white border border-gray-200">
                    <CardHeader>
                      <div className="flex items-start justify-between">
                        <div className="flex-1">
                          <CardTitle className="text-lg flex items-center gap-2 text-gray-800">
                            <Code className="w-5 h-5 text-blue-600" />
                            {invitation.session_name}
                          </CardTitle>
                          <CardDescription className="mt-2 text-gray-600">
                            Invited by <span className="font-medium text-gray-800">{invitation.inviter.username}</span>
                            <span className="text-xs ml-1 text-gray-500">({invitation.inviter.email})</span>
                          </CardDescription>
                        </div>
                        <Badge variant="outline" className="flex items-center gap-1 text-gray-600 border-gray-300">
                          <Clock className="w-3 h-3" />
                          {new Date(invitation.invited_at).toLocaleDateString()}
                        </Badge>
                      </div>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-4">
                        <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg">
                          <div className="flex items-start gap-2">
                            <AlertCircle className="w-4 h-4 text-blue-600 mt-0.5 flex-shrink-0" />
                            <p className="text-sm text-blue-800">
                              You've been invited to review code in <strong>Session #{invitation.session_id}</strong>. 
                              Accept to view the code and provide feedback.
                            </p>
                          </div>
                        </div>

                        <div className="flex gap-3">
                          <Button
                            onClick={() => handleAcceptPeer(invitation.id)}
                            disabled={processingId === `peer-${invitation.id}`}
                            className="flex-1 bg-green-600 hover:bg-green-700 text-white"
                          >
                            {processingId === `peer-${invitation.id}` ? (
                              <>
                                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                Accepting...
                              </>
                            ) : (
                              <>
                                <Check className="w-4 h-4 mr-2" />
                                Accept & Review
                              </>
                            )}
                          </Button>
                          <Button
                            variant="destructive"
                            onClick={() => handleRejectPeer(invitation.id)}
                            disabled={processingId === `peer-${invitation.id}`}
                            className="flex-1 bg-red-600 hover:bg-red-700"
                          >
                            {processingId === `peer-${invitation.id}` ? (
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
          </TabsContent>

          <TabsContent value="team" className="mt-6">
            {teamInvitations.length === 0 ? (
              <Card className="shadow-md">
                <CardContent className="py-12 text-center">
                  <Users className="w-16 h-16 mx-auto text-gray-400 mb-4" />
                  <h3 className="text-lg font-semibold text-gray-800 mb-2">No Team Invitations</h3>
                  <p className="text-gray-600 mb-4">
                    You don't have any team invitations at the moment
                  </p>
                  <Button onClick={() => navigate('/dashboard')} className="bg-blue-600 hover:bg-blue-700">
                    Go to Dashboard
                  </Button>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-4">
                {teamInvitations.map((invitation) => (
                  <Card key={invitation.id} className="hover:shadow-lg transition-shadow bg-white border border-gray-200">
                    <CardHeader>
                      <div className="flex items-start justify-between">
                        <div className="flex-1">
                          <CardTitle className="text-lg flex items-center gap-2 text-gray-800">
                            <Users className="w-5 h-5 text-blue-600" />
                            {invitation.team_name}
                          </CardTitle>
                          <CardDescription className="mt-2 text-gray-600">
                            Invited by <span className="font-medium text-gray-800">{invitation.leader_name}</span>
                            <span className="text-xs ml-1 text-gray-500">({invitation.leader_email})</span>
                          </CardDescription>
                        </div>
                        <Badge variant="outline" className="flex items-center gap-1 text-gray-600 border-gray-300">
                          <Clock className="w-3 h-3" />
                          {new Date(invitation.invited_at).toLocaleDateString()}
                        </Badge>
                      </div>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-4">
                        <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg">
                          <div className="flex items-start gap-2">
                            <AlertCircle className="w-4 h-4 text-blue-600 mt-0.5 flex-shrink-0" />
                            <p className="text-sm text-blue-800">
                              You've been invited to join <strong>{invitation.team_name}</strong>. 
                              By accepting, you'll be able to collaborate on code reviews with your team members.
                            </p>
                          </div>
                        </div>

                        <div className="flex gap-3">
                          <Button
                            onClick={() => handleAcceptTeam(invitation.id)}
                            disabled={processingId === `team-${invitation.id}`}
                            className="flex-1 bg-green-600 hover:bg-green-700 text-white"
                          >
                            {processingId === `team-${invitation.id}` ? (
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
                            onClick={() => handleRejectTeam(invitation.id)}
                            disabled={processingId === `team-${invitation.id}`}
                            className="flex-1 bg-red-600 hover:bg-red-700"
                          >
                            {processingId === `team-${invitation.id}` ? (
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
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
};

export default TeamInvitations;