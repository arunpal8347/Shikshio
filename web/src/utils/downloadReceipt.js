import { api } from '../services/api.js';

/**
 * Fetch an authenticated Fee Receipt PDF blob and trigger browser download.
 */
export async function downloadReceiptPdf(receiptId, receiptNo) {
  const res = await api.get(`/fees/receipts/${receiptId}/download`, { responseType: 'blob' });
  const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `${receiptNo || 'receipt'}.pdf`);
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => window.URL.revokeObjectURL(url), 1000);
}

/**
 * Fetch an authenticated Fee Receipt PDF blob and open it inline in a new browser tab.
 */
export async function viewReceiptPdf(receiptId) {
  const res = await api.get(`/fees/receipts/${receiptId}/download`, { responseType: 'blob' });
  const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
  const tab = window.open(url, '_blank', 'noopener');
  if (!tab) {
    const link = document.createElement('a');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    link.remove();
  }
  setTimeout(() => window.URL.revokeObjectURL(url), 60000);
}
