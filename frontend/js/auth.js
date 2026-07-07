document.addEventListener('DOMContentLoaded', () => {
  const page = document.body.dataset.page;

  if (page === 'login') {
    document.getElementById('login-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('login-btn');
      const err = document.getElementById('login-err');
      err.classList.add('d-none');
      btn.disabled = true;
      btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Signing in...';
      try {
        const res = await window.NX.fetch('/auth/login', {
          method: 'POST',
          body: JSON.stringify({
            email:    document.getElementById('login-email').value.trim(),
            password: document.getElementById('login-pwd').value
          })
        });
        window.NX.setSession(res.token, res.user);
        window.NX.toast('Welcome back!', 'success');
        setTimeout(() => window.location.href = 'dashboard.html', 800);
      } catch (ex) {
        err.textContent = ex.message;
        err.classList.remove('d-none');
        btn.disabled = false;
        btn.innerHTML = 'Sign In <i class="fa-solid fa-arrow-right"></i>';
      }
    });
  }

  if (page === 'register') {
    document.getElementById('reg-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('reg-btn');
      const err = document.getElementById('reg-err');
      err.classList.add('d-none');
      btn.disabled = true;
      btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Creating...';
      try {
        const res = await window.NX.fetch('/auth/register', {
          method: 'POST',
          body: JSON.stringify({
            name:     document.getElementById('reg-name').value.trim(),
            email:    document.getElementById('reg-email').value.trim(),
            password: document.getElementById('reg-pwd').value
          })
        });
        window.NX.setSession(res.token, res.user);
        window.NX.toast('Account created!', 'success');
        setTimeout(() => window.location.href = 'dashboard.html', 800);
      } catch (ex) {
        err.textContent = ex.message;
        err.classList.remove('d-none');
        btn.disabled = false;
        btn.innerHTML = 'Create Account <i class="fa-solid fa-arrow-right"></i>';
      }
    });
  }
});