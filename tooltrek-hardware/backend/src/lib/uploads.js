'use strict';
/* Image uploads: allow-list of types, magic-byte verification (the client-declared
   type is never trusted), random file names, cleanup when a request fails. */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const { HttpError, badRequest } = require('./errors');

const MIME_EXT = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif' };

function detectImageType(b) {
  if (b.length >= 3 && b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF) return 'image/jpeg';
  if (b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]))) return 'image/png';
  if (b.length >= 6 && (b.subarray(0, 6).toString('latin1') === 'GIF87a' || b.subarray(0, 6).toString('latin1') === 'GIF89a')) return 'image/gif';
  if (b.length >= 12 && b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP') return 'image/webp';
  return null;
}

function readHead(file, n = 16) {
  const fd = fs.openSync(file, 'r');
  try {
    const buf = Buffer.alloc(n);
    const read = fs.readSync(fd, buf, 0, n, 0);
    return buf.subarray(0, read);
  } finally { fs.closeSync(fd); }
}

function collectFiles(req) {
  if (req.file) return [req.file];
  if (Array.isArray(req.files)) return req.files;
  if (req.files && typeof req.files === 'object') return Object.values(req.files).flat();
  return [];
}

function removeFiles(files) {
  for (const f of files || []) { try { if (f && f.path) fs.unlinkSync(f.path); } catch { /* already gone */ } }
}

function createUploads(cfg) {
  fs.mkdirSync(cfg.uploadDir, { recursive: true });

  const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, cfg.uploadDir),
    filename: (req, file, cb) => cb(null, `img-${Date.now()}-${crypto.randomBytes(5).toString('hex')}${MIME_EXT[file.mimetype]}`)
  });

  const upload = multer({
    storage,
    limits: { fileSize: cfg.maxUploadBytes, files: 13, fields: 80, parts: 100 },
    fileFilter: (req, file, cb) => {
      if (MIME_EXT[file.mimetype]) cb(null, true);
      else cb(badRequest('Only JPEG, PNG, WebP or GIF images are allowed'));
    }
  });

  function mapError(err) {
    if (err instanceof HttpError) return err;
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') return new HttpError(413, `Image is too large (max ${Math.round(cfg.maxUploadBytes / 1048576)} MB)`);
      if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') return badRequest('Too many files, or an unexpected file field');
      return badRequest(`Upload error: ${err.message}`);
    }
    return err;
  }

  /** Wraps a multer middleware: maps errors, verifies magic bytes, records req.uploadedFiles for cleanup. */
  function guard(multerMw) {
    return (req, res, next) => multerMw(req, res, (err) => {
      const files = collectFiles(req);
      req.uploadedFiles = files;
      if (err) { removeFiles(files); req.uploadedFiles = []; return next(mapError(err)); }
      for (const f of files) {
        let type = null;
        try { type = detectImageType(readHead(f.path)); } catch { /* unreadable */ }
        if (!type || type !== f.mimetype) {
          removeFiles(files); req.uploadedFiles = [];
          return next(badRequest(`"${String(f.originalname).slice(0, 80)}" is not a valid ${f.mimetype.replace('image/', '').toUpperCase()} image`));
        }
      }
      next();
    });
  }

  function deleteUploadUrl(url) {
    if (typeof url !== 'string' || !url.startsWith('/uploads/')) return;
    const file = path.join(cfg.uploadDir, path.basename(url));
    try { fs.unlinkSync(file); } catch { /* missing is fine */ }
  }

  return {
    fields: (spec) => guard(upload.fields(spec)),
    single: (name) => guard(upload.single(name)),
    deleteUploadUrl,
    removeFiles,
    urlFor: (file) => `/uploads/${file.filename}`
  };
}

module.exports = { createUploads, detectImageType, removeFiles };
