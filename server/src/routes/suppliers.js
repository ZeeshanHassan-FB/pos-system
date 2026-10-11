import express from 'express';
import mongoose from 'mongoose';
import Supplier from '../models/Supplier.js';

const router = express.Router();
const supplierFields = ['name', 'phone', 'email', 'address', 'notes'];

function validateInput(input, { partial = false } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return 'Request body must be a JSON object';
  }
  if (!partial && (input.name === undefined || input.name === '')) return 'Name is required';
  if (input.name !== undefined && (typeof input.name !== 'string' || !input.name.trim())) {
    return 'Name must be a non-empty string';
  }
  for (const field of supplierFields.filter((item) => item !== 'name')) {
    if (input[field] !== undefined && typeof input[field] !== 'string') {
      return `${field} must be a string`;
    }
  }
  if (partial && !supplierFields.some((field) => input[field] !== undefined)) {
    return 'At least one supplier field is required';
  }
  return null;
}

function values(input) {
  return Object.fromEntries(
    supplierFields
      .filter((field) => input[field] !== undefined)
      .map((field) => [field, input[field].trim()]),
  );
}

function invalidId(response) {
  return response.status(400).json({ error: 'Invalid supplier ID' });
}

function handleDuplicate(error, next) {
  if (error?.code === 11000) {
    error.resource = 'supplier';
  }
  return next(error);
}

router.get('/', async (_request, response, next) => {
  try {
    return response.json(await Supplier.find().sort({ name: 1 }));
  } catch (error) {
    return next(error);
  }
});

router.get('/:id', async (request, response, next) => {
  if (!mongoose.isValidObjectId(request.params.id)) return invalidId(response);
  try {
    const supplier = await Supplier.findById(request.params.id);
    return supplier ? response.json(supplier) : response.status(404).json({ error: 'Supplier not found' });
  } catch (error) {
    return next(error);
  }
});

router.post('/', async (request, response, next) => {
  const validationError = validateInput(request.body);
  if (validationError) return response.status(400).json({ error: validationError });
  try {
    return response.status(201).json(await Supplier.create(values(request.body)));
  } catch (error) {
    return handleDuplicate(error, next);
  }
});

router.put('/:id', async (request, response, next) => {
  if (!mongoose.isValidObjectId(request.params.id)) return invalidId(response);
  const validationError = validateInput(request.body, { partial: true });
  if (validationError) return response.status(400).json({ error: validationError });
  try {
    const supplier = await Supplier.findByIdAndUpdate(
      request.params.id,
      values(request.body),
      { returnDocument: 'after', runValidators: true },
    );
    return supplier ? response.json(supplier) : response.status(404).json({ error: 'Supplier not found' });
  } catch (error) {
    return handleDuplicate(error, next);
  }
});

router.delete('/:id', async (request, response, next) => {
  if (!mongoose.isValidObjectId(request.params.id)) return invalidId(response);
  try {
    const supplier = await Supplier.findById(request.params.id);
    if (!supplier) return response.status(404).json({ error: 'Supplier not found' });
    await Supplier.findByIdAndDelete(request.params.id);
    return response.status(204).send();
  } catch (error) {
    return next(error);
  }
});

export { validateInput };
export default router;
