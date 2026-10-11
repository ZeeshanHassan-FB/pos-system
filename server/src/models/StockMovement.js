import mongoose from 'mongoose';

const stockMovementSchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
      index: true,
    },
    quantity: {
      type: Number,
      required: true,
      validate: {
        validator: (value) => Number.isInteger(value) && value !== 0,
        message: 'Movement quantity must be a non-zero integer',
      },
    },
    movementType: {
      type: String,
      required: true,
      enum: ['initial', 'adjustment', 'sale', 'return', 'purchase'],
    },
    stockBefore: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'Stock before must be a non-negative integer',
      },
    },
    stockAfter: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'Stock after must be a non-negative integer',
      },
    },
    saleId: {
      type: String,
      trim: true,
      index: true,
    },
    purchaseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Purchase',
      index: true,
    },
    reason: {
      type: String,
      trim: true,
    },
  },
  { timestamps: true },
);

export default mongoose.model('StockMovement', stockMovementSchema);
