document.addEventListener('DOMContentLoaded', async () => {
  loadRooms();

  document.getElementById('create-room-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn  = document.getElementById('cr-btn');
    const name = document.getElementById('cr-name').value.trim();
    const desc = document.getElementById('cr-desc').value.trim();
    const type = document.getElementById('cr-type').value;

    if (!name) { window.NX.toast('Room name required', 'warning'); return; }

    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Creating...';
    try {
      const { room } = await window.NX.fetch('/rooms', {
        method: 'POST',
        body: JSON.stringify({ name, description: desc, type })
      });
      window.NX.toast('Room created!', 'success');
      closeCreateModal();
      window.location.href = `room.html?code=${room.roomCode}`;
    } catch (err) { window.NX.toast(err.message, 'error'); }
    finally {
      btn.disabled = false;
      btn.innerHTML = '<i class="fa-solid fa-video"></i> Create Room';
    }
  });

  document.getElementById('join-room-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const code = document.getElementById('join-code').value.trim().toUpperCase();
    if (!code) { window.NX.toast('Enter a room code', 'warning'); return; }
    try {
      await window.NX.fetch(`/rooms/${code}`);
      window.location.href = `room.html?code=${code}`;
    } catch (err) { window.NX.toast('Room not found', 'error'); }
  });
});

async function loadRooms() {
  const grid = document.getElementById('rooms-grid');
  grid.innerHTML = '<div class="col-12 text-center py-5" style="color:rgba(255,255,255,0.4)"><i class="fa-solid fa-spinner fa-spin fa-2x"></i></div>';

  try {
    const { rooms } = await window.NX.fetch('/rooms');
    if (!rooms.length) {
      grid.innerHTML = `
        <div class="col-12">
          <div class="empty-state-nx">
            <i class="fa-solid fa-satellite-dish"></i>
            <h4>No public rooms available</h4>
            <p>Create the first room and invite your team!</p>
            <button class="nx-btn" onclick="openCreateModal()">
              <i class="fa-solid fa-plus"></i> Create Room
            </button>
          </div>
        </div>`;
      return;
    }

    grid.innerHTML = rooms.map(r => {
      const typeIcon = { video: 'fa-video', audio: 'fa-microphone', collaboration: 'fa-pen-nib' }[r.type] || 'fa-video';
      const typeColor = { video: '#6C63FF', audio: '#00D4FF', collaboration: '#FF6B9D' }[r.type];
      const memberAvatars = r.members.slice(0, 4).map(m => `
        <div class="avatar-chip" style="background:${m.color}" title="${m.name}">
          ${window.NX.initials(m.name)}
        </div>`).join('');

      return `
      <div class="col-md-6 col-xl-4 mb-4">
        <div class="room-card-nx">
          <div class="rc-head">
            <div class="rc-type-badge" style="background:${typeColor}22;color:${typeColor}">
              <i class="fa-solid ${typeIcon}"></i>
              ${r.type}
            </div>
            <span class="rc-code">${r.roomCode}</span>
          </div>
          <h5 class="rc-title">${r.name}</h5>
          <p class="rc-desc">${r.description || 'No description'}</p>
          <div class="rc-footer">
            <div class="avatar-stack">${memberAvatars}</div>
            <a href="room.html?code=${r.roomCode}" class="nx-btn-sm">
              <i class="fa-solid fa-arrow-right-to-bracket"></i> Join
            </a>
          </div>
        </div>
      </div>`;
    }).join('');
  } catch (err) {
    grid.innerHTML = `<div class="col-12 text-center py-5" style="color:#FF6B9D">${err.message}</div>`;
  }
}

function openCreateModal() { document.getElementById('create-modal').style.display = 'flex'; }
function closeCreateModal() { document.getElementById('create-modal').style.display = 'none'; document.getElementById('create-room-form').reset(); }
window.openCreateModal  = openCreateModal;
window.closeCreateModal = closeCreateModal;