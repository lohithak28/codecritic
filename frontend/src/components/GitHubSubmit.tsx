import { useState } from 'react';
import { Loader2, Github, Check, Folder, File } from 'lucide-react';
import { submissionAPI , APIError } from '../services/api';
import { useNavigate } from 'react-router-dom';

interface GitHubFile {
  path: string;
  name: string;
  extension: string;
  size: number;
  directory: string;
}

export default function GitHubSubmit() {
  const [repoUrl, setRepoUrl] = useState('');
  const [branch, setBranch] = useState('main');
  const [projectId, setProjectId] = useState('1');
  const [files, setFiles] = useState<GitHubFile[]>([]);
  const [selectedFiles, setSelectedFiles] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const handleFetchFiles = async () => {
    if (!repoUrl.trim()) {
      setError('Please enter a repository URL');
      return;
    }

    setFetching(true);
    setError('');

    try {
      const result = await submissionAPI.getGitHubFiles(repoUrl, branch);
      setFiles(result.files);
      
      // Auto-select all files initially
      const allPaths = new Set(result.files.map((f: GitHubFile) => f.path));
      setSelectedFiles(allPaths);
    } catch (err: any) {
  if (err instanceof APIError) {
    setError(err.detail);
  } else {
    setError('Failed to fetch repository files');
  }
} finally {
      setFetching(false);
    }
  };

  const toggleFileSelection = (path: string) => {
    const newSelection = new Set(selectedFiles);
    if (newSelection.has(path)) {
      newSelection.delete(path);
    } else {
      newSelection.add(path);
    }
    setSelectedFiles(newSelection);
  };

  const selectAll = () => {
    const allPaths = new Set(files.map(f => f.path));
    setSelectedFiles(allPaths);
  };

  const deselectAll = () => {
    setSelectedFiles(new Set());
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!repoUrl.trim()) {
      setError('Please enter a repository URL');
      return;
    }

    if (selectedFiles.size === 0) {
      setError('Please select at least one file to review');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const result = await submissionAPI.submitGitHubRepo({
        repo_url: repoUrl,
        branch,
        project_id: parseInt(projectId),
        selected_paths: Array.from(selectedFiles)
      });

      if (result.success) {
        navigate(`/review/${result.session_id}`);
      }
   } catch (err: any) {
  if (err instanceof APIError) {
    setError(err.detail);
  } else {
    setError('Failed to submit GitHub repository');
  }
} finally {
      setLoading(false);
    }
  };

  // Group files by directory
  const groupedFiles = files.reduce((acc, file) => {
    const dir = file.directory || 'root';
    if (!acc[dir]) acc[dir] = [];
    acc[dir].push(file);
    return acc;
  }, {} as Record<string, GitHubFile[]>);

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            GitHub Repository URL
          </label>
          <input
            type="text"
            value={repoUrl}
            onChange={(e) => setRepoUrl(e.target.value)}
            placeholder="https://github.com/username/repository"
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent"
            required
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Branch
          </label>
          <input
            type="text"
            value={branch}
            onChange={(e) => setBranch(e.target.value)}
            placeholder="main"
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent"
          />
        </div>

        <button
          type="button"
          onClick={handleFetchFiles}
          disabled={fetching || !repoUrl.trim()}
          className="w-full py-2 px-4 bg-gray-600 hover:bg-gray-700 disabled:bg-gray-400 text-white font-semibold rounded-lg transition-colors flex items-center justify-center"
        >
          {fetching ? (
            <>
              <Loader2 className="w-5 h-5 mr-2 animate-spin" />
              Fetching Repository...
            </>
          ) : (
            <>
              <Github className="w-5 h-5 mr-2" />
              Fetch Repository Files
            </>
          )}
        </button>
      </div>

      {files.length > 0 && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-gray-900">
              Select Files to Review ({selectedFiles.size} of {files.length})
            </h3>
            <div className="space-x-2">
              <button
                type="button"
                onClick={selectAll}
                className="text-sm text-orange-600 hover:text-orange-700"
              >
                Select All
              </button>
              <span className="text-gray-400">|</span>
              <button
                type="button"
                onClick={deselectAll}
                className="text-sm text-orange-600 hover:text-orange-700"
              >
                Deselect All
              </button>
            </div>
          </div>

          <div className="max-h-96 overflow-y-auto border border-gray-200 rounded-lg">
            {Object.entries(groupedFiles).map(([directory, dirFiles]) => (
              <div key={directory} className="border-b last:border-b-0">
                <div className="bg-gray-50 px-4 py-2 flex items-center">
                  <Folder className="w-4 h-4 mr-2 text-gray-600" />
                  <span className="text-sm font-medium text-gray-700">
                    {directory === 'root' ? '/' : directory}
                  </span>
                </div>
                <div className="divide-y">
                  {dirFiles.map((file) => {
                    const isSelected = selectedFiles.has(file.path);
                    return (
                      <div
                        key={file.path}
                        className={`
                          px-4 py-3 flex items-center justify-between transition-colors
                          ${isSelected ? 'bg-orange-50' : 'hover:bg-gray-50'}
                        `}
                      >
                        <div className="flex items-center space-x-3 flex-1">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleFileSelection(file.path)}
                            className="w-4 h-4 text-orange-600 border-gray-300 rounded focus:ring-orange-500"
                          />
                          <File className="w-4 h-4 text-gray-400" />
                          <div className="flex-1">
                            <p className="font-medium text-gray-900 text-sm">
                              {file.name}
                            </p>
                            <p className="text-xs text-gray-500">
                              {file.extension} • {(file.size / 1024).toFixed(2)} KB
                            </p>
                          </div>
                        </div>
                        {isSelected && (
                          <Check className="w-5 h-5 text-orange-600" />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-red-700">
          {error}
        </div>
      )}

      <button
        type="submit"
        disabled={loading || files.length === 0 || selectedFiles.size === 0}
        className="w-full py-3 px-6 bg-orange-600 hover:bg-orange-700 disabled:bg-gray-400 text-white font-semibold rounded-lg transition-colors flex items-center justify-center"
      >
        {loading ? (
          <>
            <Loader2 className="w-5 h-5 mr-2 animate-spin" />
            Cloning & Reviewing {selectedFiles.size} Files...
          </>
        ) : (
          <>
            <Github className="w-5 h-5 mr-2" />
            Review Selected Files ({selectedFiles.size})
          </>
        )}
      </button>
    </form>
  );
}