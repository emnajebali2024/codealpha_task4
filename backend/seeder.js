const mongoose = require('mongoose');
const dotenv   = require('dotenv');
dotenv.config();

const User = require('./models/User');
const Room = require('./models/Room');

async function seed() {
  await mongoose.connect(process.env.MONGO_URI);
  console.log('Connected to MongoDB');

  await User.deleteMany({});
  await Room.deleteMany({});

  const users = await User.create([
    { name: 'Emna Jebali',   email: 'emna@nexmeet.com',   password: 'nexmeet123', color: '#6C63FF' },
    { name: 'Alex Morgan',   email: 'alex@nexmeet.com',   password: 'nexmeet123', color: '#00D4FF' },
    { name: 'Sarah Chen',    email: 'sarah@nexmeet.com',  password: 'nexmeet123', color: '#FF6B9D' }
  ]);
  console.log(`${users.length} users created`);

  await Room.create([
    { name: 'General Meeting', description: 'Daily standups and team sync', host: users[0]._id, members: [users[0]._id, users[1]._id], type: 'video' },
    { name: 'Design Review',   description: 'UI/UX review sessions', host: users[1]._id, members: [users[1]._id, users[2]._id], type: 'collaboration' },
    { name: 'Dev Room',        description: 'Code review and pair programming', host: users[0]._id, members: users.map(u => u._id), type: 'video' }
  ]);
  console.log('3 rooms created');

  console.log('\n===== SEED COMPLETE =====');
  console.log('Login: emna@nexmeet.com / nexmeet123');
  console.log('Login: alex@nexmeet.com / nexmeet123');
  process.exit(0);
}

seed().catch(e => { console.error(e); process.exit(1); });