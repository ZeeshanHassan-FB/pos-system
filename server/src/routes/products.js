import express from 'express';
import mongoose from 'mongoose';
import Product from '../models/Product.js';
import Category from '../models/Category.js';

const router = express.Router();
const productFields = ['name', 'price', 'stock', 'category', 'categoryId', 'barcode'];

function validateProductInput(input, { partial = false } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return 'Request body must be a JSON object';
  }

  if (!partial && (input.name === undefined || input.name === '')) {
    return 'Name is required';
  }

  if (input.name !== undefined && (typeof input.name !== 'string' || !input.name.trim())) {
    return 'Name must be a non-empty string';
  }

  if (input.price !== undefined && (
    typeof input.price !== 'number' || !Number.isFinite(input.price) || input.price < 0
  )) {
    return 'Price must be a non-negative number';
  }

  if (input.stock !== undefined && (
    typeof input.stock !== 'number' ||
    !Number.isInteger(input.stock) ||
    input.stock < 0
  )) {
    return 'Stock must be a non-negative integer';
  }

  for (const field of ['category', 'barcode']) {
    if (input[field] !== undefined && typeof input[field] !== 'string') {
      return `${field} must be a string`;
    }

    if (input.categoryId !== undefined && input.categoryId !== null && (
      typeof input.categoryId !== 'string' || !mongoose.isValidObjectId(input.categoryId)
    )) {
      return 'Category ID must be a valid category ID';
    }
  }

  if (partial && !productFields.some((field) => input[field] !== undefined)) {
    return 'At least one product field is required';
  }

  return null;
}

function productValues(input) {
  return Object.fromEntries(
    productFields
      .filter((field) => input[field] !== undefined)
      .map((field) => [
        field,
        field === 'category' && input[field].trim() === ''
          ? null
          : field === 'barcode' && input[field].trim() === ''
            ? undefined
          : input[field],
      ]),
  );
}

async function validateCategory(categoryId) {
  if (categoryId === undefined || categoryId === null || categoryId === '') return null;
  const category = await Category.findById(categoryId);
  return category || false;
}

function invalidIdResponse(response) {
  return response.status(400).json({ error: 'Invalid product ID' });
}

router.get('/', async (_request, response, next) => {
  try {
    const products = await Product.find().sort({ createdAt: -1 });
    response.json(products);
  } catch (error) {
    next(error);
  }
});

router.get('/:id', async (request, response, next) => {
  if (!mongoose.isValidObjectId(request.params.id)) {
    return invalidIdResponse(response);
  }

  try {
    const product = await Product.findById(request.params.id);
    if (!product) {
      return response.status(404).json({ error: 'Product not found' });
    }
    return response.json(product);
  } catch (error) {
    return next(error);
  }
});

router.post('/', async (request, response, next) => {
  const validationError = validateProductInput(request.body);
  if (validationError) {
    return response.status(400).json({ error: validationError });
  }

  try {
    const category = await validateCategory(request.body.categoryId);
    if (category === false) return response.status(400).json({ error: 'Category not found' });
    const input = { ...request.body };
    if (category) input.category = category.name;
    const product = await Product.create(productValues(input));
    return response.status(201).json(product);
  } catch (error) {
    return next(error);
  }
});

router.put('/:id', async (request, response, next) => {
  if (!mongoose.isValidObjectId(request.params.id)) {
    return invalidIdResponse(response);
  }

  const validationError = validateProductInput(request.body, { partial: true });
  if (validationError) {
    return response.status(400).json({ error: validationError });
  }

  try {
    const category = await validateCategory(request.body.categoryId);
    if (category === false) return response.status(400).json({ error: 'Category not found' });
    const input = { ...request.body };
    if (category) input.category = category.name;
    const product = await Product.findByIdAndUpdate(
      request.params.id,
      productValues(input),
      { new: true, runValidators: true },
    );
    if (!product) {
      return response.status(404).json({ error: 'Product not found' });
    }
    return response.json(product);
  } catch (error) {
    return next(error);
  }
});

router.delete('/:id', async (request, response, next) => {
  if (!mongoose.isValidObjectId(request.params.id)) {
    return invalidIdResponse(response);
  }

  try {
    const product = await Product.findByIdAndDelete(request.params.id);
    if (!product) {
      return response.status(404).json({ error: 'Product not found' });
    }
    return response.status(204).send();
  } catch (error) {
    return next(error);
  }
});

export { validateProductInput };
export default router;
