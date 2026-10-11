import mongoose from 'mongoose';
import { randomUUID } from 'node:crypto';

const saleItemSchema = new mongoose.Schema(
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
    unitPrice: {
      type: Number,
      required: true,
      min: 0,
    },
    quantity: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: 'Quantity must be a positive integer',
      },
    },
    returnedQuantity: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'Returned quantity must be a non-negative integer',
      },
    },
    subtotal: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  { _id: false },
);

const saleSchema = new mongoose.Schema({
  saleId: {
    type: String,
    required: true,
    unique: true,
    default: randomUUID,
  },
  items: {
    type: [saleItemSchema],
    required: true,
    validate: {
      validator: (items) => items.length > 0,
      message: 'A sale must contain at least one item',
    },
  },
  grandTotal: {
    type: Number,
    required: true,
    min: 0,
  },
  saleDate: {
    type: Date,
    required: true,
    default: Date.now,
  },
});

export default mongoose.model('Sale', saleSchema);
