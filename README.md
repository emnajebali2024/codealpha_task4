# NexMeet — Real-Time Communication Platform
> CodeAlpha Internship · Task 4 · WebRTC + Socket.io + AES Encryption
> Built by Emna Jebali

## Stack
| Layer | Tech |
|---|---|
| Frontend | HTML5, CSS3, Vanilla JS, Bootstrap 5, CryptoJS |
| Backend | Node.js, Express.js, Socket.io |
| Database | MongoDB (users, rooms, messages) |
| Real-time | WebRTC (P2P video/audio), Socket.io (signaling + chat) |
| Security | JWT auth, AES-256 message encryption |

## Quick Start
```bash
cd backend
npm install
npm run seed    # Creates 3 users + 3 rooms
npm run dev     # Starts on :5003
```
Open `frontend/login.html` with **Live Server** (port 5500).


## Features
| Feature | Tech Used |
|---|---|
| HD Video Calling (multi-user) | WebRTC + getUserMedia |
| Screen Sharing | getDisplayMedia API |
| File Sharing (up to 10MB) | Socket.io binary |
| Whiteboard (collaborative) | Canvas + Socket.io |
| AES-256 Message Encryption | CryptoJS |
| JWT Authentication | bcryptjs + jsonwebtoken |
| Real-time signaling | Socket.io rooms |
| Responsive UI | Bootstrap 5 + CSS Grid |