const express = require('express');
const { Location } = require('./location.model');

const router = express.Router();

router.get('/', async (req, res) => {
  res.json({ locations: await Location.find().sort({ type: 1, code: 1 }).lean() });
});

module.exports = router;
