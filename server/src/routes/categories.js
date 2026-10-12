import express from 'express';
import mongoose from 'mongoose';
import Category from '../models/Category.js';
import Product from '../models/Product.js';
import { requireRoles } from '../middleware/authentication.js';

const router = express.Router();

function validateInput(input, { partial = false } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return 'Request body must be a JSON object';
  }
  if (!partial && (input.name === undefined || input.name === '')) return 'Name is required';
  if (input.name !== undefined && (typeof input.name !== 'string' || !input.name.trim())) {
    return 'Name must be a non-empty string';
  }
  if (input.description !== undefined && typeof input.description !== 'string') {
    return 'Description must be a string';
  }
  if (partial && input.name === undefined && input.description === undefined) {
    return 'At least one category field is required';
  }
  return null;
}

function values(input) {
  return Object.fromEntries(
    ['name', 'description']
      .filter((field) => input[field] !== undefined)
      .map((field) => [field, input[field].trim()]),
  );
}

function invalidId(response) {
  return response.status(400).json({ error: 'Invalid category ID' });
}

router.get('/', async (_request, response, next) => {
  try {
    return response.json(await Category.find().sort({ name: 1 }));
  } catch (error) {
    return next(error);
  }
});

router.get('/:id', async (request, response, next) => {
  if (!mongoose.isValidObjectId(request.params.id)) return invalidId(response);
  try {
    const category = await Category.findById(request.params.id);
    return category ? response.json(category) : response.status(404).json({ error: 'Category not found' });
  } catch (error) {
    return next(error);
  }
});

router.post('/', requireRoles('admin'), async (request, response, next) => {
  const validationError = validateInput(request.body);
  if (validationError) return response.status(400).json({ error: validationError });
  try {
    return response.status(201).json(await Category.create(values(request.body)));
  } catch (error) {
    return next(error);
  }
});

router.put('/:id', requireRoles('admin'), async (request, response, next) => {
  if (!mongoose.isValidObjectId(request.params.id)) return invalidId(response);
  const validationError = validateInput(request.body, { partial: true });
  if (validationError) return response.status(400).json({ error: validationError });
  try {
    const category = await Category.findByIdAndUpdate(
      request.params.id,
      values(request.body),
      { returnDocument: 'after', runValidators: true },
    );
    return category ? response.json(category) : response.status(404).json({ error: 'Category not found' });
  } catch (error) {
    return next(error);
  }
});

router.delete('/:id', requireRoles('admin'), async (request, response, next) => {
  if (!mongoose.isValidObjectId(request.params.id)) return invalidId(response);
  try {
    const category = await Category.findById(request.params.id);
    if (!category) return response.status(404).json({ error: 'Category not found' });
    const productsInUse = await Product.countDocuments({ categoryId: request.params.id });
    if (productsInUse > 0) {
      return response.status(409).json({ error: 'Category is in use by products and cannot be deleted' });
    }
    await Category.findByIdAndDelete(request.params.id);
    return response.status(204).send();
  } catch (error) {
    return next(error);
  }
});

export { validateInput };
export default router;
