import { useState, useEffect } from 'react';
import { BarChart, Bar, PieChart, Pie, Cell, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { sessionAPI } from '../services/api';

const COLORS = ['#10b981', '#ef4444', '#f59e0b'];

export default function ReviewMetrics({ sessionId }: { sessionId: number }) {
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

  // Calculate metrics from suggestions data
  const acceptedCount = suggestions.filter(s => s.state === 'accepted').length;
  const rejectedCount = suggestions.filter(s => s.state === 'rejected').length;
  const pendingCount = suggestions.filter(s => s.state === 'pending').length;
  const totalSuggestions = suggestions.length;

  // Status data for pie chart
  const statusData = [
    { name: 'Accepted', value: acceptedCount, color: '#10b981' },
    { name: 'Rejected', value: rejectedCount, color: '#ef4444' },
    { name: 'Pending', value: pendingCount, color: '#f59e0b' }
  ].filter(item => item.value > 0);

  // Errors by severity for bar chart
  const severityData = [
    { category: 'Error', count: suggestions.filter(s => s.severity === 'error').length },
    { category: 'Warning', count: suggestions.filter(s => s.severity === 'warning').length },
    { category: 'Info', count: suggestions.filter(s => s.severity === 'info').length }
  ].filter(item => item.count > 0);

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold">Review Metrics</h2>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-lg shadow">
          <p className="text-sm text-gray-600">Total Suggestions</p>
          <p className="text-3xl font-bold">{totalSuggestions}</p>
        </div>
        <div className="bg-green-50 p-4 rounded-lg shadow">
          <p className="text-sm text-green-600">Accepted</p>
          <p className="text-3xl font-bold text-green-600">{acceptedCount}</p>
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
          <h3 className="text-lg font-semibold mb-4">Suggestion Status Distribution</h3>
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
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <p className="text-gray-500 text-center py-12">No data available</p>
          )}
        </div>

        {/* Severity Distribution Bar Chart */}
        <div className="bg-white p-6 rounded-lg shadow">
          <h3 className="text-lg font-semibold mb-4">Suggestions by Severity</h3>
          {severityData.length > 0 ? (
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={severityData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="category" />
                <YAxis />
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
        <h3 className="text-lg font-semibold mb-4">Recent Suggestions</h3>
        <div className="space-y-2">
          {suggestions.slice(0, 5).map((sug) => (
            <div key={sug.id} className="flex items-center justify-between p-3 bg-gray-50 rounded">
              <div className="flex-1">
                <p className="text-sm font-medium">{sug.message}</p>
                <p className="text-xs text-gray-500">Line {sug.line_number}</p>
              </div>
              <span className={`text-xs px-2 py-1 rounded ${
                sug.state === 'accepted' ? 'bg-green-200 text-green-800' :
                sug.state === 'rejected' ? 'bg-red-200 text-red-800' :
                'bg-orange-200 text-orange-800'
              }`}>
                {sug.state}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}