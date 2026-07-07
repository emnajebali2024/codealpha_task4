const Room    = require('../models/Room');
const Message = require('../models/Message');

exports.getRooms = async (req, res) => {
  try {
    const rooms = await Room.find({ isActive: true, isPrivate: false })
      .populate('host', 'name avatar color')
      .populate('members', 'name avatar color')
      .sort({ createdAt: -1 });
    res.json({ success: true, rooms });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

exports.getMyRooms = async (req, res) => {
  try {
    const rooms = await Room.find({
      $or: [{ host: req.user._id }, { members: req.user._id }],
      isActive: true
    }).populate('host', 'name avatar color').populate('members', 'name avatar color').sort({ createdAt: -1 });
    res.json({ success: true, rooms });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

exports.createRoom = async (req, res) => {
  try {
    const { name, description, isPrivate, type } = req.body;
    if (!name?.trim()) return res.status(400).json({ success: false, message: 'Room name required' });

    const room = await Room.create({
      name: name.trim(), description, isPrivate: !!isPrivate,
      type: type || 'video', host: req.user._id, members: [req.user._id]
    });
    await room.populate('host', 'name avatar color');
    await room.populate('members', 'name avatar color');
    res.status(201).json({ success: true, room });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

exports.getRoom = async (req, res) => {
  try {
    const room = await Room.findOne({ roomCode: req.params.code })
      .populate('host', 'name avatar color').populate('members', 'name avatar color');
    if (!room) return res.status(404).json({ success: false, message: 'Room not found' });
    res.json({ success: true, room });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

exports.deleteRoom = async (req, res) => {
  try {
    const room = await Room.findById(req.params.id);
    if (!room) return res.status(404).json({ success: false, message: 'Room not found' });
    if (room.host.toString() !== req.user._id.toString())
      return res.status(403).json({ success: false, message: 'Only host can delete' });
    await Room.findByIdAndUpdate(req.params.id, { isActive: false });
    res.json({ success: true, message: 'Room deleted' });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};