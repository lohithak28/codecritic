import { useState } from 'react';
import { Loader2, FolderOpen, Check, X } from 'lucide-react';
import { submissionAPI, APIError } from '../services/api';
import { useNavigate } from 'react-router-dom';

interface FileInfo {
  filename: string;
  language: string;
  size: number;
  lines: number;
  error?: string;
}

export default function FolderUploadSubmit() {
  const [files, setFiles] = useState<File[]>([]);
  const [folderName, setFolderName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  // Handle folder selection
  const handleFolderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files) return;

    const fileList = Array.from(e.target.files);
    setFiles(fileList);
    setError('');

    // Extract folder name from first file's path
    const firstFile = fileList[0] as any;
    if (fileList.length > 0 && firstFile.webkitRelativePath) {
      const parts = firstFile.webkitRelativePath.split('/');
      setFolderName(parts[0]);
    } else if (fileList.length > 0) {
      setFolderName(`Uploaded (${fileList.length} files)`);
    }
  };

  // Submit folder files
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (files.length === 0) {
      setError('Please select files from a folder.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      // Use the fixed folder submission API
      const result = await submissionAPI.submitFolder({
        files: files,
        project_id: 1,
        session_id: 1 // You'll need to get the current session ID from props or context
      });

      console.log('Folder submission result:', result);

      if (result.success) {
        // Navigate to review page or show success
        navigate(`/review/${result.session_id}`);
      } else {
        setError(result.message || 'Folder upload failed');
      }
    } catch (err: any) {
      console.error('Folder upload error:', err);
      
      let errorMessage = 'Failed to upload folder';
      
      if (err instanceof APIError) {
        errorMessage = err.detail;
      } else if (err.message?.includes('Network error')) {
        errorMessage = 'Network error. Please check your connection.';
      }
      
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Folder Input */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Select Folder
        </label>
        <input
          type="file"
          {...{ webkitdirectory: 'true', directory: 'true' } as any}
          multiple
          onChange={handleFolderChange}
          accept=".py,.js,.jsx,.ts,.tsx,.java,.cpp,.c,.cs,.go,.rb,.php,.html,.css,.json,.md,.txt"
          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent file:mr-4 file:py-2 file:px-4 file:rounded file:border-0 file:bg-purple-50 file:text-purple-700 hover:file:bg-purple-100"
        />
        <p className="text-sm text-gray-500 mt-2">
          Select a folder containing your code files
        </p>
      </div>

      {/* Selected Files Info */}
      {files.length > 0 && (
        <div className="p-4 bg-gray-50 rounded-lg">
          <div className="flex items-center justify-between mb-2">
            <h3 className="font-semibold text-gray-900">Selected Files</h3>
            <span className="text-sm text-gray-600">{files.length} files</span>
          </div>
          <p className="text-sm text-gray-600">
            Folder: <strong>{folderName}</strong>
          </p>
          <div className="mt-2 max-h-32 overflow-y-auto">
            {files.slice(0, 10).map((file, index) => (
              <div key={index} className="text-xs text-gray-500 truncate">
                • {file.name}
              </div>
            ))}
            {files.length > 10 && (
              <div className="text-xs text-gray-400">
                • ... and {files.length - 10} more files
              </div>
            )}
          </div>
        </div>
      )}

      {/* Error Display */}
      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-red-700">
          <div className="flex items-center">
            <X className="w-5 h-5 mr-2" />
            <span>{error}</span>
          </div>
        </div>
      )}

      {/* Submit Button */}
      <button
        type="submit"
        disabled={loading || files.length === 0}
        className="w-full py-3 px-6 bg-purple-600 hover:bg-purple-700 disabled:bg-gray-400 text-white font-semibold rounded-lg transition-colors flex items-center justify-center"
      >
        {loading ? (
          <>
            <Loader2 className="w-5 h-5 mr-2 animate-spin" />
            Uploading {files.length} Files...
          </>
        ) : (
          <>
            <FolderOpen className="w-5 h-5 mr-2" />
            Upload & Review {files.length} File{files.length !== 1 ? 's' : ''}
          </>
        )}
      </button>
    </form>
  );
}