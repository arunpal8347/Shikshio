import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import PDFDocument from 'pdfkit';
import mongoose from 'mongoose';
import Receipt from '../models/Receipt.js';
import School from '../models/School.js';
import StudentFeeAccount from '../models/StudentFeeAccount.js';
import FeePayment from '../models/FeePayment.js';
import SchoolPaymentSettings from '../models/SchoolPaymentSettings.js';
import Parent from '../models/Parent.js';
import ParentStudentLink from '../models/ParentStudentLink.js';
import PlatformSettings from '../models/PlatformSettings.js';
import User from '../models/User.js';
import NotificationLog from '../models/NotificationLog.js';
import { sendEmail } from './emailService.js';
import { UPLOADS_ROOT } from './mediaService.js';
import { decrypt } from '../utils/crypto.js';
import { RazorpayService } from './razorpayService.js';
import { AppError } from '../middleware/errorHandler.js';
import logger from '../config/logger.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SHIKSHIO_LOGO_PATH = path.resolve(__dirname, '../assets/shikshio-logo.jpg');

function isPdfSupportedImageBuffer(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 8) return false;
  const isJpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  return isJpeg || isPng;
}

async function loadSchoolLogoForPdf(schoolLogo, schoolId) {
  try {
    if (!schoolLogo || typeof schoolLogo !== 'string') return null;

    // Local tenant upload path: /api/v1/media/<schoolId>/<fileName>
    if (schoolLogo.startsWith('/api/v1/media/') && schoolId) {
      const safeName = path.basename(schoolLogo);
      if (!/^[a-zA-Z0-9_-]+\.(jpg|png|jpeg)$/.test(safeName)) return null;
      const diskPath = path.join(UPLOADS_ROOT, String(schoolId), safeName);
      if (!fs.existsSync(diskPath)) return null;
      const buf = fs.readFileSync(diskPath);
      return isPdfSupportedImageBuffer(buf) ? buf : null;
    }

    // Only allow official Cloudinary HTTPS URLs (SSRF-safe)
    if (schoolLogo.startsWith('https://res.cloudinary.com/')) {
      const resp = await fetch(schoolLogo, { signal: AbortSignal.timeout(3000) });
      if (!resp.ok) return null;
      const buf = Buffer.from(await resp.arrayBuffer());
      return isPdfSupportedImageBuffer(buf) ? buf : null;
    }
    return null;
  } catch {
    return null;
  }
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Generate next sequential receipt number for a school atomically under concurrency.
 */
export async function getNextReceiptNumber(schoolId) {
  const year = new Date().getFullYear();

  // Ensure counter catches up if receipts existed before lastReceiptSeq was introduced
  const lastReceipt = await Receipt.findOne({ schoolId })
    .sort('-sequence')
    .select('sequence')
    .setOptions({ _skipTenantCheck: true })
    .lean();

  if (lastReceipt?.sequence) {
    await School.updateOne(
      { _id: schoolId, $or: [{ lastReceiptSeq: { $exists: false } }, { lastReceiptSeq: { $lt: lastReceipt.sequence } }] },
      { $set: { lastReceiptSeq: lastReceipt.sequence } }
    );
  }

  const updatedSchool = await School.findByIdAndUpdate(
    schoolId,
    { $inc: { lastReceiptSeq: 1 } },
    { new: true, select: 'lastReceiptSeq' }
  ).lean();

  const nextSeq = updatedSchool?.lastReceiptSeq || ((lastReceipt?.sequence || 0) + 1);
  const padded = String(nextSeq).padStart(4, '0');
  const receiptNo = `RCP-${year}-${padded}`;

  return { sequence: nextSeq, receiptNo };
}

/**
 * Decrypt school's Razorpay credentials for in-memory use only.
 */
export async function getDecryptedSchoolPaymentSettings(schoolId, env) {
  const settings = await SchoolPaymentSettings.findOne({ schoolId }).setOptions({ _skipTenantCheck: true });

  if (!settings || !settings.isConfigured || !settings.encryptedKeyId || !settings.encryptedKeySecret) {
    return null;
  }

  try {
    const keyId = decrypt(settings.encryptedKeyId, env.ENCRYPTION_KEY);
    const keySecret = decrypt(settings.encryptedKeySecret, env.ENCRYPTION_KEY);
    const webhookSecret = settings.encryptedWebhookSecret
      ? decrypt(settings.encryptedWebhookSecret, env.ENCRYPTION_KEY)
      : null;

    return {
      keyId,
      keySecret,
      webhookSecret,
      mode: settings.mode,
      isConfigured: true,
      isEnabled: settings.isEnabled !== false,
    };
  } catch (err) {
    logger.error({ err, schoolId }, 'Failed to decrypt school Razorpay credentials');
    throw new AppError('Payment system configuration error', 500);
  }
}

/**
 * Generate a Fee Receipt PDF document.
 */
export async function generateFeeReceiptPDF({
  schoolId = null,
  schoolName,
  schoolLogo = '',
  schoolAddress = '',
  schoolPhone = '',
  schoolEmail = '',
  receipt,
  student,
  payment,
  appName = 'Shikshio',
  parentCompany = 'Fluxian',
}) {
  const schoolLogoBuf = await loadSchoolLogoForPdf(schoolLogo, schoolId);

  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ margin: 40, size: 'A5', layout: 'portrait' });
      const buffers = [];

      doc.on('data', (buf) => buffers.push(buf));
      doc.on('end', () => resolve(Buffer.concat(buffers)));
      doc.on('error', (err) => reject(err));

      // Header: Optional School Logo + School Info
      if (schoolLogoBuf) {
        try {
          doc.image(schoolLogoBuf, 40, 36, { fit: [36, 36] });
        } catch {
          // Ignore invalid image encoding safely
        }
      }

      doc
        .fontSize(16)
        .font('Helvetica-Bold')
        .fillColor('#111827')
        .text(schoolName, schoolLogoBuf ? 82 : 40, 40, {
          width: schoolLogoBuf ? 260 : 340,
          align: 'center',
        });

      if (schoolAddress) {
        doc.fontSize(8).font('Helvetica').fillColor('#6B7280').text(schoolAddress, { align: 'center' });
      }
      if (schoolPhone || schoolEmail) {
        doc.fontSize(8).text(`Phone: ${schoolPhone || 'N/A'} | Email: ${schoolEmail || 'N/A'}`, { align: 'center' });
      }

      // Title & Receipt No
      doc
        .moveDown(0.5)
        .strokeColor('#2563EB')
        .lineWidth(2)
        .moveTo(40, doc.y)
        .lineTo(380, doc.y)
        .stroke();

      doc.moveDown(0.5);
      doc
        .fontSize(12)
        .font('Helvetica-Bold')
        .fillColor('#1E3A8A')
        .text('FEE RECEIPT', { align: 'center' });

      doc.moveDown(0.5);

      // Metadata block (spaced cleanly so labels and values never overlap)
      const metaY = doc.y;
      doc.fontSize(9).font('Helvetica-Bold').fillColor('#374151');
      doc.text('Receipt No:', 40, metaY, { width: 72 }).font('Helvetica').text(receipt.receiptNo, 114, metaY, { width: 105 });
      doc.font('Helvetica-Bold').text('Date:', 225, metaY, { width: 70 }).font('Helvetica').text(new Date(receipt.date).toLocaleDateString('en-IN'), 298, metaY, { width: 82 });

      const metaY2 = metaY + 16;
      doc.font('Helvetica-Bold').text('Student Name:', 40, metaY2, { width: 72 }).font('Helvetica').text(student.name, 114, metaY2, { width: 105, ellipsis: true, lineBreak: false });
      doc.font('Helvetica-Bold').text('Adm No:', 225, metaY2, { width: 70 }).font('Helvetica').text(student.admissionNo, 298, metaY2, { width: 82, ellipsis: true, lineBreak: false });

      const metaY3 = metaY2 + 16;
      doc.font('Helvetica-Bold').text('Class/Sec:', 40, metaY3, { width: 72 }).font('Helvetica').text(`${receipt.className} ${receipt.sectionName}`.trim(), 114, metaY3, { width: 105, ellipsis: true, lineBreak: false });
      doc.font('Helvetica-Bold').text('Payment Mode:', 225, metaY3, { width: 70 }).font('Helvetica').text(receipt.mode.replace('_', ' ').toUpperCase(), 298, metaY3, { width: 82, lineBreak: false });

      // Table Header
      const tableY = metaY3 + 28;
      doc
        .rect(40, tableY, 340, 20)
        .fill('#F3F4F6');

      doc
        .fillColor('#1F2937')
        .font('Helvetica-Bold')
        .fontSize(9)
        .text('Fee Head', 50, tableY + 5, { width: 200 })
        .text('Amount (INR)', 250, tableY + 5, { width: 120, align: 'right' });

      let currentY = tableY + 26;
      const allocations = receipt.itemizedAllocations || [];

      doc.font('Helvetica').fontSize(9).fillColor('#374151');

      for (const item of allocations) {
        doc.text(item.feeHeadName, 50, currentY, { width: 200 });
        doc.text(Number(item.amount).toFixed(2), 250, currentY, { width: 120, align: 'right' });
        currentY += 16;
      }

      if (allocations.length === 0) {
        doc.text('Fee Payment', 50, currentY, { width: 200 });
        doc.text(Number(receipt.amount).toFixed(2), 250, currentY, { width: 120, align: 'right' });
        currentY += 16;
      }

      // Divider
      doc
        .strokeColor('#E5E7EB')
        .lineWidth(1)
        .moveTo(40, currentY + 4)
        .lineTo(380, currentY + 4)
        .stroke();

      currentY += 12;

      // Total
      doc
        .fontSize(10)
        .font('Helvetica-Bold')
        .fillColor('#111827')
        .text('TOTAL PAID:', 160, currentY, { width: 90 })
        .text(`INR ${Number(receipt.amount).toFixed(2)}`, 250, currentY, { width: 120, align: 'right' });

      // Signatures (kept safely inside A5 single page height 595pt)
      const sigY = Math.min(currentY + 45, 495);
      doc
        .fontSize(8)
        .font('Helvetica')
        .fillColor('#6B7280')
        .text('Receiver Signature', 50, sigY, { width: 130, lineBreak: false })
        .text('Authorized Signatory', 240, sigY, { width: 130, align: 'right', lineBreak: false });

      // Footer (y = 528 <= 555 bottom margin so PDFKit never adds a blank page 2)
      const hasBrandLogo = fs.existsSync(SHIKSHIO_LOGO_PATH);
      if (hasBrandLogo) {
        try {
          doc.image(SHIKSHIO_LOGO_PATH, 74, 524, { fit: [14, 14] });
        } catch {
          // Ignore
        }
      }
      doc
        .fontSize(7)
        .fillColor('#9CA3AF')
        .text(`Powered by ${appName} — Run your school, simply. • A product of ${parentCompany}`, hasBrandLogo ? 92 : 40, 528, {
          width: hasBrandLogo ? 280 : 340,
          align: 'center',
          lineBreak: false,
        });

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

/**
 * Send fee payment confirmation & receipt summary email to linked parent/student.
 * Deduplicated per receiptNo and safe (never throws on SMTP failure).
 */
export async function sendFeeReceiptEmail({ schoolId, schoolName = 'School', feeReceiptEmailEnabled = true, student, receipt, env }) {
  if (!student || !receipt || !env) return;

  try {
    const platform = await PlatformSettings.getGlobal();
    if (!platform.feeReceiptEmailEnabled || feeReceiptEmailEnabled === false) {
      return;
    }

    const alreadySent = await NotificationLog.findOne({
      schoolId,
      type: 'fee_receipt',
      studentId: student._id,
      message: receipt.receiptNo,
    }).setOptions({ _skipTenantCheck: true });

    if (alreadySent) return;

    const emails = new Set();
    if (student.email) emails.add(student.email.trim().toLowerCase());

    const parentIds = new Set();
    if (student.parentId) parentIds.add(student.parentId.toString());

    const links = await ParentStudentLink.find({
      schoolId,
      studentId: student._id,
    }).setOptions({ _skipTenantCheck: true });

    for (const l of links) {
      if (l.parentId) parentIds.add(l.parentId.toString());
    }

    if (parentIds.size > 0) {
      const parents = await Parent.find({ _id: { $in: Array.from(parentIds) } }).setOptions({ _skipTenantCheck: true });
      for (const p of parents) {
        if (p.email) {
          emails.add(p.email.trim().toLowerCase());
        } else if (p.userId) {
          const u = await User.findById(p.userId).setOptions({ _skipTenantCheck: true });
          if (u?.email) emails.add(u.email.trim().toLowerCase());
        }
      }
    }

    if (emails.size === 0) return;

    const subject = `Fee Payment Receipt ${receipt.receiptNo} — ${schoolName}`;
    const safeSchool = escapeHtml(schoolName);
    const safeStudent = escapeHtml(student.name);
    const safeAdm = escapeHtml(student.admissionNo || '');
    const safeReceiptNo = escapeHtml(receipt.receiptNo);
    const safeMode = escapeHtml(String(receipt.mode || 'cash').replace('_', ' ').toUpperCase());
    const dateStr = new Date(receipt.date || Date.now()).toLocaleDateString('en-IN');

    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; border: 1px solid #e5e7eb; border-radius: 8px; padding: 20px;">
        <h2 style="color: #1e3a8a; margin-top: 0;">${safeSchool}</h2>
        <p style="color: #374151; font-size: 14px;">Dear Parent/Student,</p>
        <p style="color: #374151; font-size: 14px;">
          Thank you. Your fee payment for <strong>${safeStudent}</strong> (Adm No: ${safeAdm}) has been received.
        </p>
        <table style="width: 100%; border-collapse: collapse; margin: 16px 0; font-size: 13px;">
          <tr><td style="padding: 6px 0; color: #6b7280;">Receipt No</td><td style="padding: 6px 0; font-weight: bold;">${safeReceiptNo}</td></tr>
          <tr><td style="padding: 6px 0; color: #6b7280;">Amount Paid</td><td style="padding: 6px 0; font-weight: bold; color: #059669;">INR ${Number(receipt.amount).toFixed(2)}</td></tr>
          <tr><td style="padding: 6px 0; color: #6b7280;">Payment Mode</td><td style="padding: 6px 0;">${safeMode}</td></tr>
          <tr><td style="padding: 6px 0; color: #6b7280;">Date</td><td style="padding: 6px 0;">${dateStr}</td></tr>
        </table>
        <p style="color: #6b7280; font-size: 12px;">You can view or download your 1-page PDF receipt anytime from your student/parent portal.</p>
        <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 16px 0;" />
        <p style="color: #9ca3af; font-size: 11px; margin: 0;">Sent via ${escapeHtml(env.APP_NAME)} — A product of ${escapeHtml(env.APP_PARENT_COMPANY)}</p>
      </div>
    `;

    for (const to of emails) {
      let status = 'sent';
      let errorMsg = '';
      try {
        await sendEmail({ to, subject, html, env });
      } catch (err) {
        status = 'failed';
        errorMsg = err.message || 'Email delivery failed';
      }

      await NotificationLog.create({
        schoolId,
        type: 'fee_receipt',
        studentId: student._id,
        recipientEmail: to,
        status,
        subject,
        message: receipt.receiptNo,
        error: errorMsg,
      });
    }
  } catch (err) {
    logger.error({ err, receiptNo: receipt?.receiptNo }, 'Failed in sendFeeReceiptEmail');
  }
}
