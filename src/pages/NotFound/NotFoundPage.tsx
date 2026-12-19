import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { ChatlyLogo } from '../../components/common/ChatlyLogo';
import { useAuth } from '../../contexts/AuthContext';

export default function NotFoundPage() {
  const { firebaseUser } = useAuth();

  return (
    <div className="min-h-screen bg-[#F7F7F5] dark:bg-[#111110] chat-canvas-bg flex flex-col items-center justify-center px-6 text-center">
      <div className="mb-8">
        <ChatlyLogo size="md" />
      </div>
      <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[#2563EB] dark:text-[#60A5FA] mb-2 tabular-nums">
        Error 404
      </p>
      <h1 className="font-display text-4xl font-semibold tracking-tight text-[#141413] dark:text-[#F5F4F0] mb-3">
        Page not found
      </h1>
      <p className="text-sm text-[#6E6E68] dark:text-[#9A9A92] max-w-md mb-8">
        The page you requested does not exist or has moved.
      </p>
      <Link
        to={firebaseUser ? '/chat' : '/'}
        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
      >
        <ArrowLeft className="w-4 h-4" />
        {firebaseUser ? 'Back to Messages' : 'Back to Home'}
      </Link>
    </div>
  );
}
