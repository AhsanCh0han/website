'use strict';
const { HttpError } = require('../lib/errors');
const { removeFiles } = require('../lib/uploads');

const GENERIC = { 400: 'Bad request', 401: 'Unauthorized', 403: 'Forbidden', 404: 'Not found', 405: 'Method not allowed', 413: 'Request too large', 429: 'Too many requests' };

function notFoundApi(req, res) {
  res.status(404).json({ error: 'API route not found' });
}

function errorHandler(cfg, log = console) {
  // eslint-disable-next-line no-unused-vars
  return (err, req, res, next) => {
    if (res.headersSent) return next(err);
    if (req.uploadedFiles && req.uploadedFiles.length) removeFiles(req.uploadedFiles); // don't leave orphan files behind

    let status = Number(err.status || err.statusCode) || 500;
    let message;

    if (err instanceof HttpError) {
      message = err.message;
    } else if (err.type === 'entity.parse.failed') {
      status = 400; message = 'Request body is not valid JSON';
    } else if (err.type === 'entity.too.large') {
      status = 413; message = 'Request body is too large';
    } else if (/UNIQUE constraint failed/i.test(err.message || '')) {
      status = 409;
      const col = (err.message.match(/failed: (?:\w+\.)?(\w+)/) || [])[1];
      message = col ? `That ${col.replace(/_/g, ' ')} is already in use` : 'That value is already in use';
    } else if (/FOREIGN KEY constraint failed/i.test(err.message || '')) {
      status = 409; message = 'This record is referenced by other data';
    } else if (status < 500) {
      message = GENERIC[status] || 'Request error';
    }

    if (status >= 500) {
      log.error(`[${req.id || '-'}] ${req.method} ${req.originalUrl} →`, err);
      return res.status(500).json({ error: 'Internal server error', requestId: req.id });
    }
    const body = { error: message };
    if (err.details) body.details = err.details;
    if (err.code && typeof err.code === 'string' && err instanceof HttpError) body.code = err.code;
    res.status(status).json(body);
  };
}

module.exports = { errorHandler, notFoundApi };
