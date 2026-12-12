async function req(path, opts) {
  const r = await fetch(path, opts);
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    const e = new Error(data.error || `Request failed (${r.status})`);
    e.status = r.status;
    e.data = data;
    throw e;
  }
  return data;
}

export const api = {
  round: () => req('/api/round'),
  check: (address) => req(`/api/check?address=${encodeURIComponent(address)}`),
  feed: () => req('/api/feed'),
  health: () => req('/api/health'),
  claim: (payload) => req('/api/claim', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) }),
};
