import { useState, useEffect } from 'react';
import { BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';

// Mock API for demonstration
const sessionAPI = {
  getSuggestions: async (sessionId) => {
    // Simulated data - replace with your actual API call
    return [
      { id: 1, state: 'accepted', severity: 'error', message: 'Missing semicolon', line_number: 45 },
      { id: 2, state: 'rejected', severity: 'warning', message: 'Unused variable', line_number: 78 },
      { id: 3, state: 'pending', severity: 'info', message: 'Consider using const', line_number: 23 },
      { id: 4, state: 'accepted', severity: 'error', message: 'Undefined function', line_number: 102 },
      { id: 5, state: 'accepted', severity: 'warning', message: 'Deprecated method', line_number: 156 },
      { id: 6, state: 'pending', severity: 'info', message: 'Code formatting', line_number: 67 },
      { id: 7, state: 'rejected', severity: 'warning', message: 'Long function', line_number: 89 },
      { id: 8, state: 'accepted', severity: 'error', message: 'Type mismatch', line_number: 134 }
    ];
  }
};

export default function ReviewMetrics({ sessionId = 1 }) {
  const [suggestions, setSuggestions] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadSuggestions();
  }, [sessionId]);

  const loadSuggestions = async () => {
    try {
      const response = await sessionAPI.getSuggestions(sessionId);
      setSuggestions(response);
      setLoading(false);
    } catch (error) {
      console.error('Failed to load suggestions:', error);
      setLoading(false);
    }
  };

  if (loading) {
    return <div className="text-center py-8">Loading metrics...</div>;
  }

  // Dynamic calculations from suggestions data
  const acceptedCount = suggestions.filter(s => s.state === 'accepted').length;
  const rejectedCount = suggestions.filter(s => s.state === 'rejected').length;
  const pendingCount = suggestions.filter(s => s.state === 'pending').length;
  const totalSuggestions = suggestions.length;

  // Calculate acceptance rate
  const acceptanceRate = totalSuggestions > 0 
    ? ((acceptedCount / totalSuggestions) * 100).toFixed(1)
    : 0;

  // Status data for pie chart
  const statusData = [
    { name: 'Accepted', value: acceptedCount, color: '#10b981' },
    { name: 'Rejected', value: rejectedCount, color: '#ef4444' },
    { name: 'Pending', value: pendingCount, color: '#f59e0b' }
  ].filter(item => item.value > 0);

  // Severity distribution for pie chart
  const errorCount = suggestions.filter(s => s.severity === 'error').length;
  const warningCount = suggestions.filter(s => s.severity === 'warning').length;
  const infoCount = suggestions.filter(s => s.severity === 'info').length;

  const severityPieData = [
    { name: 'Errors', value: errorCount, color: '#dc2626' },
    { name: 'Warnings', value: warningCount, color: '#f59e0b' },
    { name: 'Info', value: infoCount, color: '#3b82f6' }
  ].filter(item => item.value > 0);

  // Severity data for bar chart
  const severityBarData = [
    { category: 'Error', count: errorCount },
    { category: 'Warning', count: warningCount },
    { category: 'Info', count: infoCount }
  ].filter(item => item.count > 0);

  return (
    <div className="space-y-6 p-6 bg-gray-50 min-h-screen">
      <h2 className="text-2xl font-bold text-gray-800">Review Metrics Dashboard</h2>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-lg shadow">
          <p className="text-sm text-gray-600">Total Suggestions</p>
          <p className="text-3xl font-bold text-gray-800">{totalSuggestions}</p>
        </div>
        <div className="bg-green-50 p-4 rounded-lg shadow">
          <p className="text-sm text-green-600">Accepted</p>
          <p className="text-3xl font-bold text-green-600">{acceptedCount}</p>
          <p className="text-xs text-green-500 mt-1">{acceptanceRate}% acceptance rate</p>
        </div>
        <div className="bg-red-50 p-4 rounded-lg shadow">
          <p className="text-sm text-red-600">Rejected</p>
          <p className="text-3xl font-bold text-red-600">{rejectedCount}</p>
        </div>
        <div className="bg-orange-50 p-4 rounded-lg shadow">
          <p className="text-sm text-orange-600">Pending</p>
          <p className="text-3xl font-bold text-orange-600">{pendingCount}</p>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Status Distribution Pie Chart */}
        <div className="bg-white p-6 rounded-lg shadow">
          <h3 className="text-lg font-semibold mb-4 text-gray-800">Suggestion Status Distribution</h3>
          {statusData.length > 0 ? (
            <ResponsiveContainer width="100%" height={300}>
              <PieChart>
                <Pie
                  data={statusData}
                  cx="50%"
                  cy="50%"
                  labelLine={false}
                  label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
                  outerRadius={100}
                  fill="#8884d8"
                  dataKey="value"
                >
                  {statusData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <p className="text-gray-500 text-center py-12">No data available</p>
          )}
        </div>

        {/* Severity Distribution Pie Chart - NEW */}
        <div className="bg-white p-6 rounded-lg shadow">
          <h3 className="text-lg font-semibold mb-4 text-gray-800">Severity Distribution</h3>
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
            <p className="text-gray-500 text-center py-12">No data available</p>
          )}
        </div>

        {/* Severity Distribution Bar Chart */}
        <div className="bg-white p-6 rounded-lg shadow md:col-span-2">
          <h3 className="text-lg font-semibold mb-4 text-gray-800">Suggestions by Severity (Detailed)</h3>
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
            <p className="text-gray-500 text-center py-12">No data available</p>
          )}
        </div>
      </div>

      {/* Suggestions List Summary */}
      <div className="bg-white p-6 rounded-lg shadow">
        <h3 className="text-lg font-semibold mb-4 text-gray-800">Recent Suggestions</h3>
        {suggestions.length > 0 ? (
          <div className="space-y-2">
            {suggestions.slice(0, 5).map((sug) => (
              <div key={sug.id} className="flex items-center justify-between p-3 bg-gray-50 rounded hover:bg-gray-100 transition-colors">
                <div className="flex-1">
                  <p className="text-sm font-medium text-gray-800">{sug.message}</p>
                  <p className="text-xs text-gray-500">Line {sug.line_number} • {sug.severity}</p>
                </div>
                <span className={`text-xs px-3 py-1 rounded font-medium ${
                  sug.state === 'accepted' ? 'bg-green-200 text-green-800' :
                  sug.state === 'rejected' ? 'bg-red-200 text-red-800' :
                  'bg-orange-200 text-orange-800'
                }`}>
                  {sug.state}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-gray-500 text-center py-8">No suggestions available</p>
        )}
      </div>
    </div>
  );
}