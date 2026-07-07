document.addEventListener('DOMContentLoaded', () => {
  const user = window.NX.user();
  const publicPages = ['login.html', 'register.html'];
  const isPublic = publicPages.some(p => window.location.pathname.includes(p));

  if (!user && !isPublic) { window.location.href = 'login.html'; return; }
  if (user && isPublic)   { window.location.href = 'dashboard.html'; return; }

  const navName   = document.getElementById('nav-username');
  const navAvatar = document.getElementById('nav-avatar');
  if (navName   && user) navName.textContent   = user.name;
  if (navAvatar && user) {
    navAvatar.textContent  = window.NX.initials(user.name);
    navAvatar.style.background = user.color || '#6C63FF';
  }

  document.querySelectorAll('.logout-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      window.NX.clearSession();
      window.location.href = 'login.html';
    });
  });
});