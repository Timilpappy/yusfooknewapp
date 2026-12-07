import React, { useEffect, useState } from 'react';
import { CheckCircle2, Eye, EyeOff, Loader2 } from 'lucide-react';
import { DEPARTMENT_LABELS, useAuth } from '../../context/AuthContext';
import type { Department } from '../../types/database';
import { useToast } from '../ui/Primitives';

export type AuthView =
  | 'login'
  | 'register'
  | 'forgot-password'
  | 'reset-password'
  | 'password-updated';

const ROUTE_TO_VIEW: Record<string, AuthView> = {
  '/login': 'login',
  '/register': 'register',
  '/forgot-password': 'forgot-password',
  '/reset-password': 'reset-password',
  '/password-updated': 'password-updated',
};

const VIEW_TO_ROUTE: Record<AuthView, string> = {
  login: '/login',
  register: '/register',
  'forgot-password': '/forgot-password',
  'reset-password': '/reset-password',
  'password-updated': '/password-updated',
};

const LEFT_COPY: Record<
  AuthView,
  {
    prefix: string;
    highlight: string;
    suffix: string;
    subtitle: string;
  }
> = {
  login: {
    prefix: 'Sign in to access your ',
    highlight: 'YUSFOOK',
    suffix: ' staff dashboard.',
    subtitle:
      'Customers, real estate, savings, payments and analytics — organized, searchable, and always at your fingertips.',
  },
  register: {
    prefix: 'Create an account to access the ',
    highlight: 'YUSFOOK',
    suffix: ' employee portal.',
    subtitle:
      'Complete the information below to create your staff account and access the dashboard.',
  },
  'forgot-password': {
    prefix: 'Forgot Your ',
    highlight: 'Password?',
    suffix: '',
    subtitle:
      "Enter your work email address and we'll send you instructions to reset your password.",
  },
  'reset-password': {
    prefix: 'Create ',
    highlight: 'New Password',
    suffix: '',
    subtitle: 'Create a new password to regain secure access to your staff account.',
  },
  'password-updated': {
    prefix: 'Password ',
    highlight: 'Updated',
    suffix: '',
    subtitle:
      'Your password has been updated successfully. You can now sign in with your new password.',
  },
};

function YusfookBrandBadge() {
  return (
    <div className="inline-flex h-[70px] w-[216px] items-center justify-center overflow-hidden rounded-sm bg-white p-1.5 shadow-sm">
      <img
        src="/assets/aistudio/WhatsApp_Image_2026-12-03_at_3.53.58_PM_95b4c28f.jpeg"
        alt="YUSFOOK Consulting and Associates LTD"
        referrerPolicy="no-referrer"
        className="h-full w-full object-cover object-center"
      />
    </div>
  );
}

export function AuthScreen({ initialView }: { initialView?: AuthView }) {
  const {
    session,
    passwordRecoveryMode,
    clearPasswordRecovery,
    signIn,
    signUp,
    requestPasswordReset,
    updatePassword,
    signOut,
  } = useAuth();
  const toast = useToast();

  const [view, setView] = useState<AuthView>(() => {
    if (initialView) return initialView;
    if (passwordRecoveryMode) return 'reset-password';
    if (typeof window !== 'undefined') {
      const hit = ROUTE_TO_VIEW[window.location.pathname];
      if (hit) return hit;
    }
    return 'login';
  });

  // Form fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<'associate' | 'admin'>('associate');
  const [department, setDepartment] = useState<Department>('yuscoop');
  const [employeeId, setEmployeeId] = useState('');

  // Reset password fields
  const [resetEmail, setResetEmail] = useState('');
  const [resetSentTo, setResetSentTo] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');

  // Visibility toggles & loading
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmNewPassword, setShowConfirmNewPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const switchView = (next: AuthView) => {
    setView(next);
    setResetSentTo(null);
    if (typeof window !== 'undefined') {
      const targetPath = VIEW_TO_ROUTE[next];
      if (window.location.pathname !== targetPath) {
        window.history.pushState({}, '', targetPath);
      }
    }
  };

  useEffect(() => {
    if (passwordRecoveryMode && view !== 'password-updated') {
      setView('reset-password');
    }
  }, [passwordRecoveryMode, view]);

  useEffect(() => {
    const onPopState = () => {
      const hit = ROUTE_TO_VIEW[window.location.pathname];
      if (hit) setView(hit);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const { error } = await signIn(email.trim(), password);
    setSubmitting(false);
    if (error) {
      toast.error(error);
      return;
    }
    toast.success('Signed in successfully.');
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) {
      toast.error('Please enter your full name.');
      return;
    }
    if (password.length < 6) {
      toast.error('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      toast.error('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    const { error } = await signUp({
      email: email.trim(),
      password,
      fullName: fullName.trim(),
      department,
      phone: phone.trim(),
      role: role.trim(),
      employeeId: employeeId.trim(),
    });
    setSubmitting(false);
    if (error) {
      toast.error(error);
      return;
    }
    toast.success('Account created and signed in.');
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetEmail.trim()) {
      toast.error('Please enter your work email address.');
      return;
    }
    setSubmitting(true);
    const { error } = await requestPasswordReset(resetEmail.trim());
    setSubmitting(false);
    if (error) {
      toast.error(error);
      return;
    }
    setResetSentTo(resetEmail.trim());
    toast.success('Password reset instructions sent to your email.');
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      toast.error('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      toast.error('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    const { error } = await updatePassword(newPassword);
    setSubmitting(false);
    if (error) {
      toast.error(error);
      return;
    }
    setNewPassword('');
    setConfirmNewPassword('');
    toast.success('Password updated successfully.');
    switchView('password-updated');
  };

  const handleReturnToSignIn = async () => {
    clearPasswordRecovery();
    if (session) {
      await signOut();
    }
    switchView('login');
  };

  const hero = LEFT_COPY[view];
  const inputClasses =
    'h-11 w-full rounded-xl border border-[#E5E7EB] dark:border-[hsl(var(--border))] bg-white dark:bg-[hsl(var(--background))] px-3.5 text-sm text-[#111827] dark:text-[hsl(var(--foreground))] placeholder:text-[#9CA3AF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F244D] dark:focus-visible:ring-[hsl(var(--ring))] transition-colors';
  const primaryButtonClasses =
    'inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#1F244D] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#161A3B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F244D] focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-60 cursor-pointer';

  return (
    <div className="grid min-h-screen grid-cols-1 lg:grid-cols-2">
      {/* Left Branded Navy Panel */}
      <aside className="relative flex flex-col justify-between overflow-hidden bg-[#0E1242] px-6 py-8 text-white sm:px-10 sm:py-10 lg:px-14 lg:py-12">
        {/* Executive Portrait Backdrop with Navy Scrim */}
        <img
          src="/assets/aistudio/a2186f176a091128a287ce20d6ef7fa6859fe582_2f42fbbe.png"
          alt="Yusfook Consulting executive leadership"
          referrerPolicy="no-referrer"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-top opacity-35 grayscale-[25%]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[#0B0E3B]/75"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#080B2E]/90 via-[#0E1242]/75 to-[#0E1242]/65"
        />

        <div className="relative z-10">
          <YusfookBrandBadge />
        </div>

        <div className="relative z-10 my-12 max-w-lg lg:my-0">
          <h1 className="font-display text-3xl font-bold leading-tight tracking-tight text-balance sm:text-4xl">
            {hero.prefix}
            <span className="text-[#F59E0B]">{hero.highlight}</span>
            {hero.suffix}
          </h1>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-[#CBD5E1] sm:text-base">
            {hero.subtitle}
          </p>
        </div>

        <p className="relative z-10 text-xs text-[#8B93B8]">
          © 2026 YUSFOOK Consulting &amp; Associates
        </p>
      </aside>

      {/* Right Form Canvas */}
      <main className="flex items-center justify-center bg-[#FAF9F5] p-5 py-10 dark:bg-[hsl(var(--background))] sm:p-8 lg:p-12">
        <div className="w-full max-w-[460px] rounded-2xl border border-[#EAE8E1] bg-white p-7 text-[#111827] shadow-[0_8px_32px_rgba(15,23,42,0.06)] dark:border-[hsl(var(--border))] dark:bg-[hsl(var(--card))] dark:text-[hsl(var(--card-foreground))] sm:p-9">
          {/* 1. SIGN IN VIEW */}
          {view === 'login' && (
            <div>
              <h2 className="font-display text-2xl font-bold tracking-tight">Welcome</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-[#6B7280] dark:text-[hsl(var(--muted-foreground))]">
                Access your YUSFOOK staff account to manage daily operations securely
              </p>

              <div className="mt-5 grid grid-cols-2 rounded-full bg-[#EEF1EB] p-1 dark:bg-[hsl(var(--muted))]">
                <button
                  type="button"
                  onClick={() => switchView('login')}
                  className="rounded-full bg-white py-2 text-xs font-semibold text-[#111827] shadow-xs transition-all dark:bg-[hsl(var(--card))] dark:text-[hsl(var(--foreground))] cursor-pointer"
                >
                  Sign in
                </button>
                <button
                  type="button"
                  onClick={() => switchView('register')}
                  className="rounded-full py-2 text-xs font-medium text-[#6B7280] transition-colors hover:text-[#111827] dark:text-[hsl(var(--muted-foreground))] dark:hover:text-[hsl(var(--foreground))] cursor-pointer"
                >
                  Create account
                </button>
              </div>

              <form onSubmit={handleSignIn} className="mt-5 space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="signin-email" className="block text-xs font-medium">
                    Work email
                  </label>
                  <input
                    id="signin-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@yusfook.com"
                    className={inputClasses}
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="signin-password" className="block text-xs font-medium">
                    Password
                  </label>
                  <div className="relative">
                    <input
                      id="signin-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className={`${inputClasses} pr-10`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6B7280] hover:text-[#111827] dark:text-[hsl(var(--muted-foreground))] cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <button type="submit" disabled={submitting} className={primaryButtonClasses}>
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  Sign in
                </button>
              </form>

              <div className="mt-5 flex items-center justify-center gap-5 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setResetEmail(email);
                    switchView('forgot-password');
                  }}
                  className="font-medium text-[#DC2626] underline underline-offset-4 hover:text-[#B91C1C] cursor-pointer"
                >
                  Forget Password
                </button>
                <button
                  type="button"
                  onClick={() => switchView('register')}
                  className="text-[#6B7280] hover:text-[#111827] dark:text-[hsl(var(--muted-foreground))] dark:hover:text-[hsl(var(--foreground))] cursor-pointer"
                >
                  Don&apos;t have an account?
                </button>
              </div>
            </div>
          )}

          {/* 2. CREATE ACCOUNT VIEW */}
          {view === 'register' && (
            <div>
              <h2 className="font-display text-2xl font-bold tracking-tight">Welcome</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-[#6B7280] dark:text-[hsl(var(--muted-foreground))]">
                Create your YUSFOOK staff account.
              </p>

              <div className="mt-5 grid grid-cols-2 rounded-full bg-[#EEF1EB] p-1 dark:bg-[hsl(var(--muted))]">
                <button
                  type="button"
                  onClick={() => switchView('login')}
                  className="rounded-full py-2 text-xs font-medium text-[#6B7280] transition-colors hover:text-[#111827] dark:text-[hsl(var(--muted-foreground))] dark:hover:text-[hsl(var(--foreground))] cursor-pointer"
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => switchView('register')}
                  className="rounded-full bg-white py-2 text-xs font-semibold text-[#111827] shadow-xs transition-all dark:bg-[hsl(var(--card))] dark:text-[hsl(var(--foreground))] cursor-pointer"
                >
                  Create Account
                </button>
              </div>

              <form onSubmit={handleRegister} className="mt-5 space-y-3.5">
                <div className="space-y-1.5">
                  <label htmlFor="reg-fullname" className="block text-xs font-medium">
                    Full Name
                  </label>
                  <input
                    id="reg-fullname"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Adebayo Yusfook"
                    className={inputClasses}
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="reg-email" className="block text-xs font-medium">
                    Work email
                  </label>
                  <input
                    id="reg-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@yusfook.com"
                    className={inputClasses}
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="reg-password" className="block text-xs font-medium">
                    Password
                  </label>
                  <div className="relative">
                    <input
                      id="reg-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className={`${inputClasses} pr-10`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6B7280] hover:text-[#111827] dark:text-[hsl(var(--muted-foreground))] cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="reg-confirm-password" className="block text-xs font-medium">
                    Confirm Password
                  </label>
                  <div className="relative">
                    <input
                      id="reg-confirm-password"
                      type={showConfirmPassword ? 'text' : 'password'}
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter your password"
                      className={`${inputClasses} pr-10`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((v) => !v)}
                      aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6B7280] hover:text-[#111827] dark:text-[hsl(var(--muted-foreground))] cursor-pointer"
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label htmlFor="reg-phone" className="block text-xs font-medium">
                      Phone Number
                    </label>
                    <input
                      id="reg-phone"
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+234 800 000 0000"
                      className={inputClasses}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="reg-role" className="block text-xs font-medium">
                      Role
                    </label>
                    <select
                      id="reg-role"
                      value={role}
                      onChange={(e) => setRole(e.target.value as 'associate' | 'admin')}
                      className={inputClasses}
                    >
                      <option value="associate">Associate (Department Access)</option>
                      <option value="admin">Admin (Full System Access)</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label htmlFor="reg-department" className="block text-xs font-medium">
                      Department
                    </label>
                    <select
                      id="reg-department"
                      value={department}
                      onChange={(e) => setDepartment(e.target.value as Department)}
                      className={inputClasses}
                    >
                      {(Object.keys(DEPARTMENT_LABELS) as Department[]).map((dept) => (
                        <option key={dept} value={dept}>
                          {DEPARTMENT_LABELS[dept]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="reg-emp-id" className="block text-xs font-medium">
                      Employee ID
                    </label>
                    <input
                      id="reg-emp-id"
                      type="text"
                      required
                      value={employeeId}
                      onChange={(e) => setEmployeeId(e.target.value)}
                      placeholder="e.g. YC-001"
                      className={inputClasses}
                    />
                  </div>
                </div>

                <button type="submit" disabled={submitting} className={`${primaryButtonClasses} mt-1`}>
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  Create Account
                </button>
              </form>
            </div>
          )}

          {/* 3. FORGOT PASSWORD VIEW */}
          {view === 'forgot-password' && (
            <div>
              <h2 className="font-display text-2xl font-bold tracking-tight">Enter Your Email</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-[#6B7280] dark:text-[hsl(var(--muted-foreground))]">
                Enter your work email address and we&apos;ll send you a password reset link.
              </p>

              <button
                type="button"
                onClick={() => switchView('login')}
                className="mt-5 flex h-10 w-full items-center justify-center rounded-full bg-[#EEF1EB] text-xs font-semibold text-[#4B5563] transition-colors hover:bg-[#E4E8DF] dark:bg-[hsl(var(--muted))] dark:text-[hsl(var(--foreground))] cursor-pointer"
              >
                Sign In
              </button>

              {resetSentTo ? (
                <div className="mt-5 space-y-4 rounded-xl border border-[#D1FAE5] bg-[#ECFDF5] p-4 text-xs text-[#065F46] dark:border-[hsl(var(--success)/0.4)] dark:bg-[hsl(var(--success)/0.12)] dark:text-[hsl(var(--foreground))]">
                  <div className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#059669]" />
                    <div>
                      <p className="font-semibold">Reset link sent</p>
                      <p className="mt-1 leading-relaxed">
                        Check <span className="font-semibold">{resetSentTo}</span> for your password
                        reset link. Opening the link will take you directly to create a new
                        password.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => switchView('login')}
                    className={primaryButtonClasses}
                  >
                    Back to Sign In
                  </button>
                </div>
              ) : (
                <form onSubmit={handleForgotPassword} className="mt-5 space-y-4">
                  <div className="space-y-1.5">
                    <label htmlFor="forgot-email" className="block text-xs font-medium">
                      Email
                    </label>
                    <input
                      id="forgot-email"
                      type="email"
                      required
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      placeholder="you@yusfook.com"
                      className={inputClasses}
                    />
                  </div>

                  <button type="submit" disabled={submitting} className={primaryButtonClasses}>
                    {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                    Send Reset Link
                  </button>
                </form>
              )}
            </div>
          )}

          {/* 4. RESET PASSWORD (CREATE NEW PASSWORD) VIEW */}
          {view === 'reset-password' && (
            <div>
              <h2 className="font-display text-2xl font-bold leading-snug tracking-tight">
                Choose a strong password to secure your account.
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-[#6B7280] dark:text-[hsl(var(--muted-foreground))]">
                Enter and confirm your new password below to restore access to your staff account.
              </p>

              <button
                type="button"
                onClick={() => {
                  if (session && !passwordRecoveryMode) {
                    window.history.pushState({}, '', '/yuscoop');
                    window.dispatchEvent(new PopStateEvent('popstate'));
                  } else {
                    handleReturnToSignIn();
                  }
                }}
                className="mt-5 flex h-10 w-full items-center justify-center rounded-full bg-[#EEF1EB] text-xs font-semibold text-[#4B5563] transition-colors hover:bg-[#E4E8DF] dark:bg-[hsl(var(--muted))] dark:text-[hsl(var(--foreground))] cursor-pointer"
              >
                {session && !passwordRecoveryMode ? 'Back to Dashboard' : 'Sign In'}
              </button>

              <form onSubmit={handleUpdatePassword} className="mt-5 space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="new-password" className="block text-xs font-medium">
                    New Password
                  </label>
                  <div className="relative">
                    <input
                      id="new-password"
                      type={showNewPassword ? 'text' : 'password'}
                      required
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className={`${inputClasses} pr-10`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword((v) => !v)}
                      aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6B7280] hover:text-[#111827] dark:text-[hsl(var(--muted-foreground))] cursor-pointer"
                    >
                      {showNewPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="confirm-new-password" className="block text-xs font-medium">
                    Confirm Password
                  </label>
                  <div className="relative">
                    <input
                      id="confirm-new-password"
                      type={showConfirmNewPassword ? 'text' : 'password'}
                      required
                      value={confirmNewPassword}
                      onChange={(e) => setConfirmNewPassword(e.target.value)}
                      placeholder="Re-enter your new password"
                      className={`${inputClasses} pr-10`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmNewPassword((v) => !v)}
                      aria-label={showConfirmNewPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6B7280] hover:text-[#111827] dark:text-[hsl(var(--muted-foreground))] cursor-pointer"
                    >
                      {showConfirmNewPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                <button type="submit" disabled={submitting} className={primaryButtonClasses}>
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  Update Password
                </button>
              </form>
            </div>
          )}

          {/* 5. PASSWORD UPDATED VIEW */}
          {view === 'password-updated' && (
            <div>
              <h2 className="font-display text-2xl font-bold tracking-tight">
                Password Updated Successfully
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-[#6B7280] dark:text-[hsl(var(--muted-foreground))]">
                Your password has been changed successfully.
              </p>

              <div className="mt-6">
                <button
                  type="button"
                  onClick={handleReturnToSignIn}
                  className={primaryButtonClasses}
                >
                  Sign In
                </button>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
