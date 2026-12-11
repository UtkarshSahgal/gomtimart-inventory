const express = require('express');
const { z } = require('zod');
const { validate } = require('../../middleware/validate');
const { requireRole } = require('../../middleware/auth');
const { ROLES } = require('../../config/constants');
const { AppError } = require('../../utils/AppError');
const { Sku } = require('./sku.model');

const router = express.Router();

const createBody = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(40)
    .regex(/^[A-Za-z0-9-]+$/, 'Use letters, digits and dashes'),
  name: z.string().trim().min(2).max(120),
  category: z.string().trim().min(2).max(60),
  unit: z.string().trim().min(1).max(10),
  unitPrice: z.number().nonnegative().max(1000000),
});

router.get('/', async (req, res) => {
  res.json({ skus: await Sku.find().sort({ category: 1, name: 1 }).lean() });
});

router.get('/:id', async (req, res) => {
  const sku = await Sku.findById(req.params.id).lean();
  if (!sku) throw new AppError(404, 'NOT_FOUND', 'SKU not found');
  res.json({ sku });
});

router.post('/', requireRole(ROLES.ADMIN), validate({ body: createBody }), async (req, res) => {
  res.status(201).json({ sku: await Sku.create(req.valid.body) });
});

module.exports = router;
