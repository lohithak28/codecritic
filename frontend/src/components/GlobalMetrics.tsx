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

interface ErrorMetric {
  error_code?: string;
  count: number;
}

const GlobalMetrics: React.FC = () => {
  const [metrics, setMetrics] = useState<GlobalMetrics | null>(null);
  const [rejectionMetrics, setRejectionMetrics] = useState<ErrorMetric[]>([]);
  const [loading, setLoading] = useState(true);
  const [rejectionLoading, setRejectionLoading] = useState(true);
  const [acceptanceMetrics, setAcceptanceMetrics] = useState<ErrorMetric[]>([]);
  const [acceptanceLoading, setAcceptanceLoading] = useState(true);

  useEffect(() => {
  loadMetrics();
  loadRejectionMetrics();
  loadAcceptanceMetrics();  // ✅ ADD THIS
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
  const loadAcceptanceMetrics = async () => {
  try {
    const token = localStorage.getItem('token');
    const response = await fetch(`${API_URL}/api/metrics/accepted-by-error-type?days=30`, {
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });

    if (!response.ok) throw new Error('Failed to load acceptance metrics');

    const data = await response.json();
    setAcceptanceMetrics(data.acceptance_counts || []);
  } catch (error) {
    console.error('Error loading acceptance metrics:', error);
  } finally {
    setAcceptanceLoading(false);
  }
};

  const loadRejectionMetrics = async () => {
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`${API_URL}/api/metrics/rejected-by-error-type?days=30`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (!response.ok) throw new Error('Failed to load rejection metrics');

      const data = await response.json();
      setRejectionMetrics(data.rejection_counts || []);
    } catch (error) {
      console.error('Error loading rejection metrics:', error);
    } finally {
      setRejectionLoading(false);
    }
  };

  const getErrorColor = (errorType: string): string => {
    const colors: Record<string, string> = {
      'SYNTAX_ERROR': '#dc2626',
      'NULL_POINTER': '#f97316',
      'MEMORY_LEAK': '#b91c1c',
      'PERFORMANCE': '#f59e0b',
      'SECURITY': '#7c3aed',
      'UNUSED_VARIABLE': '#eab308',
      'TYPE_ERROR': '#ec4899',
      'LOGIC_ERROR': '#ef4444',
      'STYLE_ISSUE': '#06b6d4',
      'DOCUMENTATION': '#10b981',
    };
    return colors[errorType] || '#94a3b8';
  };

  const formatErrorType = (errorType: string): string => {
    return errorType
      .replace(/_/g, ' ')
      .toLowerCase()
      .replace(/\b\w/g, l => l.toUpperCase());
  };

  const rejectionBarData = rejectionMetrics.map(err => ({
    error_type: formatErrorType(err.error_code || ''),
    count: err.count,
    fill: getErrorColor(err.error_code || '')
  }));
  const acceptanceBarData = acceptanceMetrics.map(err => ({
  error_type: formatErrorType(err.error_code || ''),
  count: err.count,
  fill: getErrorColor(err.error_code || '')
}));

const totalAcceptances = acceptanceMetrics.reduce((sum, e) => sum + e.count, 0);

  const totalRejections = rejectionMetrics.reduce((sum, e) => sum + e.count, 0);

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

  const suggestionStatusData = [
    { name: 'Accepted', value: metrics.suggestions.accepted, color: '#10b981' },
    { name: 'Rejected', value: metrics.suggestions.rejected, color: '#ef4444' },
    { name: 'Pending', value: metrics.suggestions.pending, color: '#f59e0b' }
  ].filter(item => item.value > 0);

  const severityPieData = [
    { name: 'Critical', value: metrics.severity_breakdown.critical, color: '#dc2626' },
    { name: 'Major', value: metrics.severity_breakdown.major, color: '#f97316' },
    { name: 'Minor', value: metrics.severity_breakdown.minor, color: '#eab308' },
    { name: 'Info', value: metrics.severity_breakdown.info, color: '#3b82f6' }
  ].filter(item => item.value > 0);

  const severityBarData = [
    { category: 'Critical', count: metrics.severity_breakdown.critical, fill: '#dc2626' },
    { category: 'Major', count: metrics.severity_breakdown.major, fill: '#f97316' },
    { category: 'Minor', count: metrics.severity_breakdown.minor, fill: '#eab308' },
    { category: 'Info', count: metrics.severity_breakdown.info, fill: '#3b82f6' }
  ].filter(item => item.count > 0);

  return (
    <div className="space-y-6">
      {/* Overview Section */}
      <div>
        <h2 className="text-2xl font-bold mb-4 text-gray-800">Overall Performance</h2>
        <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
          <Card className="hover:shadow-lg transition-shadow">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-gray-600">Total Sessions</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between">
                <p className="text-3xl font-bold text-gray-800">{metrics.overview.total_sessions}</p>
                <FileCode className="w-8 h-8 text-blue-500" />
              </div>
            </CardContent>
          </Card>

          <Card className="hover:shadow-lg transition-shadow">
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

          <Card className="hover:shadow-lg transition-shadow">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-gray-600">Total Files</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between">
                <p className="text-3xl font-bold text-purple-600">{metrics.overview.total_files}</p>
                <FileCode className="w-8 h-8 text-purple-500" />
              </div>
            </CardContent>
          </Card>

          <Card className="hover:shadow-lg transition-shadow">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-gray-600">Peer Reviewers</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between">
                <p className="text-3xl font-bold text-orange-600">{metrics.overview.peer_reviewers}</p>
                <Users className="w-8 h-8 text-orange-500" />
              </div>
            </CardContent>
          </Card>

          <Card className="hover:shadow-lg transition-shadow">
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

      {/* ============================================================================ */}
      {/* ✅ REJECTED SUGGESTIONS BY ERROR TYPE */}
      {/* ============================================================================ */}
      <div>
        <h2 className="text-2xl font-bold mb-4 text-gray-800">Rejected Suggestions by Error Type</h2>
        <Card className="hover:shadow-lg transition-shadow">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-lg font-semibold text-gray-800">
              Most Rejected Suggestion Types (Last 30 Days)
            </CardTitle>
            <div className="flex items-center gap-2 text-sm text-gray-600">
              <XCircle className="w-4 h-4 text-red-500" />
              <span>Total Rejections: {totalRejections}</span>
            </div>
          </CardHeader>
          <CardContent>
            {rejectionLoading ? (
              <div className="flex items-center justify-center py-8">
                <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600"></div>
              </div>
            ) : rejectionBarData.length > 0 ? (
              <>
                <ResponsiveContainer width="100%" height={350}>
                  <BarChart data={rejectionBarData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                    <XAxis 
                      dataKey="error_type" 
                      angle={-45}
                      textAnchor="end"
                      height={120}
                      tick={{ fill: '#6b7280', fontSize: 11 }}
                      axisLine={{ stroke: '#9ca3af' }}
                    />
                    <YAxis 
                      allowDecimals={false} 
                      tick={{ fill: '#6b7280', fontSize: 12 }}
                      axisLine={{ stroke: '#9ca3af' }}
                      label={{ 
                        value: 'Rejection Count', 
                        angle: -90, 
                        position: 'insideLeft', 
                        style: { fill: '#6b7280' } 
                      }}
                    />
                    <Tooltip 
                      contentStyle={{ 
                        backgroundColor: '#fff', 
                        border: '1px solid #e5e7eb', 
                        borderRadius: '8px' 
                      }}
                      formatter={(value) => [`${value} rejections`, 'Count']}
                    />
                    <Bar dataKey="count" radius={[8, 8, 0, 0]}>
                      {rejectionBarData.map((entry, index) => (
                        <Cell key={`rejection-cell-${index}`} fill={entry.fill} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
                
                <div className="mt-4 p-4 bg-blue-50 rounded-lg">
                  <p className="text-sm font-semibold text-blue-900 mb-2">💡 Understanding Rejection Patterns:</p>
                  <p className="text-xs text-blue-700">
                    This chart shows which error types you reject most often. High rejection rates for 
                    specific types indicate they may not be useful for your coding style. The system learns 
                    from these patterns to filter similar suggestions in the future!
                  </p>
                </div>
              </>
            ) : (
              <div className="text-center py-12">
                <div className="inline-flex items-center justify-center w-16 h-16 bg-blue-100 rounded-full mb-4">
                  <CheckCircle className="w-8 h-8 text-blue-600" />
                </div>
                <p className="text-gray-600 font-medium">No rejections yet!</p>
                <p className="text-sm text-gray-500 mt-2">Start reviewing code to see rejection patterns</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
            {/* ============================================================================ */}
      {/* ✅ ACCEPTED SUGGESTIONS BY ERROR TYPE */}
      {/* ============================================================================ */}
      <div>
        <h2 className="text-2xl font-bold mb-4 text-gray-800">Accepted Suggestions by Error Type</h2>
        <Card className="hover:shadow-lg transition-shadow">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-lg font-semibold text-gray-800">
              Most Accepted Suggestion Types (Last 30 Days)
            </CardTitle>
            <div className="flex items-center gap-2 text-sm text-gray-600">
              <CheckCircle className="w-4 h-4 text-green-500" />
              <span>Total Acceptances: {totalAcceptances}</span>
            </div>
          </CardHeader>
          <CardContent>
            {acceptanceLoading ? (
              <div className="flex items-center justify-center py-8">
                <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600"></div>
              </div>
            ) : acceptanceBarData.length > 0 ? (
              <>
                <ResponsiveContainer width="100%" height={350}>
                  <BarChart data={acceptanceBarData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                    <XAxis 
                      dataKey="error_type" 
                      angle={-45}
                      textAnchor="end"
                      height={120}
                      tick={{ fill: '#6b7280', fontSize: 11 }}
                      axisLine={{ stroke: '#9ca3af' }}
                    />
                    <YAxis 
                      allowDecimals={false} 
                      tick={{ fill: '#6b7280', fontSize: 12 }}
                      axisLine={{ stroke: '#9ca3af' }}
                      label={{ 
                        value: 'Acceptance Count', 
                        angle: -90, 
                        position: 'insideLeft', 
                        style: { fill: '#6b7280' } 
                      }}
                    />
                    <Tooltip 
                      contentStyle={{ 
                        backgroundColor: '#fff', 
                        border: '1px solid #e5e7eb', 
                        borderRadius: '8px' 
                      }}
                      formatter={(value) => [`${value} acceptances`, 'Count']}
                    />
                    <Bar dataKey="count" radius={[8, 8, 0, 0]}>
                      {acceptanceBarData.map((entry, index) => (
                        <Cell key={`acceptance-cell-${index}`} fill={entry.fill} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
                
                <div className="mt-4 p-4 bg-green-50 rounded-lg">
                  <p className="text-sm font-semibold text-green-900 mb-2">✅ Understanding Acceptance Patterns:</p>
                  <p className="text-xs text-green-700">
                    This chart shows which error types you accept most often. High acceptance rates for 
                    specific types indicate they are useful for your coding practices. The system learns 
                    from these patterns to prioritize similar helpful suggestions in the future!
                  </p>
                </div>
              </>
            ) : (
              <div className="text-center py-12">
                <div className="inline-flex items-center justify-center w-16 h-16 bg-green-100 rounded-full mb-4">
                  <CheckCircle className="w-8 h-8 text-green-600" />
                </div>
                <p className="text-gray-600 font-medium">No acceptances yet!</p>
                <p className="text-sm text-gray-500 mt-2">Start accepting suggestions to see acceptance patterns</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Suggestions Breakdown */}
      <div>
        <h2 className="text-2xl font-bold mb-4 text-gray-800">Suggestions Overview</h2>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <Card className="hover:shadow-lg transition-shadow">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-gray-600">Total Suggestions</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between">
                <p className="text-3xl font-bold text-gray-800">{metrics.suggestions.total}</p>
                <AlertTriangle className="w-8 h-8 text-gray-500" />
              </div>
            </CardContent>
          </Card>

          <Card className="hover:shadow-lg transition-shadow border-l-4 border-l-green-500">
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

          <Card className="hover:shadow-lg transition-shadow border-l-4 border-l-red-500">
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

          <Card className="hover:shadow-lg transition-shadow border-l-4 border-l-yellow-500">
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

      {/* Charts Section */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Suggestion Status Pie Chart */}
        <Card className="hover:shadow-lg transition-shadow">
          <CardHeader>
            <CardTitle className="text-lg font-semibold text-gray-800">Suggestion Status Distribution</CardTitle>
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
                  <Tooltip formatter={(value) => `${value} suggestions`} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <p className="text-gray-500 text-center py-12">No suggestion data available</p>
            )}
          </CardContent>
        </Card>

        {/* Severity Distribution Pie Chart */}
        <Card className="hover:shadow-lg transition-shadow">
          <CardHeader>
            <CardTitle className="text-lg font-semibold text-gray-800">Severity Distribution</CardTitle>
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
                  <Tooltip formatter={(value) => `${value} issues`} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <p className="text-gray-500 text-center py-12">No severity data available</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Severity Breakdown */}
      <div>
        <h2 className="text-2xl font-bold mb-4 text-gray-800">Issues by Severity</h2>
        
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
          <Card className="border-l-4 border-l-red-600 hover:shadow-lg transition-shadow">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-gray-600">Critical</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-bold text-red-600">{metrics.severity_breakdown.critical}</p>
              <p className="text-xs text-gray-500 mt-1">Highest Priority</p>
            </CardContent>
          </Card>

          <Card className="border-l-4 border-l-orange-500 hover:shadow-lg transition-shadow">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-gray-600">Major</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-bold text-orange-600">{metrics.severity_breakdown.major}</p>
              <p className="text-xs text-gray-500 mt-1">High Priority</p>
            </CardContent>
          </Card>

          <Card className="border-l-4 border-l-yellow-500 hover:shadow-lg transition-shadow">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-gray-600">Minor</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-bold text-yellow-600">{metrics.severity_breakdown.minor}</p>
              <p className="text-xs text-gray-500 mt-1">Medium Priority</p>
            </CardContent>
          </Card>

          <Card className="border-l-4 border-l-blue-500 hover:shadow-lg transition-shadow">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-gray-600">Info</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-bold text-blue-600">{metrics.severity_breakdown.info}</p>
              <p className="text-xs text-gray-500 mt-1">Informational</p>
            </CardContent>
          </Card>
        </div>

        <Card className="hover:shadow-lg transition-shadow">
          <CardHeader>
            <CardTitle className="text-lg font-semibold text-gray-800">Severity Breakdown (Detailed View)</CardTitle>
          </CardHeader>
          <CardContent>
            {severityBarData.length > 0 ? (
              <ResponsiveContainer width="100%" height={350}>
                <BarChart data={severityBarData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                  <XAxis 
                    dataKey="category" 
                    tick={{ fill: '#6b7280', fontSize: 12 }}
                    axisLine={{ stroke: '#9ca3af' }}
                  />
                  <YAxis 
                    allowDecimals={false} 
                    tick={{ fill: '#6b7280', fontSize: 12 }}
                    axisLine={{ stroke: '#9ca3af' }}
                    label={{ value: 'Number of Issues', angle: -90, position: 'insideLeft', style: { fill: '#6b7280' } }}
                  />
                  <Tooltip 
                    contentStyle={{ backgroundColor: '#fff', border: '1px solid #e5e7eb', borderRadius: '8px' }}
                    formatter={(value) => [`${value} issues`, 'Count']}
                  />
                  <Legend />
                  <Bar dataKey="count" radius={[8, 8, 0, 0]}>
                    {severityBarData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.fill} />
                    ))}
                  </Bar>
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
