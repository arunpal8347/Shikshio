import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, Alert, ActivityIndicator, Platform, TouchableOpacity } from 'react-native';
import { apiClient } from '../services/api.js';
import { Header } from '../components/Header.js';
import { Card } from '../components/Card.js';
import { Button } from '../components/Button.js';
import { Input } from '../components/Input.js';
import { Footer } from '../components/Footer.js';

function loadRazorpayWebSDK() {
  if (typeof window === 'undefined') return Promise.reject(new Error('Window unavailable'));
  if (window.Razorpay) return Promise.resolve(window.Razorpay);
  return new Promise((resolve, reject) => {
    const existing = document.querySelector('script[src="https://checkout.razorpay.com/v1/checkout.js"]');
    if (existing) {
      if (window.Razorpay) return resolve(window.Razorpay);
      existing.addEventListener('load', () => resolve(window.Razorpay), { once: true });
      existing.addEventListener('error', () => reject(new Error('Failed to load Razorpay SDK')), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => (window.Razorpay ? resolve(window.Razorpay) : reject(new Error('Razorpay SDK unavailable')));
    script.onerror = () => reject(new Error('Unable to load Razorpay SDK'));
    document.head.appendChild(script);
  });
}

export function FeesScreen({ route }) {
  const [studentInfo, setStudentInfo] = useState(null);
  const [ledger, setLedger] = useState(null);
  const [onlinePaymentEnabled, setOnlinePaymentEnabled] = useState(false);
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState(false);
  const [payAmount, setPayAmount] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const studentId = route?.params?.studentId;

  const fetchFeeDetails = async () => {
    try {
      const url = studentId ? `/fees/student/${studentId}/ledger` : '/fees/my-ledger';
      const res = await apiClient.get(url);
      const acct = res.data.data.account;
      setStudentInfo(res.data.data.student);
      setOnlinePaymentEnabled(Boolean(res.data.data?.onlinePaymentEnabled));
      setLedger(acct);
      setPayments(res.data.data.payments || []);
      const bal = acct?.balance ?? 0;
      setPayAmount(bal > 0 ? String(bal) : '500');
    } catch (err) {
      console.error('Failed to load fee ledger', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFeeDetails();
  }, [studentId]);

  const showAlert = (title, msg) => {
    if (Platform.OS !== 'web') {
      Alert.alert(title, msg, [{ text: 'OK' }]);
    }
  };

  const handlePayOnline = async () => {
    setErrorMsg('');
    setStatusMsg('');
    const targetStudentId = studentId || studentInfo?.id;
    const amountToPay = Number(payAmount);
    if (!targetStudentId || !amountToPay || amountToPay <= 0) {
      const msg = 'Please enter a valid fee amount greater than 0.';
      setErrorMsg(msg);
      showAlert('Notice', msg);
      return;
    }

    setPaying(true);
    try {
      const res = await apiClient.post('/fees/pay/online/order', {
        studentId: targetStudentId,
        amount: amountToPay,
      });

      const orderData = res.data.data;

      if (Platform.OS === 'web') {
        const RazorpayCtor = await loadRazorpayWebSDK();
        const options = {
          key: orderData.keyId,
          amount: Math.round(orderData.amount * 100),
          currency: orderData.currency || 'INR',
          name: studentInfo?.name || 'School Fee Payment',
          description: `Fee Payment (${studentInfo?.admissionNo || 'Student'})`,
          order_id: orderData.orderId,
          handler: async (response) => {
            try {
              await apiClient.post('/fees/pay/online/verify', {
                razorpayOrderId: response.razorpay_order_id,
                razorpayPaymentId: response.razorpay_payment_id,
                razorpaySignature: response.razorpay_signature,
              });
              setStatusMsg('Payment verified and fee receipt generated!');
              fetchFeeDetails();
            } catch (verifyErr) {
              setErrorMsg(verifyErr.response?.data?.message || 'Payment verification failed');
            }
          },
          modal: {
            ondismiss: () => setPaying(false),
          },
          theme: { color: '#1e3a8a' },
        };

        const rzp = new RazorpayCtor(options);
        rzp.on('payment.failed', (resp) => {
          setErrorMsg(resp?.error?.description || 'Payment failed in Razorpay checkout');
        });
        rzp.open();
      } else {
        const rn = require('react-native');
        const { storage } = require('../services/storage.js');
        const { config } = require('../config/env.js');
        const slug = await storage.getItem('school_slug');
        const webFeeUrl = slug ? `${config.DEFAULT_PROTOCOL}://${slug}.${config.ROOT_DOMAIN}/fees` : null;
        const info = `Razorpay Order ID: ${orderData.orderId} (₹${orderData.amount}). Open secure web checkout to complete payment.`;
        setStatusMsg(info);
        if (webFeeUrl) {
          rn.Alert.alert('Online Payment Initiated', info, [
            { text: 'Open Web Checkout', onPress: () => rn.Linking.openURL(webFeeUrl).catch(() => {}) },
            { text: 'Close', style: 'cancel' },
          ]);
        } else {
          showAlert('Online Payment Initiated', info);
        }
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Online payment not enabled, please pay at school.';
      setErrorMsg(msg);
      showAlert('Payment Error', msg);
    } finally {
      setPaying(false);
    }
  };

  const handleViewReceipt = async (receiptId) => {
    if (Platform.OS !== 'web' || !receiptId) return;
    try {
      const res = await apiClient.get(`/fees/receipts/${receiptId}/download`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      window.open(url, '_blank', 'noopener');
      setTimeout(() => window.URL.revokeObjectURL(url), 60000);
    } catch {
      setErrorMsg('Failed to open receipt PDF');
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#1e3a8a" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Header title="Fee Payments" />
      <ScrollView contentContainerStyle={styles.scroll}>
        <Card style={styles.summaryCard}>
          <Text style={styles.summaryTitle}>Fee Balance</Text>
          <Text style={styles.balanceText}>₹{ledger?.balance ?? 0}</Text>
          <View style={styles.breakdownRow}>
            <Text style={styles.breakdownText}>Total Fee: ₹{ledger?.totalDue ?? 0}</Text>
            <Text style={styles.breakdownText}>Paid: ₹{ledger?.totalPaid ?? 0}</Text>
          </View>

          {onlinePaymentEnabled ? (
            <View style={styles.payBox}>
              <Text style={styles.amountLabel}>Amount to Pay (INR)</Text>
              <Input
                value={payAmount}
                onChangeText={setPayAmount}
                keyboardType="numeric"
                placeholder="e.g. 500"
                style={styles.amountInput}
              />
              <Button
                title="Pay Now with Razorpay"
                onPress={handlePayOnline}
                loading={paying}
                style={styles.payBtn}
              />
            </View>
          ) : (
            <View style={{ backgroundColor: 'rgba(255,255,255,0.12)', padding: 12, borderRadius: 10, marginTop: 8 }}>
              <Text style={{ fontSize: 12, color: '#e0e7ff', fontWeight: '600' }}>
                Online fee payment is currently unavailable. Please pay fees at the school office.
              </Text>
            </View>
          )}

          {!!statusMsg && (
            <View style={styles.successBanner}>
              <Text style={styles.successText}>✓ {statusMsg}</Text>
            </View>
          )}
          {!!errorMsg && (
            <View style={styles.errorBanner}>
              <Text style={styles.errorText}>✕ {errorMsg}</Text>
            </View>
          )}
        </Card>

        <Card>
          <Text style={styles.sectionTitle}>Payment History</Text>
          {payments.length === 0 ? (
            <Text style={styles.emptyText}>No payments recorded yet.</Text>
          ) : (
            payments.map((p, idx) => (
              <View key={idx} style={styles.historyItem}>
                <View>
                  <Text style={styles.receiptNo}>{p.receiptNo || `PAY-${p._id.slice(-6)}`}</Text>
                  <Text style={styles.payDate}>
                    {new Date(p.verifiedAt || p.createdAt).toLocaleDateString()} • {p.mode?.toUpperCase()}
                  </Text>
                </View>
                <View style={styles.rightAlign}>
                  <Text style={styles.payAmount}>₹{p.amount}</Text>
                  <Text style={[styles.statusBadge, p.status === 'captured' ? styles.statusPaid : styles.statusPending]}>
                    {p.status}
                  </Text>
                  {Platform.OS === 'web' && p.receiptId && (
                    <TouchableOpacity onPress={() => handleViewReceipt(p.receiptId)}>
                      <Text style={styles.viewPdfLink}>View PDF</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            ))
          )}
        </Card>

        <Footer />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f3f4f6' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  scroll: { padding: 16 },
  summaryCard: { backgroundColor: '#1e3a8a', padding: 20 },
  summaryTitle: { fontSize: 14, color: '#bfdbfe', fontWeight: '500' },
  balanceText: { fontSize: 32, fontWeight: '800', color: '#ffffff', marginVertical: 6 },
  breakdownRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4, marginBottom: 12 },
  breakdownText: { fontSize: 13, color: '#e0e7ff' },
  payBox: { marginTop: 4 },
  amountLabel: { fontSize: 12, color: '#bfdbfe', marginBottom: 4, fontWeight: '600' },
  amountInput: { marginBottom: 8 },
  payBtn: { backgroundColor: '#22c55e', marginTop: 4 },
  successBanner: { marginTop: 10, padding: 10, backgroundColor: '#ecfdf5', borderRadius: 8 },
  successText: { color: '#065f46', fontSize: 12, fontWeight: '600' },
  errorBanner: { marginTop: 10, padding: 10, backgroundColor: '#fef2f2', borderRadius: 8 },
  errorText: { color: '#991b1b', fontSize: 12, fontWeight: '600' },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: '#111827', marginBottom: 12 },
  emptyText: { fontSize: 13, color: '#9ca3af', fontStyle: 'italic', paddingVertical: 6 },
  historyItem: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#f3f4f6' },
  receiptNo: { fontSize: 14, fontWeight: '600', color: '#111827' },
  payDate: { fontSize: 12, color: '#6b7280', marginTop: 2 },
  rightAlign: { alignItems: 'flex-end' },
  payAmount: { fontSize: 15, fontWeight: '700', color: '#111827' },
  statusBadge: { fontSize: 11, fontWeight: '600', textTransform: 'uppercase', marginTop: 2 },
  statusPaid: { color: '#16a34a' },
  statusPending: { color: '#d97706' },
  viewPdfLink: { fontSize: 12, fontWeight: '600', color: '#2563eb', marginTop: 4 },
});
