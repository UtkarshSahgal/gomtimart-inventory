const express = require('express');
const { z } = require('zod');
const { validate } = require('../../middleware/validate');
const { objectId, locationCode } = require('../../utils/schemas');
const { StockMovement } = require('./stockMovement.model');

const router = express.Router();

const listQuery = z.object({
  sku: objectId.optional(),
  location: locationCode.optional(),
  type: z.enum(StockMovement.schema.path('type').enumValues).optional(),
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

// Read-only, newest first. The (location, createdAt) and (sku, createdAt) indexes serve these filters.
router.get('/', validate({ query: listQuery }), async (req, res) => {
  const { sku, location, type, page, limit } = req.valid.query;
  const filter = {};
  if (sku) filter.sku = sku;
  if (location) filter.location = location;
  if (type) filter.type = type;

  const [items, total] = await Promise.all([
    StockMovement.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('sku', 'code name unit')
      .populate('actor', 'name role')
      .lean(),
    StockMovement.countDocuments(filter),
  ]);
  res.json({ items, page, limit, total });
});

module.exports = router;
