import { useState, useRef } from 'react';
import { Loader2, Upload, FileCode, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { submissionAPI, APIError } from '../services/api';

export default function FileUploadSubmit() {
  const [file, setFile] = useState<File | null>(null);
  const [projectId, setProjectId] = useState('1');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileChange(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (selectedFile: File) => {
    // Check file type
    const validExtensions = ['.py', '.js', '.jsx', '.ts', '.tsx', '.java', '.cpp', '.c', '.go', '.rs', '.php', '.rb', '.html', '.css'];
    const fileExt = selectedFile.name.substring(selectedFile.name.lastIndexOf('.'));
    
    if (!validExtensions.includes(fileExt.toLowerCase())) {
      setError(`File type ${fileExt} is not supported. Please upload a code file.`);
      return;
    }

    // Check file size (max 5MB)
    if (selectedFile.size > 5 * 1024 * 1024) {
      setError('File is too large. Maximum size is 5MB.');
      return;
    }

    setFile(selectedFile);
    setError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!file) {
      setError('Please select a file to upload');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const result = await submissionAPI.submitFile({
        file,
        project_id: parseInt(projectId)
    }); 

      if (result.success) {
        navigate(`/review/${result.session_id}`);
      }
    } catch (err: any) {
  if (err instanceof APIError) {
    setError(err.detail);
  } else {
    setError('Failed to upload file');
  }
} finally {
      setLoading(false);
    }
  };

  const removeFile = () => {
    setFile(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div
        className={`
          relative border-2 border-dashed rounded-lg p-8 text-center transition-colors
          ${dragActive ? 'border-blue-500 bg-blue-50' : 'border-gray-300 hover:border-gray-400'}
        `}
        onDragEnter={handleDrag}
        onDragLeave={handleDrag}
        onDragOver={handleDrag}
        onDrop={handleDrop}
      >
        <input
          ref={fileInputRef}
          type="file"
          onChange={(e) => e.target.files && handleFileChange(e.target.files[0])}
          accept=".py,.js,.jsx,.ts,.tsx,.java,.cpp,.c,.go,.rs,.php,.rb,.html,.css"
          className="hidden"
          id="file-upload"
        />
        
        {!file ? (
          <>
            <Upload className="w-12 h-12 mx-auto text-gray-400 mb-4" />
            <label
              htmlFor="file-upload"
              className="cursor-pointer text-blue-600 hover:text-blue-700 font-semibold"
            >
              Click to upload
            </label>
            <span className="text-gray-600"> or drag and drop</span>
            <p className="text-sm text-gray-500 mt-2">
              Supported: Python, JavaScript, TypeScript, Java, C++, C, Go, Rust, PHP, Ruby, HTML, CSS
            </p>
            <p className="text-xs text-gray-400 mt-1">
              Maximum file size: 5MB
            </p>
          </>
        ) : (
          <div className="flex items-center justify-between bg-gray-50 rounded-lg p-4">
            <div className="flex items-center space-x-3">
              <FileCode className="w-8 h-8 text-blue-500" />
              <div className="text-left">
                <p className="font-medium text-gray-900">{file.name}</p>
                <p className="text-sm text-gray-500">
                  {(file.size / 1024).toFixed(2)} KB
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={removeFile}
              className="p-2 hover:bg-gray-200 rounded-full transition-colors"
            >
              <X className="w-5 h-5 text-gray-600" />
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-red-700">
          {error}
        </div>
      )}

      <button
        type="submit"
        disabled={loading || !file}
        className="w-full py-3 px-6 bg-green-600 hover:bg-green-700 disabled:bg-gray-400 text-white font-semibold rounded-lg transition-colors flex items-center justify-center"
      >
        {loading ? (
          <>
            <Loader2 className="w-5 h-5 mr-2 animate-spin" />
            Uploading & Analyzing...
          </>
        ) : (
          <>
            <Upload className="w-5 h-5 mr-2" />
            Upload & Review File
          </>
        )}
      </button>
    </form>
  );
}