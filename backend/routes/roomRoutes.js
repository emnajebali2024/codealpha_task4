const router = require('express').Router();
const ctrl   = require('../controllers/roomController');
const { protect } = require('../middleware/auth');

router.use(protect);
router.get('/',          ctrl.getRooms);
router.get('/my',        ctrl.getMyRooms);
router.post('/',         ctrl.createRoom);
router.get('/:code',     ctrl.getRoom);
router.delete('/:id',    ctrl.deleteRoom);

module.exports = router;