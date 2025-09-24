import React from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ArrowLeft, TrendingUp, TrendingDown, Clock, CheckCircle, XCircle, AlertTriangle } from 'lucide-react';

const Analytics = () => {
  const teamMembers = [
    {
      name: 'Alice Johnson',
      email: 'alice@example.com',
      severity: { high: 2, medium: 5, low: 8 },
      accepted: 89,
      rejected: 11,
      timeSpent: '32h',
      performance: 'excellent'
    },
    {
      name: 'Bob Smith',
      email: 'bob@example.com',
      severity: { high: 1, medium: 3, low: 6 },
      accepted: 92,
      rejected: 8,
      timeSpent: '28h',
      performance: 'excellent'
    },
    {
      name: 'Carol Davis',
      email: 'carol@example.com',
      severity: { high: 4, medium: 7, low: 4 },
      accepted: 75,
      rejected: 25,
      timeSpent: '45h',
      performance: 'good'
    },
    {
      name: 'David Wilson',
      email: 'david@example.com',
      severity: { high: 6, medium: 8, low: 3 },
      accepted: 68,
      rejected: 32,
      timeSpent: '52h',
      performance: 'needs improvement'
    }
  ];

  const getPerformanceColor = (performance: string) => {
    switch (performance) {
      case 'excellent': return 'text-green-600';
      case 'good': return 'text-yellow-600';
      case 'needs improvement': return 'text-red-600';
      default: return 'text-muted-foreground';
    }
  };

  const getSeverityColor = (type: string) => {
    switch (type) {
      case 'high': return 'bg-red-100 text-red-700';
      case 'medium': return 'bg-yellow-100 text-yellow-700';
      case 'low': return 'bg-green-100 text-green-700';
      default: return 'bg-gray-100 text-gray-700';
    }
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border bg-card">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center space-x-4">
            <Link to="/teams">
              <Button variant="outline" size="sm">
                <ArrowLeft className="w-4 h-4 mr-2" />
                Back to Teams
              </Button>
            </Link>
            <div className="flex items-center space-x-2">
              <TrendingUp className="w-6 h-6 text-primary" />
              <h1 className="text-xl font-semibold">Team Analytics</h1>
            </div>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8">
        {/* Overview Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
          <Card>
            <CardContent className="p-6 text-center">
              <CheckCircle className="w-8 h-8 mx-auto mb-2 text-green-600" />
              <div className="text-2xl font-bold text-green-600">83%</div>
              <div className="text-sm text-muted-foreground">Average Acceptance</div>
            </CardContent>
          </Card>
          
          <Card>
            <CardContent className="p-6 text-center">
              <XCircle className="w-8 h-8 mx-auto mb-2 text-red-600" />
              <div className="text-2xl font-bold text-red-600">17%</div>
              <div className="text-sm text-muted-foreground">Average Rejection</div>
            </CardContent>
          </Card>
          
          <Card>
            <CardContent className="p-6 text-center">
              <Clock className="w-8 h-8 mx-auto mb-2 text-blue-600" />
              <div className="text-2xl font-bold text-blue-600">39h</div>
              <div className="text-sm text-muted-foreground">Average Time Spent</div>
            </CardContent>
          </Card>
          
          <Card>
            <CardContent className="p-6 text-center">
              <AlertTriangle className="w-8 h-8 mx-auto mb-2 text-yellow-600" />
              <div className="text-2xl font-bold text-yellow-600">42</div>
              <div className="text-sm text-muted-foreground">Total Issues Found</div>
            </CardContent>
          </Card>
        </div>

        {/* Team Member Details */}
        <Card>
          <CardHeader>
            <CardTitle>Team Member Performance</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-6">
              {teamMembers.map((member, index) => (
                <div key={index} className="border border-border rounded-lg p-6">
                  {/* Member Header */}
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center space-x-3">
                      <div className="w-10 h-10 bg-primary rounded-full flex items-center justify-center">
                        <span className="text-primary-foreground font-medium">
                          {member.name.split(' ').map(n => n[0]).join('')}
                        </span>
                      </div>
                      <div>
                        <div className="font-semibold">{member.name}</div>
                        <div className="text-sm text-muted-foreground">{member.email}</div>
                      </div>
                    </div>
                    
                    <div className={`text-sm font-medium ${getPerformanceColor(member.performance)}`}>
                      {member.performance.charAt(0).toUpperCase() + member.performance.slice(1)}
                    </div>
                  </div>

                  {/* Stats Grid */}
                  <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                    {/* Code Severity */}
                    <div className="space-y-2">
                      <div className="text-sm font-medium text-muted-foreground">Code Severity</div>
                      <div className="space-y-1">
                        <div className="flex items-center justify-between">
                          <span className={`text-xs px-2 py-1 rounded ${getSeverityColor('high')}`}>
                            High
                          </span>
                          <span className="text-sm font-medium">{member.severity.high}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className={`text-xs px-2 py-1 rounded ${getSeverityColor('medium')}`}>
                            Medium
                          </span>
                          <span className="text-sm font-medium">{member.severity.medium}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className={`text-xs px-2 py-1 rounded ${getSeverityColor('low')}`}>
                            Low
                          </span>
                          <span className="text-sm font-medium">{member.severity.low}</span>
                        </div>
                      </div>
                    </div>

                    {/* Accepted */}
                    <div className="text-center">
                      <div className="text-sm font-medium text-muted-foreground mb-1">Accepted</div>
                      <div className="text-2xl font-bold text-green-600">{member.accepted}%</div>
                      <div className="flex items-center justify-center mt-1">
                        <TrendingUp className="w-3 h-3 text-green-600 mr-1" />
                        <span className="text-xs text-green-600">+2%</span>
                      </div>
                    </div>

                    {/* Rejected */}
                    <div className="text-center">
                      <div className="text-sm font-medium text-muted-foreground mb-1">Rejected</div>
                      <div className="text-2xl font-bold text-red-600">{member.rejected}%</div>
                      <div className="flex items-center justify-center mt-1">
                        <TrendingDown className="w-3 h-3 text-red-600 mr-1" />
                        <span className="text-xs text-red-600">-1%</span>
                      </div>
                    </div>

                    {/* Time Spent */}
                    <div className="text-center">
                      <div className="text-sm font-medium text-muted-foreground mb-1">Time Spent</div>
                      <div className="text-2xl font-bold text-blue-600">{member.timeSpent}</div>
                      <div className="text-xs text-muted-foreground mt-1">This week</div>
                    </div>

                    {/* Performance Trend */}
                    <div className="text-center">
                      <div className="text-sm font-medium text-muted-foreground mb-1">Trend</div>
                      <div className="flex items-center justify-center space-x-1">
                        {member.performance === 'excellent' ? (
                          <TrendingUp className="w-6 h-6 text-green-600" />
                        ) : member.performance === 'good' ? (
                          <div className="w-6 h-6 border-2 border-yellow-600 rounded" />
                        ) : (
                          <TrendingDown className="w-6 h-6 text-red-600" />
                        )}
                      </div>
                      <div className="text-xs text-muted-foreground mt-1">
                        {member.performance === 'excellent' ? 'Improving' : 
                         member.performance === 'good' ? 'Stable' : 'Declining'}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  );
};

export default Analytics;