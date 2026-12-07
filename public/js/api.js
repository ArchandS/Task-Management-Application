async function request(path, options = {}) {
  const res = await fetch(path, {
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
    ...options,
  });

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : null;

  if (!res.ok) {
    const err = new Error(data?.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }

  return data;
}

export const api = {
  auth: {
    me: () => request('/api/auth/me'),
    login: (payload) => request('/api/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
    register: (payload) => request('/api/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
    logout: () => request('/api/auth/logout', { method: 'POST' }),
  },
  tasks: {
    list: (filters = {}) => {
      const params = new URLSearchParams();
      if (filters.q) params.set('q', filters.q);
      if (filters.visibility && filters.visibility !== 'all') params.set('visibility', filters.visibility);
      if (filters.priority && filters.priority !== 'all') params.set('priority', filters.priority);
      if (filters.status && filters.status !== 'all') params.set('status', filters.status);
      const qs = params.toString();
      return request(qs ? `/api/tasks?${qs}` : '/api/tasks');
    },
    create: (payload) => request('/api/tasks', { method: 'POST', body: JSON.stringify(payload) }),
    update: (id, payload) => request(`/api/tasks/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(payload) }),
    remove: (id) => request(`/api/tasks/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  },
};
