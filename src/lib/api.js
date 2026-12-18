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
  health: () => request('/api/health'),

  listDocs: () => request('/api/docs'),

  getDoc: (id) => request(`/api/docs/${encodeURIComponent(id)}`),

  uploadDoc: (formData) =>
    request('/api/docs/upload', {
      method: 'POST',
      body: formData,
    }),

  addManualDoc: (payload) =>
    request('/api/docs/manual', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  updateDoc: (id, payload) =>
    request(`/api/docs/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  deleteDoc: (id) =>
    request(`/api/docs/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  resetSampleDocs: () =>
    request('/api/docs/reset-samples', {
      method: 'POST',
    }),

  sendChat: (payload, { signal } = {}) =>
    request('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal,
    }),

  sendFeedback: (payload) =>
    request('/api/feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  exportLogsUrl: '/api/logs/export',

  simulateTriage: (payload) =>
    request('/api/triage/simulate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  metrics: () => request('/api/metrics'),

  clearLogs: () =>
    request('/api/logs', {
      method: 'DELETE',
    }),

  createPassQR: (payload) =>
    request('/api/pass/qr', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
};
