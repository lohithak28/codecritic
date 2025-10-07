import { useState } from 'react';
import { Loader2, Github, Check, X, AlertCircle } from 'lucide-react';
import { submissionAPI, APIError } from '../services/api';
import { useNavigate } from 'react-router-dom';

export default function GitHubSubmit() {
  const [repoUrl, setRepoUrl] = useState('');
  const [branch, setBranch] = useState('main');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  // Validate GitHub URL
  const validateGitHubUrl = (url: string): boolean => {
    try {
      const parsed = new URL(url);
      return parsed.hostname === 'github.com' && parsed.pathname.split('/').length >= 3;
    } catch {
      return false;
    }
  };

  // Submit GitHub repository
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!repoUrl.trim()) {
      setError('Please enter a repository URL');
      return;
    }

    // Validate GitHub URL format
    if (!validateGitHubUrl(repoUrl)) {
      setError('Please enter a valid GitHub repository URL (e.g., https://github.com/username/repo)');
      return;
    }

    setLoading(true);
    setError('');

    try {
      // Use the fixed GitHub submission API
      const result = await submissionAPI.submitGitHubRepo({
        repo_url: repoUrl,
        branch: branch,
        session_id: 1 // You'll need to get the current session ID from props or context
      });

      console.log('GitHub submission result:', result);

      // Handle response - your backend returns success and session_id
      if (result.success || result.session_id) {
        // Navigate to review page
        navigate(`/review/${result.session_id}`);
      } else {
        setError(result.message || 'Repository submitted but no confirmation received');
      }
    } catch (err: any) {
      console.error('GitHub submission error:', err);
      
      let errorMessage = 'Failed to submit repository';
      
      if (err instanceof APIError) {
        errorMessage = err.detail;
      } else if (err.message?.includes('Access is denied') || err.message?.includes('WinError 5')) {
        errorMessage = 'Permission denied when cloning repository. The application may not have write access.';
      } else if (err.message?.includes('not found') || err.message?.includes('404')) {
        errorMessage = 'Repository not found. Please check the URL and ensure the repository exists and is public.';
      } else if (err.message?.includes('authentication')) {
        errorMessage = 'Authentication failed. Private repositories are not supported.';
      } else if (err.message?.includes('clone')) {
        errorMessage = 'Failed to clone repository. Please check your internet connection and repository URL.';
      } else if (err.message?.includes('No supported code files')) {
        errorMessage = 'No supported code files found in the repository. Please ensure the repository contains code files.';
      }
      
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="space-y-4">
        {/* Repository URL */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            GitHub Repository URL *
          </label>
          <input
            type="text"
            value={repoUrl}
            onChange={(e) => {
              setRepoUrl(e.target.value);
              if (error) setError('');
            }}
            placeholder="https://github.com/username/repository"
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent"
            required
          />
          <p className="mt-1 text-sm text-gray-500">
            Enter the full GitHub URL (e.g., https://github.com/facebook/react)
          </p>
        </div>

        {/* Branch */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Branch (optional)
          </label>
          <input
            type="text"
            value={branch}
            onChange={(e) => setBranch(e.target.value)}
            placeholder="main"
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent"
          />
          <p className="mt-1 text-sm text-gray-500">
            Leave as "main" for most repositories
          </p>
        </div>
      </div>

      {/* Test Repository Suggestions */}
      <div className="p-4 bg-blue-50 rounded-lg">
        <h4 className="text-sm font-medium text-blue-900 mb-2">Test Repositories:</h4>
        <div className="space-y-1 text-sm">
          <button
            type="button"
            onClick={() => setRepoUrl('https://github.com/octocat/Hello-World')}
            className="text-blue-600 hover:text-blue-700 block"
          >
            • https://github.com/octocat/Hello-World (Small test repo)
          </button>
          <button
            type="button"
            onClick={() => setRepoUrl('https://github.com/facebook/react')}
            className="text-blue-600 hover:text-blue-700 block"
          >
            • https://github.com/facebook/react (Large repo - may take time)
          </button>
        </div>
      </div>

      {/* Error Display */}
      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-red-700">
          <div className="flex items-center">
            <AlertCircle className="w-5 h-5 mr-2" />
            <span>{error}</span>
          </div>
        </div>
      )}

      {/* Submit Button */}
      <button
        type="submit"
        disabled={loading || !repoUrl.trim() || !validateGitHubUrl(repoUrl)}
        className="w-full py-3 px-6 bg-orange-600 hover:bg-orange-700 disabled:bg-gray-400 text-white font-semibold rounded-lg transition-colors flex items-center justify-center"
      >
        {loading ? (
          <>
            <Loader2 className="w-5 h-5 mr-2 animate-spin" />
            Cloning Repository...
          </>
        ) : (
          <>
            <Github className="w-5 h-5 mr-2" />
            Clone & Review Repository
          </>
        )}
      </button>

      {/* Info Note */}
      <div className="p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
        <p className="text-sm text-yellow-800">
          <strong>Note:</strong> The repository will be cloned and all supported code files will be automatically reviewed. This may take a few minutes for larger repositories.
        </p>
      </div>
    </form>
  );
}