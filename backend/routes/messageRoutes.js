const router = require('express').Router();
const ctrl   = require('../controllers/messageController');
const { protect } = require('../middleware/auth');

router.use(protect);
router.get('/:roomId', ctrl.getRoomMessages);

module.exports = router;