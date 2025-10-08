import React, { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Loader2, CheckCircle, XCircle } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

// --- Configuration ---
// Ensure this API URL matches your deployment backend URL
const API_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";
const API_BASE_URL = `${API_URL}/api`;

const ResetPassword = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token'); // Get token from URL: /reset-password?token=XYZ

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState('initial'); // 'initial', 'loading', 'success', 'error', 'expired'
  const { toast } = useToast();

  // Redirect or show error if token is missing immediately
  useEffect(() => {
    if (!token) {
      setStatus('error');
      toast({
        title: "Error",
        description: "Password reset link is missing. Please request a new one.",
        variant: "destructive",
      });
    }
  }, [token, toast]);

  const handleReset = async (e) => {
    e.preventDefault();
    
    if (newPassword.length < 8) {
        toast({ title: "Error", description: "Password must be at least 8 characters.", variant: "destructive" });
        return;
    }

    if (newPassword !== confirmPassword) {
      toast({ title: "Error", description: "Passwords do not match.", variant: "destructive" });
      return;
    }
    
    if (!token) return;

    setLoading(true);
    setStatus('loading');

    try {
      // Send token and new password to the backend POST endpoint
      const response = await fetch(`${API_BASE_URL}/reset-password`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ token, new_password: newPassword }),
      });

      const data = await response.json();

      if (response.ok) {
        setStatus('success');
        toast({
          title: "Success! 🎉",
          description: "Your password has been reset. You can now log in.",
        });
      } else {
        // Handle specific JWT errors from your backend
        if (data.detail && data.detail.includes("expired")) {
            setStatus('expired');
            toast({ title: "Error", description: "The reset link has expired. Please request a new one.", variant: "destructive" });
        } else {
            setStatus('error');
            toast({ title: "Error", description: data.detail || "Failed to reset password. The link may be invalid.", variant: "destructive" });
        }
      }
    } catch (err) {
      setStatus('error');
      toast({
        title: "Network Error",
        description: "Could not connect to the server. Please check your connection.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  // --- Render Status Components ---

  const renderStatus = () => {
    let icon, title, description, linkPath, linkText;

    if (status === 'success') {
      icon = <CheckCircle className="w-16 h-16 text-green-500 mx-auto" />;
      title = "Password Reset Successful";
      description = "Your password has been updated. Click below to log in.";
      linkPath = "/login";
      linkText = "Go to Login";
    } else if (status === 'expired' || status === 'error') {
      icon = <XCircle className="w-16 h-16 text-red-500 mx-auto" />;
      title = status === 'expired' ? "Link Expired" : "Invalid Link";
      description = status === 'expired'
        ? "The password reset link is expired. Please request a new one."
        : "The password reset link is invalid or missing. Please ensure the full link was used.";
      linkPath = "/forgot-password";
      linkText = "Request New Link";
    } else {
      return null;
    }

    return (
      <div className="text-center space-y-6 pt-4">
        {icon}
        <CardTitle className="text-xl text-gray-900">{title}</CardTitle>
        <CardDescription className="text-sm text-gray-600">{description}</CardDescription>
        <Link to={linkPath} className="w-full">
            <Button className="w-full" variant={status === 'success' ? "default" : "secondary"}>
                {linkText}
            </Button>
        </Link>
      </div>
    );
  };

  // --- Main Render ---

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#f5f7fa] to-[#e8ecf3] flex items-center justify-center p-4">
      <Card className="w-full max-w-md shadow-lg border border-gray-200 bg-white">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl text-gray-900">
            {status === 'initial' || status === 'loading' ? 'Set New Password' : 'Status'}
          </CardTitle>
          <CardDescription className="text-sm text-gray-600">
            {status === 'initial' ? 'Enter and confirm your new password.' : ''}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-6">
          {(status === 'initial' || status === 'loading') && (
            <form onSubmit={handleReset} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="password">New Password</Label>
                <Input
                  id="password"
                  type="password"
                  placeholder="Minimum 8 characters"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  disabled={loading}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="confirm-password">Confirm Password</Label>
                <Input
                  id="confirm-password"
                  type="password"
                  placeholder="Re-enter new password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  disabled={loading}
                  required
                />
              </div>

              <Button type="submit" className="w-full" disabled={loading || !token}>
                {loading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Resetting...
                  </>
                ) : (
                  'Reset Password'
                )}
              </Button>
            </form>
          )}

          {renderStatus()}
        </CardContent>
      </Card>
    </div>
  );
};

export default ResetPassword;