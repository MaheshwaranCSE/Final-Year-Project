import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Shield, KeyRound, Lock, AlertCircle, CheckCircle2, ArrowRight } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { apiAuth } from '../lib/apiAuth';

export default function PasswordChangePage() {
  const { user, token, signOut, refreshUser } = useAuth();
  const navigate = useNavigate();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);

  // Password policy checks
  const isMinLength = newPassword.length >= 12;
  const hasUpper = /[A-Z]/.test(newPassword);
  const hasLower = /[a-z]/.test(newPassword);
  const hasNumber = /[0-9]/.test(newPassword);
  const hasSpecial = /[^A-Za-z0-9]/.test(newPassword);
  const isMatching = newPassword.length > 0 && newPassword === confirmPassword;
  const isPolicySatisfied = isMinLength && hasUpper && hasLower && hasNumber && hasSpecial && isMatching;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!isPolicySatisfied) {
      setError('Please satisfy all password complexity and match requirements.');
      return;
    }

    setLoading(true);
    try {
      const activeToken = token || localStorage.getItem('auth_token') || '';
      await apiAuth.changePassword(currentPassword, newPassword, activeToken);
      setSuccess(true);
      // Wait 1.5 seconds then refresh and go to dashboard
      setTimeout(async () => {
        await refreshUser();
        navigate('/dashboard', { replace: true });
      }, 1500);
    } catch (err: any) {
      setError(err?.message || 'Password update failed. Verify current credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#060911] flex items-center justify-center p-4 relative overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(rgba(255,255,255,0.04)_1px,transparent_1px)] [background-size:24px_24px] pointer-events-none" />
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />

      <div className="bg-[#0C101D] border border-white/[0.08] shadow-[0_24px_64px_rgba(0,0,0,0.85)] rounded-2xl p-8 max-w-md w-full relative z-10 space-y-6">
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-400 mb-1">
            <KeyRound className="w-6 h-6 stroke-[2.2]" />
          </div>
          <div className="flex items-center justify-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono uppercase tracking-widest bg-amber-500/10 text-amber-300 border border-amber-500/30 font-medium">
              MANDATORY SECURITY ACTION
            </span>
          </div>
          <h1 className="text-2xl font-bold text-white tracking-tight">
            Update Initial Credentials
          </h1>
          <p className="text-xs font-mono text-zinc-400">
            {user?.email} is required to set a permanent, high-entropy password before accessing the forensic suite.
          </p>
        </div>

        {error && (
          <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-mono flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-mono flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>Credentials updated. Initializing cryptographic session...</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-mono text-zinc-400 uppercase tracking-wider">
              Current / Temporary Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-zinc-500 absolute left-3.5 top-3" />
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Temporary password from admin"
                className="w-full pl-10 pr-4 py-2 bg-zinc-950/80 border border-zinc-800 rounded-xl text-white text-xs font-mono placeholder:text-zinc-600 focus:outline-none focus:border-cyan-500/50"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-mono text-zinc-400 uppercase tracking-wider">
              New Password (Min 12 Characters)
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-zinc-500 absolute left-3.5 top-3" />
              <input
                type="password"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="High-entropy permanent password"
                className="w-full pl-10 pr-4 py-2 bg-zinc-950/80 border border-zinc-800 rounded-xl text-white text-xs font-mono placeholder:text-zinc-600 focus:outline-none focus:border-cyan-500/50"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-mono text-zinc-400 uppercase tracking-wider">
              Confirm New Password
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-zinc-500 absolute left-3.5 top-3" />
              <input
                type="password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter new password"
                className="w-full pl-10 pr-4 py-2 bg-zinc-950/80 border border-zinc-800 rounded-xl text-white text-xs font-mono placeholder:text-zinc-600 focus:outline-none focus:border-cyan-500/50"
              />
            </div>
          </div>

          {/* Password Policy Checklist */}
          <div className="bg-zinc-950/60 border border-zinc-800/80 rounded-xl p-3 text-[11px] font-mono space-y-1.5">
            <div className="text-zinc-400 font-semibold mb-1">ZERO-TRUST SECURITY POLICY:</div>
            <div className={`flex items-center gap-1.5 ${isMinLength ? 'text-emerald-400' : 'text-zinc-500'}`}>
              <span className="w-1.5 h-1.5 rounded-full bg-current" />
              At least 12 characters ({newPassword.length}/12)
            </div>
            <div className={`flex items-center gap-1.5 ${hasUpper && hasLower ? 'text-emerald-400' : 'text-zinc-500'}`}>
              <span className="w-1.5 h-1.5 rounded-full bg-current" />
              Uppercase and lowercase letters
            </div>
            <div className={`flex items-center gap-1.5 ${hasNumber && hasSpecial ? 'text-emerald-400' : 'text-zinc-500'}`}>
              <span className="w-1.5 h-1.5 rounded-full bg-current" />
              Numbers and special symbols (!@#$%^&*...)
            </div>
            <div className={`flex items-center gap-1.5 ${isMatching ? 'text-emerald-400' : 'text-zinc-500'}`}>
              <span className="w-1.5 h-1.5 rounded-full bg-current" />
              Passwords match exactly
            </div>
          </div>

          <button
            type="submit"
            disabled={loading || !isPolicySatisfied}
            className="w-full py-2.5 px-4 bg-cyan-600 hover:bg-cyan-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-mono font-semibold rounded-xl flex items-center justify-center gap-2 transition-colors shadow-lg shadow-cyan-900/20"
          >
            {loading ? 'Committing New Credentials...' : 'Establish Permanent Password'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        <div className="text-center pt-2">
          <button
            type="button"
            onClick={async () => {
              await signOut();
              navigate('/login');
            }}
            className="text-[11px] font-mono text-zinc-500 hover:text-zinc-300 underline"
          >
            Cancel and log out
          </button>
        </div>
      </div>
    </div>
  );
}
