import mongoose from 'mongoose';
import { randomUUID } from 'node:crypto';

const returnedItemSchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
    },
    productName: {
      type: String,
      required: true,
      trim: true,
    },
    quantity: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: 'Return quantity must be a positive integer',
      },
    },
    unitPrice: {
      type: Number,
      required: true,
      min: 0,
    },
    refundAmount: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  { _id: false },
);

const saleReturnSchema = new mongoose.Schema(
  {
    returnId: {
      type: String,
      required: true,
      unique: true,
      default: randomUUID,
    },
    saleId: {
      type: String,
      required: true,
      index: true,
    },
    requestId: {
      type: String,
      required: true,
      trim: true,
    },
    items: {
      type: [returnedItemSchema],
      required: true,
      validate: {
        validator: (items) => items.length > 0,
        message: 'A return must contain at least one item',
      },
    },
    refundTotal: {
      type: Number,
      required: true,
      min: 0,
    },
    reason: {
      type: String,
      required: true,
      trim: true,
    },
  },
  { timestamps: true },
);

saleReturnSchema.index({ saleId: 1, requestId: 1 }, { unique: true });

export default mongoose.model('SaleReturn', saleReturnSchema);
