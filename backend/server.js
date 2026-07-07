const express  = require('express');
const cors     = require('cors');
const dotenv   = require('dotenv');
const http     = require('http');
const path     = require('path');
const { Server } = require('socket.io');
const connectDB = require('./config/db');
const { socketAuth } = require('./middleware/auth');
const socketHandler = require('./sockets/socketHandler');

dotenv.config();
connectDB();

const app    = express();
const server = http.createServer(app);
const io     = new Server(server, {
  cors: { origin: '*', methods: ['GET', 'POST'] },
  maxHttpBufferSize: 50 * 1024 * 1024 // 50MB for file sharing
});

// Socket auth middleware
io.use(socketAuth);

app.set('io', io);
app.use(cors({ origin: '*' }));
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

app.use('/api/auth',     require('./routes/authRoutes'));
app.use('/api/rooms',    require('./routes/roomRoutes'));
app.use('/api/messages', require('./routes/messageRoutes'));

app.get('/api/health', (req, res) => res.json({
  success: true, message: 'NexMeet API running!',
  features: ['WebRTC', 'Socket.io', 'Encryption', 'Whiteboard']
}));

app.use((req, res) => res.status(404).json({ success: false, message: 'Route not found' }));
app.use((err, req, res, next) => res.status(500).json({ success: false, message: err.message }));

socketHandler(io);

const PORT = process.env.PORT || 5003;
server.listen(PORT, () => {
  console.log(`\nNexMeet Server: http://localhost:${PORT}`);
  console.log(`WebRTC Signaling: Socket.io ACTIVE`);
  console.log(`AES Encryption: ENABLED\n`);
});