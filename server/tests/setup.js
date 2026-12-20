const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const request = require('supertest');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_secret';
process.env.JWT_EXPIRES_IN = '1d';

const app = require('../src/app');
const User = require('../src/models/User');
const { resetRateLimiters } = require('../src/middleware/rateLimit');
const { resetTestTransport } = require('../src/services/emailService');

let mongod;

const connect = async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
};

const disconnect = async () => {
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
};

const clear = async () => {
  resetRateLimiters();
  resetTestTransport();
  const { collections, db } = mongoose.connection;
  await Promise.all(Object.values(collections).map((c) => c.deleteMany({})));
  if (db) {
    const gridCols = await db.listCollections({ name: /^resumes\./ }).toArray();
    await Promise.all(gridCols.map((col) => db.collection(col.name).deleteMany({})));
  }
};

// Creates a user directly in the DB and returns { user, token } via the real login route.
const loginAs = async (role, email = `${role}@test.com`) => {
  const user = await User.create({ name: role, email, password: 'secret123', role });
  const res = await request(app).post('/api/auth/login').send({ email, password: 'secret123' });
  return { user, token: res.body.token };
};

module.exports = { app, connect, disconnect, clear, loginAs };
