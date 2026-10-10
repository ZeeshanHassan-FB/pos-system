import mongoose from 'mongoose';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { connectToDatabase, getDatabaseStatus } from './db.js';

vi.mock('mongoose', () => ({
  default: {
    connect: vi.fn(),
    connection: {
      readyState: 0,
    },
  },
}));

describe('connectToDatabase', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.MONGODB_URI;
  });

  it('rejects clearly when MONGODB_URI is missing', async () => {
    await expect(connectToDatabase()).rejects.toThrow(
      'MONGODB_URI is not configured. Add it to the server environment before starting the API.',
    );
    expect(mongoose.connect).not.toHaveBeenCalled();
  });

  it('connects using the configured MongoDB URI', async () => {
    process.env.MONGODB_URI = 'mongodb+srv://user:password@example.mongodb.net/pos';

    await connectToDatabase();

    expect(mongoose.connect).toHaveBeenCalledWith(process.env.MONGODB_URI);
  });

  it('reports only the connection state', () => {
    expect(getDatabaseStatus()).toBe('disconnected');

    mongoose.connection.readyState = 1;
    expect(getDatabaseStatus()).toBe('connected');
  });
});
