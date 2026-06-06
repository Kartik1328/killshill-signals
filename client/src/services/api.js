const BASE = '/api/signals';

async function request(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const data = await res.json();
  if (!res.ok) {
    const err = new Error(data.message || 'Request failed');
    err.errors = data.errors || [];
    err.status = res.status;
    throw err;
  }
  return data.data;
}

export const api = {
  getAll:       ()     => request(BASE),
  getById:      (id)   => request(`${BASE}/${id}`),
  getLiveStatus:(id)   => request(`${BASE}/${id}/status`),
  create:       (body) => request(BASE, { method: 'POST', body: JSON.stringify(body) }),
  delete:       (id)   => request(`${BASE}/${id}`, { method: 'DELETE' }),
  getStats:     ()     => request(`${BASE}/stats`),
};
