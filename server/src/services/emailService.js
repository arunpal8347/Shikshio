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

function parseFromParts(resolvedFrom, fallbackUser = 'noreply@example.com') {
  const match = resolvedFrom.match(/^"?([^"<]*)"?\s*<([^>]+)>$/);
  if (match) {
    return {
      name: match[1].trim() || 'Shikshio',
      email: match[2].trim(),
    };
  }
  return { name: 'Shikshio', email: resolvedFrom || fallbackUser };
}

export function hasHttpEmailProvider(env) {
  return Boolean(env?.RESEND_API_KEY || env?.BREVO_API_KEY);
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
    connectionTimeout: 12000,
    greetingTimeout: 12000,
    socketTimeout: 20000,
    auth: {
      user: env.SMTP_USER,
      pass: env.SMTP_PASS,
    },
  });

  // Skip noisy SMTP verify on startup if HTTPS email API is active
  if (!env.isTest && !hasHttpEmailProvider(env) && env.SMTP_HOST !== 'smtp.test.com') {
    transporter.verify().catch((err) => {
      logger.warn({ err: err.message }, 'SMTP verify warning (Render Free blocks ports 25/465/587; set RESEND_API_KEY or BREVO_API_KEY for HTTPS Port 443 delivery)');
    });
  }

  return transporter;
}

async function sendViaResend({ apiKey, from, to, subject, html, text }) {
  const resp = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: Array.isArray(to) ? to : [to],
      subject,
      html,
      ...(text && { text }),
    }),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(data?.message || data?.error || `Resend HTTP ${resp.status}`);
  }
  return { messageId: data.id || `resend-${Date.now()}` };
}

async function sendViaBrevo({ apiKey, sender, to, subject, html, text }) {
  const resp = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'api-key': apiKey,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      sender,
      to: [{ email: to }],
      subject,
      htmlContent: html,
      ...(text && { textContent: text }),
    }),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(data?.message || `Brevo HTTP ${resp.status}`);
  }
  return { messageId: data.messageId || `brevo-${Date.now()}` };
}

/**
 * Send an email via HTTPS API (Resend/Brevo when configured) or SMTP.
 */
export async function sendEmail({ to, subject, html, text, from = null, env = null }) {
  const resolvedFrom = normalizeFromAddress(
    from || (env ? env.EMAIL_FROM : 'noreply@example.com'),
    env?.SMTP_USER || 'noreply@example.com'
  );

  // In non-test mode, prefer HTTPS Port 443 email providers (fast + never blocked by Render Free)
  if (!env?.isTest && env?.RESEND_API_KEY) {
    try {
      const info = await sendViaResend({ apiKey: env.RESEND_API_KEY, from: resolvedFrom, to, subject, html, text });
      logger.info({ to, subject, messageId: info.messageId, provider: 'resend' }, 'Email sent');
      return info;
    } catch (err) {
      logger.error({ err: err.message, to, subject, provider: 'resend' }, 'Resend email failed');
      throw err;
    }
  }

  if (!env?.isTest && env?.BREVO_API_KEY) {
    try {
      const sender = parseFromParts(resolvedFrom, env?.SMTP_USER);
      const info = await sendViaBrevo({ apiKey: env.BREVO_API_KEY, sender, to, subject, html, text });
      logger.info({ to, subject, messageId: info.messageId, provider: 'brevo' }, 'Email sent');
      return info;
    } catch (err) {
      logger.error({ err: err.message, to, subject, provider: 'brevo' }, 'Brevo email failed');
      throw err;
    }
  }

  if (!transporter) {
    logger.warn('Email transporter not initialized, skipping email');
    return null;
  }

  try {
    const mailOptions = {
      from: resolvedFrom,
      to,
      subject,
      html,
      ...(text && { text }),
    };

    const info = await transporter.sendMail(mailOptions);
    logger.info({ to, subject, messageId: info.messageId, provider: 'smtp' }, 'Email sent');
    return info;
  } catch (err) {
    logger.error({ err: err.message, to, subject, provider: 'smtp' }, 'Failed to send email');
    throw err;
  }
}

export function getTransporter() {
  return transporter;
}

export function setTransporter(t) {
  transporter = t;
}
