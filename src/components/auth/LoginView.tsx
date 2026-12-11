import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../../auth';
import {
  ShieldCheck,
  Mail,
  ArrowRight,
  ArrowLeft,
  RefreshCw,
  Lock,
  ExternalLink
} from 'lucide-react';
import { LpuLogo } from '../common/LpuLogo';

export interface LoginViewProps {
  isExpiredSession?: boolean;
}

export const LoginView: React.FC<LoginViewProps> = ({ isExpiredSession = false }) => {
  const { signInWithOtp, verifyOtp } = useAuth();
  const [email, setEmail] = useState('');
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [step, setStep] = useState<'EMAIL' | 'OTP' | 'EXPIRED'>(isExpiredSession ? 'EXPIRED' : 'EMAIL');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [countdown, setCountdown] = useState(0);

  const otpInputRefs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    if (countdown > 0) {
      const timer = setTimeout(() => setCountdown(countdown - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [countdown]);

  useEffect(() => {
    if (step === 'OTP' && otpInputRefs.current[0]) {
      setTimeout(() => {
        otpInputRefs.current[0]?.focus();
      }, 100);
    }
  }, [step]);

  const handleRequestOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setError('');
    setMessage('');

    const targetEmail = email.trim();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(targetEmail)) {
      setError('Please enter a valid university administrative or club email.');
      return;
    }

    setLoading(true);
    try {
      const { error: err } = await signInWithOtp(targetEmail);
      if (err) {
        setError(err.message || 'Failed to dispatch verification code. Please check your connection.');
      } else {
        setStep('OTP');
        setOtpDigits(['', '', '', '', '', '']);
        setMessage(`6-digit authorization code dispatched to ${targetEmail}`);
        setCountdown(60);
      }
    } catch (err: any) {
      setError('An unexpected authentication error occurred.');
    } finally {
      setLoading(false);
    }
  };

  const handleOtpChange = (index: number, value: string) => {
    const cleaned = value.replace(/\D/g, '');
    if (!cleaned) {
      const newDigits = [...otpDigits];
      newDigits[index] = '';
      setOtpDigits(newDigits);
      return;
    }

    if (cleaned.length > 1) {
      const newDigits = [...otpDigits];
      for (let i = 0; i < cleaned.length && index + i < 6; i++) {
        newDigits[index + i] = cleaned[i];
      }
      setOtpDigits(newDigits);
      const nextFocus = Math.min(index + cleaned.length, 5);
      otpInputRefs.current[nextFocus]?.focus();
      return;
    }

    const newDigits = [...otpDigits];
    newDigits[index] = cleaned[0];
    setOtpDigits(newDigits);

    if (index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      if (!otpDigits[index] && index > 0) {
        otpInputRefs.current[index - 1]?.focus();
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      otpInputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pastedData = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pastedData) return;

    const newDigits = ['', '', '', '', '', ''];
    for (let i = 0; i < pastedData.length; i++) {
      newDigits[i] = pastedData[i];
    }
    setOtpDigits(newDigits);

    const focusIndex = Math.min(pastedData.length, 5);
    otpInputRefs.current[focusIndex]?.focus();
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');

    const fullCode = otpDigits.join('').trim();
    if (fullCode.length !== 6 || !/^\d{6}$/.test(fullCode)) {
      setError('Please enter the full 6-digit authorization code.');
      return;
    }

    setLoading(true);
    try {
      const { error: err } = await verifyOtp(email.trim(), fullCode);
      if (err) {
        setError(err.message || 'Invalid or expired verification code.');
      } else {
        setMessage('Identity verified. Loading administration workspace...');
      }
    } catch (err: any) {
      setError('An error occurred during verification.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-wrapper min-h-screen" style={{
      minHeight: '100vh',
      width: '100vw',
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'center',
      alignItems: 'center',
      padding: '32px 20px',
      backgroundColor: 'transparent',
      fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
      color: '#261812',
      position: 'relative',
      zIndex: 10,
      overflowX: 'hidden',
      boxSizing: 'border-box'
    }}>

      {/* Top Eyebrow Badge (Outside the Box at the Top) */}
      <div style={{ marginBottom: '16px', zIndex: 10 }}>
        <div className="login-eyebrow" style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '8px',
          padding: '7px 18px',
          borderRadius: '9999px',
          background: 'rgba(255, 255, 255, 0.88)',
          backdropFilter: 'blur(16px) saturate(160%)',
          WebkitBackdropFilter: 'blur(16px) saturate(160%)',
          border: '1px solid rgba(255, 255, 255, 0.85)',
          boxShadow: '0 8px 24px -6px rgba(7, 14, 28, 0.35), inset 0 1px 0 0 rgba(255, 255, 255, 0.9)'
        }}>
          <span style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '7px',
            height: '7px',
            borderRadius: '50%',
            backgroundColor: '#ff6b00',
            boxShadow: '0 0 10px 2px rgba(255, 107, 0, 0.5)'
          }} />
          <ShieldCheck size={14} style={{ color: '#ea580c' }} />
          <span style={{
            fontFamily: "'Outfit', sans-serif",
            fontSize: '12.5px',
            fontWeight: 800,
            letterSpacing: '0.12em',
            textTransform: 'uppercase',
            color: '#832e00',
            lineHeight: 1
          }}>
            OFFICIAL ADMIN PORTAL
          </span>
        </div>
      </div>

      {/* Main Elevated Frosted Glass Card Container */}
      <div className="login-card" style={{
        width: '100%',
        maxWidth: '540px',
        background: 'linear-gradient(135deg, rgba(12, 22, 42, 0.34) 0%, rgba(8, 15, 30, 0.28) 100%)',
        backdropFilter: 'blur(10px) saturate(140%)',
        WebkitBackdropFilter: 'blur(10px) saturate(140%)',
        borderRadius: '24px',
        border: '1px solid rgba(255, 255, 255, 0.24)',
        boxShadow: '0 24px 64px -12px rgba(0, 0, 0, 0.5), inset 0 1px 1px 0 rgba(255, 255, 255, 0.3), inset 0 -1px 1px 0 rgba(255, 255, 255, 0.06)',
        padding: '12px 42px 36px',
        position: 'relative',
        zIndex: 10,
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center'
      }}>

        {/* Clean LPU Logo at the top of the box */}
        <div style={{
          marginBottom: '2px',
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          filter: 'drop-shadow(0 4px 14px rgba(0, 0, 0, 0.55))'
        }}>
          <LpuLogo size={156} />
        </div>

        {/* Header inside the box */}
        <div style={{ textAlign: 'center', marginBottom: '32px', width: '100%' }}>
          {/* Centered Main Title */}
          <h1 className="login-text-title" style={{
            fontFamily: "'Plus Jakarta Sans', 'Outfit', sans-serif",
            fontSize: '42px',
            fontWeight: 800,
            color: '#ffffff',
            letterSpacing: '-0.03em',
            lineHeight: 1.1,
            margin: '0 0 34px 0',
            textAlign: 'center',
            textShadow: '0 2px 14px rgba(0, 0, 0, 0.75)'
          }}>
            LPU <span style={{ color: '#ff8533' }}>Events</span>
          </h1>

          <p className="login-text-muted" style={{
            fontSize: 'clamp(10.5px, 2.5vw, 14.5px)',
            letterSpacing: '0.008em',
            color: '#f1f5f9',
            fontWeight: 600,
            lineHeight: 1.5,
            margin: '0 auto',
            width: '100%',
            whiteSpace: 'nowrap',
            textShadow: '0 1px 10px rgba(0, 0, 0, 0.85)'
          }}>
            {step === 'EXPIRED'
              ? 'Your security session has expired. Re-authenticate to access your workspace.'
              : step === 'OTP'
                ? `Enter the 6-digit authorization code dispatched to your email.`
                : 'Sign in to manage campus events, approvals, and venue schedules.'}
          </p>
        </div>

        {/* Error Notification */}
        {error && (
          <div style={{
            width: '100%',
            padding: '12px 16px',
            borderRadius: '10px',
            backgroundColor: '#fee2e2',
            border: '1px solid rgba(220, 38, 38, 0.3)',
            color: '#dc2626',
            fontSize: '13px',
            lineHeight: 1.45,
            marginBottom: '20px',
            display: 'flex',
            alignItems: 'flex-start',
            gap: '10px',
            boxSizing: 'border-box'
          }}>
            <Lock size={15} style={{ flexShrink: 0, marginTop: '2px' }} />
            <span>{error}</span>
          </div>
        )}

        {/* Success Notification */}
        {message && (
          <div style={{
            width: 'calc(100% + 56px)',
            padding: '10px 14px',
            borderRadius: '10px',
            backgroundColor: '#dcfce7',
            border: '1px solid rgba(22, 163, 74, 0.3)',
            color: '#16a34a',
            fontSize: 'clamp(10px, 2.3vw, 12.2px)',
            lineHeight: 1.4,
            marginBottom: '20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            boxSizing: 'border-box'
          }}>
            <ShieldCheck size={15} style={{ flexShrink: 0 }} />
            <span style={{
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              minWidth: 0
            }}>{message}</span>
          </div>
        )}

        {/* STEP: EXPIRED SESSION */}
        {step === 'EXPIRED' && (
          <div style={{ width: '100%' }}>
            <button
              type="button"
              onClick={() => { setStep('EMAIL'); setError(''); setMessage(''); }}
              style={{
                width: '100%',
                height: '52px',
                borderRadius: '12px',
                backgroundColor: '#ff6b00',
                color: '#ffffff',
                border: 'none',
                fontSize: '15px',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                boxShadow: '0 4px 14px rgba(255, 107, 0, 0.25)'
              }}
            >
              <span>Return to Email Sign In</span>
              <ArrowRight size={17} />
            </button>
          </div>
        )}

        {/* STEP 1: EMAIL INPUT */}
        {step === 'EMAIL' && (
          <form onSubmit={handleRequestOtp} style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '22px' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '9px' }}>
              <label
                htmlFor="adminEmail"
                className="login-text-title"
                style={{
                  fontSize: '13px',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                  color: '#ffffff',
                  textShadow: '0 1px 8px rgba(0, 0, 0, 0.85)'
                }}
              >
                Official Administrative Email
              </label>

              <div style={{ position: 'relative', width: '100%' }}>
                <Mail
                  size={19}
                  style={{
                    position: 'absolute',
                    left: '17px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: '#6b7280',
                    pointerEvents: 'none',
                    zIndex: 1
                  }}
                />
                <input
                  id="adminEmail"
                  className="login-input"
                  type="email"
                  placeholder="e.g. club.lead@lpu.co.in"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={loading}
                  required
                  autoComplete="username"
                  autoFocus
                  style={{
                    width: '100%',
                    height: '56px',
                    padding: '0 18px 0 48px',
                    backgroundColor: 'rgba(255, 255, 255, 0.92)',
                    backdropFilter: 'blur(8px)',
                    border: '1.5px solid rgba(255, 255, 255, 0.85)',
                    borderRadius: '14px',
                    color: '#111827',
                    fontSize: '16px',
                    fontWeight: 500,
                    outline: 'none',
                    boxSizing: 'border-box',
                    boxShadow: '0 2px 10px rgba(0, 0, 0, 0.08)',
                    transition: 'border-color 0.2s, box-shadow 0.2s'
                  }}
                  onFocus={(e) => {
                    e.target.style.borderColor = '#ff6b00';
                    e.target.style.boxShadow = '0 0 0 3.5px rgba(255, 107, 0, 0.18)';
                  }}
                  onBlur={(e) => {
                    e.target.style.borderColor = 'rgba(255, 255, 255, 0.85)';
                    e.target.style.boxShadow = '0 2px 10px rgba(0, 0, 0, 0.08)';
                  }}
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || !email.trim()}
              style={{
                width: '100%',
                height: '56px',
                borderRadius: '14px',
                background: 'linear-gradient(135deg, #ff6b00 0%, #ea580c 100%)',
                color: '#ffffff',
                border: 'none',
                fontSize: '16px',
                fontWeight: 700,
                cursor: loading || !email.trim() ? 'not-allowed' : 'pointer',
                opacity: loading || !email.trim() ? 0.65 : 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                boxShadow: '0 6px 18px -4px rgba(255, 107, 0, 0.35)',
                transition: 'all 0.2s ease'
              }}
              onMouseEnter={(e) => {
                if (!loading && email.trim()) {
                  e.currentTarget.style.filter = 'brightness(1.05)';
                  e.currentTarget.style.transform = 'translateY(-1px)';
                }
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.filter = 'none';
                e.currentTarget.style.transform = 'none';
              }}
            >
              {loading ? (
                <>
                  <RefreshCw size={17} className="pulse-dot" />
                  <span>Dispatching Code...</span>
                </>
              ) : (
                <>
                  <span>Send Verification Code</span>
                  <ArrowRight size={17} />
                </>
              )}
            </button>
          </form>
        )}

        {/* STEP 2: OTP VERIFICATION */}
        {step === 'OTP' && (
          <form onSubmit={handleVerifyOtp} style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '22px' }}>
            <div className="login-otp-box" style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '11px 15px',
              borderRadius: '10px',
              backgroundColor: '#ffeae1',
              border: '1px solid #e2bfb0',
              fontSize: '13px'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', overflow: 'hidden' }}>
                <Mail size={14} style={{ color: '#ff6b00', flexShrink: 0 }} />
                <span className="login-text-title" style={{ color: '#261812', fontWeight: 600, textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>
                  {email}
                </span>
              </div>
              <button
                type="button"
                onClick={() => { setStep('EMAIL'); setError(''); setMessage(''); }}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#ff6b00',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  textDecoration: 'underline',
                  padding: 0,
                  flexShrink: 0
                }}
              >
                Change
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <label
                className="login-text-title"
                style={{
                  fontSize: '11.5px',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                  color: '#ffffff',
                  textAlign: 'center',
                  textShadow: '0 1px 8px rgba(0, 0, 0, 0.85)'
                }}
              >
                6-Digit Verification Code
              </label>

              <div style={{
                display: 'flex',
                justifyContent: 'center',
                gap: '8px'
              }}>
                {otpDigits.map((digit, idx) => (
                  <input
                    key={idx}
                    ref={(el) => (otpInputRefs.current[idx] = el)}
                    className="login-input"
                    type="text"
                    inputMode="numeric"
                    maxLength={1}
                    value={digit}
                    onChange={(e) => handleOtpChange(idx, e.target.value)}
                    onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                    onPaste={handleOtpPaste}
                    disabled={loading}
                    autoComplete="one-time-code"
                    style={{
                      width: '48px',
                      height: '54px',
                      borderRadius: '10px',
                      backgroundColor: '#ffffff',
                      border: digit ? '2px solid #ff6b00' : '1.5px solid #d4a896',
                      color: '#261812',
                      fontSize: '21px',
                      fontWeight: 800,
                      fontFamily: "'JetBrains Mono', monospace",
                      textAlign: 'center',
                      outline: 'none',
                      boxShadow: digit ? '0 0 0 3px rgba(255, 107, 0, 0.12)' : 'none',
                      transition: 'border-color 0.15s ease, box-shadow 0.15s ease'
                    }}
                    onFocus={(e) => {
                      e.target.style.borderColor = '#ff6b00';
                      e.target.style.boxShadow = '0 0 0 3px rgba(255, 107, 0, 0.15)';
                    }}
                    onBlur={(e) => {
                      e.target.style.borderColor = digit ? '#ff6b00' : '#d4a896';
                      e.target.style.boxShadow = digit ? '0 0 0 3px rgba(255, 107, 0, 0.12)' : 'none';
                    }}
                  />
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || otpDigits.join('').length !== 6}
              style={{
                width: '100%',
                height: '56px',
                borderRadius: '14px',
                background: 'linear-gradient(135deg, #ff6b00 0%, #ea580c 100%)',
                color: '#ffffff',
                border: 'none',
                fontSize: '16px',
                fontWeight: 700,
                cursor: loading || otpDigits.join('').length !== 6 ? 'not-allowed' : 'pointer',
                opacity: loading || otpDigits.join('').length !== 6 ? 0.65 : 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                boxShadow: '0 6px 18px -4px rgba(255, 107, 0, 0.35)',
                transition: 'all 0.2s ease'
              }}
              onMouseEnter={(e) => {
                if (!loading && otpDigits.join('').length === 6) {
                  e.currentTarget.style.filter = 'brightness(1.05)';
                  e.currentTarget.style.transform = 'translateY(-1px)';
                }
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.filter = 'none';
                e.currentTarget.style.transform = 'none';
              }}
            >
              {loading ? (
                <>
                  <RefreshCw size={17} className="pulse-dot" />
                  <span>Verifying Code...</span>
                </>
              ) : (
                <>
                  <ShieldCheck size={18} />
                  <span>Authenticate & Enter Console</span>
                </>
              )}
            </button>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '13px', paddingTop: '2px' }}>
              <button
                type="button"
                className="login-text-title"
                onClick={() => { setStep('EMAIL'); setOtpDigits(['', '', '', '', '', '']); setError(''); setMessage(''); }}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#f1f5f9',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  cursor: 'pointer',
                  fontSize: '12.5px',
                  fontWeight: 600,
                  padding: 0,
                  textShadow: '0 1px 8px rgba(0, 0, 0, 0.85)'
                }}
              >
                <ArrowLeft size={14} />
                <span>Change Email</span>
              </button>

              <button
                type="button"
                disabled={countdown > 0 || loading}
                onClick={() => handleRequestOtp()}
                style={{
                  background: 'none',
                  border: 'none',
                  color: countdown > 0 ? '#cbd5e1' : '#ff8533',
                  fontWeight: 700,
                  cursor: countdown > 0 || loading ? 'not-allowed' : 'pointer',
                  fontSize: '12.5px',
                  padding: 0,
                  textShadow: '0 1px 8px rgba(0, 0, 0, 0.85)'
                }}
              >
                {countdown > 0 ? `Resend Code (${countdown}s)` : 'Resend Code'}
              </button>
            </div>
          </form>
        )}

        {/* Security Indicator inside the box */}
        <div className="login-text-muted" style={{
          width: '100%',
          marginTop: '26px',
          paddingTop: '18px',
          borderTop: '1px solid rgba(255, 255, 255, 0.2)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '7px',
          color: '#e2e8f0',
          fontWeight: 600,
          fontSize: '13px',
          textShadow: '0 1px 8px rgba(0, 0, 0, 0.85)'
        }}>
          <Lock size={14} />
          <span>Role-Based Access Control • Zero Credential Exposure</span>
        </div>

      </div>

      {/* Global Student Portal Footer Navigation (Outside the box) */}
      <div className="login-eyebrow" style={{
        marginTop: '16px',
        padding: '8px 18px',
        borderRadius: '9999px',
        background: 'rgba(255, 255, 255, 0.88)',
        backdropFilter: 'blur(16px) saturate(160%)',
        WebkitBackdropFilter: 'blur(16px) saturate(160%)',
        border: '1px solid rgba(255, 255, 255, 0.85)',
        boxShadow: '0 8px 24px -6px rgba(7, 14, 28, 0.35)',
        display: 'flex',
        alignItems: 'center',
        gap: '6px',
        fontSize: '12.5px',
        color: '#4a342b',
        zIndex: 10
      }}>
        <span>Are you a student?</span>
        <a
          href="https://lpuevents.live"
          style={{
            color: '#a04100',
            fontWeight: 700,
            textDecoration: 'none',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '3px'
          }}
          target="_blank"
          rel="noopener noreferrer"
        >
          <span>Explore Student Events Hub</span>
          <ExternalLink size={12} />
        </a>
      </div>

    </div>
  );
};
