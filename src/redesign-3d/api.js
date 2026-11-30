const TOKEN_KEY = 'kore_auth_token';
const USER_KEY = 'kore_auth_user';

/**
 * Resolves API base URL:
 * - Same-origin ("") when deployed on production (e.g. post.sirus.company)
 * - Defaults to https://post.sirus.company when running on localhost
 * - Overridable via localStorage('sirus_api_base')
 */
export function getApiBase() {
  const override = localStorage.getItem('sirus_api_base');
  if (override !== null) return override.replace(/\/$/, '');
  const host = window.location.hostname;
  if (host === 'localhost' || host === '127.0.0.1') {
    return 'https://post.sirus.company';
  }
  return '';
}

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function getStoredUser() {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveSession(token, user) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

async function request(path, options = {}) {
  const base = getApiBase();
  const token = getToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {})
  };
  if (token && !options.noAuth) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${base}${path}`, {
    ...options,
    headers
  });

  const text = await res.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { raw: text };
  }

  if (!res.ok) {
    const err = new Error(data.error || data.message || `HTTP ${res.status}`);
    err.status = res.status;
    err.data = data;
    throw err;
  }

  return data;
}

export const api = {
  // Public
  getPublicSettings: () => request('/api/settings/public', { noAuth: true }),

  // Auth
  login: (email, password) =>
    request('/api/auth/login', {
      method: 'POST',
      noAuth: true,
      body: JSON.stringify({ email, password })
    }),

  register: ({ name, email, department, password, locale }) =>
    request('/api/auth/register', {
      method: 'POST',
      noAuth: true,
      body: JSON.stringify({ name, email, department: department || 'Operations', password, locale })
    }),

  forgotPassword: (email) =>
    request('/api/auth/forgot-password', {
      method: 'POST',
      noAuth: true,
      body: JSON.stringify({ email })
    }),

  resetPassword: (token, newPassword) =>
    request('/api/auth/reset-password', {
      method: 'POST',
      noAuth: true,
      body: JSON.stringify({ token, newPassword })
    }),

  // Profile
  getProfile: () => request('/api/profile'),
  updateProfile: (payload) =>
    request('/api/profile', { method: 'PATCH', body: JSON.stringify(payload) }),

  // Dashboard & Infra
  getMetrics: (days = 14) => request(`/api/dashboard/metrics?days=${days}`),
  getInfraStatus: () => request('/api/infra/status'),
  executeLlm: (provider, prompt) =>
    request('/api/infra/llm/execute', {
      method: 'POST',
      body: JSON.stringify({ provider, prompt })
    }),

  // Audit Logs
  getLogs: (category = 'all', search = '', limit = 100) =>
    request(`/api/logs?category=${encodeURIComponent(category)}&search=${encodeURIComponent(search)}&limit=${limit}`),

  // Scraper
  getSources: () => request('/api/scraper/sources'),
  triggerScrape: (sourceId) =>
    request(`/api/scraper/sources/${sourceId}/scrape`, { method: 'POST' }),
  getArticles: (limit = 100) => request(`/api/scraper/articles?limit=${limit}`),
  rewriteAndPublish: (articleId, siteIds, force = false) =>
    request(`/api/scraper/articles/${articleId}/rewrite-and-publish-to-sites`, {
      method: 'POST',
      body: JSON.stringify({ siteIds, force })
    }),

  // WordPress Sites
  getSites: () => request('/api/wordpress/sites'),
  testSiteConnection: (siteId) =>
    request(`/api/wordpress/sites/${siteId}/test-connection`, { method: 'POST' }),
  publishLatestTest: (siteId) =>
    request(`/api/wordpress/sites/${siteId}/publish-latest-test`, { method: 'POST' }),
  getWordPressLogs: (limit = 100) => request(`/api/wordpress/logs?limit=${limit}`),

  // Settings & Users
  getSettings: () => request('/api/settings'),
  updateSettings: (payload) =>
    request('/api/settings', { method: 'PUT', body: JSON.stringify(payload) }),
  testAiProvider: (payload) =>
    request('/api/settings/ai/test', { method: 'POST', body: JSON.stringify(payload) }),
  getUsers: () => request('/api/users')
};
