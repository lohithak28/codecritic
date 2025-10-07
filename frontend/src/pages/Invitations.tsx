import React, { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { UserPlus, Mail, AlertCircle } from 'lucide-react';

interface PeerInviteDialogProps {
  sessionId: number | null;
  onInvite: (email: string, continueToNext: boolean) => Promise<void>;
}

// Export the dialog as a named export so other pages can import it.
export const PeerInviteDialog: React.FC<PeerInviteDialogProps> = ({ sessionId, onInvite }) => {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [continueToNext, setContinueToNext] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleInvite = async () => {
    if (!email.trim() || !email.includes('@')) {
      setError('Please enter a valid email address');
      return;
    }

    if (sessionId === null) {
      setError('No active session ID provided');
      return;
    }

    setLoading(true);
    setError('');

    try {
      await onInvite(email, continueToNext);
      setEmail('');
      setContinueToNext(false);
      setOpen(false);
    } catch (err: any) {
      // Improved error handling to show a user-friendly message
      const errorMessage = err.response?.data?.message || err.message || 'Failed to send invitation. Please check the network.';
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setOpen(false);
    setEmail('');
    setContinueToNext(false);
    setError('');
  };

  return (
    <Dialog open={open} onOpenChange={(isOpen) => {
      if (!isOpen) handleClose();
      else setOpen(true);
    }}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="shadow-md hover:shadow-lg transition-shadow duration-200">
          <UserPlus className="w-4 h-4 mr-2" />
          Invite Peer Reviewer
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md rounded-xl p-6 bg-white dark:bg-gray-800">
        <DialogHeader>
          <DialogTitle className="text-xl font-bold text-gray-900 dark:text-white">Invite Peer Reviewer</DialogTitle>
        </DialogHeader>

        <div className="space-y-6 mt-4">
          <div className="space-y-2">
            <Label htmlFor="email" className="font-semibold text-gray-700 dark:text-gray-300">Email Address</Label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
              <Input
                id="email"
                type="email"
                placeholder="colleague@example.com"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setError('');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !loading) {
                    handleInvite();
                  }
                }}
                className="pl-10 h-10 border-gray-300 focus:border-blue-500 transition-colors dark:bg-gray-700 dark:text-white dark:border-gray-600"
                disabled={loading}
              />
            </div>
          </div>

          <div className="flex items-start space-x-3 p-3 bg-blue-50 border border-blue-200 rounded-xl dark:bg-blue-900/20 dark:border-blue-800">
            <Checkbox
              id="continue"
              checked={continueToNext}
              onCheckedChange={(checked) => setContinueToNext(checked === true)}
              className="mt-1 w-4 h-4 text-blue-600 border-blue-400 dark:text-blue-400 dark:border-blue-600"
              disabled={loading}
            />
            <div className="flex-1">
              <Label
                htmlFor="continue"
                className="text-sm font-medium cursor-pointer text-gray-800 dark:text-gray-200"
              >
                Continue to next sessions
              </Label>
              <p className="text-xs text-gray-600 mt-1 dark:text-gray-400">
                Allow this reviewer to automatically access your future review sessions.
              </p>
            </div>
          </div>

          {error && (
            <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-300 rounded-xl text-red-700 text-sm dark:bg-red-900/20 dark:border-red-800 dark:text-red-400">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex gap-3 pt-2 border-t border-gray-200 dark:border-gray-700">
            <Button
              onClick={handleInvite}
              disabled={loading || !email.trim() || sessionId === null}
              className="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg transition-colors shadow-md"
            >
              {loading ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin mr-2" />
                  Sending...
                </>
              ) : (
                <>
                  <Mail className="w-4 h-4 mr-2" />
                  Send Invitation
                </>
              )}
            </Button>
            <Button
              variant="outline"
              onClick={handleClose}
              disabled={loading}
              className="border-gray-300 hover:bg-gray-100 text-gray-700 rounded-lg dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-700"
            >
              Cancel
            </Button>
          </div>

          <div className="text-xs text-gray-500 text-center pt-2 dark:text-gray-400">
            An email invitation will be sent to the provided address.
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

// A simple page wrapper so the route can render this file without having to
// provide the dialog's props. The real app should wire `sessionId` and
// `onInvite` to live data / API calls; for now provide a minimal handler so
// the route doesn't error.
const InvitationsPage: React.FC = () => {
  // Minimal no-op invite handler; replace with real API call in future.
  const handleInvite = async (email: string, continueToNext: boolean) => {
    // keep behavior non-blocking for now; a real implementation should call
    // the backend and surface success/failure to the user
    // eslint-disable-next-line no-console
    console.log('Invite requested', { email, continueToNext });
    return Promise.resolve();
  };

  return (
    <div className="p-6">
      <h1 className="text-lg font-semibold mb-4">Invitations</h1>
      <PeerInviteDialog sessionId={null} onInvite={handleInvite} />
    </div>
  );
};

export default InvitationsPage;
