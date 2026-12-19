import { useState } from 'react'
import { Eye, EyeOff, MailCheck } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useTheme } from '../context/ThemeContext'

export function AuthPage() {
  const { login, register, verifyEmail, resendVerification, devVerificationCode } = useAuth()
  const { dark } = useTheme()

  const [mode, setMode] = useState<'login' | 'register' | 'verify'>('login')
  const [identifier, setIdentifier] = useState('')
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [verifyCode, setVerifyCode] = useState('')
  const [verifyHint, setVerifyHint] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const usernameValid =
    /^[a-zA-Z][a-zA-Z0-9._]{2,23}$/.test(username.trim()) &&
    !/[._]{2}/.test(username) &&
    !/[._]$/.test(username)

  const pwRules = {
    len: password.length >= 8,
    upper: /[A-Z]/.test(password),
    lower: /[a-z]/.test(password),
    num: /\d/.test(password),
    special: /[^A-Za-z0-9]/.test(password),
  }
  const passwordStrong = Object.values(pwRules).every(Boolean)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      if (mode === 'login') {
        await login(identifier, password)
      } else if (mode === 'register') {
        const res = await register(username, email, password, displayName)
        if (res.verification_required && (res.email_sent || res.dev_verification_code)) {
          setMode('verify')
          setVerifyHint(
            res.email_sent
              ? `We sent a 6-digit code to ${res.user.email}.`
              : 'Enter your verification code below.'
          )
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Authentication failed'
      setError(msg)
      if (msg.toLowerCase().includes('verify your email') && identifier.includes('@')) {
        setEmail(identifier)
        setMode('verify')
      }
    } finally {
      setSubmitting(false)
    }
  }

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      await verifyEmail(email, verifyCode.trim())
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid verification code')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen w-full bg-[#07060A]">
      <div
        className={`mx-auto flex min-h-screen w-full max-w-[430px] flex-col justify-center px-5 py-8 shadow-2xl ${
          dark ? 'aura-bg text-white' : 'aura-bg-light text-[#141218]'
        }`}
      >
        <div className="mb-7 flex items-center gap-3.5">
          <img src="/icon.svg" alt="Curio" className="h-14 w-14 rounded-2xl shadow-lg" />
          <div>
            <h1 className="text-[34px] font-extrabold leading-none tracking-tight">Curio</h1>
            <p className="mt-1 text-sm font-medium opacity-70">Explore things that interest you.</p>
          </div>
        </div>

        <div className="glass-card rounded-[30px] p-5 shadow-xl">
          {mode === 'verify' ? (
            <form onSubmit={handleVerify} className="space-y-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#D5F45A] text-[#111115]">
                  <MailCheck className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold">Verify your email</h2>
                  <p className="text-xs opacity-70">{email}</p>
                </div>
              </div>

              {verifyHint && <p className="text-xs opacity-80">{verifyHint}</p>}
              {devVerificationCode && (
                <p className="rounded-xl bg-[#D5F45A]/15 px-3 py-2 text-xs font-bold text-[#95b800] dark:text-[#D5F45A]">
                  Dev code: <span className="font-mono">{devVerificationCode}</span>
                </p>
              )}

              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                value={verifyCode}
                onChange={(e) => setVerifyCode(e.target.value)}
                placeholder="6-digit code"
                className="input-field text-center font-mono text-lg tracking-widest"
              />

              {error && <p className="text-sm font-medium text-rose-500">{error}</p>}

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-full bg-[#D5F45A] py-3.5 text-base font-bold text-[#111115]"
              >
                {submitting ? 'Verifying...' : 'Verify & Continue'}
              </button>

              <div className="flex justify-between text-xs font-bold">
                <button
                  type="button"
                  onClick={() => void resendVerification(email).then((r) => setVerifyHint(r.emailSent ? 'Code resent!' : 'Check email config.'))}
                  className="opacity-75 hover:opacity-100"
                >
                  Resend code
                </button>
                <button type="button" onClick={() => setMode('login')} className="opacity-75 hover:opacity-100">
                  Back to Sign In
                </button>
              </div>
            </form>
          ) : (
            <>
              <div className="mb-5 flex rounded-full bg-black/10 p-1 dark:bg-black/35">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login')
                    setError(null)
                  }}
                  className={`flex-1 rounded-full py-2.5 text-sm font-bold transition ${
                    mode === 'login' ? 'bg-[#D5F45A] text-[#111115] shadow-sm' : 'opacity-65'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('register')
                    setError(null)
                  }}
                  className={`flex-1 rounded-full py-2.5 text-sm font-bold transition ${
                    mode === 'register' ? 'bg-[#D5F45A] text-[#111115] shadow-sm' : 'opacity-65'
                  }`}
                >
                  Sign Up
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-3">
                {mode === 'login' ? (
                  <>
                    <input
                      type="text"
                      required
                      autoComplete="username"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="Username or email"
                      className="input-field"
                    />
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Password"
                        className="input-field pr-11"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((s) => !s)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 p-1 opacity-60"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <input
                      type="text"
                      required
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Full name"
                      className="input-field"
                    />
                    <div>
                      <input
                        type="text"
                        required
                        value={username}
                        onChange={(e) => setUsername(e.target.value.toLowerCase())}
                        placeholder="Username (e.g. maya_k)"
                        className="input-field"
                      />
                      {username.length > 0 && (
                        <p
                          className={`mt-1 px-1 text-[11px] font-semibold ${
                            usernameValid ? 'text-emerald-500' : 'text-amber-500'
                          }`}
                        >
                          {usernameValid
                            ? '✓ Valid username format'
                            : '3-24 chars, starts with a letter, only a-z, 0-9, . or _'}
                        </p>
                      )}
                    </div>
                    <input
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="Email address"
                      className="input-field"
                    />
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete="new-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Strong password"
                        className="input-field pr-11"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((s) => !s)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 p-1 opacity-60"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>

                    {password.length > 0 && (
                      <div className="grid grid-cols-2 gap-1 rounded-2xl bg-black/5 p-3 text-[11px] font-semibold dark:bg-black/25">
                        <span className={pwRules.len ? 'text-emerald-500' : 'opacity-45'}>✓ 8+ characters</span>
                        <span className={pwRules.upper ? 'text-emerald-500' : 'opacity-45'}>✓ Uppercase (A-Z)</span>
                        <span className={pwRules.lower ? 'text-emerald-500' : 'opacity-45'}>✓ Lowercase (a-z)</span>
                        <span className={pwRules.num ? 'text-emerald-500' : 'opacity-45'}>✓ Number (0-9)</span>
                        <span className={pwRules.special ? 'text-emerald-500' : 'opacity-45'}>✓ Special (!@#$...)</span>
                      </div>
                    )}
                  </>
                )}

                {error && <p className="text-sm font-medium text-rose-500">{error}</p>}

                <button
                  type="submit"
                  disabled={submitting || (mode === 'register' && (!usernameValid || !passwordStrong))}
                  className="w-full rounded-full bg-[#D5F45A] py-3.5 text-base font-bold text-[#111115] shadow-md disabled:opacity-40"
                >
                  {submitting ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Account'}
                </button>
              </form>

              {mode === 'login' && (
                <button
                  type="button"
                  onClick={() => {
                    setIdentifier('maya_learner')
                    setPassword('demo1234')
                  }}
                  className="mt-3 w-full rounded-full border border-black/15 py-2.5 text-xs font-bold opacity-75 hover:opacity-100 dark:border-white/15"
                >
                  Try Demo Learner (maya_learner)
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
