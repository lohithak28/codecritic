import React from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Plus, Clock, Trash2 } from 'lucide-react';

interface Session {
  id: number;
  created_at: string;
  is_active?: boolean;
}

interface SessionSidebarProps {
  sessions: Session[];
  activeSessionId: number | null;
  onSelectSession: (sessionId: number) => void;
  onCreateSession?: () => void;
  onDeleteSession?: (sessionId: number) => void;
  showCreateButton?: boolean;
  showDeleteButton?: boolean;
  title?: string;
}

export const SessionSidebar: React.FC<SessionSidebarProps> = ({ 
  sessions = [], 
  activeSessionId, 
  onSelectSession, 
  onCreateSession,
  onDeleteSession,
  showCreateButton = true,
  showDeleteButton = false,
  title = "Sessions"
}) => {
  
  const handleDelete = async (e: React.MouseEvent, sessionId: number) => {
    e.stopPropagation();
    
    if (!window.confirm('Are you sure you want to delete this session? This cannot be undone.')) {
      return;
    }
    
    if (onDeleteSession) {
      onDeleteSession(sessionId);
    }
  };

  return (
    <div className="w-64 border-r border-gray-200 bg-white p-4 flex flex-col gap-4 h-full">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">{title}</h2>
        {showCreateButton && onCreateSession && (
          <Button size="sm" onClick={onCreateSession}>
            <Plus className="w-4 h-4 mr-1" />
            New
          </Button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto space-y-2">
        {sessions.length === 0 ? (
          <p className="text-sm text-gray-500 text-center py-8">
            No sessions yet. {showCreateButton && "Create one to start reviewing code."}
          </p>
        ) : (
          sessions.map((session) => (
            <div key={session.id} className="flex items-center gap-2">
              <Card
                className={`flex-1 p-3 cursor-pointer transition-colors hover:bg-gray-50 ${
                  session.id === activeSessionId ? 'bg-blue-50 border-blue-500' : ''
                }`}
                onClick={() => onSelectSession(session.id)}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">
                      Session {String(session.id).slice(0, 8)}
                    </p>
                    <div className="flex items-center gap-1 mt-1">
                      <Clock className="w-3 h-3 text-gray-400" />
                      <p className="text-xs text-gray-500">
                        {new Date(session.created_at).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                  {session.is_active && (
                    <div className="w-2 h-2 bg-green-500 rounded-full mt-1" />
                  )}
                </div>
              </Card>
              
              {showDeleteButton && onDeleteSession && (
                <button
                  onClick={(e) => handleDelete(e, session.id)}
                  className="p-2 text-red-600 hover:bg-red-100 rounded transition flex-shrink-0"
                  title="Delete session"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export default SessionSidebar;