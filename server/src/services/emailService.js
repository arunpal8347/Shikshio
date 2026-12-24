import nodemailer from 'nodemailer';
import logger from '../config/logger.js';

let transporter = null;

/**
 * Initialize the email transporter.
 */
export function initEmailTransporter(env) {
  transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    auth: {
      user: env.SMTP_USER,
      pass: env.SMTP_PASS,
    },
  });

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
    const mailOptions = {
      from: from || (env ? env.EMAIL_FROM : 'noreply@example.com'),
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
