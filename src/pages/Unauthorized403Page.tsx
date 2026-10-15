import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { ShieldAlert, ArrowLeft, LogOut } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

export default function Unauthorized403Page() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, signOut } = useAuth();
  const state = location.state as { deniedPermission?: string; requiredRoles?: string[] } | undefined;

  return (
    <div className="min-h-screen bg-[#060911] flex items-center justify-center p-4 relative overflow-hidden">
      {/* Background cyber grid */}
      <div className="absolute inset-0 bg-[radial-gradient(rgba(255,255,255,0.03)_1px,transparent_1px)] [background-size:24px_24px] pointer-events-none" />
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-rose-500/10 rounded-full blur-3xl pointer-events-none" />

      <div className="bg-[#0C101D] border border-rose-500/20 shadow-[0_24px_64px_rgba(0,0,0,0.85)] rounded-2xl p-8 max-w-lg w-full relative z-10 space-y-6 text-center">
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-400 mb-1 mx-auto">
          <ShieldAlert className="w-8 h-8 stroke-[2.2]" />
        </div>

        <div className="space-y-2">
          <div className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-mono uppercase tracking-widest bg-rose-500/10 text-rose-300 border border-rose-500/30">
            SECURITY CLEARANCE VIOLATION
          </div>
          <h1 className="text-2xl font-bold text-white tracking-tight">
            403 - Forensic Access Restricted
          </h1>
          <p className="text-xs font-mono text-zinc-400 max-w-sm mx-auto">
            Your authenticated identity does not possess sufficient cryptographic authorization or clearance to inspect this forensic module.
          </p>
        </div>

        {user && (
          <div className="bg-zinc-950/60 border border-zinc-800/80 rounded-xl p-4 text-left font-mono text-xs space-y-2">
            <div className="flex justify-between text-zinc-400">
              <span>OPERATOR:</span>
              <span className="text-zinc-200">{user.email}</span>
            </div>
            <div className="flex justify-between text-zinc-400">
              <span>CLEARANCE:</span>
              <span className="text-cyan-400 font-semibold">{user.roles?.join(', ') || user.role}</span>
            </div>
            {state?.deniedPermission && (
              <div className="flex justify-between text-zinc-400">
                <span>REQUIRED PERMISSION:</span>
                <span className="text-rose-400 font-semibold">{state.deniedPermission}</span>
              </div>
            )}
            {state?.requiredRoles && (
              <div className="flex justify-between text-zinc-400">
                <span>REQUIRED ROLE:</span>
                <span className="text-amber-400 font-semibold">{state.requiredRoles.join(', ')}</span>
              </div>
            )}
          </div>
        )}

        <div className="flex items-center justify-center gap-3 pt-2">
          <button
            onClick={() => navigate('/dashboard')}
            className="flex-1 px-4 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-mono text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Return to Dashboard
          </button>
          <button
            onClick={async () => {
              await signOut();
              navigate('/login');
            }}
            className="px-4 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-mono text-xs font-medium flex items-center justify-center gap-2 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            Switch Session
          </button>
        </div>
      </div>
    </div>
  );
}
