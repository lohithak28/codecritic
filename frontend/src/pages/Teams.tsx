import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ArrowLeft, Plus, Users, AlertCircle, BarChart3, Trash2, Loader2, Crown, UserCheck } from 'lucide-react';
import { PieChart, Pie, Cell, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts';
import { useToast } from '@/hooks/use-toast';
import { teamAPI } from '../services/api';

interface TeamMember {
  id: number;
  user_id: number;
  name: string;
  email: string;
  status: string;
  joined_at: string;
  accepted: number;
  rejected: number;
  total_sessions: number;
  rejection_breakdown?: {  // ADD THIS
    [key: string]: number;
  };
}

interface Team {
  id: number;
  name: string;
  leader: {
    name: string;
    email: string;
  };
}

interface MembershipTeam {
  id: number;
  team_id: number;
  team_name: string;
  leader_name: string;
  leader_email: string;
  status: string;
  joined_at: string;
}
const REJECTION_REASONS: { [key: string]: string } = {
  'incorrect_suggestion': 'Incorrect Suggestion',
  'not_applicable': 'Not Applicable',
  'prefer_current_code': 'Prefer Current Code',
  'style_preference': 'Style Preference',
  'performance_concern': 'Performance Concern',
  'readability_issue': 'Readability Issue',
  'context_missing': 'Missing Context',
  'false_positive': 'False Positive',
};

const REJECTION_COLORS: { [key: string]: string } = {
  'incorrect_suggestion': '#ef4444',
  'not_applicable': '#f97316',
  'prefer_current_code': '#f59e0b',
  'style_preference': '#eab308',
  'performance_concern': '#84cc16',
  'readability_issue': '#22c55e',
  'context_missing': '#10b981',
  'false_positive': '#14b8a6',
};
const Teams: React.FC = () => {
  const [memberCount, setMemberCount] = useState('1');
  const [memberEmails, setMemberEmails] = useState(['']);
  const [showAddMembers, setShowAddMembers] = useState(false);
  const [showAnalytics, setShowAnalytics] = useState<number | null>(null);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [team, setTeam] = useState<Team | null>(null);
  const [membershipTeams, setMembershipTeams] = useState<MembershipTeam[]>([]);
  const [activeTab, setActiveTab] = useState<'myTeam' | 'memberships'>('myTeam');
  const [loading, setLoading] = useState(true);
  const [inviting, setInviting] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    loadAllTeamData();
  }, []);

  const loadAllTeamData = async () => {
    try {
      setLoading(true);
      await Promise.all([
        loadMyTeam(),
        loadMembershipTeams()
      ]);
    } catch (error) {
      console.error('Failed to load team data:', error);
      toast({
        title: "Error",
        description: "Failed to load team data",
        variant: "destructive"
      });
    } finally {
      setLoading(false);
    }
  };

  const loadMyTeam = async () => {
  try {
    // ✅ USE THE NEW ENDPOINT
    const data = await teamAPI.getTeamMembersWithBreakdown();
    setTeam(data.team);
    setTeamMembers(data.members || []);
    
    if (!data.team && membershipTeams.length === 0) {
      setShowAddMembers(true);
    }
  } catch (error: any) {
    console.error('Failed to load my team:', error);
  }
};

  const loadMembershipTeams = async () => {
    try {
      const response = await teamAPI.getMyMemberships();
      setMembershipTeams(response.memberships || []);
    } catch (error: any) {
      console.error('Failed to load memberships:', error);
    }
  };

  const handleMemberCountChange = (value: string) => {
    setMemberCount(value);
    const count = parseInt(value);
    setMemberEmails(Array(count).fill(''));
  };

  const handleEmailChange = (index: number, email: string) => {
    const newEmails = [...memberEmails];
    newEmails[index] = email;
    setMemberEmails(newEmails);
  };

  const handleSendInvitations = async () => {
    const validEmails = memberEmails.filter(email => email.trim() && email.includes('@'));
    
    if (validEmails.length === 0) {
      toast({
        title: "Error",
        description: "Please enter at least one valid email",
        variant: "destructive"
      });
      return;
    }

    try {
      setInviting(true);
      const result = await teamAPI.inviteMembers(validEmails);
      
      if (result.invited.length > 0) {
        toast({
          title: "Invitations Sent",
          description: `Successfully sent ${result.invited.length} invitation(s)`,
        });
      }
      
      if (result.failed.length > 0) {
        const failedMessages = result.failed.map((f: any) => 
          `${f.email}: ${f.reason}`
        ).join('\n');
        
        toast({
          title: "Some Invitations Failed",
          description: failedMessages,
          variant: "destructive"
        });
      }
      
      await loadMyTeam();
      
      setMemberEmails(['']);
      setMemberCount('1');
      setShowAddMembers(false);
      
    } catch (error: any) {
      console.error('Failed to send invitations:', error);
      toast({
        title: "Error",
        description: error.message || "Failed to send invitations",
        variant: "destructive"
      });
    } finally {
      setInviting(false);
    }
  };

  const handleRemoveMember = async (memberId: number) => {
    if (!confirm('Are you sure you want to remove this member?')) {
      return;
    }

    try {
      await teamAPI.removeMember(memberId);
      
      toast({
        title: "Member Removed",
        description: "Team member has been removed successfully",
      });
      
      await loadMyTeam();
      
    } catch (error: any) {
      console.error('Failed to remove member:', error);
      toast({
        title: "Error",
        description: error.message || "Failed to remove member",
        variant: "destructive"
      });
    }
  };

  const toggleAnalytics = (memberId: number) => {
    setShowAnalytics(showAnalytics === memberId ? null : memberId);
  };

  const getAnalyticsData = (member: TeamMember) => {
    return [
      { name: 'Accepted', value: member.accepted, color: '#10b981' },
      { name: 'Rejected', value: member.rejected, color: '#ef4444' }
    ];
  };
  const getRejectionBreakdownData = (member: TeamMember) => {
  if (!member.rejection_breakdown) return [];
  
  return Object.entries(member.rejection_breakdown).map(([reason, count]) => ({
    name: REJECTION_REASONS[reason] || reason,
    value: count,
    color: REJECTION_COLORS[reason] || '#6b7280'
  }));
};
  const calculateSuccessRate = (member: TeamMember) => {
    const total = member.accepted + member.rejected;
    if (total === 0) return 0;
    return Math.round((member.accepted / total) * 100);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="flex items-center gap-2">
          <Loader2 className="w-6 h-6 animate-spin" />
          <span>Loading team data...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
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
              <Users className="w-6 h-6 text-primary" />
              <h1 className="text-xl font-semibold">Team Management</h1>
            </div>
          </div>
          <div className="flex items-center space-x-4">
            {activeTab === 'myTeam' && team && (
              <Button onClick={() => setShowAddMembers(true)} size="sm">
                <Plus className="w-4 h-4 mr-2" />
                Add Members
              </Button>
            )}
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8">
        {/* Tab Navigation */}
        <div className="flex gap-2 mb-6 border-b border-border">
          <button
            onClick={() => setActiveTab('myTeam')}
            className={`px-4 py-2 font-medium border-b-2 transition-colors ${
              activeTab === 'myTeam'
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            <Crown className="w-4 h-4 inline-block mr-2" />
            My Team
          </button>
          <button
            onClick={() => setActiveTab('memberships')}
            className={`px-4 py-2 font-medium border-b-2 transition-colors ${
              activeTab === 'memberships'
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            <UserCheck className="w-4 h-4 inline-block mr-2" />
            Teams I'm In ({membershipTeams.length})
          </button>
        </div>

        {/* Add Members Modal */}
        {showAddMembers && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
            <Card className="w-full max-w-md">
              <CardHeader>
                <CardTitle>Add Team Members</CardTitle>
                <CardDescription>
                  Enter email addresses of team members. They must be registered users.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label>Number of Members</Label>
                  <Select value={memberCount} onValueChange={handleMemberCountChange}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(num => (
                        <SelectItem key={num} value={num.toString()}>{num}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                
                <div className="space-y-3 max-h-64 overflow-y-auto">
                  {memberEmails.map((email, index) => (
                    <div key={index} className="space-y-1">
                      <Label>Email {index + 1}</Label>
                      <Input
                        type="email"
                        placeholder={`developer${index + 1}@company.com`}
                        value={email}
                        onChange={(e) => handleEmailChange(index, e.target.value)}
                      />
                    </div>
                  ))}
                </div>
                
                <div className="flex gap-2 pt-4">
                  <Button 
                    onClick={handleSendInvitations} 
                    className="flex-1"
                    disabled={inviting}
                  >
                    {inviting ? (
                      <>
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        Sending...
                      </>
                    ) : (
                      'Send Invitations'
                    )}
                  </Button>
                  <Button 
                    variant="outline" 
                    onClick={() => setShowAddMembers(false)}
                    disabled={inviting}
                  >
                    Cancel
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {/* My Team Tab */}
        {activeTab === 'myTeam' && (
          <div className="space-y-6">
            <div className="mb-8">
              <h2 className="text-2xl font-bold text-foreground mb-2">
                {team ? team.name : 'Create Your Team'}
              </h2>
              <p className="text-muted-foreground">
                {team 
                  ? `Manage your team members and view their performance metrics. You are the team leader.` 
                  : 'Invite team members to start collaborating on code reviews'}
              </p>
            </div>

            {teamMembers.length === 0 ? (
              <Card>
                <CardContent className="py-12 text-center">
                  <Crown className="w-16 h-16 mx-auto text-muted-foreground mb-4" />
                  <h3 className="text-lg font-semibold mb-2">No Team Members Yet</h3>
                  <p className="text-muted-foreground mb-4">
                    Start by inviting team members to collaborate on code reviews
                  </p>
                  <Button onClick={() => setShowAddMembers(true)}>
                    <Plus className="w-4 h-4 mr-2" />
                    Add Members
                  </Button>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-6">
                <div>
                  <h2 className="text-2xl font-bold text-foreground mb-2">Team Members</h2>
                  <p className="text-muted-foreground">
                    {teamMembers.filter(m => m.status === 'accepted').length} active members, 
                    {' '}{teamMembers.filter(m => m.status === 'pending').length} pending invitations
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {teamMembers.map((member) => (
                    <Card key={member.id} className="hover:shadow-md transition-shadow">
                      <CardHeader className="pb-3">
                        <div className="flex items-center justify-between">
                          <div className="flex-1 min-w-0">
                            <CardTitle className="text-lg truncate">{member.name}</CardTitle>
                            <p className="text-sm text-muted-foreground truncate">{member.email}</p>
                          </div>
                          <Badge variant={member.status === 'accepted' ? 'default' : 'secondary'}>
                            {member.status}
                          </Badge>
                        </div>
                      </CardHeader>
                      <CardContent className="space-y-4">
                        {member.status === 'pending' ? (
                          <div className="text-center py-4">
                            <AlertCircle className="w-8 h-8 mx-auto text-yellow-500 mb-2" />
                            <p className="text-sm text-muted-foreground">
                              Waiting for member to accept invitation
                            </p>
                            <p className="text-xs text-muted-foreground mt-1">
                              Invited: {new Date(member.joined_at).toLocaleDateString()}
                            </p>
                          </div>
                        ) : (
                          <>
                            {showAnalytics === member.id && (
  <div className="space-y-4">
    <div className="grid grid-cols-2 gap-4">
      {/* Accepted vs Rejected Pie Chart */}
      <div className="h-32">
        <h4 className="text-sm font-medium mb-2 text-center">Status</h4>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={getAnalyticsData(member)}
              cx="50%"
              cy="50%"
              innerRadius={20}
              outerRadius={40}
              dataKey="value"
            >
              {getAnalyticsData(member).map((entry, index) => (
                <Cell key={`cell-${index}`} fill={entry.color} />
              ))}
            </Pie>
            <Tooltip />
          </PieChart>
        </ResponsiveContainer>
      </div>

      {/* Rejection Reasons Pie Chart */}
      <div className="h-32">
        <h4 className="text-sm font-medium mb-2 text-center">Rejection Reasons</h4>
        <ResponsiveContainer width="100%" height="100%">
          {getRejectionBreakdownData(member).length > 0 ? (
            <PieChart>
              <Pie
                data={getRejectionBreakdownData(member)}
                cx="50%"
                cy="50%"
                innerRadius={20}
                outerRadius={40}
                dataKey="value"
              >
                {getRejectionBreakdownData(member).map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip />
            </PieChart>
          ) : (
            <div className="flex items-center justify-center h-full text-xs text-muted-foreground">
              No rejections
            </div>
          )}
        </ResponsiveContainer>
      </div>
    </div>

    {/* Rejection Reasons Bar Chart */}
    {getRejectionBreakdownData(member).length > 0 && (
      <div className="h-48">
        <h4 className="text-sm font-medium mb-2 text-center">Rejection Breakdown</h4>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={getRejectionBreakdownData(member)}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis 
              dataKey="name" 
              tick={{ fontSize: 8 }} 
              angle={-45}
              textAnchor="end"
              height={60}
            />
            <YAxis tick={{ fontSize: 10 }} allowDecimals={false} />
            <Tooltip />
            <Bar dataKey="value">
              {getRejectionBreakdownData(member).map((entry, index) => (
                <Cell key={`cell-${index}`} fill={entry.color} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    )}

    {/* Stats Cards */}
    <div className="grid grid-cols-2 gap-4 text-sm">
      <div className="text-center p-2 bg-green-50 dark:bg-green-900/20 rounded">
        <p className="font-semibold text-green-600">{member.accepted}</p>
        <p className="text-xs text-muted-foreground">Accepted</p>
      </div>
      <div className="text-center p-2 bg-red-50 dark:bg-red-900/20 rounded">
        <p className="font-semibold text-red-600">{member.rejected}</p>
        <p className="text-xs text-muted-foreground">Rejected</p>
      </div>
    </div>
    <div className="text-center p-2 bg-blue-50 dark:bg-blue-900/20 rounded">
      <p className="font-semibold text-blue-600">{member.total_sessions}</p>
      <p className="text-xs text-muted-foreground">Total Sessions</p>
    </div>
    <div className="text-center">
      <p className="text-xs text-muted-foreground">
        Success Rate: <span className="font-medium text-foreground">
          {calculateSuccessRate(member)}%
        </span>
      </p>
    </div>
  </div>
)}
                            
                            {!showAnalytics || showAnalytics !== member.id ? (
                              <div className="grid grid-cols-3 gap-2 text-center text-sm">
                                <div>
                                  <p className="font-semibold text-green-600">{member.accepted}</p>
                                  <p className="text-xs text-muted-foreground">Accepted</p>
                                </div>
                                <div>
                                  <p className="font-semibold text-red-600">{member.rejected}</p>
                                  <p className="text-xs text-muted-foreground">Rejected</p>
                                </div>
                                <div>
                                  <p className="font-semibold text-blue-600">{member.total_sessions}</p>
                                  <p className="text-xs text-muted-foreground">Sessions</p>
                                </div>
                              </div>
                            ) : null}
                          </>
                        )}
                        
                        <div className="flex gap-2 pt-2">
                          {member.status === 'accepted' && (
                            <Button 
                              size="sm" 
                              variant={showAnalytics === member.id ? "default" : "outline"} 
                              className="flex-1"
                              onClick={() => toggleAnalytics(member.id)}
                            >
                              <BarChart3 className="w-4 h-4 mr-1" />
                              {showAnalytics === member.id ? 'Hide' : 'Analytics'}
                            </Button>
                          )}
                          <Button 
                            size="sm" 
                            variant="destructive" 
                            onClick={() => handleRemoveMember(member.id)}
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                        <p className="text-xs text-muted-foreground text-center">
                          {member.status === 'pending' ? 'Invited' : 'Joined'}: {new Date(member.joined_at).toLocaleDateString()}
                        </p>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Teams I'm In Tab */}
        {activeTab === 'memberships' && (
          <div className="space-y-6">
            <div className="mb-8">
              <h2 className="text-2xl font-bold text-foreground mb-2">
                Teams I'm a Member Of
              </h2>
              <p className="text-muted-foreground">
                View teams where you've been invited as a member
              </p>
            </div>

            {membershipTeams.length === 0 ? (
              <Card>
                <CardContent className="py-12 text-center">
                  <UserCheck className="w-16 h-16 mx-auto text-muted-foreground mb-4" />
                  <h3 className="text-lg font-semibold mb-2">Not a Member of Any Team</h3>
                  <p className="text-muted-foreground">
                    You haven't been invited to any teams yet
                  </p>
                </CardContent>
              </Card>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {membershipTeams.map((membership) => (
                  <Card key={membership.id} className="hover:shadow-md transition-shadow">
                    <CardHeader>
                      <div className="flex items-center justify-between">
                        <CardTitle className="text-lg">{membership.team_name}</CardTitle>
                        <Badge variant={membership.status === 'accepted' ? 'default' : 'secondary'}>
                          {membership.status}
                        </Badge>
                      </div>
                      <CardDescription>
                        Led by {membership.leader_name}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <div className="space-y-2">
                        <div className="flex items-center text-sm">
                          <Crown className="w-4 h-4 mr-2 text-yellow-500" />
                          <span className="text-muted-foreground">Team Leader:</span>
                          <span className="ml-auto font-medium">{membership.leader_name}</span>
                        </div>
                        <div className="flex items-center text-sm">
                          <UserCheck className="w-4 h-4 mr-2 text-blue-500" />
                          <span className="text-muted-foreground">Status:</span>
                          <span className="ml-auto font-medium capitalize">{membership.status}</span>
                        </div>
                      </div>
                      
                      <div className="pt-2 border-t border-border">
                        <p className="text-xs text-muted-foreground">
                          {membership.status === 'pending' ? 'Invited' : 'Joined'}: {new Date(membership.joined_at).toLocaleDateString()}
                        </p>
                      </div>

                      <div className="text-sm text-muted-foreground">
                        <p className="truncate">
                          Contact: {membership.leader_email}
                        </p>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
};

export default Teams;