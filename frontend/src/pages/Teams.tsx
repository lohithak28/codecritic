import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
// @ts-ignore
import { ArrowLeft, Plus, Users, Settings, MoreVertical, Mail, UserCheck, UserX, Clock, CheckCircle, XCircle, Code, GitBranch } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

const Teams = () => {
  const [newMemberEmail, setNewMemberEmail] = useState('');
  const { toast } = useToast();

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

  const handleAddMember = () => {
    if (!newMemberEmail.trim()) return;
    
    toast({
      title: "Invitation Sent",
      description: `Team invitation sent to ${newMemberEmail}`,
    });
    setNewMemberEmail('');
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
              <Button variant={"outline" as any} size={"sm" as any}>
                <ArrowLeft className="w-4 h-4 mr-2" />
                Back
              </Button>
            </Link>
            <div className="flex items-center space-x-2">
              <Users className="w-6 h-6 text-primary" />
              <h1 className="text-xl font-semibold">Team Lead Dashboard</h1>
            </div>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8">
        <div className="mb-8">
          <h2 className="text-2xl font-bold text-foreground mb-2">Team Lead Dashboard</h2>
          <p className="text-muted-foreground">Review team submissions and manage member performance</p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 mb-8">
          {/* Quick Stats */}
          <Card>
            <CardContent className="p-6">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-blue-100 dark:bg-blue-900/20 rounded-lg">
                  <Users className="w-5 h-5 text-blue-600" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Team Members</p>
                  <p className="text-2xl font-bold">8</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-green-100 dark:bg-green-900/20 rounded-lg">
                  <CheckCircle className="w-5 h-5 text-green-600" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Accepted</p>
                  <p className="text-2xl font-bold">127</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-red-100 dark:bg-red-900/20 rounded-lg">
                  <XCircle className="w-5 h-5 text-red-600" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Rejected</p>
                  <p className="text-2xl font-bold">23</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-yellow-100 dark:bg-yellow-900/20 rounded-lg">
                  <Clock className="w-5 h-5 text-yellow-600" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Avg Time</p>
                  <p className="text-2xl font-bold">2.8h</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Add Members */}
          <div className="lg:col-span-1">
            <Card>
              <CardHeader>
                <CardTitle>Add Team Member</CardTitle>
                <CardDescription>Invite new developers to your team</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="email">Email Address</Label>
                  <Input
                    id="email"
                    type="email"
                    placeholder="developer@company.com"
                    value={newMemberEmail}
                    onChange={(e) => setNewMemberEmail(e.target.value)}
                  />
                </div>
                <Button onClick={handleAddMember} className="w-full">
                  <Plus className="w-4 h-4 mr-2" />
                  Send Invitation
                </Button>
              </CardContent>
            </Card>

            <Card className="mt-6">
              <CardHeader>
                <CardTitle>Team Performance</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div className="flex justify-between items-center">
                    <span className="text-sm">Overall Success Rate</span>
                    <span className="font-bold text-green-600">84.7%</span>
                  </div>
                  <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2">
                    <div className="bg-green-600 h-2 rounded-full" style={{ width: '84.7%' }}></div>
                  </div>
                  <div className="grid grid-cols-2 gap-4 text-sm">
                    <div>
                      <p className="text-muted-foreground">This Month</p>
                      <p className="font-semibold">150 submissions</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Active Members</p>
                      <p className="font-semibold">6/8</p>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Submissions Review */}
          <div className="lg:col-span-2">
            <Card>
              <CardHeader>
                <CardTitle>Code Submissions for Review</CardTitle>
                <CardDescription>Review and approve team member code submissions</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4 max-h-96 overflow-y-auto">
                  {mockSubmissions.map((submission) => (
                    <div key={submission.id} className="border border-border rounded-lg p-4 hover:bg-muted/50 transition-colors">
                      <div className="flex items-start justify-between mb-3">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            <Code className="w-4 h-4 text-muted-foreground" />
                            <h4 className="font-medium">{submission.title}</h4>
                          </div>
                          <p className="text-sm text-muted-foreground mb-2">by {submission.user}</p>
                          <div className="flex items-center gap-4 text-xs text-muted-foreground">
                            <span className="flex items-center gap-1">
                              <GitBranch className="w-3 h-3" />
                              {submission.language}
                            </span>
                            <span>{submission.linesOfCode} lines</span>
                            <span>{submission.submittedAt}</span>
                            <span>Time: {submission.timeSpent}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge variant={
                            (submission.severity === 'critical' ? 'destructive' :
                            submission.severity === 'high' ? 'destructive' :
                            submission.severity === 'medium' ? 'secondary' : 'default') as any
                          }>
                            {submission.severity}
                          </Badge>
                          <Badge variant={
                            (submission.status === 'accepted' ? 'default' :
                            submission.status === 'rejected' ? 'destructive' : 'secondary') as any
                          }>
                            {submission.status}
                          </Badge>
                        </div>
                      </div>
                      
                      {submission.status === 'pending' && (
                        <div className="flex gap-2 pt-2 border-t border-border">
                          <Button size={"sm" as any} onClick={() => handleReviewSubmission(submission.id, 'accept')}>
                            <CheckCircle className="w-4 h-4 mr-1" />
                            Accept
                          </Button>
                          <Button size={"sm" as any} variant={"destructive" as any} onClick={() => handleReviewSubmission(submission.id, 'reject')}>
                            <XCircle className="w-4 h-4 mr-1" />
                            Reject
                          </Button>
                          <Button size={"sm" as any} variant={"outline" as any}>
                            View Code
                          </Button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </main>
    </div>
  );
};

export default Teams;