import { getBackendBaseUrl } from '../lib/apiAuth';

export interface AiIncidentRecord {
  id: number;
  eventId: string;
  category: string;
  severity: number; // 1 = suspected violent crime, 2 = suspected accident
  label: string;
  confidence: number;
  startTime: string;
  endTime: string | null;
  timestampSource: string;
  cameraId: string;
  cameraLocation: string | null;
  detectedObjectsJson: string | null;
  peopleCount: number;
  snapshotPath: string | null;
  clipPath: string | null;
  snapshotSha256: string | null;
  clipSha256: string | null;
  modelName: string;
  modelVersion: string;
  status: 'NEW' | 'CONFIRMED' | 'FALSE_ALARM' | string;
  reviewedBy: string | null;
  reviewedAt: string | null;
  notes: string | null;
  createdAt: string;
}

export interface IncidentFilterParams {
  severity?: number;
  status?: string;
  cameraId?: string;
  from?: string;
  to?: string;
}

function getAuthHeaders(): HeadersInit {
  const token = localStorage.getItem('auth_token');
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

export function formatIst(isoUtc?: string | null): string {
  if (!isoUtc) return '—';
  const d = new Date(isoUtc);
  if (Number.isNaN(d.getTime())) return isoUtc;
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).format(d) + ' IST';
}

export async function fetchAiIncidents(params: IncidentFilterParams = {}): Promise<AiIncidentRecord[]> {
  const qs = new URLSearchParams();
  if (params.severity !== undefined) qs.set('severity', String(params.severity));
  if (params.status) qs.set('status', params.status);
  if (params.cameraId) qs.set('cameraId', params.cameraId);
  if (params.from) qs.set('from', params.from);
  if (params.to) qs.set('to', params.to);

  const url = `${getBackendBaseUrl()}/api/ai-incidents${qs.toString() ? `?${qs.toString()}` : ''}`;
  const res = await fetch(url, { headers: getAuthHeaders() });
  if (!res.ok) throw new Error(`Failed to load incidents (${res.status})`);
  return res.json();
}

export async function fetchAiIncidentDetail(eventId: string): Promise<AiIncidentRecord> {
  const res = await fetch(`${getBackendBaseUrl()}/api/ai-incidents/${encodeURIComponent(eventId)}`, {
    headers: getAuthHeaders(),
  });
  if (!res.ok) throw new Error(`Failed to load incident (${res.status})`);
  return res.json();
}

export async function reviewAiIncident(
  eventId: string,
  status: 'CONFIRMED' | 'FALSE_ALARM',
  notes: string
): Promise<AiIncidentRecord> {
  const res = await fetch(`${getBackendBaseUrl()}/api/ai-incidents/${encodeURIComponent(eventId)}/review`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify({ status, notes }),
  });
  if (!res.ok) throw new Error(`Failed to submit review (${res.status})`);
  return res.json();
}

export async function fetchMediaToken(eventId: string): Promise<string> {
  const res = await fetch(`${getBackendBaseUrl()}/api/ai-incidents/${encodeURIComponent(eventId)}/media-token`, {
    headers: getAuthHeaders(),
  });
  if (!res.ok) throw new Error(`Failed to obtain media token (${res.status})`);
  const data = await res.json();
  return data.token;
}

export function buildSnapshotUrl(eventId: string, token: string): string {
  return `${getBackendBaseUrl()}/api/ai-incidents/${encodeURIComponent(eventId)}/snapshot?token=${encodeURIComponent(token)}`;
}

export function buildClipUrl(eventId: string, token: string): string {
  return `${getBackendBaseUrl()}/api/ai-incidents/${encodeURIComponent(eventId)}/clip?token=${encodeURIComponent(token)}`;
}

export async function fetchSseToken(): Promise<string> {
  const res = await fetch(`${getBackendBaseUrl()}/api/ai-incidents/events/token`, {
    headers: getAuthHeaders(),
  });
  if (!res.ok) throw new Error(`Failed to obtain SSE token (${res.status})`);
  const data = await res.json();
  return data.token;
}

export function buildSseUrl(token: string): string {
  return `${getBackendBaseUrl()}/api/ai-incidents/events/stream?token=${encodeURIComponent(token)}`;
}
