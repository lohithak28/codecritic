import { useState } from 'react';
import { Loader2, FolderOpen, Check, X } from 'lucide-react';
import { submissionAPI , APIError } from '../services/api';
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
  const [fileInfos, setFileInfos] = useState<FileInfo[]>([]);
  const [selectedFiles, setSelectedFiles] = useState<Set<string>>(new Set());
  const [projectId, setProjectId] = useState('1');
  const [loading, setLoading] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files) return;

    const fileList = Array.from(e.target.files);
    setFiles(fileList);
    setError('');
    setPreviewing(true);

    try {
      // Preview files to show user what's available
      const result = await submissionAPI.previewFolderFiles(fileList);
      setFileInfos(result.files);
      
      // Auto-select all valid files
      const validFiles = new Set(
        result.files
          .filter((f: FileInfo) => !f.error)
          .map((f: FileInfo) => f.filename)
      );
      setSelectedFiles(validFiles);
    } catch (err: any) {
  if (err instanceof APIError) {
    setError(err.detail);
  } else {
    setError('Failed to preview files');
  }
} finally {
      setPreviewing(false);
    }
  };

  const toggleFileSelection = (filename: string) => {
    const newSelection = new Set(selectedFiles);
    if (newSelection.has(filename)) {
      newSelection.delete(filename);
    } else {
      newSelection.add(filename);
    }
    setSelectedFiles(newSelection);
  };

  const selectAll = () => {
    const allValid = new Set(
      fileInfos.filter(f => !f.error).map(f => f.filename)
    );
    setSelectedFiles(allValid);
  };

  const deselectAll = () => {
    setSelectedFiles(new Set());
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (files.length === 0) {
      setError('Please select files to upload');
      return;
    }

    if (selectedFiles.size === 0) {
      setError('Please select at least one file to review');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const result = await submissionAPI.submitFolder({
        files,
        project_id: parseInt(projectId),
        selected_files: Array.from(selectedFiles)
      });

      if (result.success) {
        navigate(`/review/${result.session_id}`);
      }
    } catch (err: any) {
  if (err instanceof APIError) {
    setError(err.detail);
  } else {
    setError('Failed to upload folder');
  }
} finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Select Multiple Files
        </label>
        <input
          type="file"
          multiple
          onChange={handleFileChange}
          accept=".py,.js,.jsx,.ts,.tsx,.java,.cpp,.c,.go,.rs,.php,.rb,.html,.css"
          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent file:mr-4 file:py-2 file:px-4 file:rounded file:border-0 file:bg-purple-50 file:text-purple-700 hover:file:bg-purple-100"
        />
        <p className="text-sm text-gray-500 mt-2">
          Hold Ctrl/Cmd to select multiple files, or select a folder
        </p>
      </div>

      {previewing && (
        <div className="flex items-center justify-center py-8">
          <Loader2 className="w-8 h-8 animate-spin text-purple-600" />
          <span className="ml-3 text-gray-600">Loading files...</span>
        </div>
      )}

      {fileInfos.length > 0 && !previewing && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-gray-900">
              Select Files to Review ({selectedFiles.size} of {fileInfos.filter(f => !f.error).length})
            </h3>
            <div className="space-x-2">
              <button
                type="button"
                onClick={selectAll}
                className="text-sm text-purple-600 hover:text-purple-700"
              >
                Select All
              </button>
              <span className="text-gray-400">|</span>
              <button
                type="button"
                onClick={deselectAll}
                className="text-sm text-purple-600 hover:text-purple-700"
              >
                Deselect All
              </button>
            </div>
          </div>

          <div className="max-h-96 overflow-y-auto border border-gray-200 rounded-lg divide-y">
            {fileInfos.map((fileInfo, idx) => {
              const isSelected = selectedFiles.has(fileInfo.filename);
              const hasError = !!fileInfo.error;

              return (
                <div
                  key={idx}
                  className={`
                    p-4 flex items-center justify-between transition-colors
                    ${hasError ? 'bg-red-50' : isSelected ? 'bg-purple-50' : 'hover:bg-gray-50'}
                  `}
                >
                  <div className="flex items-center space-x-3 flex-1">
                    {!hasError && (
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleFileSelection(fileInfo.filename)}
                        className="w-4 h-4 text-purple-600 border-gray-300 rounded focus:ring-purple-500"
                      />
                    )}
                    <div className="flex-1">
                      <p className="font-medium text-gray-900">
                        {fileInfo.filename}
                      </p>
                      <p className="text-sm text-gray-500">
                        {hasError ? (
                          <span className="text-red-600">{fileInfo.error}</span>
                        ) : (
                          <>
                            {fileInfo.language} • {(fileInfo.size / 1024).toFixed(2)} KB • {fileInfo.lines} lines
                          </>
                        )}
                      </p>
                    </div>
                  </div>
                  {!hasError && isSelected && (
                    <Check className="w-5 h-5 text-purple-600" />
                  )}
                  {hasError && (
                    <X className="w-5 h-5 text-red-600" />
                  )}
                </div>
              );
            })}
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
        className="w-full py-3 px-6 bg-purple-600 hover:bg-purple-700 disabled:bg-gray-400 text-white font-semibold rounded-lg transition-colors flex items-center justify-center"
      >
        {loading ? (
          <>
            <Loader2 className="w-5 h-5 mr-2 animate-spin" />
            Reviewing {selectedFiles.size} Files...
          </>
        ) : (
          <>
            <FolderOpen className="w-5 h-5 mr-2" />
            Review Selected Files ({selectedFiles.size})
          </>
        )}
      </button>
    </form>
  );
}