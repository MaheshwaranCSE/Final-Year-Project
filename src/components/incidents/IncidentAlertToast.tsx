import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, X, ExternalLink, Volume2 } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { buildSseUrl, fetchSseToken, formatIst } from '../../services/aiIncidentService';

interface SseIncidentPayload {
  eventId: string;
  category: string;
  severity: number;
  label: string;
  confidence: number;
  startTime: string;
  cameraId: string;
  cameraLocation: string;
  status: string;
}

function playAlertChime(severity: number) {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = severity === 1 ? 'sawtooth' : 'sine';
    osc.frequency.setValueAtTime(severity === 1 ? 880 : 620, ctx.currentTime);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.45);
  } catch {
    // Browser autoplay policy may block sound before user gesture
  }
}

export const IncidentAlertToast: React.FC = () => {
  const { user, hasPermission } = useAuth();
  const navigate = useNavigate();
  const [alerts, setAlerts] = useState<SseIncidentPayload[]>([]);

  useEffect(() => {
    if (!user || (!hasPermission('camera:view') && !hasPermission('incident:acknowledge'))) {
      return;
    }

    let source: EventSource | null = null;
    let cancelled = false;
    let reconnectTimer: number | null = null;

    const connect = async () => {
      try {
        const token = await fetchSseToken();
        if (cancelled) return;
        source = new EventSource(buildSseUrl(token));

        source.addEventListener('incident', (ev: MessageEvent) => {
          try {
            const payload: SseIncidentPayload = JSON.parse(ev.data);
            setAlerts((prev) => [payload, ...prev].slice(0, 4));
            playAlertChime(payload.severity);
          } catch {
            // ignore malformed event
          }
        });

        source.onerror = () => {
          source?.close();
          if (!cancelled) {
            reconnectTimer = window.setTimeout(connect, 5000);
          }
        };
      } catch {
        if (!cancelled) {
          reconnectTimer = window.setTimeout(connect, 10000);
        }
      }
    };

    connect();

    return () => {
      cancelled = true;
      source?.close();
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
    };
  }, [user, hasPermission]);

  if (alerts.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-[100] flex flex-col gap-2.5 w-[340px] max-w-[92vw]">
      {alerts.map((alert) => {
        const isSev1 = alert.severity === 1;
        return (
          <div
            key={alert.eventId}
            className={`rounded-xl border p-3.5 shadow-2xl backdrop-blur-md transition-all ${
              isSev1
                ? 'bg-rose-950/95 border-rose-500/50 text-rose-50'
                : 'bg-amber-950/95 border-amber-500/50 text-amber-50'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className={`w-4 h-4 shrink-0 ${isSev1 ? 'text-rose-400' : 'text-amber-400'}`} />
                <span className="text-xs font-bold uppercase tracking-wider">
                  Severity {alert.severity} · {alert.label}
                </span>
              </div>
              <button
                onClick={() => setAlerts((prev) => prev.filter((a) => a.eventId !== alert.eventId))}
                className="text-white/60 hover:text-white cursor-pointer"
                aria-label="Dismiss alert"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-2 text-xs text-white/80 space-y-0.5">
              <div>
                Camera: <span className="font-mono text-white">{alert.cameraId}</span>
                {alert.cameraLocation ? ` · ${alert.cameraLocation}` : ''}
              </div>
              <div>Time: {formatIst(alert.startTime)}</div>
              <div className="flex items-center gap-1.5">
                <Volume2 className="w-3 h-3 opacity-70" />
                <span>Confidence: {(alert.confidence * 100).toFixed(1)}%</span>
              </div>
            </div>

            <button
              onClick={() => {
                navigate(`/incidents?eventId=${encodeURIComponent(alert.eventId)}`);
                setAlerts((prev) => prev.filter((a) => a.eventId !== alert.eventId));
              }}
              className="mt-2.5 w-full flex items-center justify-center gap-1.5 text-xs font-semibold py-1.5 rounded-lg bg-white/15 hover:bg-white/25 transition-colors cursor-pointer"
            >
              View Incident <ExternalLink className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};

export default IncidentAlertToast;
