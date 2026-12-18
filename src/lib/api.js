import { clientEngine } from './clientEngine.js';

const BUILD_STATIC = import.meta.env.VITE_STATIC_MODE === 'true';
let runtimeStatic = BUILD_STATIC;

export function isStaticMode() {
  return runtimeStatic;
}

async function request(url, options = {}) {
  const res = await fetch(url, options);
  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : await res.text();
  if (!res.ok) {
    const errMsg = typeof data === 'object' && data?.error ? data.error : `Request failed (${res.status})`;
    throw new Error(errMsg);
  }
  return data;
}

export const api = {
  health: async () => {
    if (runtimeStatic) return clientEngine.health();
    try {
      const h = await request('/api/health');
      if (h && h.brand === 'chalkdesk') return h;
    } catch {
      // Static host (e.g. GitHub Pages) — seamlessly switch to client engine
    }
    runtimeStatic = true;
    return clientEngine.health();
  },

  listDocs: () => (runtimeStatic ? clientEngine.listDocs() : request('/api/docs')),

  getDoc: (id) =>
    runtimeStatic ? clientEngine.getDoc(id) : request(`/api/docs/${encodeURIComponent(id)}`),

  uploadDoc: (formData) =>
    runtimeStatic
      ? clientEngine.uploadDoc(formData)
      : request('/api/docs/upload', {
          method: 'POST',
          body: formData,
        }),

  addManualDoc: (payload) =>
    runtimeStatic
      ? clientEngine.addManualDoc(payload)
      : request('/api/docs/manual', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }),

  updateDoc: (id, payload) =>
    runtimeStatic
      ? clientEngine.updateDoc(id, payload)
      : request(`/api/docs/${encodeURIComponent(id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }),

  deleteDoc: (id) =>
    runtimeStatic
      ? clientEngine.deleteDoc(id)
      : request(`/api/docs/${encodeURIComponent(id)}`, {
          method: 'DELETE',
        }),

  resetSampleDocs: () =>
    runtimeStatic
      ? clientEngine.resetSampleDocs()
      : request('/api/docs/reset-samples', {
          method: 'POST',
        }),

  sendChat: (payload, { signal } = {}) =>
    runtimeStatic
      ? clientEngine.sendChat(payload, { signal })
      : request('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal,
        }),

  sendFeedback: (payload) =>
    runtimeStatic
      ? clientEngine.sendFeedback(payload)
      : request('/api/feedback', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }),

  simulateTriage: (payload) =>
    runtimeStatic
      ? clientEngine.simulateTriage(payload)
      : request('/api/triage/simulate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }),

  metrics: () => (runtimeStatic ? clientEngine.metrics() : request('/api/metrics')),

  clearLogs: () =>
    runtimeStatic
      ? clientEngine.clearLogs()
      : request('/api/logs', {
          method: 'DELETE',
        }),

  exportLogsUrl: '/api/logs/export',

  exportLogs: () => {
    if (runtimeStatic) {
      clientEngine.exportLogsCSV();
      return;
    }
    const a = document.createElement('a');
    a.href = '/api/logs/export';
    a.download = 'chalkdesk-audit-log.csv';
    a.click();
  },

  createPassQR: (payload) =>
    runtimeStatic
      ? clientEngine.createPassQR(payload)
      : request('/api/pass/qr', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }),
};
