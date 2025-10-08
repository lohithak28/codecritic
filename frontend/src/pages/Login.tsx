import React, { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Loader2 } from 'lucide-react';
import { useAuth } from './AuthContext.jsx'; // adjust path if needed
const API_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";
const API_BASE_URL = `${API_URL}/api`;


const Login = () => {
  const [formData, setFormData] = useState({
    email: '',
    password: ''
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const { login } = useAuth();

  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    console.log("Resolved API_URL:", API_URL);
    console.log("Resolved API_BASE_URL:", API_BASE_URL);
    const urlParams = new URLSearchParams(location.search);
    const token = urlParams.get('token');
    const error = urlParams.get('error');

    if (token) {
      login(token);
      localStorage.setItem('token', token);
      setSuccess('Successfully logged in with Google!');
      setTimeout(() => {
        navigate('/dashboard');
      }, 1500);
    }

    if (error === 'google_auth_failed') {
      setError('Google authentication failed. Please try again.');
    }
  }, [location, navigate]);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
    if (error) setError('');
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setSuccess('');

    try {
        const response = await fetch(`${API_BASE_URL}/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(formData),
        });

        const data = await response.json();

        if (response.ok) {
            // Check if the response contains the expected token and user data
            if (data.access_token && data.user) {
              login(data.access_token); 
                localStorage.setItem('token', data.access_token);
                localStorage.setItem('user', JSON.stringify(data.user));
                setSuccess('Login successful!');
                navigate('/dashboard', { replace: true });
            } else {
                // Handle unexpected successful response format
                setError('Login succeeded but token was not returned. Please try again.');
            }
        } else {
            // The response was not okay (e.g., 400, 401, 500)
            const errorMessage = data.detail || 'Login failed';
            setError(errorMessage);

            // Special case for unverified users
            if (errorMessage.includes("verify your email")) {
                setTimeout(() => {
                    navigate('/signup?step=verification', { state: { email: formData.email } });
                }, 1000);
            }
        }
    } catch (err) {
        // Handle network errors
        setError('Network error. Please check your connection.');
        console.error("Login fetch error:", err);
    } finally {
        setLoading(false);
    }
};

  const handleGoogleLogin = () => {
    window.location.href = `${API_BASE_URL}/auth/google`;
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-gradient-to-br from-[#f5f7fa] to-[#e8ecf3]">
      {/* Left panel: Branding */}
      <div className="hidden lg:flex flex-col justify-center items-center bg-gradient-to-br from-[#e0e7ff] via-[#f0f4ff] to-[#e0f2fe] p-0 relative overflow-hidden">
        <div className="flex flex-col items-center max-w-lg w-full h-full justify-center px-10 py-12">
          <div className="mb-8 w-32 h-32 bg-indigo-600 rounded-full flex items-center justify-center">
            <span className="text-white text-4xl font-bold">CC</span>
          </div>
          <h1 className="text-3xl font-bold text-indigo-900 mb-2">CodeCritic</h1>
          <p className="text-lg text-indigo-800 mb-6 text-center">
            AI-powered code review platform for teams and professionals. Improve code quality, collaborate, and ship faster with confidence.
          </p>
          <ul className="text-indigo-900/80 text-sm space-y-2 mb-8">
            <li>• Automated code analysis & suggestions</li>
            <li>• Team collaboration & feedback</li>
            <li>• Secure & scalable for enterprise</li>
          </ul>
        </div>
      </div>

      {/* Right panel: Login form */}
      <div className="flex items-center justify-center p-4">
        <Card className="w-full max-w-md shadow-lg hover:shadow-xl transition-all duration-300 border border-gray-200 bg-white">
          <CardHeader className="text-center space-y-4">
            <div className="flex items-center justify-center space-x-2">
              <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center">
                <span className="text-white font-bold text-sm">CC</span>
              </div>
              <CardTitle className="text-xl text-gray-900">Login to CodeCritic</CardTitle>
            </div>
            <CardDescription className="text-sm text-gray-600">
              Enter your credentials to access your account
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-6">
            {error && (
              <Alert className="border-red-200 bg-red-50">
                <AlertDescription className="text-red-700">{error}</AlertDescription>
              </Alert>
            )}

            {success && (
              <Alert className="border-green-200 bg-green-50">
                <AlertDescription className="text-green-700">{success}</AlertDescription>
              </Alert>
            )}

            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  name="email"
                  type="email"
                  placeholder="Enter your email"
                  value={formData.email}
                  onChange={handleInputChange}
                  disabled={loading}
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="password">Password</Label>
                <Input
                  id="password"
                  name="password"
                  type="password"
                  placeholder="Enter your password"
                  value={formData.password}
                  onChange={handleInputChange}
                  disabled={loading}
                  required
                />
              </div>

              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Logging in...
                  </>
                ) : (
                  'Login'
                )}
              </Button>
            </form>

            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t border-gray-300" />
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-white px-2 text-gray-500">Or continue with</span>
              </div>
            </div>

            <div className="space-y-3">
              <Button
                variant="outline"
                className="w-full"
                onClick={handleGoogleLogin}
                disabled={loading}
              >
                <svg className="mr-2 h-4 w-4" viewBox="0 0 24 24">
                  <path
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    fill="#4285F4"
                  />
                  <path
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    fill="#34A853"
                  />
                  <path
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                    fill="#FBBC05"
                  />
                  <path
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                    fill="#EA4335"
                  />
                </svg>
                Continue with Google
              </Button>
            </div>

            <div className="text-center text-sm space-y-2">
              <Link to="/forgot-password" className="text-indigo-600 hover:underline">
                Forgot your password?
              </Link>
              <p className="text-gray-600">
                Don't have an account?{' '}
                <Link to="/signup" className="text-indigo-600 hover:underline">
                  Sign up
                </Link>
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default Login;
