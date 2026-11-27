import React, { useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  Cloud,
  Copy,
  Database,
  ExternalLink,
  HardDrive,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
  User,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import { REQUIRED_FIREBASE_ENV_KEYS } from '../../lib/firebase';
import { COSMIC_THEMES } from '../../styles/themeCatalog';
import { BrandLogo } from '../common/BrandLogo';
import { CosmicBackdrop } from '../layout/CosmicBackdrop';

export function AuthScreen() {
  const {
    isFirebaseConfigured,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    enterLocalWorkspaceMode,
    error,
  } = useAuth();
  const { theme, setTheme } = useTheme();

  const [localName, setLocalName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [showFirebaseSteps, setShowFirebaseSteps] = useState(false);
  const [authTab, setAuthTab] = useState<'google' | 'email'>('google');
  const [emailMode, setEmailMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [localAuthError, setLocalAuthError] = useState<string | null>(null);
  const [copiedDomain, setCopiedDomain] = useState(false);

  const currentHostname = typeof window !== 'undefined' ? window.location.hostname : 'study-vault-ebon.vercel.app';
  const rawErrorMessage = localAuthError || error;
  const isUnauthorizedDomain = Boolean(
    rawErrorMessage?.toLowerCase().includes('unauthorized-domain') ||
      rawErrorMessage?.toLowerCase().includes('not authorized'),
  );

  const handleGoogleSignIn = async () => {
    setLocalAuthError(null);
    setSubmitting(true);
    try {
      await signInWithGoogle();
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code === 'auth/unauthorized-domain') {
        const host = typeof window !== 'undefined' ? window.location.hostname : 'your domain';
        setLocalAuthError(`Domain "${host}" is not authorized in Firebase yet. Add "${host}" to Firebase Console -> Authentication -> Settings -> Authorized domains.`);
      } else {
        setLocalAuthError(err instanceof Error ? err.message : 'Google Sign-In failed.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalAuthError(null);
    if (!email.trim() || !password) {
      setLocalAuthError('Please enter both email and password.');
      return;
    }
    setSubmitting(true);
    try {
      if (emailMode === 'signup') {
        await signUpWithEmail(email.trim(), password, displayName.trim() || 'Student');
      } else {
        await signInWithEmail(email.trim(), password);
      }
    } catch (err) {
      setLocalAuthError(err instanceof Error ? err.message : 'Sign in failed. Check your credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLocalStart = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await enterLocalWorkspaceMode(localName.trim() || 'Student');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <CosmicBackdrop />
      <div className="relative z-10 flex min-h-screen items-center justify-center px-4 py-10 text-[var(--sv-text-primary)]">
        <div className="mx-auto grid w-full max-w-5xl grid-cols-1 items-center gap-8 lg:grid-cols-12">
        {/* Left Hero Showcase */}
        <div className="space-y-6 lg:col-span-7">
          <div className="flex flex-wrap items-center gap-3">
            <BrandLogo size="lg" />
            <span className="sv-glass sv-backdrop rounded-full px-3.5 py-1 text-xs font-medium text-[var(--sv-text-secondary)]">
              Save • Organize • Study Smart
            </span>
          </div>

          <div>
            <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl">
              Your Academic Universe
            </h1>
            <p className="mt-3 max-w-xl text-base leading-relaxed text-[var(--sv-text-secondary)]">
              Keep lecture PDFs, board photos, YouTube explanations, ChatGPT &amp; Gemini threads,
              and quick revision notes cleanly organized by academic year, semester, and subject.
            </p>
          </div>

          {/* Interactive Live Cosmic Glass Theme Strip */}
          <div className="sv-glass sv-backdrop rounded-3xl p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--sv-text-secondary)]">
                <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                <span>Cosmic Glass Themes</span>
              </div>
              <span className="text-[11px] text-[var(--sv-text-muted)]">
                Preview live
              </span>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {COSMIC_THEMES.map((item) => {
                const active = item.id === theme;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTheme(item.id)}
                    className={`sv-transition flex items-center gap-2.5 rounded-2xl border px-3 py-2 text-left text-xs ${
                      active
                        ? 'border-white/55 bg-white/15 font-semibold text-white shadow-md'
                        : 'border-white/10 bg-white/[0.04] text-[var(--sv-text-secondary)] hover:bg-white/10'
                    }`}
                  >
                    <span
                      className="h-4 w-4 shrink-0 rounded-full border border-white/40 shadow"
                      style={{ background: item.previewBg }}
                    />
                    <span className="truncate flex-1">{item.name}</span>
                    {active && <Check className="h-3 w-3 shrink-0 text-indigo-200" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Sign-In / Workspace Card */}
        <div className="sv-modal-panel sv-backdrop rounded-3xl p-6 shadow-2xl sm:p-8 lg:col-span-5">
          {isUnauthorizedDomain ? (
            <div className="mb-4 space-y-2.5 rounded-2xl border border-amber-400/40 bg-amber-500/15 p-4 text-xs text-amber-100">
              <div className="flex items-center gap-2 font-bold text-amber-200">
                <ShieldCheck className="h-4 w-4 shrink-0 text-amber-300" />
                <span>1-Minute Setup: Authorize Vercel in Firebase</span>
              </div>
              <p className="leading-relaxed text-amber-100/90">
                Google requires adding your web address (
                <code className="rounded bg-black/40 px-1.5 py-0.5 font-mono text-amber-300">
                  {currentHostname}
                </code>
                ) to authorized domains before Google Login will work.
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <a
                  href="https://console.firebase.google.com/project/study-vault-c2f53/authentication/settings"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500/30 px-3 py-1.5 font-semibold text-amber-200 hover:bg-amber-500/40"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>Open Firebase Settings</span>
                </a>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(currentHostname);
                    setCopiedDomain(true);
                    setTimeout(() => setCopiedDomain(false), 2000);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 py-1.5 font-medium hover:bg-white/20"
                >
                  {copiedDomain ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      <span>Copied Domain!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy Domain</span>
                    </>
                  )}
                </button>
              </div>
              <div className="rounded-xl bg-black/25 p-2.5 text-[11px] text-amber-200/90 space-y-1">
                <p className="font-semibold">Quick 3 steps:</p>
                <ol className="list-decimal pl-4 space-y-0.5">
                  <li>In Firebase Console, click <strong>Authorized domains</strong></li>
                  <li>Click <strong>Add domain</strong> &amp; paste <code className="text-white">{currentHostname}</code></li>
                  <li>Click <strong>Add</strong> — done!</li>
                </ol>
              </div>
              <p className="text-[11px] text-amber-200/80">
                💡 <em>Tip: You can also use the <strong>Email &amp; Passcode</strong> tab right now to sign in immediately without waiting!</em>
              </p>
            </div>
          ) : rawErrorMessage ? (
            <div className="mb-4 rounded-2xl border border-rose-400/35 bg-rose-500/15 px-4 py-3 text-xs text-rose-200">
              {rawErrorMessage}
            </div>
          ) : null}

          {isFirebaseConfigured ? (
            <div className="space-y-5">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3 py-1 text-[11px] font-medium text-emerald-200">
                  <Cloud className="h-3.5 w-3.5" />
                  <span>Firebase Cloud Connected</span>
                </span>
                <h2 className="mt-2.5 text-xl font-bold">Sign in to StudyVault</h2>
                <p className="mt-1 text-xs text-[var(--sv-text-secondary)]">
                  Access your subjects, notes, PDFs, and shared class libraries securely.
                </p>
              </div>

              {/* Mode Selection Tabs */}
              <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-[var(--sv-border-glass)] bg-white/[0.04] p-1 text-xs font-medium">
                <button
                  type="button"
                  onClick={() => setAuthTab('google')}
                  className={`sv-transition flex items-center justify-center gap-2 rounded-xl py-2 ${
                    authTab === 'google'
                      ? 'bg-white/15 font-semibold text-white shadow'
                      : 'text-[var(--sv-text-muted)] hover:text-white'
                  }`}
                >
                  <Cloud className="h-3.5 w-3.5 text-sky-400" />
                  <span>Google Login</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAuthTab('email')}
                  className={`sv-transition flex items-center justify-center gap-2 rounded-xl py-2 ${
                    authTab === 'email'
                      ? 'bg-white/15 font-semibold text-white shadow'
                      : 'text-[var(--sv-text-muted)] hover:text-white'
                  }`}
                >
                  <Mail className="h-3.5 w-3.5 text-amber-300" />
                  <span>Email &amp; Passcode</span>
                </button>
              </div>

              {authTab === 'google' ? (
                <div className="space-y-4">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleGoogleSignIn()}
                    className="sv-transition flex w-full items-center justify-center gap-3 rounded-2xl py-3.5 text-sm font-semibold text-white shadow-lg hover:brightness-110 disabled:opacity-60"
                    style={{ background: 'var(--sv-cta-gradient)' }}
                  >
                    <Cloud className="h-4 w-4" />
                    <span>{submitting ? 'Connecting...' : 'Continue with Google'}</span>
                  </button>

                  <div className="rounded-2xl border border-indigo-400/20 bg-indigo-500/10 p-3 text-[11px] leading-relaxed text-indigo-100/90">
                    <p className="font-semibold text-indigo-200">Sharing with a friend? (Option 2)</p>
                    <p className="mt-0.5">
                      Your friend logs in here with <strong>their own Google account</strong>. You never share your password! Once in, you simply add their email in Settings &rarr; Collaborators.
                    </p>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleEmailAuth} className="space-y-3.5">
                  <div className="flex items-center justify-between text-xs text-[var(--sv-text-muted)]">
                    <span>{emailMode === 'signin' ? 'Sign in with credentials' : 'Create a new account'}</span>
                    <button
                      type="button"
                      onClick={() => setEmailMode((m) => (m === 'signin' ? 'signup' : 'signin'))}
                      className="font-medium text-amber-300 underline hover:text-amber-200"
                    >
                      {emailMode === 'signin' ? 'Need an account? Sign up' : 'Already have one? Sign in'}
                    </button>
                  </div>

                  {emailMode === 'signup' && (
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[var(--sv-text-secondary)]">
                        Your Name
                      </label>
                      <div className="relative">
                        <User className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[var(--sv-text-muted)]" />
                        <input
                          type="text"
                          value={displayName}
                          onChange={(e) => setDisplayName(e.target.value)}
                          placeholder="e.g. Parker V"
                          className="w-full rounded-2xl border border-[var(--sv-border-glass)] py-2.5 pl-10 pr-4 text-xs text-[var(--sv-text-primary)] placeholder:text-[var(--sv-text-muted)] focus:outline-none"
                          style={{ background: 'var(--sv-input-bg)' }}
                        />
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="mb-1 block text-xs font-medium text-[var(--sv-text-secondary)]">
                      Email Address
                    </label>
                    <div className="relative">
                      <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[var(--sv-text-muted)]" />
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@college.edu or class-vault@..."
                        required
                        className="w-full rounded-2xl border border-[var(--sv-border-glass)] py-2.5 pl-10 pr-4 text-xs text-[var(--sv-text-primary)] placeholder:text-[var(--sv-text-muted)] focus:outline-none"
                        style={{ background: 'var(--sv-input-bg)' }}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-[var(--sv-text-secondary)]">
                      Password
                    </label>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[var(--sv-text-muted)]" />
                      <input
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        required
                        minLength={6}
                        className="w-full rounded-2xl border border-[var(--sv-border-glass)] py-2.5 pl-10 pr-4 text-xs text-[var(--sv-text-primary)] placeholder:text-[var(--sv-text-muted)] focus:outline-none"
                        style={{ background: 'var(--sv-input-bg)' }}
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="sv-transition flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-xs font-semibold text-white shadow-lg hover:brightness-110 disabled:opacity-60"
                    style={{ background: 'var(--sv-cta-gradient)' }}
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    <span>
                      {submitting
                        ? 'Processing...'
                        : emailMode === 'signup'
                        ? 'Create Account & Enter'
                        : 'Sign In to Vault'}
                    </span>
                  </button>

                  <div className="rounded-2xl border border-amber-400/20 bg-amber-500/10 p-3 text-[11px] leading-relaxed text-amber-100/90">
                    <p className="font-semibold text-amber-200">Shared Class Vault (Option 1)</p>
                    <p className="mt-0.5">
                      You and your friend can share this single dedicated account without linking your personal Google credentials!
                    </p>
                  </div>
                </form>
              )}

              <form onSubmit={handleLocalStart} className="space-y-2.5 border-t border-[var(--sv-border-glass)] pt-3">
                <div className="flex items-center justify-between text-xs text-[var(--sv-text-muted)]">
                  <label htmlFor="local-name" className="font-medium text-[var(--sv-text-secondary)]">
                    Display Name
                  </label>
                  <span>Or test offline without login</span>
                </div>
                <input
                  id="local-name"
                  type="text"
                  value={localName}
                  onChange={(e) => setLocalName(e.target.value)}
                  placeholder="e.g., Parker V"
                  className="w-full rounded-2xl border border-[var(--sv-border-glass)] px-4 py-2.5 text-xs text-[var(--sv-text-primary)] placeholder:text-[var(--sv-text-muted)] focus:outline-none"
                  style={{ background: 'var(--sv-input-bg)' }}
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="sv-transition flex w-full items-center justify-center gap-2 rounded-2xl border border-[var(--sv-border-glass)] bg-white/5 py-2.5 text-xs font-medium text-[var(--sv-text-secondary)] hover:bg-white/10 hover:text-white disabled:opacity-60"
                >
                  <HardDrive className="h-3.5 w-3.5" />
                  <span>Open Local Workspace</span>
                </button>
              </form>

              <div className="flex items-center gap-2 text-xs text-[var(--sv-text-muted)]">
                <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>Protected by Firebase Authentication &amp; Firestore Security Rules</span>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/30 bg-sky-500/15 px-3 py-1 text-[11px] font-medium text-sky-200">
                  <Database className="h-3.5 w-3.5" />
                  <span>Local IndexedDB Active</span>
                </span>
                <h2 className="mt-3 text-xl font-bold">Enter StudyVault</h2>
                <p className="mt-1 text-xs leading-relaxed text-[var(--sv-text-secondary)]">
                  Your notes, PDFs, links, and subjects save directly to this browser&apos;s
                  offline IndexedDB database. Connect Firebase anytime for multi-device cloud sync.
                </p>
              </div>

              <form onSubmit={handleLocalStart} className="space-y-3.5">
                <div>
                  <label
                    htmlFor="local-name"
                    className="mb-1.5 block text-xs font-medium text-[var(--sv-text-secondary)]"
                  >
                    Display Name
                  </label>
                  <input
                    id="local-name"
                    type="text"
                    value={localName}
                    onChange={(e) => setLocalName(e.target.value)}
                    placeholder="e.g., Parker V"
                    className="w-full rounded-2xl border border-[var(--sv-border-glass)] px-4 py-3 text-sm text-[var(--sv-text-primary)] placeholder:text-[var(--sv-text-muted)] focus:border-[var(--sv-border-strong)] focus:outline-none"
                    style={{ background: 'var(--sv-input-bg)' }}
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="sv-transition flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-semibold text-white shadow-xl hover:brightness-110 active:scale-[0.99] disabled:opacity-60"
                  style={{ background: 'var(--sv-cta-gradient)' }}
                >
                  <HardDrive className="h-4 w-4" />
                  <span>Open Local Workspace</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>

              <div className="border-t border-[var(--sv-border-glass)] pt-3">
                <button
                  type="button"
                  onClick={() => setShowFirebaseSteps((v) => !v)}
                  className="flex w-full items-center justify-between text-xs font-medium text-[var(--sv-text-secondary)] hover:text-white"
                >
                  <span>Want Google Sign-In &amp; Cloud Sync?</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform ${
                      showFirebaseSteps ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {showFirebaseSteps && (
                  <p className="mt-2 rounded-2xl bg-black/25 p-3 text-[11px] leading-relaxed text-[var(--sv-text-muted)]">
                    Copy <code className="text-indigo-200">.env.example</code> to{' '}
                    <code className="text-indigo-200">.env</code> and add your Firebase Web App keys
                    ({REQUIRED_FIREBASE_ENV_KEYS.join(', ')}), then restart the dev server.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
      </div>
    </>
  );
}
