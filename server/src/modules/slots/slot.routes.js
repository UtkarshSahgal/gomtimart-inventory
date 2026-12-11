const express = require('express');
const { z } = require('zod');
const { validate } = require('../../middleware/validate');
const { objectId, isoDay } = require('../../utils/schemas');
const service = require('./slot.service');

const router = express.Router();

router.get('/summary', validate({ query: z.object({ doctor: objectId }) }), async (req, res) => {
  res.json({ items: await service.summary(req.valid.query) });
});

router.get('/', validate({ query: z.object({ doctor: objectId, date: isoDay }) }), async (req, res) => {
  res.json({ items: await service.list(req.valid.query) });
});

module.exports = router;
