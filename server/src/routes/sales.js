import express from 'express';
import mongoose from 'mongoose';
import Product from '../models/Product.js';
import Sale from '../models/Sale.js';
import SaleReturn from '../models/SaleReturn.js';
import StockMovement from '../models/StockMovement.js';

const router = express.Router();

function toCents(value) {
  return Math.round(value * 100);
}

function fromCents(value) {
  return value / 100;
}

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

function validateReturnInput(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return 'Request body must be a JSON object';
  }
  if (typeof input.requestId !== 'string' || !input.requestId.trim()) {
    return 'Return request ID is required';
  }
  if (input.requestId.length > 100) return 'Return request ID is too long';
  if (typeof input.reason !== 'string' || !input.reason.trim()) {
    return 'Return reason is required';
  }
  if (!Array.isArray(input.items) || input.items.length === 0) {
    return 'At least one return item is required';
  }

  const productIds = new Set();
  for (const item of input.items) {
    if (!item || !mongoose.isValidObjectId(item.productId)) {
      return 'Each return item must have a valid product ID';
    }
    if (!Number.isInteger(item.quantity) || item.quantity < 1) {
      return 'Each return quantity must be a positive integer';
    }
    if (productIds.has(String(item.productId))) {
      return 'Each product may appear only once in a return';
    }
    productIds.add(String(item.productId));
  }

  return null;
}

function saleReturnableItem(sale, productId) {
  return sale.items.find((item) => String(item.productId) === String(productId));
}

function plainDocument(document) {
  return typeof document?.toObject === 'function' ? document.toObject() : document;
}

router.get('/', async (_request, response, next) => {
  try {
    const sales = await Sale.find().sort({ saleDate: -1 });
    return response.json(sales);
  } catch (error) {
    return next(error);
  }
});

router.get('/:saleId/returns', async (request, response, next) => {
  try {
    const returns = await SaleReturn.find({ saleId: request.params.saleId }).sort({ createdAt: -1 });
    return response.json(returns);
  } catch (error) {
    return next(error);
  }
});

router.post('/:saleId/returns', async (request, response, next) => {
  const validationError = validateReturnInput(request.body);
  if (validationError) return response.status(400).json({ error: validationError });

  const { requestId, reason } = request.body;
  const requestedItems = request.body.items;
  let session;

  try {
    const existingReturn = await SaleReturn.findOne({
      saleId: request.params.saleId,
      requestId: requestId.trim(),
    });
    if (existingReturn) return response.status(200).json({ return: existingReturn, duplicate: true });

    session = await mongoose.startSession();
    let createdReturn;
    let updatedSale;
    await session.withTransaction(async () => {
      const sale = await Sale.findOne({ saleId: request.params.saleId }).session(session);
      if (!sale) {
        const error = new Error('Sale not found');
        error.statusCode = 404;
        throw error;
      }

      const requestedById = new Map(requestedItems.map((item) => [String(item.productId), item]));
      const saleItems = requestedItems.map((requestedItem) => {
        const saleItem = saleReturnableItem(sale, requestedItem.productId);
        if (!saleItem) {
          const error = new Error('Return item was not part of the sale');
          error.statusCode = 400;
          throw error;
        }
        const returnedQuantity = saleItem.returnedQuantity || 0;
        if (returnedQuantity + requestedItem.quantity > saleItem.quantity) {
          const error = new Error(`Return quantity exceeds the remaining quantity for ${saleItem.productName}`);
          error.statusCode = 409;
          throw error;
        }
        return {
          productId: saleItem.productId,
          productName: saleItem.productName,
          quantity: requestedItem.quantity,
          unitPrice: fromCents(toCents(saleItem.unitPrice)),
          refundAmount: fromCents(toCents(saleItem.unitPrice) * requestedItem.quantity),
          remainingQuantity: saleItem.quantity - returnedQuantity - requestedItem.quantity,
        };
      });

      const productIds = saleItems.map((item) => item.productId);
      const products = await Product.find({ _id: { $in: productIds } }).session(session);
      const productsById = new Map(products.map((product) => [String(product._id), product]));

      for (const item of saleItems) {
        if (!productsById.has(String(item.productId))) {
          const error = new Error(`Product not found for ${item.productName}`);
          error.statusCode = 404;
          throw error;
        }
        const saleItem = saleReturnableItem(sale, item.productId);
        const updateResult = await Sale.updateOne(
          {
            saleId: request.params.saleId,
            items: {
              $elemMatch: {
                productId: item.productId,
                $or: [
                  { returnedQuantity: { $exists: false } },
                  { returnedQuantity: { $lte: saleItem.quantity - item.quantity } },
                ],
              },
            },
          },
          { $inc: { 'items.$[item].returnedQuantity': item.quantity } },
          { arrayFilters: [{ 'item.productId': item.productId }], session },
        );
        if (updateResult.modifiedCount !== 1) {
          const error = new Error(`Return quantity exceeds the remaining quantity for ${item.productName}`);
          error.statusCode = 409;
          throw error;
        }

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
        item.stockBefore = product.stock;
        item.stockAfter = product.stock + item.quantity;
      }

      const refundTotal = fromCents(
        saleItems.reduce((total, item) => total + toCents(item.refundAmount), 0),
      );
      [createdReturn] = await SaleReturn.create(
        [{
          saleId: request.params.saleId,
          requestId: requestId.trim(),
          items: saleItems.map((item) => ({
            productId: item.productId,
            productName: item.productName,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            refundAmount: item.refundAmount,
          })),
          refundTotal,
          reason: reason.trim(),
        }],
        { session },
      );
      await StockMovement.create(
        saleItems.map((item) => ({
          productId: item.productId,
          quantity: item.quantity,
          movementType: 'return',
          stockBefore: item.stockBefore,
          stockAfter: item.stockAfter,
          saleId: request.params.saleId,
          reason: reason.trim(),
        })),
        { session, ordered: true },
      );

      updatedSale = {
        ...plainDocument(sale),
        items: sale.items.map((saleItem) => {
          const returnedItem = requestedById.get(String(saleItem.productId));
          return returnedItem
            ? { ...plainDocument(saleItem), returnedQuantity: (saleItem.returnedQuantity || 0) + returnedItem.quantity }
            : plainDocument(saleItem);
        }),
      };
    });

    return response.status(201).json({ return: createdReturn, sale: updatedSale });
  } catch (error) {
    if (error?.code === 11000) {
      const existingReturn = await SaleReturn.findOne({
        saleId: request.params.saleId,
        requestId: requestId.trim(),
      });
      if (existingReturn) return response.status(200).json({ return: existingReturn, duplicate: true });
    }
    if (isTransactionUnsupported(error)) {
      return response.status(503).json({
        error: 'Returns require MongoDB transactions, but this database deployment does not support them.',
      });
    }
    if (error.statusCode) return response.status(error.statusCode).json({ error: error.message });
    return next(error);
  } finally {
    if (session) await session.endSession();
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

        const unitPrice = fromCents(toCents(product.price));
        const subtotal = fromCents(toCents(unitPrice) * requestedItem.quantity);
        saleItems.push({
          productId: product._id,
          productName: product.name,
          unitPrice,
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

      const grandTotal = fromCents(
        saleItems.reduce((total, item) => total + toCents(item.subtotal), 0),
      );
      [sale] = await Sale.create(
        [{ items: saleItems, grandTotal }],
        { session },
      );
      await StockMovement.create(
        saleItems.map((item) => {
          const product = productsById.get(String(item.productId));
          return {
            productId: item.productId,
            quantity: -item.quantity,
            movementType: 'sale',
            stockBefore: product.stock,
            stockAfter: product.stock - item.quantity,
            saleId: sale.saleId,
            reason: 'Sale checkout',
          };
        }),
        { session, ordered: true },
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
