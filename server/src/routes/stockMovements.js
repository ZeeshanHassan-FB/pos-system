import express from 'express';
import mongoose from 'mongoose';
import StockMovement from '../models/StockMovement.js';

const router = express.Router();
const defaultLimit = 25;
const maxLimit = 100;

function parsePositiveInteger(value, fallback) {
  if (value === undefined) return fallback;
  if (!/^\d+$/.test(value) || Number(value) < 1) return null;
  return Number(value);
}

router.get('/', async (request, response, next) => {
  const { productId } = request.query;
  if (productId !== undefined && !mongoose.isValidObjectId(productId)) {
    return response.status(400).json({ error: 'Invalid product ID' });
  }

  const page = parsePositiveInteger(request.query.page, 1);
  const requestedLimit = parsePositiveInteger(request.query.limit, defaultLimit);
  if (page === null || requestedLimit === null) {
    return response.status(400).json({ error: 'Page and limit must be positive integers' });
  }
  if (requestedLimit > maxLimit) {
    return response.status(400).json({ error: `Limit must not exceed ${maxLimit}` });
  }

  const limit = requestedLimit;
  const filter = productId ? { productId } : {};

  try {
    const [movements, total] = await Promise.all([
      StockMovement.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      StockMovement.countDocuments(filter),
    ]);

    return response.json({
      movements,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    return next(error);
  }
});

export default router;
