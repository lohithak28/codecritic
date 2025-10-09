import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { TrendingUp, FileCode, Users, CheckCircle, XCircle, Clock, AlertTriangle } from 'lucide-react';
import { BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';

const API_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

interface GlobalMetrics {
  overview: {
    total_sessions: number;
    active_sessions: number;
    completed_sessions: number;
    total_files: number;
    peer_reviewers: number;
  };
  suggestions: {
    total: number;
    accepted: number;
    rejected: number;
    pending: number;
    acceptance_rate: number;
  };
  severity_breakdown: {
    critical: number;
    major: number;
    minor: number;
    info: number;
  };
}

const GlobalMetrics: React.FC = () => {
  const [metrics, setMetrics] = useState<GlobalMetrics | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadMetrics();
  }, []);

  const loadMetrics = async () => {
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`${API_URL}/api/metrics/global`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (!response.ok) throw new Error('Failed to load metrics');

      const data = await response.json();
      setMetrics(data);
    } catch (error) {
      console.error('Error loading metrics:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  if (!metrics) {
    return (
      <div className="text-center py-12">
        <p className="text-gray-500">No metrics available</p>
      </div>
    );
  }

  // Prepare data for Suggestion Status Pie Chart
  const suggestionStatusData = [
    { name: 'Accepted', value: metrics.suggestions.accepted, color: '#10b981' },
    { name: 'Rejected', value: metrics.suggestions.rejected, color: '#ef4444' },
    { name: 'Pending', value: metrics.suggestions.pending, color: '#f59e0b' }
  ].filter(item => item.value > 0);

  // Prepare data for Severity Pie Chart
  const severityPieData = [
    { name: 'Critical', value: metrics.severity_breakdown.critical, color: '#dc2626' },
    { name: 'Major', value: metrics.severity_breakdown.major, color: '#f97316' },
    { name: 'Minor', value: metrics.severity_breakdown.minor, color: '#eab308' },
    { name: 'Info', value: metrics.severity_breakdown.info, color: '#3b82f6' }
  ].filter(item => item.value > 0);

  // Prepare data for Severity Bar Chart
  const severityBarData = [
    { category: 'Critical', count: metrics.severity_breakdown.critical },
    { category: 'Major', count: metrics.severity_breakdown.major },
    { category: 'Minor', count: metrics.severity_breakdown.minor },
    { category: 'Info', count: metrics.severity_breakdown.info }
  ].filter(item => item.count > 0);

  return (
    <div className="space-y-6">
      {/* Overview Section */}
      <div>
        <h2 className="text-2xl font-bold mb-4">Overall Performance</h2>
        <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-gray-600">Total Sessions</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between">
                <p className="text-3xl font-bold">{metrics.overview.total_sessions}</p>
                <FileCode className="w-8 h-8 text-blue-500" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-gray-600">Active Sessions</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between">
                <p className="text-3xl font-bold text-green-600">{metrics.overview.active_sessions}</p>
                <Clock className="w-8 h-8 text-green-500" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-gray-600">Total Files</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between">
                <p className="text-3xl font-bold">{metrics.overview.total_files}</p>
                <FileCode className="w-8 h-8 text-purple-500" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-gray-600">Peer Reviewers</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between">
                <p className="text-3xl font-bold">{metrics.overview.peer_reviewers}</p>
                <Users className="w-8 h-8 text-orange-500" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-gray-600">Acceptance Rate</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between">
                <p className="text-3xl font-bold text-blue-600">{metrics.suggestions.acceptance_rate}%</p>
                <TrendingUp className="w-8 h-8 text-blue-500" />
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Suggestions Breakdown */}
      <div>
        <h2 className="text-2xl font-bold mb-4">Suggestions Overview</h2>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-gray-600">Total Suggestions</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between">
                <p className="text-3xl font-bold">{metrics.suggestions.total}</p>
                <AlertTriangle className="w-8 h-8 text-gray-500" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-gray-600">Accepted</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between">
                <p className="text-3xl font-bold text-green-600">{metrics.suggestions.accepted}</p>
                <CheckCircle className="w-8 h-8 text-green-500" />
              </div>
              <p className="text-xs text-gray-500 mt-2">
                {metrics.suggestions.total > 0 
                  ? `${Math.round((metrics.suggestions.accepted / metrics.suggestions.total) * 100)}% of total`
                  : 'N/A'}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-gray-600">Rejected</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between">
                <p className="text-3xl font-bold text-red-600">{metrics.suggestions.rejected}</p>
                <XCircle className="w-8 h-8 text-red-500" />
              </div>
              <p className="text-xs text-gray-500 mt-2">
                {metrics.suggestions.total > 0 
                  ? `${Math.round((metrics.suggestions.rejected / metrics.suggestions.total) * 100)}% of total`
                  : 'N/A'}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-gray-600">Pending</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between">
                <p className="text-3xl font-bold text-yellow-600">{metrics.suggestions.pending}</p>
                <Clock className="w-8 h-8 text-yellow-500" />
              </div>
              <p className="text-xs text-gray-500 mt-2">
                {metrics.suggestions.total > 0 
                  ? `${Math.round((metrics.suggestions.pending / metrics.suggestions.total) * 100)}% of total`
                  : 'N/A'}
              </p>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Charts Section - NEW */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Suggestion Status Pie Chart */}
        <Card>
          <CardHeader>
            <CardTitle>Suggestion Status Distribution</CardTitle>
          </CardHeader>
          <CardContent>
            {suggestionStatusData.length > 0 ? (
              <ResponsiveContainer width="100%" height={300}>
                <PieChart>
                  <Pie
                    data={suggestionStatusData}
                    cx="50%"
                    cy="50%"
                    labelLine={false}
                    label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
                    outerRadius={100}
                    fill="#8884d8"
                    dataKey="value"
                  >
                    {suggestionStatusData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <p className="text-gray-500 text-center py-12">No suggestion data available</p>
            )}
          </CardContent>
        </Card>

        {/* Severity Distribution Pie Chart */}
        <Card>
          <CardHeader>
            <CardTitle>Severity Distribution</CardTitle>
          </CardHeader>
          <CardContent>
            {severityPieData.length > 0 ? (
              <ResponsiveContainer width="100%" height={300}>
                <PieChart>
                  <Pie
                    data={severityPieData}
                    cx="50%"
                    cy="50%"
                    labelLine={false}
                    label={({ name, value, percent }) => `${name}: ${value} (${(percent * 100).toFixed(0)}%)`}
                    outerRadius={100}
                    fill="#8884d8"
                    dataKey="value"
                  >
                    {severityPieData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <p className="text-gray-500 text-center py-12">No severity data available</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Severity Breakdown - Bar Chart */}
      <div>
        <h2 className="text-2xl font-bold mb-4">Issues by Severity</h2>
        
        {/* Cards Row */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
          <Card className="border-l-4 border-l-red-500">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-gray-600">Critical</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-bold text-red-600">{metrics.severity_breakdown.critical}</p>
            </CardContent>
          </Card>

          <Card className="border-l-4 border-l-orange-500">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-gray-600">Major</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-bold text-orange-600">{metrics.severity_breakdown.major}</p>
            </CardContent>
          </Card>

          <Card className="border-l-4 border-l-yellow-500">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-gray-600">Minor</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-bold text-yellow-600">{metrics.severity_breakdown.minor}</p>
            </CardContent>
          </Card>

          <Card className="border-l-4 border-l-blue-500">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-gray-600">Info</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-bold text-blue-600">{metrics.severity_breakdown.info}</p>
            </CardContent>
          </Card>
        </div>

        {/* Bar Chart */}
        <Card>
          <CardHeader>
            <CardTitle>Severity Breakdown (Detailed View)</CardTitle>
          </CardHeader>
          <CardContent>
            {severityBarData.length > 0 ? (
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={severityBarData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="category" />
                  <YAxis allowDecimals={false} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="count" fill="#3b82f6" />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <p className="text-gray-500 text-center py-12">No severity data available</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default GlobalMetrics;