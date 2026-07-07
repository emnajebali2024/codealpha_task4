const mongoose = require('mongoose');
const { v4: uuidv4 } = require('uuid');

const roomSchema = new mongoose.Schema({
  name:        { type: String, required: true, trim: true, maxlength: 80 },
  description: { type: String, default: '', maxlength: 300 },
  roomCode:    { type: String, unique: true, default: () => uuidv4().substring(0, 8).toUpperCase() },
  host:        { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  members:     [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  isPrivate:   { type: Boolean, default: false },
  password:    { type: String, default: '', select: false },
  maxMembers:  { type: Number, default: 10 },
  isActive:    { type: Boolean, default: true },
  type:        { type: String, enum: ['video', 'audio', 'collaboration'], default: 'video' }
}, { timestamps: true });

module.exports = mongoose.model('Room', roomSchema);