import { Redis } from 'ioredis';
import logger from './logger.js';

let redisClient = null;

export function getRedisClient(url) {
  if (redisClient) return redisClient;

  let errorLogged = false;
  redisClient = new Redis(url, {
    maxRetriesPerRequest: null, // Required by BullMQ
    enableReadyCheck: false,
    lazyConnect: true,
    retryStrategy(times) {
      if (times > 3) {
        if (!errorLogged) {
          logger.warn('Redis unavailable after 3 attempts — continuing with in-process scheduling');
          errorLogged = true;
        }
        return null; // Stop spamming retries when Redis is not running locally
      }
      return Math.min(times * 500, 2000);
    },
  });

  redisClient.on('connect', () => {
    logger.info('Redis connected');
  });

  redisClient.on('error', (err) => {
    if (!errorLogged) {
      logger.warn(
        { reason: err?.message || err?.code || 'Redis server not running on configured port' },
        'Redis unavailable — running with in-process scheduling fallback'
      );
      errorLogged = true;
    }
  });

  redisClient.connect().catch(() => {});

  return redisClient;
}

export async function disconnectRedis() {
  if (redisClient) {
    try {
      await redisClient.quit();
    } catch {
      redisClient.disconnect();
    }
    redisClient = null;
    logger.info('Redis disconnected');
  }
}

export default { getRedisClient, disconnectRedis };
