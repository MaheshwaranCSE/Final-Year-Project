import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Compass, ArrowLeft } from 'lucide-react';

export default function NotFound404Page() {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-[#060911] flex items-center justify-center p-4 relative overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(rgba(255,255,255,0.03)_1px,transparent_1px)] [background-size:24px_24px] pointer-events-none" />

      <div className="bg-[#0C101D] border border-zinc-800 shadow-[0_24px_64px_rgba(0,0,0,0.85)] rounded-2xl p-8 max-w-md w-full relative z-10 space-y-6 text-center">
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 text-cyan-400 mx-auto">
          <Compass className="w-8 h-8 stroke-[2.2]" />
        </div>

        <div className="space-y-2">
          <div className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-mono uppercase tracking-widest bg-cyan-500/10 text-cyan-300 border border-cyan-500/30">
            NON-EXISTENT VAULT NODE
          </div>
          <h1 className="text-2xl font-bold text-white tracking-tight">
            404 - Forensic Route Not Found
          </h1>
          <p className="text-xs font-mono text-zinc-400 max-w-xs mx-auto">
            The cryptographic ledger coordinate or page you requested does not exist on this forensic node.
          </p>
        </div>

        <button
          onClick={() => navigate('/dashboard')}
          className="w-full px-4 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-mono text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Return to Dashboard
        </button>
      </div>
    </div>
  );
}
