const express = require('express');
const { z } = require('zod');
const { validate } = require('../../middleware/validate');
const { locationCode } = require('../../utils/schemas');
const { lowStock } = require('./report.service');

const router = express.Router();

router.get('/low-stock', validate({ query: z.object({ location: locationCode.optional() }) }), async (req, res) => {
  res.json({ items: await lowStock(req.valid.query) });
});

module.exports = router;
