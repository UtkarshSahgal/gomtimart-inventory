const express = require('express');
const { ROLES } = require('../../config/constants');
const { User } = require('../users/user.model');

const router = express.Router();

router.get('/', async (req, res) => {
  const items = await User.find({ role: ROLES.DOCTOR }).select('name specialty').sort({ name: 1 }).lean();
  res.json({ items });
});

module.exports = router;
