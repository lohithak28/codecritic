import SubmitCode from "./pages/SubmitCode";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import Index from "./pages/Index.jsx";
import Login from "./pages/Login.jsx";
import Signup from "./pages/Signup.jsx";
import ForgotPassword from "./pages/ForgotPassword.jsx";
import ResetPassword from './pages/ResetPassword';
import Dashboard from "./pages/Dashboard.jsx";
import CodeReview from "./pages/CodeReview.jsx";
import Teams from "./pages/Teams.jsx";
import Analytics from "./pages/Analytics.jsx";
import NotFound from "./pages/NotFound.jsx";
import LoginSuccess from "./pages/LoginSuccess.jsx";
import { AuthProvider } from "./pages/AuthContext.jsx";
import ReviewsHistory from "./pages/ReviewsHistory";
import TeamInvitations from "./pages/TeamInvitations";
import PeerReviewHistory from './pages/PeerReviewHistory';
import PeerReviewSession from './pages/PeerReviewSession';

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      {/* BrowserRouter must wrap the component that uses router-related hooks */}
      <BrowserRouter>
        {/* AuthProvider is now inside BrowserRouter to correctly use hooks like useNavigate */}
        <AuthProvider>
          <Routes>
            <Route path="/reviews-history" element={<ReviewsHistory />} />
            <Route path="/" element={<Index />} />
            <Route path="/login" element={<Login />} />
            <Route path="/signup" element={<Signup />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/review" element={<CodeReview />} />
            <Route path="/review/:sessionId" element={<CodeReview />} />  {/* ADD THIS LINE */}
            <Route path="/teams" element={<Teams />} />
            <Route path="/analytics" element={<Analytics />} />
            <Route path="/login-success" element={<LoginSuccess />} />
            <Route path="/invitations" element={<TeamInvitations />} />
            <Route path="/reset-password" element={<ResetPassword />} /> 
            <Route path="/peer-reviews" element={<PeerReviewHistory />} />
            <Route path="/peer-review/:sessionId" element={<CodeReview />} />
            <Route path="/peer-review/:sessionId" element={<PeerReviewSession />} />
            <Route path="/peer-review-session/:sessionId" element={<PeerReviewSession />} />
            {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
            <Route path="/submit" element={<SubmitCode />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
