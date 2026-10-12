import express from 'express';
import Settings from '../models/Settings.js';
import { requireRoles } from '../middleware/authentication.js';

const router = express.Router();
const defaultSettings = {
  shopName: 'Spider Sports',
  phoneNumber: '',
  shopAddress: '',
  currency: 'PKR',
  receiptPaperSize: '80mm',
  lowStockThreshold: 5,
};
const legacyDefaultShopNames = new Set(['Sports Shop', 'Falcon Sports']);

function settingsResponse(settings) {
  const savedShopName = settings?.shopName;
  const shopName = !savedShopName || legacyDefaultShopNames.has(savedShopName)
    ? defaultSettings.shopName
    : savedShopName;
  return { ...defaultSettings, ...settings, shopName };
}

function validateSettingsInput(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return 'Request body must be a JSON object';
  }
  if (input.shopName !== undefined && (
    typeof input.shopName !== 'string' || !input.shopName.trim()
  )) {
    return 'Shop name must be a non-empty string';
  }
  for (const field of ['phoneNumber', 'shopAddress']) {
    if (input[field] !== undefined && typeof input[field] !== 'string') {
      return `${field} must be a string`;
    }
  }
  if (input.currency !== undefined && input.currency !== 'PKR') {
    return 'Currency must be PKR';
  }
  if (input.receiptPaperSize !== undefined && !['80mm', 'A4'].includes(input.receiptPaperSize)) {
    return 'Receipt paper size must be 80mm or A4';
  }
  if (input.lowStockThreshold !== undefined && (
    typeof input.lowStockThreshold !== 'number' ||
    !Number.isInteger(input.lowStockThreshold) ||
    input.lowStockThreshold < 0
  )) {
    return 'Low-stock threshold must be a non-negative integer';
  }
  return null;
}

function settingsValues(input) {
  return {
    shopName: input.shopName.trim(),
    phoneNumber: input.phoneNumber.trim(),
    shopAddress: input.shopAddress.trim(),
    currency: 'PKR',
    receiptPaperSize: input.receiptPaperSize,
    lowStockThreshold: input.lowStockThreshold,
  };
}

router.get('/', async (_request, response, next) => {
  try {
    const settings = await Settings.findOne({ key: 'shop' }).lean();
    return response.json(settingsResponse(settings));
  } catch (error) {
    return next(error);
  }
});

router.put('/', requireRoles('admin'), async (request, response, next) => {
  const validationError = validateSettingsInput(request.body);
  if (validationError) return response.status(400).json({ error: validationError });

  try {
    const existing = await Settings.findOne({ key: 'shop' }).lean();
    const values = settingsValues({ ...defaultSettings, ...existing, ...request.body });
    const settings = await Settings.findOneAndUpdate(
      { key: 'shop' },
      { $set: values, $setOnInsert: { key: 'shop' } },
      { returnDocument: 'after', upsert: true, runValidators: true, setDefaultsOnInsert: true },
    ).lean();
    return response.json(settingsResponse(settings));
  } catch (error) {
    return next(error);
  }
});

export { defaultSettings, validateSettingsInput };
export default router;
