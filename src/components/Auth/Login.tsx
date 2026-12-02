import { useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { Mail, Lock, Eye, EyeOff, ArrowRight, RotateCcw, Sun, Moon } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useTheme } from '../../hooks/useTheme';
import { AuroraSpinner } from '../UI/Primitives';

type AuthMode = 'signin' | 'signup' | 'reset';

export const Login = () => {
  const { signInWithEmail, createWithEmail, resetPassword, user, loading, isSuperAdmin } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();

  const [mode, setMode] = useState<AuthMode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Redirect once authenticated
  useEffect(() => {
    if (!loading && user) {
      const fromPath = (location.state as { from?: { pathname: string } })?.from?.pathname;
      let targetPath: string;
      if (isSuperAdmin) {
        targetPath = fromPath?.startsWith('/admin') ? fromPath : '/admin';
      } else {
        targetPath = fromPath || '/workspace';
      }
      navigate(targetPath, { replace: true });
    }
  }, [user, loading, isSuperAdmin, navigate, location.state]);

  // Google-style minimal loading state while Auth resolves initial session
  if (loading) {
    return (
      <div className="relative flex flex-col items-center justify-center min-h-screen bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 select-none overflow-hidden">
        <div className="absolute top-0 inset-x-0 h-0.5 bg-indigo-500/15 overflow-hidden">
          <motion.div
            className="h-full w-1/3 bg-indigo-600 dark:bg-indigo-400 rounded-full"
            initial={{ x: '-100%' }}
            animate={{ x: '400%' }}
            transition={{ repeat: Infinity, duration: 1.25, ease: [0.4, 0, 0.2, 1] }}
          />
        </div>
        <div className="flex flex-col items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-xs flex items-center justify-center overflow-hidden">
            <img src="/logo.svg" alt="Aurora" className="w-full h-full object-cover" />
          </div>
          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            Checking session...
          </p>
        </div>
      </div>
    );
  }

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || (mode !== 'reset' && !password)) return;
    setIsSubmitting(true);
    try {
      if (mode === 'signin') {
        await signInWithEmail(email, password);
      } else if (mode === 'signup') {
        await createWithEmail(email, password);
      } else {
        await resetPassword(email);
        setMode('signin');
      }
    } catch (_err) {
      // Errors handled inside context with toasts
    } finally {
      setIsSubmitting(false);
    }
  };

  const modeConfig: Record<
    AuthMode,
    {
      title: string;
      subtitle: string;
      cta: string;
      switchAction: () => void;
      switchLabel: string;
    }
  > = {
    signin: {
      title: 'Sign in',
      subtitle: 'Use your Aurora workspace account to continue',
      cta: 'Sign in',
      switchAction: () => setMode('signup'),
      switchLabel: 'Create account',
    },
    signup: {
      title: 'Create account',
      subtitle: 'Set up your Aurora workspace account',
      cta: 'Create account',
      switchAction: () => setMode('signin'),
      switchLabel: 'Sign in instead',
    },
    reset: {
      title: 'Reset password',
      subtitle: "Enter your email and we'll send you a reset link",
      cta: 'Send reset link',
      switchAction: () => setMode('signin'),
      switchLabel: 'Back to sign in',
    },
  };

  const cfg = modeConfig[mode];

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 flex flex-col items-center justify-center p-4 sm:p-6 transition-colors">
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-[820px]"
      >
        {/* Google-style floating auth card */}
        <div className="relative overflow-hidden bg-white dark:bg-zinc-900 border border-zinc-200/90 dark:border-zinc-800 rounded-2xl shadow-sm">
          {/* Slim indeterminate top progress bar while submitting */}
          {isSubmitting && (
            <div className="absolute top-0 inset-x-0 h-0.5 bg-indigo-500/15 overflow-hidden z-10">
              <motion.div
                className="h-full w-1/3 bg-indigo-600 dark:bg-indigo-400 rounded-full"
                initial={{ x: '-100%' }}
                animate={{ x: '400%' }}
                transition={{ repeat: Infinity, duration: 1.25, ease: [0.4, 0, 0.2, 1] }}
              />
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 md:gap-10 p-7 sm:p-10">
            {/* Left column: Brand & Heading */}
            <div className="md:col-span-5 flex flex-col justify-between gap-6">
              <div className="space-y-5">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl border border-zinc-200/80 dark:border-zinc-800 shadow-xs overflow-hidden shrink-0">
                    <img src="/logo.svg" alt="Aurora" className="w-full h-full object-cover" />
                  </div>
                  <span className="text-base font-semibold tracking-tight text-zinc-900 dark:text-white">
                    Aurora
                  </span>
                </div>

                <AnimatePresence mode="wait">
                  <motion.div
                    key={mode}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.16, ease: 'easeOut' }}
                    className="space-y-1.5"
                  >
                    <h1 className="text-2xl sm:text-[28px] font-semibold tracking-tight text-zinc-900 dark:text-white leading-tight">
                      {cfg.title}
                    </h1>
                    <p className="text-sm text-zinc-500 dark:text-zinc-400 leading-relaxed">
                      {cfg.subtitle}
                    </p>
                  </motion.div>
                </AnimatePresence>
              </div>

              <p className="hidden md:block text-xs text-zinc-400 dark:text-zinc-500 leading-relaxed">
                The AI-Powered Business Operating Platform
              </p>
            </div>

            {/* Right column: Auth Form */}
            <div className="md:col-span-7 flex flex-col justify-center">
              <form onSubmit={handleEmailSubmit} className="space-y-4">
                {/* Email field */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="aurora-login-email"
                    className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                  >
                    Email
                  </label>
                  <div className="relative group">
                    <Mail
                      size={15}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400 dark:text-zinc-500 group-focus-within:text-indigo-600 dark:group-focus-within:text-indigo-400 transition-colors pointer-events-none"
                    />
                    <input
                      type="email"
                      id="aurora-login-email"
                      autoComplete="email"
                      value={email}
                      onChange={e => setEmail(e.target.value)}
                      placeholder="you@company.com"
                      required
                      disabled={isSubmitting}
                      className="w-full bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 rounded-xl pl-10 pr-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:border-indigo-500 dark:focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/15 outline-none transition-all disabled:opacity-60"
                    />
                  </div>
                </div>

                {/* Password field */}
                {mode !== 'reset' && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="aurora-login-password"
                        className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                      >
                        Password
                      </label>
                      {mode === 'signin' && (
                        <button
                          type="button"
                          onClick={() => setMode('reset')}
                          className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 transition-colors cursor-pointer"
                        >
                          Forgot password?
                        </button>
                      )}
                    </div>
                    <div className="relative group">
                      <Lock
                        size={15}
                        className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400 dark:text-zinc-500 group-focus-within:text-indigo-600 dark:group-focus-within:text-indigo-400 transition-colors pointer-events-none"
                      />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        id="aurora-login-password"
                        autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                        value={password}
                        onChange={e => setPassword(e.target.value)}
                        placeholder="Enter your password"
                        required
                        minLength={6}
                        disabled={isSubmitting}
                        className="w-full bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 rounded-xl pl-10 pr-10 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:border-indigo-500 dark:focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/15 outline-none transition-all disabled:opacity-60"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(v => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-md text-zinc-400 hover:text-zinc-600 dark:text-zinc-500 dark:hover:text-zinc-300 transition-colors cursor-pointer"
                      >
                        {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                      </button>
                    </div>
                  </div>
                )}

                {/* Action bar: Secondary mode switch left, Primary pill CTA right */}
                <div className="pt-5 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={cfg.switchAction}
                    disabled={isSubmitting}
                    className="text-sm font-medium text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 px-3 py-2 -ml-3 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {cfg.switchLabel}
                  </button>

                  <button
                    type="submit"
                    id="aurora-login-submit"
                    disabled={isSubmitting}
                    className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-full bg-indigo-600 hover:bg-indigo-700 active:scale-[0.98] text-white text-sm font-medium shadow-xs transition-all cursor-pointer disabled:opacity-50 disabled:pointer-events-none"
                  >
                    {isSubmitting ? (
                      <>
                        <AuroraSpinner size="sm" />
                        <span>Please wait...</span>
                      </>
                    ) : mode === 'reset' ? (
                      <>
                        <RotateCcw size={14} />
                        <span>{cfg.cta}</span>
                      </>
                    ) : (
                      <>
                        <span>{cfg.cta}</span>
                        <ArrowRight size={14} />
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>

        {/* Subtle external footer bar */}
        <div className="mt-4 px-1 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400 dark:text-zinc-500">
          <span>AuroraOS &middot; Secure &middot; Enterprise Ready</span>

          <button
            type="button"
            onClick={toggleTheme}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg hover:bg-zinc-200/70 dark:hover:bg-zinc-800/80 hover:text-zinc-700 dark:hover:text-zinc-300 transition-colors cursor-pointer"
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
          >
            {theme === 'dark' ? <Sun size={13} /> : <Moon size={13} />}
            <span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>
          </button>
        </div>
      </motion.div>
    </div>
  );
};
