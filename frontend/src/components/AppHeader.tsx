import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogOut, UserPlus, Users, Bell } from 'lucide-react';

interface User {
  id: number;
  email: string;
  username: string;
}

interface Team {
  id: number;
  name: string;
  role: string;
}

interface Invitation {
  id: number;
  team_name: string;
  invited_by: string;
  created_at: string;
}

interface HeaderProps {
  user?: User | null;
  teams?: Team[];
  invitations?: Invitation[];
  onAcceptInvitation?: (invitationId: number) => void;
  onRejectInvitation?: (invitationId: number) => void;
}

export const AppHeader: React.FC<HeaderProps> = ({
  user,
  teams = [],
  invitations = [],
  onAcceptInvitation,
  onRejectInvitation
}) => {
  const navigate = useNavigate();
  const [showTeamsDropdown, setShowTeamsDropdown] = useState(false);
  const [showInvitationsDropdown, setShowInvitationsDropdown] = useState(false);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('.teams-dropdown') && !target.closest('.teams-button')) {
        setShowTeamsDropdown(false);
      }
      if (!target.closest('.invitations-dropdown') && !target.closest('.invitations-button')) {
        setShowInvitationsDropdown(false);
      }
    };

    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  }, []);

  const handleLogout = () => {
    localStorage.removeItem('token');
    navigate('/login');
  };

  return (
    <header className="border-b border-gray-200 bg-white">
      <div className="container mx-auto px-4 py-4 flex items-center justify-between">
        <div className="flex items-center space-x-2">
          <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center">
            <span className="text-white font-bold text-sm">CC</span>
          </div>
          <h1 className="text-xl font-semibold">CodeCritic</h1>
        </div>

        <div className="flex items-center gap-3">
          {user && (
            <div className="hidden md:flex items-center gap-2 px-3 py-1.5 bg-gray-100 rounded-lg">
              <div className="w-6 h-6 bg-blue-600 rounded-full flex items-center justify-center">
                <span className="text-white text-xs font-bold">
                  {user.email.charAt(0).toUpperCase()}
                </span>
              </div>
              <span className="text-sm text-gray-700">{user.email}</span>
            </div>
          )}

          <div className="relative">
            <button
              className="teams-button px-3 py-1.5 text-sm border border-gray-300 rounded hover:bg-gray-50 flex items-center gap-2"
              onClick={() => setShowTeamsDropdown(!showTeamsDropdown)}
            >
              <Users className="w-4 h-4" />
              <span>Teams</span>
              {teams.length > 0 && (
                <span className="bg-blue-600 text-white text-xs rounded-full w-5 h-5 flex items-center justify-center">
                  {teams.length}
                </span>
              )}
            </button>

            {showTeamsDropdown && (
              <div className="teams-dropdown absolute right-0 mt-2 w-64 bg-white border border-gray-200 rounded-lg shadow-lg z-50">
                <div className="p-3 border-b border-gray-200">
                  <h3 className="font-semibold text-sm">Your Teams</h3>
                </div>
                <div className="max-h-64 overflow-y-auto">
                  {teams.length === 0 ? (
                    <div className="p-4 text-center text-sm text-gray-500">
                      No teams yet
                    </div>
                  ) : (
                    teams.map((team) => (
                      <div
                        key={team.id}
                        className="p-3 hover:bg-gray-50 cursor-pointer border-b border-gray-100 last:border-b-0"
                      >
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-sm font-medium">{team.name}</p>
                            <p className="text-xs text-gray-500">{team.role}</p>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="relative">
            <button
              className="invitations-button px-3 py-1.5 text-sm border border-gray-300 rounded hover:bg-gray-50 flex items-center gap-2 relative"
              onClick={() => setShowInvitationsDropdown(!showInvitationsDropdown)}
            >
              <Bell className="w-4 h-4" />
              <span>Invitations</span>
              {invitations.length > 0 && (
                <span className="absolute -top-1 -right-1 bg-red-500 text-white text-xs rounded-full w-5 h-5 flex items-center justify-center">
                  {invitations.length}
                </span>
              )}
            </button>

            {showInvitationsDropdown && (
              <div className="invitations-dropdown absolute right-0 mt-2 w-80 bg-white border border-gray-200 rounded-lg shadow-lg z-50">
                <div className="p-3 border-b border-gray-200">
                  <h3 className="font-semibold text-sm">Team Invitations</h3>
                </div>
                <div className="max-h-96 overflow-y-auto">
                  {invitations.length === 0 ? (
                    <div className="p-4 text-center text-sm text-gray-500">
                      No pending invitations
                    </div>
                  ) : (
                    invitations.map((invitation) => (
                      <div
                        key={invitation.id}
                        className="p-3 border-b border-gray-100 last:border-b-0"
                      >
                        <div className="mb-2">
                          <p className="text-sm font-medium">{invitation.team_name}</p>
                          <p className="text-xs text-gray-500">
                            Invited by {invitation.invited_by}
                          </p>
                          <p className="text-xs text-gray-400 mt-1">
                            {new Date(invitation.created_at).toLocaleDateString()}
                          </p>
                        </div>
                        <div className="flex gap-2">
                          <button
                            onClick={() => onAcceptInvitation && onAcceptInvitation(invitation.id)}
                            className="flex-1 px-3 py-1.5 bg-green-600 text-white text-xs rounded hover:bg-green-700"
                          >
                            Accept
                          </button>
                          <button
                            onClick={() => onRejectInvitation && onRejectInvitation(invitation.id)}
                            className="flex-1 px-3 py-1.5 bg-red-600 text-white text-xs rounded hover:bg-red-700"
                          >
                            Reject
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          <button
            onClick={() => navigate('/reviews-history')}
            className="px-3 py-1.5 text-sm border border-gray-300 rounded hover:bg-gray-50"
          >
            📜 View All Reviews
          </button>

          <button
            onClick={() => navigate('/dashboard')}
            className="px-3 py-1.5 text-sm border border-gray-300 rounded hover:bg-gray-50 flex items-center gap-2"
          >
            <UserPlus className="w-4 h-4" />
            Peer Reviewer
          </button>

          <button
            onClick={handleLogout}
            className="px-3 py-1.5 text-sm border border-gray-300 rounded hover:bg-gray-50 flex items-center gap-2"
          >
            <LogOut className="w-4 h-4" />
            Logout
          </button>
        </div>
      </div>
    </header>
  );
};