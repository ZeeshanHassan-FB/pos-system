import express from 'express';
import mongoose from 'mongoose';
import Product from '../models/Product.js';
import Sale from '../models/Sale.js';

const router = express.Router();

function isTransactionUnsupported(error) {
  return error?.code === 20 ||
    /transaction numbers are only allowed|does not support transactions|replica set/i.test(
      error?.message || '',
    );
}

function validateSaleItems(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return 'Request body must be a JSON object';
  }

  if (!Array.isArray(input.items) || input.items.length === 0) {
    return 'Cart must contain at least one item';
  }

  const productIds = new Set();
  for (const item of input.items) {
    if (!item || !mongoose.isValidObjectId(item.productId)) {
      return 'Each cart item must have a valid product ID';
    }
    if (!Number.isInteger(item.quantity) || item.quantity < 1) {
      return 'Each cart quantity must be a positive integer';
    }
    if (productIds.has(String(item.productId))) {
      return 'Each product may appear only once in the cart';
    }
    productIds.add(String(item.productId));
  }

  return null;
}

router.get('/', async (_request, response, next) => {
  try {
    const sales = await Sale.find().sort({ saleDate: -1 });
    return response.json(sales);
  } catch (error) {
    return next(error);
  }
});

router.post('/', async (request, response, next) => {
  const validationError = validateSaleItems(request.body);
  if (validationError) {
    return response.status(400).json({ error: validationError });
  }

  const requestedItems = request.body.items;
  let session;

  try {
    session = await mongoose.startSession();
    let sale;
    await session.withTransaction(async () => {
      const productIds = requestedItems.map((item) => item.productId);
      const products = await Product.find({ _id: { $in: productIds } }).session(session);
      const productsById = new Map(products.map((product) => [String(product._id), product]));

      const saleItems = [];
      for (const requestedItem of requestedItems) {
        const product = productsById.get(String(requestedItem.productId));
        if (!product) {
          const error = new Error('One or more products were not found');
          error.statusCode = 404;
          throw error;
        }
        if (product.stock < requestedItem.quantity) {
          const error = new Error(`Insufficient stock for ${product.name}`);
          error.statusCode = 409;
          throw error;
        }

        const subtotal = product.price * requestedItem.quantity;
        saleItems.push({
          productId: product._id,
          productName: product.name,
          unitPrice: product.price,
          quantity: requestedItem.quantity,
          subtotal,
        });
      }

      for (const item of saleItems) {
        const updateResult = await Product.updateOne(
          { _id: item.productId, stock: { $gte: item.quantity } },
          { $inc: { stock: -item.quantity } },
          { session },
        );
        if (updateResult.modifiedCount !== 1) {
          const error = new Error(`Insufficient stock for ${item.productName}`);
          error.statusCode = 409;
          throw error;
        }
      }

      const grandTotal = saleItems.reduce((total, item) => total + item.subtotal, 0);
      [sale] = await Sale.create(
        [{ items: saleItems, grandTotal }],
        { session },
      );
    });

    return response.status(201).json(sale);
  } catch (error) {
    if (isTransactionUnsupported(error)) {
      return response.status(503).json({
        error: 'Checkout requires MongoDB transactions, but this database deployment does not support them.',
      });
    }
    if (error.statusCode) {
      return response.status(error.statusCode).json({ error: error.message });
    }
    return next(error);
  } finally {
    if (session) await session.endSession();
  }
});

export { validateSaleItems };
export default router;
