import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ArrowLeft, Plus, Users, Settings, MoreVertical, Mail, UserCheck, UserX, Clock, CheckCircle, XCircle, Code, GitBranch, BarChart3, Trash2 } from 'lucide-react';
import { PieChart, Pie, Cell, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts';
import { useToast } from '@/hooks/use-toast';

const Teams = () => {
  const [memberCount, setMemberCount] = useState('1');
  const [memberEmails, setMemberEmails] = useState(['']);
  const [showAddMembers, setShowAddMembers] = useState(true); // Show modal by default
  const [showAnalytics, setShowAnalytics] = useState<number | null>(null);
  const [teamMembers, setTeamMembers] = useState([
    {
      id: 1,
      name: 'John Doe',
      email: 'john@company.com',
      status: 'active',
      accepted: 12,
      rejected: 3,
      timeSpent: '24.5h',
      joinedAt: '2024-01-10'
    },
    {
      id: 2,
      name: 'Jane Smith',
      email: 'jane@company.com',
      status: 'active',
      accepted: 18,
      rejected: 2,
      timeSpent: '31.2h',
      joinedAt: '2024-01-08'
    },
    {
      id: 3,
      name: 'Mike Johnson',
      email: 'mike@company.com',
      status: 'pending',
      accepted: 0,
      rejected: 0,
      timeSpent: '0h',
      joinedAt: '2024-01-15'
    }
  ]);
  const { toast } = useToast();
  
  const teamLeadEmail = 'teamlead@company.com';

  const mockSubmissions = [
    {
      id: 1,
      user: 'John Doe',
      title: 'Login Authentication Fix',
      language: 'JavaScript',
      submittedAt: '2024-01-15 14:30',
      status: 'pending',
      linesOfCode: 45,
      severity: 'medium',
      timeSpent: '2.5h'
    },
    {
      id: 2,
      user: 'Jane Smith',
      title: 'Database Query Optimization',
      language: 'Python',
      submittedAt: '2024-01-15 12:15',
      status: 'accepted',
      linesOfCode: 78,
      severity: 'low',
      timeSpent: '1.2h'
    },
    {
      id: 3,
      user: 'Mike Johnson',
      title: 'API Response Handler',
      language: 'TypeScript',
      submittedAt: '2024-01-15 10:45',
      status: 'rejected',
      linesOfCode: 32,
      severity: 'high',
      timeSpent: '3.1h'
    },
    {
      id: 4,
      user: 'Sarah Wilson',
      title: 'React Component Refactor',
      language: 'JSX',
      submittedAt: '2024-01-14 16:20',
      status: 'accepted',
      linesOfCode: 156,
      severity: 'low',
      timeSpent: '4.0h'
    },
    {
      id: 5,
      user: 'David Brown',
      title: 'Security Vulnerability Fix',
      language: 'Java',
      submittedAt: '2024-01-14 11:30',
      status: 'pending',
      linesOfCode: 89,
      severity: 'critical',
      timeSpent: '5.5h'
    }
  ];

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

  const handleSendInvitations = () => {
    const validEmails = memberEmails.filter(email => email.trim());
    if (validEmails.length === 0) return;
    const nextId = teamMembers.length ? Math.max(...teamMembers.map(m => m.id)) + 1 : 1;
    const newMembers = validEmails.map((email, i) => ({
      id: nextId + i,
      name: `Developer ${nextId + i}`,
      email,
      status: 'active',
      accepted: Math.floor(Math.random() * 20) + 1,
      rejected: Math.floor(Math.random() * 5),
      timeSpent: (Math.random() * 40 + 5).toFixed(1) + 'h',
      joinedAt: new Date().toISOString().slice(0, 10)
    }));
    setTeamMembers(prev => [...prev, ...newMembers]);
    toast({
      title: "Invitations Sent",
      description: `Team invitations sent to ${validEmails.length} members`,
    });
    setMemberEmails(['']);
    setMemberCount('1');
    setShowAddMembers(false);
  };
  // Simulate acceptance for pending members
  const handleAcceptMember = (memberId: number) => {
    setTeamMembers(prev => prev.map(m => m.id === memberId ? {
      ...m,
      status: 'active',
      accepted: Math.floor(Math.random() * 20) + 1,
      rejected: Math.floor(Math.random() * 5),
      timeSpent: (Math.random() * 40 + 5).toFixed(1) + 'h'
    } : m));
    toast({
      title: "Member Accepted",
      description: "Team member has accepted the invitation.",
    });
  };

  const handleRemoveMember = (memberId: number) => {
    setTeamMembers(prev => prev.filter(member => member.id !== memberId));
    toast({
      title: "Member Removed",
      description: "Team member has been removed successfully",
    });
  };

  const toggleAnalytics = (memberId: number) => {
    setShowAnalytics(showAnalytics === memberId ? null : memberId);
  };

  const getAnalyticsData = (member: any) => {
    return [
      { name: 'Accepted', value: member.accepted, color: '#10b981' },
      { name: 'Rejected', value: member.rejected, color: '#ef4444' }
    ];
  };

  const getTimeData = (member: any) => {
    return [
      { name: 'Time Spent', hours: parseFloat(member.timeSpent.replace('h', '')) }
    ];
  };

  const handleReviewSubmission = (id: number, action: 'accept' | 'reject') => {
    toast({
      title: `Submission ${action}ed`,
      description: `Code submission has been ${action}ed successfully`,
    });
  };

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
              <h1 className="text-xl font-semibold">Team Lead Dashboard</h1>
            </div>
          </div>
          <div className="flex items-center space-x-4">
            <div className="text-sm text-muted-foreground">
              Team Lead: <span className="font-medium text-foreground">{teamLeadEmail}</span>
            </div>
            <Button onClick={() => setShowAddMembers(true)} size="sm">
              <Plus className="w-4 h-4 mr-2" />
              Add Members
            </Button>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8">
        <div className="mb-8">
          <h2 className="text-2xl font-bold text-foreground mb-2">Team Lead Dashboard</h2>
          <p className="text-muted-foreground">Review team submissions and manage member performance</p>
        </div>


        {/* Add Members Modal */}
        {showAddMembers && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
            <Card className="w-full max-w-md">
              <CardHeader>
                <CardTitle>Add Team Members</CardTitle>
                <CardDescription>Select number of members and enter their emails</CardDescription>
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
                  <Button onClick={handleSendInvitations} className="flex-1">
                    Send Invitations
                  </Button>
                  <Button variant="outline" onClick={() => setShowAddMembers(false)}>
                    Cancel
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Team Members List */}
        <div className="space-y-6">
          <div>
            <h2 className="text-2xl font-bold text-foreground mb-2">Team Members</h2>
            <p className="text-muted-foreground">Manage your team members and view their analytics</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {teamMembers.map((member) => (
              <Card key={member.id} className="hover:shadow-md transition-shadow">
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <CardTitle className="text-lg">{member.name}</CardTitle>
                      <p className="text-sm text-muted-foreground">{member.email}</p>
                    </div>
                    <Badge variant={member.status === 'active' ? 'default' : 'secondary'}>
                      {member.status}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  {/* All members are active, show analytics/remove immediately */}
                  {showAnalytics === member.id && (
                    <div className="space-y-4">
                      <div className="grid grid-cols-2 gap-4">
                        <div className="h-32">
                          <h4 className="text-sm font-medium mb-2 text-center">Submissions</h4>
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
                        <div className="h-32">
                          <h4 className="text-sm font-medium mb-2 text-center">Time Spent</h4>
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={getTimeData(member)}>
                              <CartesianGrid strokeDasharray="3 3" />
                              <XAxis dataKey="name" hide />
                              <YAxis hide />
                              <Tooltip />
                              <Bar dataKey="hours" fill="#3b82f6" />
                            </BarChart>
                          </ResponsiveContainer>
                        </div>
                      </div>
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
                        <p className="font-semibold text-blue-600">{member.timeSpent}</p>
                        <p className="text-xs text-muted-foreground">Time Spent</p>
                      </div>
                      <div className="text-center">
                        <p className="text-xs text-muted-foreground">
                          Success Rate: <span className="font-medium text-foreground">
                            {Math.round((member.accepted / (member.accepted + member.rejected)) * 100)}%
                          </span>
                        </p>
                      </div>
                    </div>
                  )}
                  <div className="flex gap-2 pt-2">
                    <Button 
                      size="sm" 
                      variant={showAnalytics === member.id ? "default" : "outline"} 
                      className="flex-1"
                      onClick={() => toggleAnalytics(member.id)}
                    >
                      <BarChart3 className="w-4 h-4 mr-1" />
                      Analytics
                    </Button>
                    <Button 
                      size="sm" 
                      variant="destructive" 
                      onClick={() => handleRemoveMember(member.id)}
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                  <p className="text-xs text-muted-foreground text-center">
                    Joined: {member.joinedAt}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
};

export default Teams;