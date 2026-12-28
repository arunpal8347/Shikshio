import env from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';
import { getRedisClient, disconnectRedis } from './config/redis.js';
import { createApp } from './app.js';
import { initEmailTransporter } from './services/emailService.js';
import {
  checkExpiredSubscriptions,
  sendSubscriptionReminders,
  cleanupStalePendingOrders,
} from './jobs/subscriptionJobs.js';
import logger from './config/logger.js';

let jobInterval = null;

async function runPeriodicMaintenance() {
  try {
    await checkExpiredSubscriptions(env);
    await sendSubscriptionReminders(env);
    await cleanupStalePendingOrders();
  } catch (err) {
    logger.error({ err }, 'Periodic subscription maintenance job failed');
  }
}

async function main() {
  try {
    // Connect to MongoDB
    await connectDB(env.MONGO_URI);

    // Connect to Redis
    getRedisClient(env.REDIS_URL);

    // Initialize SMTP transporter
    initEmailTransporter(env);

    // Create and start Express app
    const app = createApp(env);

    const server = app.listen(env.PORT, () => {
      logger.info(`[READY] ${env.APP_NAME} server running on port ${env.PORT}`);
      logger.info(`   Environment: ${env.NODE_ENV}`);
      logger.info(`   Root domain: ${env.ROOT_DOMAIN}`);
      logger.info(`   Admin panel: ${env.adminUrl}`);
      logger.info(`   Register:    ${env.registerUrl}`);
    });

    // Run subscription lifecycle jobs once on startup (after 10s) and every 12 hours
    if (!env.isTest) {
      setTimeout(runPeriodicMaintenance, 10000);
      jobInterval = setInterval(runPeriodicMaintenance, 12 * 60 * 60 * 1000);
    }

    const shutdown = async (signal) => {
      logger.info({ signal }, 'Graceful shutdown initiated');
      if (jobInterval) clearInterval(jobInterval);
      server.close(async () => {
        await disconnectRedis();
        await disconnectDB();
        process.exit(0);
      });
    };

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('unhandledRejection', (reason) => {
      logger.error({ err: reason?.message || reason }, 'Unhandled promise rejection caught safely');
    });
  } catch (err) {
    logger.fatal({ err }, 'Failed to start server');
    process.exit(1);
  }
}

main();
