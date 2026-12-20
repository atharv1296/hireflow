const mongoose = require('mongoose');

const sanitizeUriError = (message = '') =>
  String(message).replace(/(mongodb(?:\+srv)?:\/\/)([^:\s]+):([^@\s]+)@/gi, '$1***:***@');

const connectDB = async (uri = process.env.MONGO_URI) => {
  if (!uri) throw new Error('MONGO_URI is not defined');
  try {
    const conn = await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 10000,
    });
    console.log(`MongoDB connected: ${conn.connection.host}/${conn.connection.name}`);
    return conn;
  } catch (err) {
    throw new Error(sanitizeUriError(err.message));
  }
};

module.exports = connectDB;
