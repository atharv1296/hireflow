const fs = require('fs');
const path = require('path');
const multer = require('multer');
const ApiError = require('../utils/apiError');

// Retained only as a read/cleanup fallback for any legacy disk-stored resumes.
const RESUME_DIR = path.resolve(__dirname, '../../uploads/resumes');
const MAX_RESUME_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

// Keep uploads in memory so PDFs are verified and persisted directly into MongoDB GridFS.
const storage = multer.memoryStorage();

const fileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (ext !== '.pdf' || file.mimetype !== 'application/pdf') {
    return cb(new ApiError(400, 'Only PDF resume files are allowed'));
  }
  cb(null, true);
};

const uploadResume = multer({
  storage,
  fileFilter,
  limits: { fileSize: MAX_RESUME_SIZE_BYTES },
});

/**
 * Verifies an uploaded PDF (Buffer, Multer memory file, or legacy path) starts with %PDF-.
 */
const verifyPdfMagicBytes = async (fileOrPath) => {
  if (!fileOrPath) return;

  const directBuffer = Buffer.isBuffer(fileOrPath)
    ? fileOrPath
    : Buffer.isBuffer(fileOrPath?.buffer)
      ? fileOrPath.buffer
      : null;

  if (directBuffer) {
    if (directBuffer.length < 16) {
      throw new ApiError(400, 'Uploaded PDF file is empty or corrupted');
    }
    if (directBuffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
      throw new ApiError(400, 'Uploaded file is not a valid PDF document');
    }
    return;
  }

  const filePath = typeof fileOrPath === 'string' ? fileOrPath : fileOrPath?.path;
  if (!filePath) return;

  const fh = await fs.promises.open(filePath, 'r');
  try {
    const stat = await fh.stat();
    if (!stat || stat.size < 16) {
      throw new ApiError(400, 'Uploaded PDF file is empty or corrupted');
    }
    const buf = Buffer.alloc(5);
    const { bytesRead } = await fh.read(buf, 0, 5, 0);
    if (bytesRead < 5 || buf.toString('ascii') !== '%PDF-') {
      throw new ApiError(400, 'Uploaded file is not a valid PDF document');
    }
  } finally {
    await fh.close();
  }
};

/**
 * Releases a memory-buffered upload or safely deletes a legacy disk file if present.
 */
const removeUploadedFile = async (fileOrPath) => {
  if (!fileOrPath) return;
  if (typeof fileOrPath === 'object' && !fileOrPath.path) {
    fileOrPath.buffer = null;
    return;
  }

  const filePath =
    typeof fileOrPath === 'string'
      ? path.isAbsolute(fileOrPath)
        ? fileOrPath
        : path.join(RESUME_DIR, path.basename(fileOrPath))
      : fileOrPath.path;

  if (!filePath) return;
  try {
    await fs.promises.unlink(filePath);
  } catch (err) {
    if (err.code !== 'ENOENT') console.error('Failed to clean up file:', err.message);
  }
};

module.exports = {
  RESUME_DIR,
  MAX_RESUME_SIZE_BYTES,
  uploadResume,
  verifyPdfMagicBytes,
  removeUploadedFile,
};
