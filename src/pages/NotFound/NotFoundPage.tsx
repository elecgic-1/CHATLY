import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { ChatlyLogo } from '../../components/common/ChatlyLogo';
import { useAuth } from '../../contexts/AuthContext';

export default function NotFoundPage() {
  const { firebaseUser } = useAuth();

  return (
    <div className="min-h-screen bg-[#F4F6FA] dark:bg-[#090D16] chat-canvas-bg flex flex-col items-center justify-center px-6 text-center">
      <div className="mb-6">
        <ChatlyLogo size="md" />
      </div>
      <p className="font-mono text-sm font-semibold text-[#1D4ED8] dark:text-blue-400 mb-2">404</p>
      <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white mb-3">
        Page not found
      </h1>
      <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mb-6">
        The page you requested does not exist or has moved.
      </p>
      <Link
        to={firebaseUser ? '/chat' : '/'}
        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-semibold transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        {firebaseUser ? 'Back to Messages' : 'Back to Home'}
      </Link>
    </div>
  );
}
