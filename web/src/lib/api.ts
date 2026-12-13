export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public data: any) { super(message); }
}
export async function api<T = any>(path: string, opts: { method?: string; body?: unknown; returnTo?: string } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method: opts.method || (opts.body !== undefined ? 'POST' : 'GET'),
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'leadfinder', ...(opts.returnTo ? { 'X-Return-To': opts.returnTo } : {}) },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'network', "Can't reach the server. Check your connection and try again.", null);
  }
  const text = await res.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) throw new ApiError(res.status, data?.error || 'error', data?.message || `Request failed (${res.status}).`, data);
  return data as T;
}
export async function download(path: string, body: unknown) {
  const res = await fetch(`/api${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'leadfinder' }, body: JSON.stringify(body) });
  if (!res.ok) { const d = await res.json().catch(() => ({})); throw new ApiError(res.status, d.error, d.message || 'Export failed.', d); }
  const blob = await res.blob();
  const name = res.headers.get('content-disposition')?.match(/filename="([^"]+)"/)?.[1] || 'export.csv';
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
