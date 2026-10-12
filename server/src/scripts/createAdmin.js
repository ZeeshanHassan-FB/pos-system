import '../env.js';
import argon2 from 'argon2';
import User from '../models/User.js';
import { connectToDatabase } from '../db.js';

const username = process.env.ADMIN_USERNAME?.trim().toLowerCase();
const displayName = process.env.ADMIN_DISPLAY_NAME?.trim();
const password = process.env.ADMIN_PASSWORD;

if (!username || !displayName || !password) {
  console.error('ADMIN_USERNAME, ADMIN_DISPLAY_NAME, and ADMIN_PASSWORD are required.');
  process.exitCode = 1;
} else {
  try {
    await connectToDatabase();
    const existingUser = await User.findOne({ username }).lean();
    if (existingUser) {
      throw new Error('A user with that username already exists.');
    }

    const existingAdmin = await User.exists({ role: 'admin' });
    if (existingAdmin) {
      throw new Error('An administrator already exists.');
    }

    await User.create({
      username,
      displayName,
      passwordHash: await argon2.hash(password, { type: argon2.argon2id }),
      role: 'admin',
      isActive: true,
    });
    console.log(`Administrator ${username} created.`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Administrator creation failed.');
    process.exitCode = 1;
  }
}
