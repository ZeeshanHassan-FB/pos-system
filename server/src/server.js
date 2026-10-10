import './env.js';
import app from './app.js';
import { connectToDatabase } from './db.js';

const port = Number(process.env.PORT) || 5000;

function sanitizeDatabaseError(error) {
  const name = error instanceof Error ? error.name : 'UnknownError';
  const message = error instanceof Error ? error.message : String(error);

  return {
    name,
    message: message
      .replace(/mongodb(?:\+srv)?:\/\/[^\s'"]+/gi, '[REDACTED_MONGODB_URI]')
      .replace(
        /(password|passwd|pwd|username|user)(\s*[=:]\s*|\s+)[^,\s;]+/gi,
        '$1=[REDACTED]',
      ),
  };
}

try {
  await connectToDatabase();
  app.listen(port, () => {
    console.log(`POS API listening on http://localhost:${port}`);
  });
} catch (error) {
  if (error instanceof Error && error.message.startsWith('MONGODB_URI is not configured')) {
    console.error(error.message);
  } else {
    const databaseError = sanitizeDatabaseError(error);
    console.error(
      `MongoDB connection failed (${databaseError.name}): ${databaseError.message}`,
    );
  }
  process.exitCode = 1;
}
