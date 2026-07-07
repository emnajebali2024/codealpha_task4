document.addEventListener('DOMContentLoaded', async () => {
  const params   = new URLSearchParams(window.location.search);
  const roomCode = params.get('code');
  const me       = window.NX.user();

  if (!roomCode || !me) { window.location.href = 'dashboard.html'; return; }

  // ─────────────────────────────────────────
  // STATE
  // ─────────────────────────────────────────
  let localStream     = null;
  let screenStream    = null;
  let isMuted         = false;
  let isVideoOff      = false;
  let isScreenSharing = false;
  let isWhiteboardOpen = false;
  let isChatOpen      = false;

  const peers         = {};   // socketId → RTCPeerConnection
  const remoteStreams  = {};   // socketId → MediaStream

  // Whiteboard
  let isDrawing = false;
  let lastX = 0, lastY = 0;
  let drawColor = '#6C63FF';
  let drawSize  = 4;
  let drawMode  = 'pen'; // pen | eraser
  const wbHistory = [];

  // ─────────────────────────────────────────
  // SOCKET
  // ─────────────────────────────────────────
  const socket = io(window.NX.SOCKET_URL, { auth: { token: window.NX.token() } });
  window._nxSocket = socket;

  // ─────────────────────────────────────────
  // WEBRTC CONFIG
  // ─────────────────────────────────────────
  const rtcConfig = {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' }
    ]
  };

  // ─────────────────────────────────────────
  // INIT LOCAL STREAM
  // ─────────────────────────────────────────
  async function initLocalStream() {
    try {
      localStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      document.getElementById('local-video').srcObject = localStream;
      document.getElementById('local-name').textContent = me.name + ' (You)';
      document.getElementById('local-avatar').textContent = window.NX.initials(me.name);
      document.getElementById('local-avatar').style.background = me.color;
    } catch (err) {
      window.NX.toast('Camera/mic access denied. Joining with audio only.', 'warning');
      try {
        localStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      } catch {
        localStream = new MediaStream();
      }
    }
  }

  // ─────────────────────────────────────────
  // PEER CONNECTION
  // ─────────────────────────────────────────
  function createPeer(targetSocketId, initiator) {
    const pc = new RTCPeerConnection(rtcConfig);

    // Add local tracks
    if (localStream) {
      localStream.getTracks().forEach(track => pc.addTrack(track, localStream));
    }

    // ICE candidates
    pc.onicecandidate = ({ candidate }) => {
      if (candidate) {
        socket.emit('webrtc:ice-candidate', { to: targetSocketId, candidate });
      }
    };

    // Remote stream
    pc.ontrack = ({ streams }) => {
      if (!streams[0]) return;
      remoteStreams[targetSocketId] = streams[0];
      updateRemoteVideo(targetSocketId, streams[0]);
    };

    pc.onconnectionstatechange = () => {
      if (['disconnected','failed','closed'].includes(pc.connectionState)) {
        removePeerVideo(targetSocketId);
      }
    };

    peers[targetSocketId] = pc;

    if (initiator) {
      pc.createOffer().then(offer => {
        pc.setLocalDescription(offer);
        socket.emit('webrtc:offer', { to: targetSocketId, offer });
      });
    }

    return pc;
  }

  function updateRemoteVideo(socketId, stream) {
    const participant = document.getElementById(`participant-${socketId}`);
    if (participant) {
      const video = participant.querySelector('video');
      if (video) video.srcObject = stream;
      return;
    }

    const grid = document.getElementById('video-grid');
    const info = window._remoteUsers?.[socketId] || {};

    const div = document.createElement('div');
    div.className = 'video-tile';
    div.id = `participant-${socketId}`;
    div.innerHTML = `
      <video autoplay playsinline></video>
      <div class="video-avatar" style="background:${info.color || '#6C63FF'}" id="avatar-${socketId}">
        ${window.NX.initials(info.name || 'User')}
      </div>
      <div class="video-label">
        <span>${info.name || 'Participant'}</span>
        <span id="mute-icon-${socketId}" style="display:none"><i class="fa-solid fa-microphone-slash"></i></span>
      </div>`;

    div.querySelector('video').srcObject = stream;
    grid.appendChild(div);
    updateGridLayout();
  }

  function removePeerVideo(socketId) {
    const tile = document.getElementById(`participant-${socketId}`);
    if (tile) tile.remove();
    delete peers[socketId];
    delete remoteStreams[socketId];
    updateGridLayout();
  }

  function updateGridLayout() {
    const grid  = document.getElementById('video-grid');
    const tiles = grid.querySelectorAll('.video-tile');
    const count = tiles.length;
    const cols  = count <= 1 ? 1 : count <= 4 ? 2 : count <= 9 ? 3 : 4;
    grid.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
  }

  // ─────────────────────────────────────────
  // SOCKET EVENTS
  // ─────────────────────────────────────────
  socket.on('connect', () => {
    console.log('Socket connected:', socket.id);
    socket.emit('room:join', { roomCode });
  });

  // Existing participants → initiate offers
  socket.on('room:participants', (participants) => {
    window._remoteUsers = {};
    participants.forEach(p => {
      if (p.socketId !== socket.id) {
        window._remoteUsers[p.socketId] = p;
        createPeer(p.socketId, true);
      }
    });
    updateParticipantsList(participants);
  });

  // New peer joined → wait for their offer
  socket.on('peer:joined', (peerInfo) => {
    if (!window._remoteUsers) window._remoteUsers = {};
    window._remoteUsers[peerInfo.socketId] = peerInfo;
    createPeer(peerInfo.socketId, false);
    window.NX.toast(`${peerInfo.name} joined`, 'info', 2500);
    updateParticipantCount();
  });

  socket.on('peer:left', ({ socketId }) => {
    const name = window._remoteUsers?.[socketId]?.name || 'Participant';
    removePeerVideo(socketId);
    delete window._remoteUsers?.[socketId];
    window.NX.toast(`${name} left`, 'info', 2500);
    updateParticipantCount();

    if (peers[socketId]) {
      peers[socketId].close();
      delete peers[socketId];
    }
  });

  // WebRTC Signaling
  socket.on('webrtc:offer', async ({ from, offer }) => {
    if (!peers[from]) createPeer(from, false);
    const pc = peers[from];
    await pc.setRemoteDescription(new RTCSessionDescription(offer));
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    socket.emit('webrtc:answer', { to: from, answer });
  });

  socket.on('webrtc:answer', async ({ from, answer }) => {
    const pc = peers[from];
    if (pc) await pc.setRemoteDescription(new RTCSessionDescription(answer));
  });

  socket.on('webrtc:ice-candidate', async ({ from, candidate }) => {
    const pc = peers[from];
    if (pc && candidate) {
      try { await pc.addIceCandidate(new RTCIceCandidate(candidate)); } catch {}
    }
  });

  // Media toggle from remote
  socket.on('media:toggle', ({ socketId, videoOn, audioOn }) => {
    const tile = document.getElementById(`participant-${socketId}`);
    if (!tile) return;
    const avatar   = tile.querySelector('.video-avatar');
    const video    = tile.querySelector('video');
    const muteIcon = document.getElementById(`mute-icon-${socketId}`);
    if (avatar) avatar.style.display = videoOn ? 'none' : 'flex';
    if (video)  video.style.display  = videoOn ? 'block' : 'none';
    if (muteIcon) muteIcon.style.display = audioOn ? 'none' : 'inline';
  });

  // Screen share
  socket.on('screen:started', ({ socketId, name }) => {
    window.NX.toast(`${name} started screen sharing`, 'info');
  });
  socket.on('screen:stopped', () => {
    window.NX.toast('Screen sharing ended', 'info');
  });

  // Room error
  socket.on('room:error', (msg) => {
    window.NX.toast(msg, 'error');
    setTimeout(() => window.location.href = 'dashboard.html', 2000);
  });

  // ─────────────────────────────────────────
  // CHAT
  // ─────────────────────────────────────────
  socket.on('chat:message', (msg) => appendChatMessage(msg));

  socket.on('chat:typing', ({ name }) => {
    document.getElementById('typing-txt').textContent = `${name} is typing...`;
    document.getElementById('typing-indicator').style.display = 'block';
  });
  socket.on('chat:stop_typing', () => {
    document.getElementById('typing-indicator').style.display = 'none';
  });

  function appendChatMessage(msg) {
    const list = document.getElementById('chat-messages');
    if (!list) return;

    let content = msg.content;
    // Decrypt if encrypted text message
    if (msg.encrypted && msg.type === 'text') {
      try { content = window.NX.decrypt(msg.content); } catch {}
    }

    const isMe  = msg.sender?._id === me.id || msg.sender?.id === me.id;
    const isSystem = msg.type === 'system';

    if (isSystem) {
      list.insertAdjacentHTML('beforeend', `
        <div class="chat-system-msg">${content}</div>`);
    } else if (msg.type === 'file') {
      list.insertAdjacentHTML('beforeend', `
        <div class="chat-msg ${isMe ? 'mine' : ''}">
          <div class="chat-avatar" style="background:${msg.sender?.color || '#6C63FF'}">
            ${window.NX.initials(msg.sender?.name || 'U')}
          </div>
          <div class="chat-bubble file-bubble">
            <div class="chat-sender">${isMe ? 'You' : msg.sender?.name}</div>
            <div class="file-msg-inner">
              <i class="fa-solid fa-file"></i>
              <div>
                <div class="file-msg-name">${msg.fileName}</div>
                <div class="file-msg-size">${msg.fileSize}</div>
              </div>
            </div>
            <span class="chat-time">${window.NX.timeAgo(msg.createdAt)}</span>
          </div>
        </div>`);
    } else {
      list.insertAdjacentHTML('beforeend', `
        <div class="chat-msg ${isMe ? 'mine' : ''}">
          <div class="chat-avatar" style="background:${msg.sender?.color || '#6C63FF'}">
            ${window.NX.initials(msg.sender?.name || 'U')}
          </div>
          <div class="chat-bubble">
            <div class="chat-sender">${isMe ? 'You' : msg.sender?.name}</div>
            <p>${content}</p>
            <div class="chat-time-enc">
              <span class="chat-time">${window.NX.timeAgo(msg.createdAt)}</span>
              ${msg.encrypted ? '<span class="enc-badge"><i class="fa-solid fa-lock"></i> Encrypted</span>' : ''}
            </div>
          </div>
        </div>`);
    }
    list.scrollTop = list.scrollHeight;
  }

  // Send message
  const chatForm  = document.getElementById('chat-form');
  const chatInput = document.getElementById('chat-input');
  let typingTimeout;

  chatForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = chatInput.value.trim();
    if (!text) return;

    const encrypted = window.NX.encrypt(text);
    socket.emit('chat:send', { roomCode, content: encrypted, encrypted: true });
    chatInput.value = '';
    socket.emit('chat:stop_typing', { roomCode });
  });

  chatInput?.addEventListener('input', () => {
    socket.emit('chat:typing', { roomCode });
    clearTimeout(typingTimeout);
    typingTimeout = setTimeout(() => socket.emit('chat:stop_typing', { roomCode }), 1500);
  });

  // ─────────────────────────────────────────
  // FILE SHARING
  // ─────────────────────────────────────────
  socket.on('file:received', ({ message, fileData, fileName, fileType }) => {
    appendChatMessage(message);

    // Auto download trigger for recipients
    const isMe = message.sender?._id === me.id || message.sender?.id === me.id;
    if (!isMe && fileData) {
      showFileDownload(fileName, fileType, fileData);
    }
  });

  function showFileDownload(fileName, fileType, fileData) {
    const link = document.createElement('a');
    link.href = fileData;
    link.download = fileName;
    link.style.display = 'none';
    document.body.appendChild(link);

    window.NX.toast(`File received: ${fileName}. Click to download.`, 'info', 5000);
    // Store for manual download
    window._pendingFiles = window._pendingFiles || {};
    window._pendingFiles[fileName] = { fileData, fileName };
  }

  document.getElementById('file-input')?.addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const MAX_SIZE = 10 * 1024 * 1024; // 10MB
    if (file.size > MAX_SIZE) {
      window.NX.toast('File too large (max 10MB)', 'error');
      return;
    }

    const reader = new FileReader();
    reader.onload = (ev) => {
      const fileData = ev.target.result; // base64
      socket.emit('file:share', {
        roomCode, fileName: file.name,
        fileSize: window.NX.formatBytes(file.size),
        fileType: file.type, fileData
      });
      window.NX.toast(`Sharing ${file.name}...`, 'info');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  });

  // ─────────────────────────────────────────
  // CONTROLS
  // ─────────────────────────────────────────
  // Toggle Mic
  document.getElementById('btn-mic')?.addEventListener('click', () => {
    isMuted = !isMuted;
    localStream?.getAudioTracks().forEach(t => t.enabled = !isMuted);
    const btn = document.getElementById('btn-mic');
    btn.classList.toggle('active-ctrl', isMuted);
    btn.innerHTML = isMuted
      ? '<i class="fa-solid fa-microphone-slash"></i>'
      : '<i class="fa-solid fa-microphone"></i>';
    socket.emit('media:toggle', { roomCode, videoOn: !isVideoOff, audioOn: !isMuted });
  });

  // Toggle Camera
  document.getElementById('btn-cam')?.addEventListener('click', () => {
    isVideoOff = !isVideoOff;
    localStream?.getVideoTracks().forEach(t => t.enabled = !isVideoOff);
    const btn = document.getElementById('btn-cam');
    btn.classList.toggle('active-ctrl', isVideoOff);
    btn.innerHTML = isVideoOff
      ? '<i class="fa-solid fa-video-slash"></i>'
      : '<i class="fa-solid fa-video"></i>';
    const localAvatar = document.getElementById('local-avatar');
    const localVideo  = document.getElementById('local-video');
    if (localAvatar) localAvatar.style.display = isVideoOff ? 'flex' : 'none';
    if (localVideo)  localVideo.style.display  = isVideoOff ? 'none' : 'block';
    socket.emit('media:toggle', { roomCode, videoOn: !isVideoOff, audioOn: !isMuted });
  });

  // Screen Share
  document.getElementById('btn-screen')?.addEventListener('click', async () => {
    if (!isScreenSharing) {
      try {
        screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
        const screenTrack = screenStream.getVideoTracks()[0];

        // Replace video track in all peer connections
        Object.values(peers).forEach(pc => {
          const sender = pc.getSenders().find(s => s.track?.kind === 'video');
          if (sender) sender.replaceTrack(screenTrack);
        });

        document.getElementById('local-video').srcObject = screenStream;
        isScreenSharing = true;
        document.getElementById('btn-screen').classList.add('active-ctrl');
        document.getElementById('btn-screen').style.background = '#6C63FF';
        socket.emit('screen:start', { roomCode });

        screenTrack.onended = () => stopScreenShare();
      } catch (err) {
        if (err.name !== 'NotAllowedError') window.NX.toast('Screen share failed', 'error');
      }
    } else {
      stopScreenShare();
    }
  });

  async function stopScreenShare() {
    isScreenSharing = false;
    screenStream?.getTracks().forEach(t => t.stop());
    const videoTrack = localStream?.getVideoTracks()[0];
    if (videoTrack) {
      Object.values(peers).forEach(pc => {
        const sender = pc.getSenders().find(s => s.track?.kind === 'video');
        if (sender) sender.replaceTrack(videoTrack);
      });
    }
    document.getElementById('local-video').srcObject = localStream;
    document.getElementById('btn-screen').classList.remove('active-ctrl');
    document.getElementById('btn-screen').style.background = '';
    socket.emit('screen:stop', { roomCode });
  }

  // Toggle Chat
  document.getElementById('btn-chat')?.addEventListener('click', () => {
    isChatOpen = !isChatOpen;
    document.getElementById('chat-panel').classList.toggle('open', isChatOpen);
    document.getElementById('btn-chat').classList.toggle('active-ctrl', isChatOpen);
    if (isChatOpen) {
      loadChatHistory();
      document.getElementById('chat-input')?.focus();
    }
  });

  async function loadChatHistory() {
    try {
      const room = await window.NX.fetch(`/rooms/${roomCode}`);
      if (!room.room?._id) return;
      const { messages } = await window.NX.fetch(`/messages/${room.room._id}`);
      const list = document.getElementById('chat-messages');
      list.innerHTML = '';
      messages.forEach(m => appendChatMessage(m));
    } catch {}
  }

  // Toggle Whiteboard
  document.getElementById('btn-whiteboard')?.addEventListener('click', () => {
    isWhiteboardOpen = !isWhiteboardOpen;
    document.getElementById('whiteboard-panel').classList.toggle('open', isWhiteboardOpen);
    document.getElementById('btn-whiteboard').classList.toggle('active-ctrl', isWhiteboardOpen);
    if (isWhiteboardOpen) initWhiteboard();
  });

  // Leave room
  document.getElementById('btn-leave')?.addEventListener('click', () => {
    if (confirm('Leave this room?')) {
      socket.emit('room:leave');
      localStream?.getTracks().forEach(t => t.stop());
      screenStream?.getTracks().forEach(t => t.stop());
      Object.values(peers).forEach(pc => pc.close());
      window.location.href = 'dashboard.html';
    }
  });

  // File share button
  document.getElementById('btn-file')?.addEventListener('click', () => {
    document.getElementById('file-input').click();
  });

  // ─────────────────────────────────────────
  // WHITEBOARD
  // ─────────────────────────────────────────
  socket.on('whiteboard:draw', ({ drawData }) => {
    const canvas = document.getElementById('wb-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    applyDraw(ctx, drawData);
  });
  socket.on('whiteboard:clear', () => {
    const canvas = document.getElementById('wb-canvas');
    if (canvas) canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
  });

  function initWhiteboard() {
    const canvas = document.getElementById('wb-canvas');
    if (!canvas || canvas.dataset.initialized) return;
    canvas.dataset.initialized = 'true';

    canvas.width  = canvas.offsetWidth;
    canvas.height = canvas.offsetHeight;
    const ctx = canvas.getContext('2d');

    function getPos(e) {
      const rect = canvas.getBoundingClientRect();
      const src  = e.touches ? e.touches[0] : e;
      return { x: src.clientX - rect.left, y: src.clientY - rect.top };
    }

    function startDraw(e) {
      isDrawing = true;
      const { x, y } = getPos(e);
      lastX = x; lastY = y;
    }

    function draw(e) {
      if (!isDrawing) return;
      e.preventDefault();
      const { x, y } = getPos(e);
      const drawData = {
        x1: lastX, y1: lastY, x2: x, y2: y,
        color: drawMode === 'eraser' ? '#ffffff' : drawColor,
        size:  drawMode === 'eraser' ? drawSize * 5 : drawSize,
        mode:  drawMode
      };
      applyDraw(ctx, drawData);
      socket.emit('whiteboard:draw', { roomCode, drawData });
      lastX = x; lastY = y;
    }

    function stopDraw() { isDrawing = false; }

    canvas.addEventListener('mousedown',  startDraw);
    canvas.addEventListener('mousemove',  draw);
    canvas.addEventListener('mouseup',    stopDraw);
    canvas.addEventListener('mouseleave', stopDraw);
    canvas.addEventListener('touchstart', startDraw, { passive: false });
    canvas.addEventListener('touchmove',  draw,      { passive: false });
    canvas.addEventListener('touchend',   stopDraw);

    // Toolbar events
    document.getElementById('wb-color')?.addEventListener('input', (e) => {
      drawColor = e.target.value;
      drawMode  = 'pen';
      document.getElementById('wb-eraser')?.classList.remove('active-wb');
    });

    document.getElementById('wb-size')?.addEventListener('input', (e) => {
      drawSize = parseInt(e.target.value);
      document.getElementById('wb-size-val').textContent = drawSize + 'px';
    });

    document.getElementById('wb-eraser')?.addEventListener('click', (e) => {
      drawMode = drawMode === 'eraser' ? 'pen' : 'eraser';
      e.target.closest('button').classList.toggle('active-wb', drawMode === 'eraser');
    });

    document.getElementById('wb-clear')?.addEventListener('click', () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      socket.emit('whiteboard:clear', { roomCode });
    });

    document.getElementById('wb-download')?.addEventListener('click', () => {
      const link = document.createElement('a');
      link.download = `nexmeet-whiteboard-${Date.now()}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    });
  }

  function applyDraw(ctx, { x1, y1, x2, y2, color, size }) {
    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.lineWidth   = size;
    ctx.lineCap     = 'round';
    ctx.lineJoin    = 'round';
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  // ─────────────────────────────────────────
  // UI HELPERS
  // ─────────────────────────────────────────
  function updateParticipantCount() {
    const count = (window._remoteUsers ? Object.keys(window._remoteUsers).length : 0) + 1;
    document.getElementById('participant-count').textContent = count;
  }

  function updateParticipantsList(participants) {
    updateParticipantCount();
  }

  document.getElementById('room-code-display').textContent = roomCode;
  document.getElementById('copy-code-btn')?.addEventListener('click', () => {
    navigator.clipboard?.writeText(roomCode);
    window.NX.toast('Room code copied!', 'success');
  });

  // ─────────────────────────────────────────
  // START
  // ─────────────────────────────────────────
  await initLocalStream();
  document.getElementById('room-loading').style.display = 'none';
  document.getElementById('room-content').style.display = 'flex';

  window.addEventListener('beforeunload', () => {
    socket.emit('room:leave');
    localStream?.getTracks().forEach(t => t.stop());
  });
});