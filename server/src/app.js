import './env.js';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { getDatabaseStatus } from './db.js';
import productsRouter from './routes/products.js';
import salesRouter from './routes/sales.js';
import settingsRouter from './routes/settings.js';
import categoriesRouter from './routes/categories.js';
import stockMovementsRouter from './routes/stockMovements.js';
import suppliersRouter from './routes/suppliers.js';
import purchasesRouter from './routes/purchases.js';
import authRouter from './routes/auth.js';
import { requireAuthentication, requireRoles } from './middleware/authentication.js';

const app = express();
const allowedOrigin = process.env.CLIENT_ORIGIN || 'http://localhost:5173';

const trustProxyConfig = process.env.TRUST_PROXY?.trim();
if (trustProxyConfig) {
  const hopCount = Number(trustProxyConfig);
  if (Number.isInteger(hopCount) && hopCount > 0) {
    app.set('trust proxy', hopCount);
  } else if (['true', '1', 'loopback', 'linklocal', 'uniquelocal'].includes(trustProxyConfig.toLowerCase())) {
    app.set('trust proxy', trustProxyConfig.toLowerCase() === 'true' || trustProxyConfig === '1' ? 1 : trustProxyConfig.toLowerCase());
  } else {
    app.set('trust proxy', trustProxyConfig);
  }
}

app.use(helmet());
app.use(cors({ origin: allowedOrigin, credentials: true }));
app.use(express.json({ limit: '100kb' }));

app.use('/api/auth', authRouter);
app.use('/api/products', requireAuthentication, productsRouter);
app.use('/api/sales', requireAuthentication, salesRouter);
app.use('/api/settings', requireAuthentication, settingsRouter);
app.use('/api/categories', requireAuthentication, categoriesRouter);
app.use('/api/stock-movements', requireAuthentication, requireRoles('admin'), stockMovementsRouter);
app.use('/api/suppliers', requireAuthentication, requireRoles('admin'), suppliersRouter);
app.use('/api/purchases', requireAuthentication, requireRoles('admin'), purchasesRouter);

app.get('/api/health', (_request, response) => {
  response.json({
    status: 'ok',
    service: 'pos-system-api',
    database: getDatabaseStatus(),
  });
});

app.use((_request, response) => {
  response.status(404).json({ error: 'Route not found' });
});

app.use((error, _request, response, _next) => {
  const errorName = error instanceof Error ? error.name : 'UnknownError';
  const errorMessage = error instanceof Error ? error.message : String(error);
  const safeMessage = errorMessage
    .replace(/mongodb(?:\+srv)?:\/\/[^\s'"]+/gi, '[REDACTED_MONGODB_URI]')
    .replace(
      /(password|passwd|pwd|username|user)(\s*[=:]\s*|\s+)[^,\s;]+/gi,
      '$1=[REDACTED]',
    );

  console.error(`${errorName}: ${safeMessage}`);

  if (error?.code === 11000) {
    const duplicateField = Object.keys(error.keyPattern || {})[0];
    return response.status(409).json({
      error: error.resource === 'supplier'
        ? 'Supplier name must be unique'
        : duplicateField === 'name'
          ? 'Category name must be unique'
          : 'Barcode must be unique',
    });
  }

  if (error?.name === 'ValidationError') {
    return response.status(400).json({
      error: 'Validation failed',
      details: Object.values(error.errors).map(({ path, message }) => ({ path, message })),
    });
  }

  return response.status(500).json({ error: 'Internal server error' });
});

export default app;
