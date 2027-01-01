import PDFDocument from 'pdfkit';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SHIKSHIO_LOGO_PATH = path.resolve(__dirname, '../assets/shikshio-logo.jpg');

/**
 * Generate a professional subscription receipt / invoice PDF.
 * Returns a Buffer containing the PDF data.
 */
export async function generateSubscriptionInvoicePDF({
  invoiceNumber,
  date = new Date(),
  schoolName,
  schoolSlug,
  rootDomain = '',
  adminName = '',
  adminEmail = '',
  address = '',
  schoolGstin = '',
  planName = 'Annual Plan',
  paymentType = 'new',
  durationDays = 365,
  validFrom = null,
  validUntil = null,
  amount,
  currency = 'INR',
  paymentId = '',
  orderId = '',
  appName = 'SchoolERP',
  parentCompany = 'Fluxian',
  parentUrl = 'https://fluxian.in',
  supportEmail = 'admin@shikshio.in',
  ownerName = '',
  companyAddress = '',
  companyPhone = '',
  companyGstin = '',
}) {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ margin: 45, size: 'A4' });
      const buffers = [];

      doc.on('data', (buffer) => buffers.push(buffer));
      doc.on('end', () => resolve(Buffer.concat(buffers)));
      doc.on('error', (err) => reject(err));

      // Top brand accent strip
      doc.rect(0, 0, 595.28, 8).fill('#1E3A8A');

      // Header Left: Logo + Product & Company
      const hasLogo = fs.existsSync(SHIKSHIO_LOGO_PATH);
      if (hasLogo) {
        try {
          doc.image(SHIKSHIO_LOGO_PATH, 45, 32, { fit: [42, 42] });
        } catch {
          // Ignore
        }
      }
      const hdrX = hasLogo ? 98 : 45;
      doc
        .fontSize(20)
        .font('Helvetica-Bold')
        .fillColor('#0F172A')
        .text(appName, hdrX, 32);

      doc
        .fontSize(9.5)
        .font('Helvetica')
        .fillColor('#475569')
        .text(`A product of ${parentCompany} (${parentUrl})`, hdrX, 56)
        .text(`Official Billing & Support: ${supportEmail}`, hdrX, 69);

      // Header Right: Receipt Title + PAID badge + Metadata
      doc
        .fontSize(16)
        .font('Helvetica-Bold')
        .fillColor('#0F172A')
        .text('SUBSCRIPTION RECEIPT', 330, 32, { width: 220, align: 'right' });

      // PAID Pill
      doc.roundedRect(488, 54, 62, 18, 4).fill('#DCFCE7');
      doc
        .fontSize(8.5)
        .font('Helvetica-Bold')
        .fillColor('#166534')
        .text('PAID', 488, 59, { width: 62, align: 'center' });

      doc
        .fontSize(9)
        .font('Helvetica')
        .fillColor('#475569')
        .text(`Receipt No: ${invoiceNumber}`, 330, 78, { width: 220, align: 'right' })
        .text(`Date: ${new Date(date).toLocaleDateString('en-IN')}`, 330, 91, { width: 220, align: 'right' });

      // Divider
      doc.strokeColor('#E2E8F0').lineWidth(1).moveTo(45, 114).lineTo(550, 114).stroke();

      // Side-by-side Billed From & Billed To cards
      const cardY = 128;
      doc.roundedRect(45, cardY, 244, 112, 6).fillAndStroke('#F8FAFC', '#E2E8F0');
      doc.roundedRect(306, cardY, 244, 112, 6).fillAndStroke('#F8FAFC', '#E2E8F0');

      // Left Card: BILLED FROM (Company & Owner)
      doc
        .fontSize(8.5)
        .font('Helvetica-Bold')
        .fillColor('#1E3A8A')
        .text('ISSUED BY (COMPANY & OWNER)', 57, cardY + 12);

      let fromY = cardY + 27;
      doc
        .fontSize(10.5)
        .font('Helvetica-Bold')
        .fillColor('#0F172A')
        .text(`${parentCompany} — ${appName}`, 57, fromY, { width: 220 });
      fromY += 15;

      doc.fontSize(8.8).font('Helvetica').fillColor('#334155');
      if (ownerName) {
        doc.text(`Owner / Signatory: ${ownerName}`, 57, fromY, { width: 220 });
        fromY += 13;
      }
      doc.text(`Email: ${supportEmail}`, 57, fromY, { width: 220 });
      fromY += 13;
      if (companyPhone) {
        doc.text(`Phone: ${companyPhone}`, 57, fromY, { width: 220 });
        fromY += 13;
      }
      if (companyAddress) {
        doc.text(`Address: ${companyAddress}`, 57, fromY, { width: 220 });
        fromY += 13;
      }
      if (companyGstin) {
        doc.text(`GSTIN: ${companyGstin}`, 57, fromY, { width: 220 });
      }

      // Right Card: BILLED TO (School)
      doc
        .fontSize(8.5)
        .font('Helvetica-Bold')
        .fillColor('#1E3A8A')
        .text('BILLED TO (SCHOOL)', 318, cardY + 12);

      let toY = cardY + 27;
      doc
        .fontSize(10.5)
        .font('Helvetica-Bold')
        .fillColor('#0F172A')
        .text(schoolName || 'School', 318, toY, { width: 220 });
      toY += 15;

      const domainStr = rootDomain ? `${schoolSlug}.${rootDomain}` : schoolSlug;
      doc.fontSize(8.8).font('Helvetica').fillColor('#334155');
      doc.text(`Portal: ${domainStr || 'N/A'}`, 318, toY, { width: 220 });
      toY += 13;
      if (adminName || adminEmail) {
        doc.text(`Attn: ${adminName || 'Admin'} (${adminEmail || ''})`, 318, toY, { width: 220 });
        toY += 13;
      }
      if (address) {
        doc.text(`Address: ${address}`, 318, toY, { width: 220 });
        toY += 13;
      }
      if (schoolGstin) {
        doc.text(`School GSTIN: ${schoolGstin}`, 318, toY, { width: 220 });
      }

      // Transaction Metadata Strip
      const metaY = cardY + 126;
      const typeLabelMap = {
        new: 'New Subscription',
        renewal: 'Annual Renewal',
        manual: 'Manual / Offline Payment',
        extension: 'Subscription Extension',
      };
      const typeLabel = typeLabelMap[paymentType] || 'Subscription Payment';
      doc
        .fontSize(8.8)
        .font('Helvetica')
        .fillColor('#475569')
        .text(`Payment Type: ${typeLabel}`, 45, metaY)
        .text(`Transaction / Ref ID: ${paymentId || 'N/A'}`, 235, metaY)
        .text(`Order ID: ${orderId || 'N/A'}`, 405, metaY, { width: 145, align: 'right' });

      // Items Table Header
      const tableTop = metaY + 22;
      doc.roundedRect(45, tableTop, 505, 26, 4).fill('#1E293B');
      doc
        .fillColor('#FFFFFF')
        .font('Helvetica-Bold')
        .fontSize(9)
        .text('DESCRIPTION', 57, tableTop + 8)
        .text('VALIDITY / PERIOD', 285, tableTop + 8)
        .text(`AMOUNT (${currency})`, 415, tableTop + 8, { width: 123, align: 'right' });

      // Table Row
      const rowTop = tableTop + 36;
      const periodText = validFrom && validUntil
        ? `${durationDays} Days (${new Date(validFrom).toLocaleDateString('en-IN')} - ${new Date(validUntil).toLocaleDateString('en-IN')})`
        : `${durationDays} Days`;

      doc
        .font('Helvetica-Bold')
        .fontSize(9.5)
        .fillColor('#0F172A')
        .text(`${appName} School ERP — ${planName}`, 57, rowTop, { width: 220 });

      doc
        .font('Helvetica')
        .fontSize(9)
        .fillColor('#475569')
        .text(periodText, 285, rowTop, { width: 130 })
        .font('Helvetica-Bold')
        .fillColor('#0F172A')
        .text(Number(amount).toLocaleString('en-IN', { minimumFractionDigits: 2 }), 415, rowTop, { width: 123, align: 'right' });

      // Divider
      doc.strokeColor('#E2E8F0').moveTo(45, rowTop + 32).lineTo(550, rowTop + 32).stroke();

      // Totals Box
      const totalTop = rowTop + 46;
      doc.roundedRect(330, totalTop, 220, 48, 6).fillAndStroke('#EFF6FF', '#BFDBFE');
      doc
        .font('Helvetica-Bold')
        .fontSize(11)
        .fillColor('#1E3A8A')
        .text('TOTAL PAID:', 344, totalTop + 17)
        .text(`${currency} ${Number(amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`, 425, totalTop + 17, {
          width: 113,
          align: 'right',
        });

      // Authorized Signatory & Footer
      const sigY = 635;
      doc.strokeColor('#CBD5E1').moveTo(370, sigY).lineTo(545, sigY).stroke();
      doc
        .font('Helvetica-Bold')
        .fontSize(9.5)
        .fillColor('#0F172A')
        .text(`For ${parentCompany} (${appName})`, 365, sigY + 6, { width: 185, align: 'center' });
      if (ownerName) {
        doc
          .font('Helvetica')
          .fontSize(8.5)
          .fillColor('#475569')
          .text(`Authorized Signatory: ${ownerName}`, 365, sigY + 20, { width: 185, align: 'center' });
      }

      doc
        .fontSize(8.5)
        .font('Helvetica')
        .fillColor('#64748B')
        .text(`Thank you for powering your school with ${appName} by ${parentCompany}!`, 45, 705, { align: 'center', width: 505 })
        .text('This is a digitally generated subscription payment receipt and is valid without a physical signature.', 45, 718, {
          align: 'center',
          width: 505,
        });

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

/**
 * Resolve effective SaaS billing issuer details from PlatformSettings (DB) with .env fallbacks.
 */
export function resolveBillingIssuer(platform, env) {
  return {
    appName: env.APP_NAME,
    parentCompany: platform?.billingCompanyName || env.APP_PARENT_COMPANY,
    parentUrl: env.APP_PARENT_URL,
    supportEmail: platform?.billingSupportEmail || env.APP_SUPPORT_EMAIL,
    ownerName: platform?.billingOwnerName || env.APP_OWNER_NAME || '',
    companyPhone: platform?.billingPhone || env.APP_COMPANY_PHONE || '',
    companyAddress: platform?.billingAddress || env.APP_COMPANY_ADDRESS || '',
    companyGstin: platform?.billingGstin || env.APP_COMPANY_GSTIN || '',
    rootDomain: env.ROOT_DOMAIN,
  };
}

/**
 * Build standardized subscription PDF buffer from payment, school, platform settings, and env.
 */
export async function generatePaymentSubscriptionReceiptPDF({ payment, school, platform, env }) {
  const issuer = resolveBillingIssuer(platform, env);
  const startDate = payment.verifiedAt || payment.createdAt;
  const durationDays = payment.planId?.durationDays || 365;
  const approxEndDate = new Date(new Date(startDate).getTime() + durationDays * 24 * 60 * 60 * 1000);
  const schoolAddr = [school.address, school.city, school.state, school.pincode].filter(Boolean).join(', ');

  return generateSubscriptionInvoicePDF({
    invoiceNumber: `INV-${payment._id.toString().slice(-8).toUpperCase()}`,
    date: startDate,
    schoolName: school.name,
    schoolSlug: school.slug,
    adminName: school.adminName,
    adminEmail: school.adminEmail,
    address: schoolAddr || school.address || '',
    schoolGstin: school.gstNumber || '',
    planName: payment.planId?.name || 'Annual Plan',
    paymentType: payment.type || 'new',
    durationDays,
    validFrom: startDate,
    validUntil: approxEndDate,
    amount: payment.amount,
    currency: payment.currency || 'INR',
    paymentId: payment.razorpayPaymentId || payment.manualReference || payment._id.toString(),
    orderId: payment.razorpayOrderId || '',
    ...issuer,
  });
}
