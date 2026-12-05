import { useEffect, useState } from 'react';
import { X } from 'lucide-react';

interface AuthModalProps {
  isOpen: boolean;
  supabaseAuthConfigured: boolean;
  isSigningIn: boolean;
  authError: string | null;
  infoMessage: string | null;
  onClose: () => void;
  onSignInEmail: (email: string, password: string) => Promise<boolean>;
  onSignUpEmail: (
    email: string,
    password: string,
    displayName: string,
  ) => Promise<{ ok: boolean; needsEmailConfirmation?: boolean }>;
  onSignInGoogle: () => Promise<void>;
  onClearError: () => void;
}

export function AuthModal({
  isOpen,
  supabaseAuthConfigured,
  isSigningIn,
  authError,
  infoMessage,
  onClose,
  onSignInEmail,
  onSignUpEmail,
  onSignInGoogle,
  onClearError,
}: AuthModalProps) {
  const [tab, setTab] = useState<'login' | 'signup'>('login');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onClearError();
    if (tab === 'login') {
      const ok = await onSignInEmail(email, password);
      if (ok) {
        setPassword('');
        onClose();
      }
    } else {
      const res = await onSignUpEmail(email, password, displayName);
      if (res.ok && !res.needsEmailConfirmation) {
        setPassword('');
        onClose();
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/35 px-4 py-6 backdrop-blur-[2px]"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
        className="w-full max-w-[420px] rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-6 shadow-lg"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="auth-modal-title"
              className="font-display text-[19px] font-semibold tracking-[-0.02em] text-[#111827]"
            >
              {tab === 'login' ? 'Sign in to LearnMate' : 'Create your account'}
            </h2>
            <p className="mt-1 text-[13.5px] leading-[1.5] text-[#4B5563]">
              Save practice history, misconceptions, and coding mastery across sessions.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-[#6B7280] transition-colors hover:bg-[#F3F4F6] hover:text-[#111827] cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div
          role="tablist"
          aria-label="Account mode"
          className="mt-5 grid grid-cols-2 gap-1 rounded-lg bg-[#F3F4F6] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'login'}
            onClick={() => {
              setTab('login');
              onClearError();
            }}
            className={`min-h-[36px] rounded-md text-[13px] font-medium transition-colors cursor-pointer ${
              tab === 'login'
                ? 'bg-[#FFFFFF] text-[#111827] shadow-xs'
                : 'text-[#4B5563] hover:text-[#111827]'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'signup'}
            onClick={() => {
              setTab('signup');
              onClearError();
            }}
            className={`min-h-[36px] rounded-md text-[13px] font-medium transition-colors cursor-pointer ${
              tab === 'signup'
                ? 'bg-[#FFFFFF] text-[#111827] shadow-xs'
                : 'text-[#4B5563] hover:text-[#111827]'
            }`}
          >
            Create Account
          </button>
        </div>

        {authError && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[13px] leading-[1.5] text-rose-900"
          >
            {authError}
          </div>
        )}

        {infoMessage && (
          <div
            role="status"
            className="mt-4 rounded-lg border border-[#D7DFEE] bg-[#F4F6FB] px-3.5 py-2.5 text-[13px] leading-[1.5] text-[#2F3B5E]"
          >
            {infoMessage}
          </div>
        )}

        {!supabaseAuthConfigured && (
          <div className="mt-4 rounded-lg border border-[#E5E7EB] bg-[#F8F9FB] px-3.5 py-2.5 text-[12.5px] leading-[1.5] text-[#4B5563]">
            Email &amp; password accounts activate once{' '}
            <code className="font-mono text-[#111827]">SUPABASE_URL</code> and{' '}
            <code className="font-mono text-[#111827]">SUPABASE_ANON_KEY</code>{' '}
            are configured. You can sign in with Google or continue as a guest right now.
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          {tab === 'signup' && (
            <div>
              <label
                htmlFor="auth-display-name"
                className="block text-[13px] font-medium text-[#111827]"
              >
                Name
              </label>
              <input
                id="auth-display-name"
                type="text"
                autoComplete="name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                disabled={!supabaseAuthConfigured || isSigningIn}
                placeholder="Your name"
                className="mt-1.5 w-full rounded-lg border border-[#D1D5DB] bg-[#FFFFFF] px-3 py-2 text-[14px] text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#465685] focus:outline-none disabled:bg-[#F8F9FB] disabled:text-[#6B7280]"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="auth-email"
              className="block text-[13px] font-medium text-[#111827]"
            >
              Email address
            </label>
            <input
              id="auth-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={!supabaseAuthConfigured || isSigningIn}
              placeholder="you@example.com"
              className="mt-1.5 w-full rounded-lg border border-[#D1D5DB] bg-[#FFFFFF] px-3 py-2 text-[14px] text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#465685] focus:outline-none disabled:bg-[#F8F9FB] disabled:text-[#6B7280]"
            />
          </div>

          <div>
            <label
              htmlFor="auth-password"
              className="block text-[13px] font-medium text-[#111827]"
            >
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              required
              minLength={8}
              autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={!supabaseAuthConfigured || isSigningIn}
              placeholder="At least 8 characters"
              className="mt-1.5 w-full rounded-lg border border-[#D1D5DB] bg-[#FFFFFF] px-3 py-2 text-[14px] text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#465685] focus:outline-none disabled:bg-[#F8F9FB] disabled:text-[#6B7280]"
            />
          </div>

          <button
            type="submit"
            disabled={!supabaseAuthConfigured || isSigningIn}
            className="mt-1 flex min-h-[42px] w-full items-center justify-center rounded-lg bg-[#465685] px-4 py-2 text-[14px] font-medium text-white transition-colors hover:bg-[#37456E] disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
          >
            {isSigningIn
              ? 'Please wait...'
              : tab === 'login'
                ? 'Sign In with Email'
                : 'Create Account'}
          </button>
        </form>

        <div className="my-4 flex items-center gap-3">
          <div className="h-px flex-1 bg-[#ECEEF2]" />
          <span className="text-[12px] text-[#6B7280]">or</span>
          <div className="h-px flex-1 bg-[#ECEEF2]" />
        </div>

        <button
          type="button"
          disabled={isSigningIn}
          onClick={async () => {
            await onSignInGoogle();
            onClose();
          }}
          className="flex min-h-[42px] w-full items-center justify-center rounded-lg border border-[#D1D5DB] bg-[#FFFFFF] px-4 py-2 text-[13.5px] font-medium text-[#111827] transition-colors hover:border-[#465685] hover:text-[#465685] disabled:opacity-55 cursor-pointer"
        >
          Continue with Google
        </button>

        <button
          type="button"
          onClick={onClose}
          className="mt-3 flex min-h-[38px] w-full items-center justify-center text-[13px] font-medium text-[#6B7280] transition-colors hover:text-[#111827] cursor-pointer"
        >
          Continue in Guest Mode
        </button>
      </div>
    </div>
  );
}
