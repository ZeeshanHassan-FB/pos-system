import express from 'express';
import mongoose from 'mongoose';
import Product from '../models/Product.js';
import Purchase from '../models/Purchase.js';
import StockMovement from '../models/StockMovement.js';
import Supplier from '../models/Supplier.js';

const router = express.Router();

function isTransactionUnsupported(error) {
  return error?.code === 20 ||
    /transaction numbers are only allowed|does not support transactions|transaction support is not available|replica set/i.test(
      error?.message || '',
    );
}

function toCents(value) {
  return Math.round(value * 100);
}

function fromCents(value) {
  return value / 100;
}

function validMoney(value) {
  return typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= 0 &&
    Math.abs(value - fromCents(toCents(value))) < Number.EPSILON;
}

function validatePurchaseInput(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return 'Request body must be a JSON object';
  }
  if (typeof input.supplierId !== 'string' || !mongoose.isValidObjectId(input.supplierId)) {
    return 'Supplier ID must be a valid supplier ID';
  }
  if (!Array.isArray(input.items) || input.items.length === 0) {
    return 'A purchase must contain at least one item';
  }

  const productIds = new Set();
  for (const item of input.items) {
    if (!item || typeof item !== 'object' || !mongoose.isValidObjectId(item.productId)) {
      return 'Each purchase item must have a valid product ID';
    }
    if (productIds.has(String(item.productId))) {
      return 'Each product may appear only once in a purchase';
    }
    productIds.add(String(item.productId));
    if (!Number.isInteger(item.quantity) || item.quantity < 1) {
      return 'Each purchase quantity must be a positive integer';
    }
    if (!validMoney(item.unitCost)) {
      return 'Each purchase unit cost must be a non-negative amount with up to two decimals';
    }
  }
  return null;
}

function purchaseValues(input, supplier, products) {
  const productById = new Map(products.map((product) => [String(product._id), product]));
  const items = input.items.map((item) => {
    const product = productById.get(String(item.productId));
    const lineTotal = fromCents(toCents(item.unitCost) * item.quantity);
    return {
      productId: product._id,
      productName: product.name,
      quantity: item.quantity,
      unitCost: fromCents(toCents(item.unitCost)),
      lineTotal,
    };
  });
  const total = fromCents(items.reduce((sum, item) => sum + toCents(item.lineTotal), 0));
  return {
    supplierId: supplier._id,
    supplierName: supplier.name,
    items,
    total,
  };
}

async function loadReferences(supplierId, items, session) {
  const supplierQuery = Supplier.findById(supplierId);
  const productQuery = Product.find({ _id: { $in: items.map((item) => item.productId) } });
  if (session) {
    supplierQuery.session(session);
    productQuery.session(session);
  }
  const [supplier, products] = await Promise.all([supplierQuery, productQuery]);
  if (!supplier) {
    const error = new Error('Supplier not found');
    error.statusCode = 404;
    throw error;
  }
  if (products.length !== items.length) {
    const found = new Set(products.map((product) => String(product._id)));
    const missing = items.find((item) => !found.has(String(item.productId)));
    const error = new Error(`Product not found for ${missing.productId}`);
    error.statusCode = 404;
    throw error;
  }
  return { supplier, products };
}

function invalidId(response) {
  return response.status(400).json({ error: 'Invalid purchase ID' });
}

function plainDocument(document) {
  return typeof document?.toObject === 'function' ? document.toObject() : document;
}

router.get('/', async (request, response, next) => {
  const { status } = request.query;
  if (status !== undefined && !['draft', 'received'].includes(status)) {
    return response.status(400).json({ error: 'Status must be draft or received' });
  }
  try {
    const filter = status ? { status } : {};
    return response.json(await Purchase.find(filter).sort({ createdAt: -1 }));
  } catch (error) {
    return next(error);
  }
});

router.get('/:id', async (request, response, next) => {
  if (!mongoose.isValidObjectId(request.params.id)) return invalidId(response);
  try {
    const purchase = await Purchase.findById(request.params.id);
    return purchase ? response.json(purchase) : response.status(404).json({ error: 'Purchase not found' });
  } catch (error) {
    return next(error);
  }
});

router.post('/', async (request, response, next) => {
  const validationError = validatePurchaseInput(request.body);
  if (validationError) return response.status(400).json({ error: validationError });
  try {
    const { supplier, products } = await loadReferences(request.body.supplierId, request.body.items);
    return response.status(201).json(await Purchase.create(purchaseValues(request.body, supplier, products)));
  } catch (error) {
    if (error.statusCode) return response.status(error.statusCode).json({ error: error.message });
    return next(error);
  }
});

router.put('/:id', async (request, response, next) => {
  if (!mongoose.isValidObjectId(request.params.id)) return invalidId(response);
  const validationError = validatePurchaseInput(request.body);
  if (validationError) return response.status(400).json({ error: validationError });
  try {
    const existing = await Purchase.findById(request.params.id);
    if (!existing) return response.status(404).json({ error: 'Purchase not found' });
    if (existing.status !== 'draft') {
      return response.status(409).json({ error: 'Received purchases cannot be edited' });
    }
    const { supplier, products } = await loadReferences(request.body.supplierId, request.body.items);
    const purchase = await Purchase.findByIdAndUpdate(
      request.params.id,
      purchaseValues(request.body, supplier, products),
      { returnDocument: 'after', runValidators: true },
    );
    return purchase ? response.json(purchase) : response.status(404).json({ error: 'Purchase not found' });
  } catch (error) {
    if (error.statusCode) return response.status(error.statusCode).json({ error: error.message });
    return next(error);
  }
});

router.post('/:id/receive', async (request, response, next) => {
  if (!mongoose.isValidObjectId(request.params.id)) return invalidId(response);
  let session;
  try {
    session = await mongoose.startSession();
    let receivedPurchase;
    await session.withTransaction(async () => {
      const purchase = await Purchase.findById(request.params.id).session(session);
      if (!purchase) {
        const error = new Error('Purchase not found');
        error.statusCode = 404;
        throw error;
      }
      if (purchase.status !== 'draft') {
        const error = new Error('Purchase has already been received');
        error.statusCode = 409;
        throw error;
      }

      const { products } = await loadReferences(
        String(purchase.supplierId),
        purchase.items,
        session,
      );
      const productsById = new Map(products.map((product) => [String(product._id), product]));
      const statusResult = await Purchase.updateOne(
        { _id: request.params.id, status: 'draft' },
        { $set: { status: 'received', receivedAt: new Date() } },
        { session },
      );
      if (statusResult.modifiedCount !== 1) {
        const error = new Error('Purchase has already been received');
        error.statusCode = 409;
        throw error;
      }

      const movements = [];
      for (const item of purchase.items) {
        const product = productsById.get(String(item.productId));
        const stockUpdate = await Product.updateOne(
          { _id: item.productId },
          { $inc: { stock: item.quantity } },
          { session },
        );
        if (stockUpdate.modifiedCount !== 1) {
          const error = new Error(`Product not found for ${item.productName}`);
          error.statusCode = 404;
          throw error;
        }
        movements.push({
          productId: item.productId,
          quantity: item.quantity,
          movementType: 'purchase',
          stockBefore: product.stock,
          stockAfter: product.stock + item.quantity,
          purchaseId: purchase._id,
          reason: 'Purchase receipt',
        });
      }
      await StockMovement.create(movements, { session, ordered: true });
      receivedPurchase = { ...plainDocument(purchase), status: 'received', receivedAt: new Date() };
    });
    return response.json(receivedPurchase);
  } catch (error) {
    if (isTransactionUnsupported(error)) {
      return response.status(503).json({
        error: 'Purchase receiving requires MongoDB transactions, but this database deployment does not support them.',
      });
    }
    if (error.statusCode) return response.status(error.statusCode).json({ error: error.message });
    return next(error);
  } finally {
    if (session) await session.endSession();
  }
});

export { validatePurchaseInput, toCents };
export default router;
