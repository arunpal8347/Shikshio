import PDFDocument from 'pdfkit';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SHIKSHIO_LOGO_PATH = path.resolve(__dirname, '../assets/shikshio-logo.jpg');

/**
 * Generate a subscription invoice PDF.
 * Returns a Buffer containing the PDF data.
 */
export async function generateSubscriptionInvoicePDF({
  invoiceNumber,
  date = new Date(),
  schoolName,
  schoolSlug,
  adminName,
  adminEmail,
  address = '',
  planName,
  durationDays = 365,
  amount,
  currency = 'INR',
  paymentId = '',
  appName = 'SchoolERP',
  parentCompany = 'Fluxian',
  parentUrl = 'https://fluxian.in',
  supportEmail = 'support@fluxian.in',
}) {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ margin: 50, size: 'A4' });
      const buffers = [];

      doc.on('data', (buffer) => buffers.push(buffer));
      doc.on('end', () => resolve(Buffer.concat(buffers)));
      doc.on('error', (err) => reject(err));

      // Header
      const hasLogo = fs.existsSync(SHIKSHIO_LOGO_PATH);
      if (hasLogo) {
        try {
          doc.image(SHIKSHIO_LOGO_PATH, 50, 48, { fit: [34, 34] });
        } catch {
          // Ignore
        }
      }
      const hdrX = hasLogo ? 92 : 50;
      doc
        .fontSize(22)
        .font('Helvetica-Bold')
        .text(appName, hdrX, 50);

      doc
        .fontSize(10)
        .font('Helvetica')
        .fillColor('#666666')
        .text(`A product of ${parentCompany} (${parentUrl})`, hdrX, 75)
        .text(`Support: ${supportEmail}`, hdrX, 88);

      // Invoice title
      doc
        .fontSize(20)
        .font('Helvetica-Bold')
        .fillColor('#111827')
        .text('TAX INVOICE', 350, 50, { align: 'right' });

      doc
        .fontSize(10)
        .font('Helvetica')
        .fillColor('#4B5563')
        .text(`Invoice No: ${invoiceNumber}`, 350, 75, { align: 'right' })
        .text(`Date: ${new Date(date).toLocaleDateString('en-IN')}`, 350, 88, { align: 'right' })
        .text(`Payment ID: ${paymentId || 'N/A'}`, 350, 101, { align: 'right' });

      // Horizontal line
      doc
        .strokeColor('#E5E7EB')
        .lineWidth(1)
        .moveTo(50, 125)
        .lineTo(545, 125)
        .stroke();

      // Billed To
      doc
        .fontSize(12)
        .font('Helvetica-Bold')
        .fillColor('#111827')
        .text('BILLED TO:', 50, 145);

      doc
        .fontSize(10)
        .font('Helvetica')
        .fillColor('#374151')
        .text(schoolName, 50, 163)
        .text(`Subdomain: ${schoolSlug}`, 50, 176)
        .text(`Attn: ${adminName} (${adminEmail})`, 50, 189);

      if (address) {
        doc.text(address, 50, 202);
      }

      // Items Table Header
      const tableTop = 240;
      doc
        .rect(50, tableTop, 495, 25)
        .fill('#F3F4F6');

      doc
        .fillColor('#374151')
        .font('Helvetica-Bold')
        .fontSize(10)
        .text('DESCRIPTION', 60, tableTop + 7)
        .text('PERIOD', 280, tableTop + 7)
        .text(`AMOUNT (${currency})`, 430, tableTop + 7, { align: 'right' });

      // Table Row
      const rowTop = tableTop + 35;
      doc
        .font('Helvetica')
        .fillColor('#1F2937')
        .text(`School ERP Subscription — ${planName}`, 60, rowTop)
        .text(`${durationDays} Days`, 280, rowTop)
        .text(Number(amount).toLocaleString('en-IN', { minimumFractionDigits: 2 }), 430, rowTop, { align: 'right' });

      // Line under row
      doc
        .strokeColor('#E5E7EB')
        .moveTo(50, rowTop + 25)
        .lineTo(545, rowTop + 25)
        .stroke();

      // Total
      const totalTop = rowTop + 40;
      doc
        .font('Helvetica-Bold')
        .fontSize(12)
        .text('TOTAL PAID:', 300, totalTop)
        .text(`${currency} ${Number(amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`, 430, totalTop, { align: 'right' });

      // Footer
      doc
        .fontSize(9)
        .font('Helvetica')
        .fillColor('#9CA3AF')
        .text('Thank you for choosing us to power your school management!', 50, 700, { align: 'center' })
        .text(`This is a computer-generated invoice and requires no physical signature.`, 50, 715, { align: 'center' });

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}
