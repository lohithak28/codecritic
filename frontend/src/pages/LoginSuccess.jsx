import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/pages/AuthContext";

export default function LoginSuccess() {
  const navigate = useNavigate();
  const { login } = useAuth();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get("token");

    if (token) {
      login(token); // store token in context + localStorage
      navigate("/dashboard");
    } else {
      navigate("/login");
    }
  }, [navigate, login]);

  return <p>Logging you in...</p>;
}
