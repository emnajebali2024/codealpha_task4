const Message = require('../models/Message');
const Room    = require('../models/Room');

// In-memory: roomCode → Map<socketId, userInfo>
const roomParticipants = new Map();

module.exports = (io) => {
  io.on('connection', (socket) => {
    const user = socket.user;
    console.log(`Connected: ${user.name} (${socket.id})`);

    // ── JOIN ROOM ──
    socket.on('room:join', async ({ roomCode }) => {
      try {
        const room = await Room.findOne({ roomCode });
        if (!room) { socket.emit('room:error', 'Room not found'); return; }

        socket.join(roomCode);
        socket.currentRoom = roomCode;

        // Track participant
        if (!roomParticipants.has(roomCode)) roomParticipants.set(roomCode, new Map());
        roomParticipants.get(roomCode).set(socket.id, {
          socketId: socket.id,
          userId:   user._id.toString(),
          name:     user.name,
          avatar:   user.avatar,
          color:    user.color,
          videoOn:  true,
          audioOn:  true
        });

        // Add to room members
        await Room.findByIdAndUpdate(room._id, { $addToSet: { members: user._id } });

        // Send existing participants to new joiner
        const participants = Array.from(roomParticipants.get(roomCode).values());
        socket.emit('room:participants', participants);

        // Notify others
        socket.to(roomCode).emit('peer:joined', {
          socketId: socket.id,
          userId:   user._id.toString(),
          name:     user.name,
          avatar:   user.avatar,
          color:    user.color
        });

        // System message
        const sysMsg = await Message.create({
          room: room._id, sender: user._id,
          content: `${user.name} joined the room`, type: 'system', encrypted: false
        });
        await sysMsg.populate('sender', 'name avatar color');
        io.to(roomCode).emit('chat:message', sysMsg);

        console.log(`${user.name} joined room ${roomCode}`);
      } catch (err) { socket.emit('room:error', err.message); }
    });

    // ── LEAVE ROOM ──
    socket.on('room:leave', () => handleLeave(socket, io));

    // ── WebRTC SIGNALING ──
    socket.on('webrtc:offer', ({ to, offer }) => {
      io.to(to).emit('webrtc:offer', { from: socket.id, offer });
    });

    socket.on('webrtc:answer', ({ to, answer }) => {
      io.to(to).emit('webrtc:answer', { from: socket.id, answer });
    });

    socket.on('webrtc:ice-candidate', ({ to, candidate }) => {
      io.to(to).emit('webrtc:ice-candidate', { from: socket.id, candidate });
    });

    // ── CHAT MESSAGE (encrypted) ──
    socket.on('chat:send', async ({ roomCode, content, encrypted }) => {
      try {
        const room = await Room.findOne({ roomCode });
        if (!room) return;

        const msg = await Message.create({
          room: room._id, sender: user._id,
          content, encrypted: !!encrypted, type: 'text'
        });
        await msg.populate('sender', 'name avatar color');
        io.to(roomCode).emit('chat:message', msg);
      } catch (err) { console.error('Chat error:', err.message); }
    });

    // ── FILE SHARING ──
    socket.on('file:share', async ({ roomCode, fileName, fileSize, fileType, fileData }) => {
      try {
        const room = await Room.findOne({ roomCode });
        if (!room) return;

        const msg = await Message.create({
          room: room._id, sender: user._id,
          content: `Shared file: ${fileName}`,
          type: 'file', encrypted: false,
          fileName, fileSize, fileType
        });
        await msg.populate('sender', 'name avatar color');

        // Broadcast file to all in room
        io.to(roomCode).emit('file:received', {
          message: msg, fileData, fileName, fileSize, fileType
        });
      } catch (err) { console.error('File share error:', err.message); }
    });

    // ── WHITEBOARD ──
    socket.on('whiteboard:draw', ({ roomCode, drawData }) => {
      socket.to(roomCode).emit('whiteboard:draw', { drawData, userId: socket.id });
    });

    socket.on('whiteboard:clear', ({ roomCode }) => {
      io.to(roomCode).emit('whiteboard:clear');
    });

    socket.on('whiteboard:undo', ({ roomCode }) => {
      socket.to(roomCode).emit('whiteboard:undo');
    });

    // ── MEDIA STATE ──
    socket.on('media:toggle', ({ roomCode, videoOn, audioOn }) => {
      const room = roomParticipants.get(roomCode);
      if (room && room.has(socket.id)) {
        room.get(socket.id).videoOn = videoOn;
        room.get(socket.id).audioOn = audioOn;
      }
      socket.to(roomCode).emit('media:toggle', {
        socketId: socket.id, videoOn, audioOn
      });
    });

    // ── SCREEN SHARE ──
    socket.on('screen:start', ({ roomCode }) => {
      socket.to(roomCode).emit('screen:started', { socketId: socket.id, name: user.name });
    });

    socket.on('screen:stop', ({ roomCode }) => {
      socket.to(roomCode).emit('screen:stopped', { socketId: socket.id });
    });

    // ── TYPING ──
    socket.on('chat:typing', ({ roomCode }) => {
      socket.to(roomCode).emit('chat:typing', { name: user.name, socketId: socket.id });
    });

    socket.on('chat:stop_typing', ({ roomCode }) => {
      socket.to(roomCode).emit('chat:stop_typing', { socketId: socket.id });
    });

    // ── DISCONNECT ──
    socket.on('disconnect', () => {
      handleLeave(socket, io);
      console.log(`Disconnected: ${user.name}`);
    });
  });
};

function handleLeave(socket, io) {
  const roomCode = socket.currentRoom;
  if (!roomCode) return;

  if (roomParticipants.has(roomCode)) {
    roomParticipants.get(roomCode).delete(socket.id);
    if (roomParticipants.get(roomCode).size === 0) {
      roomParticipants.delete(roomCode);
    }
  }

  socket.to(roomCode).emit('peer:left', { socketId: socket.id });
  socket.leave(roomCode);
  socket.currentRoom = null;
}