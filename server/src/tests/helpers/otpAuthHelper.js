import { getTransporter, setTransporter } from '../../services/emailService.js';

function normalizeHost(hostOrSlug) {
  if (!hostOrSlug) return 'localhost';
  return hostOrSlug.includes('.') ? hostOrSlug : `${hostOrSlug}.localhost`;
}

function extractOtpFromMail(mail) {
  const html = mail?.html || '';
  const divMatch = html.match(/<div[^>]*>\s*(\d{6})\s*<\/div>/);
  if (divMatch) return divMatch[1];
  const textMatch = (mail?.text || html).match(/\b(\d{6})\b/);
  return textMatch ? textMatch[1] : null;
}

/**
 * Authenticates a School Admin via the passwordless 6-digit Email OTP flow.
 * Temporarily captures the OTP email via emailService without permanently
 * overwriting any existing test transporter.
 */
export async function loginAdminViaOtp(request, hostOrSlug, email) {
  const host = normalizeHost(hostOrSlug);
  const prevTransporter = getTransporter();
  const captured = [];

  setTransporter({
    sendMail: async (mail) => {
      captured.push(mail);
      if (prevTransporter && typeof prevTransporter.sendMail === 'function') {
        try {
          await prevTransporter.sendMail(mail);
        } catch {
          // ignore downstream test mock errors
        }
      }
      return { messageId: `otp-helper-${Date.now()}` };
    },
  });

  try {
    const reqRes = await request
      .post('/api/v1/auth/admin-otp/request')
      .set('Host', host)
      .send({ email });

    if (reqRes.status !== 200) {
      return reqRes;
    }

    const otpMail = captured[captured.length - 1];
    const otp = extractOtpFromMail(otpMail);
    if (!otp) {
      throw new Error(`OTP email was not dispatched for school_admin "${email}" on host "${host}"`);
    }

    return await request
      .post('/api/v1/auth/admin-otp/verify')
      .set('Host', host)
      .send({ email, otp });
  } finally {
    setTransporter(prevTransporter);
  }
}

/**
 * Authenticates the Super Admin via the passwordless 6-digit Email OTP flow.
 */
export async function loginSuperAdminViaOtp(request, email) {
  const prevTransporter = getTransporter();
  const captured = [];

  setTransporter({
    sendMail: async (mail) => {
      captured.push(mail);
      if (prevTransporter && typeof prevTransporter.sendMail === 'function') {
        try {
          await prevTransporter.sendMail(mail);
        } catch {
          // ignore downstream test mock errors
        }
      }
      return { messageId: `sa-otp-helper-${Date.now()}` };
    },
  });

  try {
    const reqRes = await request
      .post('/api/v1/super-admin/auth/otp/request')
      .set('Host', 'admin.localhost')
      .send({ email });

    if (reqRes.status !== 200) {
      return reqRes;
    }

    const otpMail = captured[captured.length - 1];
    const otp = extractOtpFromMail(otpMail);
    if (!otp) {
      throw new Error(`OTP email was not dispatched for super_admin "${email}"`);
    }

    return await request
      .post('/api/v1/super-admin/auth/otp/verify')
      .set('Host', 'admin.localhost')
      .send({ email, otp });
  } finally {
    setTransporter(prevTransporter);
  }
}
