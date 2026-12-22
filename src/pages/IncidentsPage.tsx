import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  XCircle,
  RefreshCw,
  ShieldAlert,
  Clock,
  Camera,
  Hash,
  X,
} from 'lucide-react';
import {
  AiIncidentRecord,
  buildClipUrl,
  buildSnapshotUrl,
  fetchAiIncidents,
  fetchMediaToken,
  formatIst,
  reviewAiIncident,
} from '../services/aiIncidentService';

export const IncidentsPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [incidents, setIncidents] = useState<AiIncidentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [severityFilter, setSeverityFilter] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');

  // Detail modal state
  const [selected, setSelected] = useState<AiIncidentRecord | null>(null);
  const [mediaToken, setMediaToken] = useState<string | null>(null);
  const [reviewNotes, setReviewNotes] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);

  const loadIncidents = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAiIncidents({
        severity: severityFilter ? Number(severityFilter) : undefined,
        status: statusFilter || undefined,
        from: fromDate ? new Date(fromDate + 'T00:00:00+05:30').toISOString() : undefined,
        to: toDate ? new Date(toDate + 'T23:59:59+05:30').toISOString() : undefined,
      });
      setIncidents(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load incidents');
    } finally {
      setLoading(false);
    }
  }, [severityFilter, statusFilter, fromDate, toDate]);

  useEffect(() => {
    loadIncidents();
  }, [loadIncidents]);

  const openDetail = useCallback(async (inc: AiIncidentRecord) => {
    setSelected(inc);
    setReviewNotes(inc.notes || '');
    setMediaToken(null);
    try {
      const tok = await fetchMediaToken(inc.eventId);
      setMediaToken(tok);
    } catch {
      setMediaToken(null);
    }
  }, []);

  // Auto-open incident from alert link (?eventId=...)
  useEffect(() => {
    const targetId = searchParams.get('eventId');
    if (targetId && incidents.length > 0) {
      const found = incidents.find((i) => i.eventId === targetId);
      if (found) {
        openDetail(found);
      }
    }
  }, [searchParams, incidents, openDetail]);

  const handleReview = async (status: 'CONFIRMED' | 'FALSE_ALARM') => {
    if (!selected) return;
    setSubmitting(true);
    try {
      const updated = await reviewAiIncident(selected.eventId, status, reviewNotes);
      setSelected(updated);
      setIncidents((prev) => prev.map((i) => (i.eventId === updated.eventId ? updated : i)));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Review submission failed');
    } finally {
      setSubmitting(false);
    }
  };

  const closeDetail = () => {
    setSelected(null);
    setMediaToken(null);
    if (searchParams.has('eventId')) {
      searchParams.delete('eventId');
      setSearchParams(searchParams, { replace: true });
    }
  };

  const parseObjects = (jsonStr: string | null) => {
    if (!jsonStr) return [];
    try {
      const parsed = JSON.parse(jsonStr);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6 text-slate-100">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2.5">
            <ShieldAlert className="w-6 h-6 text-amber-400" />
            AI Incident Monitoring
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            All detections are labelled as <strong className="text-slate-200">Suspected</strong> events for human review. Times shown in Asia/Kolkata (IST).
          </p>
        </div>
        <button
          onClick={loadIncidents}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.1] text-sm font-medium cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-[#0B1120] border border-white/[0.08] rounded-xl p-4">
        <div>
          <label className="block text-xs text-slate-400 mb-1">Severity</label>
          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            className="w-full rounded-lg bg-[#060911] border border-white/[0.1] px-3 py-2 text-sm text-white"
          >
            <option value="">All Severities</option>
            <option value="1">Severity 1 (Suspected Violent Crime)</option>
            <option value="2">Severity 2 (Suspected Accident)</option>
          </select>
        </div>
        <div>
          <label className="block text-xs text-slate-400 mb-1">Status</label>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full rounded-lg bg-[#060911] border border-white/[0.1] px-3 py-2 text-sm text-white"
          >
            <option value="">All Statuses</option>
            <option value="NEW">New</option>
            <option value="CONFIRMED">Confirmed</option>
            <option value="FALSE_ALARM">False Alarm</option>
          </select>
        </div>
        <div>
          <label className="block text-xs text-slate-400 mb-1">From Date (IST)</label>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="w-full rounded-lg bg-[#060911] border border-white/[0.1] px-3 py-2 text-sm text-white"
          />
        </div>
        <div>
          <label className="block text-xs text-slate-400 mb-1">To Date (IST)</label>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="w-full rounded-lg bg-[#060911] border border-white/[0.1] px-3 py-2 text-sm text-white"
          />
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-950/40 px-4 py-3 text-sm text-rose-200">
          {error}
        </div>
      )}

      {/* Incident List */}
      <div className="bg-[#0B1120] border border-white/[0.08] rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-400">Loading incidents...</div>
        ) : incidents.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-400">
            No AI incidents recorded matching these filters yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-white/[0.03] text-xs uppercase text-slate-400 border-b border-white/[0.08]">
                <tr>
                  <th className="px-4 py-3">Incident</th>
                  <th className="px-4 py-3">Severity</th>
                  <th className="px-4 py-3">Camera</th>
                  <th className="px-4 py-3">Event Start (IST)</th>
                  <th className="px-4 py-3">Confidence</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {incidents.map((inc) => (
                  <tr
                    key={inc.eventId}
                    onClick={() => openDetail(inc)}
                    className="hover:bg-white/[0.04] cursor-pointer transition-colors"
                  >
                    <td className="px-4 py-3">
                      <div className="font-medium text-white">{inc.label}</div>
                      <div className="text-xs font-mono text-slate-400">{inc.eventId}</div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold border ${
                          inc.severity === 1
                            ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                            : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                        }`}
                      >
                        <AlertTriangle className="w-3 h-3" /> Sev {inc.severity}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-300">
                      <div className="font-mono text-xs">{inc.cameraId}</div>
                      <div className="text-xs text-slate-400">{inc.cameraLocation || '—'}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-300 whitespace-nowrap">
                      {formatIst(inc.startTime)}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-cyan-300">
                      {(inc.confidence * 100).toFixed(1)}%
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded text-xs font-medium border ${
                          inc.status === 'CONFIRMED'
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                            : inc.status === 'FALSE_ALARM'
                            ? 'bg-slate-500/15 text-slate-300 border-slate-500/30'
                            : 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
                        }`}
                      >
                        {inc.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Detail Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="w-full max-w-4xl max-h-[92vh] overflow-y-auto bg-[#0B1120] border border-white/[0.12] rounded-2xl shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.08]">
              <div>
                <h2 className="text-lg font-bold text-white">{selected.label}</h2>
                <p className="text-xs font-mono text-slate-400">{selected.eventId}</p>
              </div>
              <button onClick={closeDetail} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-6">
              {/* Media: Snapshot & H.264 Video Clip */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">Snapshot</div>
                  {selected.snapshotPath && mediaToken ? (
                    <img
                      src={buildSnapshotUrl(selected.eventId, mediaToken)}
                      alt={selected.label}
                      className="w-full rounded-lg border border-white/[0.1] bg-black object-contain max-h-72"
                    />
                  ) : (
                    <div className="h-48 rounded-lg border border-dashed border-white/[0.15] flex items-center justify-center text-xs text-slate-500">
                      Snapshot not available yet
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Event Clip (H.264 MP4)
                  </div>
                  {selected.clipPath && mediaToken ? (
                    <video
                      controls
                      preload="metadata"
                      src={buildClipUrl(selected.eventId, mediaToken)}
                      className="w-full rounded-lg border border-white/[0.1] bg-black max-h-72"
                    />
                  ) : (
                    <div className="h-48 rounded-lg border border-dashed border-white/[0.15] flex items-center justify-center text-xs text-slate-500">
                      Clip encoding in progress or unavailable
                    </div>
                  )}
                </div>
              </div>

              {/* Metadata Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs bg-[#060911] border border-white/[0.08] rounded-xl p-4">
                <div>
                  <div className="text-slate-400 flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> Start Time (IST)</div>
                  <div className="text-white mt-0.5">{formatIst(selected.startTime)}</div>
                  <div className="text-[11px] text-slate-500 font-mono">{selected.timestampSource}</div>
                </div>
                <div>
                  <div className="text-slate-400 flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> End Time (IST)</div>
                  <div className="text-white mt-0.5">{formatIst(selected.endTime)}</div>
                </div>
                <div>
                  <div className="text-slate-400 flex items-center gap-1"><Camera className="w-3.5 h-3.5" /> Camera</div>
                  <div className="text-white mt-0.5 font-mono">{selected.cameraId}</div>
                  <div className="text-slate-400">{selected.cameraLocation || '—'}</div>
                </div>
                <div>
                  <div className="text-slate-400">Model</div>
                  <div className="text-white mt-0.5 font-mono">{selected.modelName}</div>
                  <div className="text-slate-400">{selected.modelVersion}</div>
                </div>
                <div>
                  <div className="text-slate-400">People Count / Confidence</div>
                  <div className="text-white mt-0.5">
                    {selected.peopleCount} person(s) · {(selected.confidence * 100).toFixed(1)}%
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Reviewed</div>
                  <div className="text-white mt-0.5">
                    {selected.reviewedBy ? `${selected.reviewedBy} (${formatIst(selected.reviewedAt)})` : 'Not reviewed'}
                  </div>
                </div>
                <div className="sm:col-span-2 lg:col-span-3 space-y-1 pt-2 border-t border-white/[0.06]">
                  <div className="text-slate-400 flex items-center gap-1"><Hash className="w-3.5 h-3.5" /> File Integrity (SHA-256)</div>
                  <div className="font-mono text-[11px] text-slate-300 break-all">
                    Snapshot: {selected.snapshotSha256 || 'pending'}
                  </div>
                  <div className="font-mono text-[11px] text-slate-300 break-all">
                    Clip: {selected.clipSha256 || 'pending'}
                  </div>
                </div>
              </div>

              {/* Detected Objects */}
              {parseObjects(selected.detectedObjectsJson).length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Detected Objects & Bounding Boxes
                  </div>
                  <div className="bg-[#060911] border border-white/[0.08] rounded-xl p-3 font-mono text-[11px] text-slate-300 overflow-x-auto">
                    {JSON.stringify(parseObjects(selected.detectedObjectsJson), null, 2)}
                  </div>
                </div>
              )}

              {/* Human Review Actions */}
              <div className="space-y-3 pt-2 border-t border-white/[0.08]">
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Operator Review Notes
                </label>
                <textarea
                  rows={2}
                  value={reviewNotes}
                  onChange={(e) => setReviewNotes(e.target.value)}
                  placeholder="Add verification notes..."
                  className="w-full rounded-lg bg-[#060911] border border-white/[0.1] px-3 py-2 text-sm text-white"
                />
                <div className="flex flex-wrap gap-3">
                  <button
                    disabled={submitting}
                    onClick={() => handleReview('CONFIRMED')}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" /> Confirm Incident
                  </button>
                  <button
                    disabled={submitting}
                    onClick={() => handleReview('FALSE_ALARM')}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    <XCircle className="w-4 h-4" /> False Alarm
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default IncidentsPage;
