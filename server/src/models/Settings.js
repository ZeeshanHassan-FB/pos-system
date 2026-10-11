import mongoose from 'mongoose';

const settingsSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: 'shop',
    },
    shopName: {
      type: String,
      required: true,
      trim: true,
      default: 'Spider Sports',
    },
    phoneNumber: {
      type: String,
      trim: true,
      default: '',
    },
    shopAddress: {
      type: String,
      trim: true,
      default: '',
    },
    currency: {
      type: String,
      enum: ['PKR'],
      default: 'PKR',
    },
    receiptPaperSize: {
      type: String,
      enum: ['80mm', 'A4'],
      default: '80mm',
    },
    lowStockThreshold: {
      type: Number,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'Low-stock threshold must be a non-negative integer',
      },
      default: 5,
    },
  },
  { timestamps: true },
);

export default mongoose.model('Settings', settingsSchema);
