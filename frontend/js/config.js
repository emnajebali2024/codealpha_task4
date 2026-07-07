window.NX = {
  API:        'http://localhost:5003/api',
  SOCKET_URL: 'http://localhost:5003',

  // Encryption key (same as backend .env)
  ENC_KEY: 'nexmeet_aes_encryption_key_32chars!',

  token: () => localStorage.getItem('nx_token'),
  user:  () => { try { return JSON.parse(localStorage.getItem('nx_user')); } catch { return null; } },

  setSession: (token, user) => {
    localStorage.setItem('nx_token', token);
    localStorage.setItem('nx_user', JSON.stringify(user));
  },
  clearSession: () => {
    localStorage.removeItem('nx_token');
    localStorage.removeItem('nx_user');
  },

  fetch: async (url, opts = {}) => {
    const token   = window.NX.token();
    const headers = { 'Content-Type': 'application/json', ...opts.headers };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const res  = await fetch(`${window.NX.API}${url}`, { ...opts, headers });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || `HTTP ${res.status}`);
    return data;
  },

  // AES Encryption via CryptoJS
  encrypt: (text) => {
    try {
      return CryptoJS.AES.encrypt(text, window.NX.ENC_KEY).toString();
    } catch { return text; }
  },
  decrypt: (cipher) => {
    try {
      const bytes = CryptoJS.AES.decrypt(cipher, window.NX.ENC_KEY);
      return bytes.toString(CryptoJS.enc.Utf8) || cipher;
    } catch { return cipher; }
  },

  toast: (msg, type = 'info', duration = 3500) => {
    const box = document.getElementById('toast-box');
    if (!box) return;
    const icons = { success: 'fa-circle-check', error: 'fa-circle-xmark', info: 'fa-circle-info', warning: 'fa-triangle-exclamation' };
    const el = document.createElement('div');
    el.className = `nx-toast nx-toast-${type}`;
    el.innerHTML = `<i class="fa-solid ${icons[type] || icons.info}"></i><span>${msg}</span>`;
    box.appendChild(el);
    requestAnimationFrame(() => el.classList.add('show'));
    setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 400); }, duration);
  },

  initials: (name) => name ? name.split(' ').map(n => n[0]).slice(0,2).join('').toUpperCase() : '?',
  timeAgo: (date) => {
    const d = (Date.now() - new Date(date)) / 1000;
    if (d < 60) return 'just now';
    if (d < 3600) return `${Math.floor(d/60)}m ago`;
    return `${Math.floor(d/3600)}h ago`;
  },
  formatBytes: (bytes) => {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024*1024) return (bytes/1024).toFixed(1) + ' KB';
    return (bytes/(1024*1024)).toFixed(1) + ' MB';
  }
};