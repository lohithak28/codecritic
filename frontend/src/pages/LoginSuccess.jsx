// src/pages/LoginSuccess.jsx
import { useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "./AuthContext";

export default function LoginSuccess() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { login } = useAuth();

  useEffect(() => {
    const token = searchParams.get("token");
    const error = searchParams.get("error");

    if (token) {
      login(token);
      localStorage.setItem("token", token);
      
      // Redirect to dashboard after successful login
      setTimeout(() => {
        navigate("/dashboard", { replace: true });
      }, 1000);
    } else if (error) {
      // Handle error by redirecting back to login
      navigate("/login?error=google_auth_failed", { replace: true });
    } else {
      // No token or error, redirect to login
      navigate("/login", { replace: true });
    }
  }, [navigate, searchParams, login]);

  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="text-center">
        <h2 className="text-xl font-semibold mb-2">Logging you in...</h2>
        <p>Please wait while we complete your authentication.</p>
      </div>
    </div>
  );
}