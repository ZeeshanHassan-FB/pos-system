import mongoose from 'mongoose';

const missingUriMessage =
  'MONGODB_URI is not configured. Add it to the server environment before starting the API.';

export async function connectToDatabase(uri = process.env.MONGODB_URI) {
  if (!uri) {
    throw new Error(missingUriMessage);
  }

  await mongoose.connect(uri);
}

export function getDatabaseStatus() {
  return mongoose.connection.readyState === 1 ? 'connected' : 'disconnected';
}
