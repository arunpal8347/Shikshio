import { v4 as uuidv4 } from 'uuid';

/**
 * Attach a unique request ID to every request for tracing.
 */
export function requestIdMiddleware(req, res, next) {
  req.id = req.headers['x-request-id'] || uuidv4();
  res.setHeader('X-Request-Id', req.id);
  next();
}
