import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { ChatlyLogo } from '../common/ChatlyLogo';

interface AuthSplitShellProps {
  backTo?: string;
  backLabel?: string;
  kicker: string;
  headline: string;
  caption: string;
  children: React.ReactNode;
}

export function AuthSplitShell({
  backTo = '/',
  backLabel = 'Home',
  kicker,
  headline,
  caption,
  children,
}: AuthSplitShellProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="min-h-screen bg-[#F7F7F5] dark:bg-[#111110] flex">
      {/* Left Architectural Editorial Panel (Desktop) */}
      <aside className="hidden lg:flex lg:w-[46%] xl:w-[44%] relative overflow-hidden bg-[#141413] text-[#F5F4F0] flex-col justify-between p-12">
        {!imgFailed && (
          <img
            src="/src/assets/images/auth_chatly_atelier_1797639880316.jpg"
            alt="Minimalist creative studio bathed in warm daylight"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover opacity-80"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#111110]/92 via-[#111110]/35 to-[#111110]/55" />

        <div className="relative z-10 flex items-center justify-between">
          <Link to="/" className="whitespace-nowrap shrink-0">
            <span className="inline-flex items-center gap-2.5 select-none">
              <span className="w-8 h-8 rounded-[9px] bg-[#E5482E] flex items-center justify-center">
                <span className="w-3.5 h-2.5 rounded-full bg-white" />
              </span>
              <span className="text-[18px] font-bold tracking-[-0.03em] font-display text-white">
                chatly
              </span>
            </span>
          </Link>
          <Link
            to={backTo}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-white/80 hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            {backLabel}
          </Link>
        </div>

        <div className="relative z-10 max-w-md">
          <p className="text-xs font-medium tracking-[0.14em] uppercase text-[#F06047] mb-3">
            {kicker}
          </p>
          <h2
            className="font-display text-3xl xl:text-4xl font-semibold tracking-tight text-white leading-[1.12] mb-4"
            style={{ textWrap: 'balance' }}
          >
            {headline}
          </h2>
          <p className="text-sm text-white/75 leading-relaxed">{caption}</p>
        </div>

        <div className="relative z-10 flex items-center gap-3 text-xs text-white/55 font-mono">
          <span>chatly</span>
          <span aria-hidden="true">·</span>
          <span>direct, group, voice & video</span>
        </div>
      </aside>

      {/* Right Form Column */}
      <div className="flex-1 flex flex-col justify-center py-10 px-5 sm:px-10 bg-[#F7F7F5] dark:bg-[#111110]">
        <div className="w-full max-w-[420px] mx-auto">
          <div className="mb-8 flex items-center justify-between lg:hidden">
            <Link
              to={backTo}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#575652] dark:text-[#B4B3AC] hover:text-[#141413] dark:hover:text-[#F5F4F0] transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              {backLabel}
            </Link>
            <ChatlyLogo size="sm" />
          </div>

          {children}
        </div>
      </div>
    </div>
  );
}
