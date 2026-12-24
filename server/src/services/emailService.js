import nodemailer from 'nodemailer';
import logger from '../config/logger.js';

let transporter = null;

/**
 * Normalize EMAIL_FROM so values like "Shikshio noreply@shikshio.in"
 * become RFC-5322 compliant "\"Shikshio\" <noreply@shikshio.in>".
 */
function normalizeFromAddress(rawFrom, fallbackUser = 'noreply@example.com') {
  const raw = String(rawFrom || '').trim();
  if (!raw) return fallbackUser;
  if (raw.includes('<') && raw.includes('>')) return raw;
  const match = raw.match(/^(.*?)\s+([^\s@]+@[^\s@]+\.[^\s@]+)$/);
  if (match) {
    const displayName = match[1].replace(/["<>]/g, '').trim();
    const addr = match[2].trim();
    return displayName ? `"${displayName}" <${addr}>` : addr;
  }
  return raw;
}

/**
 * Initialize the pooled IPv4 SMTP email transporter.
 */
export function initEmailTransporter(env) {
  transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    pool: true,
    maxConnections: 3,
    maxMessages: 100,
    family: 4,
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 25000,
    auth: {
      user: env.SMTP_USER,
      pass: env.SMTP_PASS,
    },
  });

  // Warm SMTP connection in background so initial OTP sends are fast
  if (!env.isTest && env.SMTP_HOST !== 'smtp.test.com') {
    transporter.verify().catch((err) => {
      logger.warn({ err: err.message }, 'Initial SMTP verify warning');
    });
  }

  return transporter;
}

/**
 * Send an email.
 */
export async function sendEmail({ to, subject, html, text, from = null, env = null }) {
  if (!transporter) {
    logger.warn('Email transporter not initialized, skipping email');
    return null;
  }

  try {
    const resolvedFrom = normalizeFromAddress(
      from || (env ? env.EMAIL_FROM : 'noreply@example.com'),
      env?.SMTP_USER || 'noreply@example.com'
    );

    const mailOptions = {
      from: resolvedFrom,
      to,
      subject,
      html,
      ...(text && { text }),
    };

    const info = await transporter.sendMail(mailOptions);
    logger.info({ to, subject, messageId: info.messageId }, 'Email sent');
    return info;
  } catch (err) {
    logger.error({ err, to, subject }, 'Failed to send email');
    throw err;
  }
}

/**
 * Get the transporter for testing.
 */
export function getTransporter() {
  return transporter;
}

/**
 * Set transporter (useful for testing).
 */
export function setTransporter(t) {
  transporter = t;
}
