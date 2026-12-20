const crypto = require('crypto');
const { Readable } = require('stream');
const mongoose = require('mongoose');
const ApiError = require('../utils/apiError');

const RESUME_BUCKET_NAME = 'resumes';

/**
 * Returns the GridFS bucket for candidate resume PDFs on the active MongoDB connection.
 */
const getResumeBucket = () => {
  if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
    throw new ApiError(503, 'Database connection is not ready for file storage');
  }
  return new mongoose.mongo.GridFSBucket(mongoose.connection.db, {
    bucketName: RESUME_BUCKET_NAME,
  });
};

/**
 * Stores a PDF buffer directly in MongoDB GridFS (resumes.files + resumes.chunks).
 */
const uploadResumeBuffer = async ({
  buffer,
  originalName = 'resume.pdf',
  contentType = 'application/pdf',
  metadata = {},
}) => {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new ApiError(400, 'Resume PDF file is empty or missing');
  }

  const bucket = getResumeBucket();
  const storageFilename = `${Date.now()}-${crypto.randomUUID()}.pdf`;

  return new Promise((resolve, reject) => {
    const uploadStream = bucket.openUploadStream(storageFilename, {
      contentType,
      metadata: {
        originalName,
        size: buffer.length,
        ...metadata,
      },
    });

    const source = Readable.from(buffer);
    let settled = false;

    const fail = (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    };

    source.on('error', fail);
    uploadStream.on('error', fail);
    uploadStream.on('finish', () => {
      if (settled) return;
      settled = true;
      resolve({
        gridFsId: uploadStream.id,
        filename: storageFilename,
        originalName,
        mimeType: contentType,
        size: buffer.length,
      });
    });

    source.pipe(uploadStream);
  });
};

/**
 * Looks up a resume file in MongoDB GridFS and opens a readable stream.
 */
const openResumeDownloadStream = async (gridFsId) => {
  if (!gridFsId || !mongoose.Types.ObjectId.isValid(gridFsId)) {
    return null;
  }

  const bucket = getResumeBucket();
  const objectId = new mongoose.Types.ObjectId(gridFsId);
  const fileDoc = await bucket.find({ _id: objectId }).limit(1).next();
  if (!fileDoc) return null;

  return {
    fileDoc,
    stream: bucket.openDownloadStream(objectId),
  };
};

/**
 * Removes a resume file and all of its chunks from MongoDB GridFS.
 */
const deleteResumeFromGridFS = async (gridFsId) => {
  if (!gridFsId || !mongoose.Types.ObjectId.isValid(gridFsId)) return;
  try {
    const bucket = getResumeBucket();
    await bucket.delete(new mongoose.Types.ObjectId(gridFsId));
  } catch (err) {
    // Ignore missing-file errors so candidate cleanup stays idempotent.
    if (err.code !== 'ENOENT' && !/FileNotFound|does not exist/i.test(err.message || '')) {
      console.error('Failed to delete GridFS resume:', err.message);
    }
  }
};

module.exports = {
  RESUME_BUCKET_NAME,
  getResumeBucket,
  uploadResumeBuffer,
  openResumeDownloadStream,
  deleteResumeFromGridFS,
};
