import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator, RefreshControl, Share, Alert } from 'react-native';
import { apiClient } from '../services/api.js';
import { useTheme } from '../context/ThemeContext.js';
import { config } from '../config/env.js';
import { Header } from '../components/Header.js';
import { Card } from '../components/Card.js';
import { Button } from '../components/Button.js';
import { Footer } from '../components/Footer.js';

export function AdminSubscriptionScreen() {
  const { colors } = useTheme();
  const [subscription, setSubscription] = useState(null);
  const [payments, setPayments] = useState([]);
  const [totalPaid, setTotalPaid] = useState(0);
  const [issuer, setIssuer] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [curRes, payRes] = await Promise.all([
        apiClient.get('/subscription/current'),
        apiClient.get('/subscription/payments'),
      ]);
      setSubscription(curRes.data.data || null);
      setPayments(payRes.data.data?.payments || []);
      setTotalPaid(payRes.data.data?.totalPaid || 0);
      setIssuer(payRes.data.data?.issuer || null);
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'Unable to load ERP subscription receipts');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleShareReceiptSummary = async (p) => {
    const company = issuer?.parentCompany || config.APP_PARENT_COMPANY;
    const owner = issuer?.ownerName ? `\nOwner / Signatory: ${issuer.ownerName}` : '';
    const msg = [
      `${issuer?.appName || config.APP_NAME} Official Subscription Receipt`,
      `Receipt No: ${p.invoiceNumber}`,
      `Date: ${new Date(p.date).toLocaleDateString('en-IN')}`,
      `Plan: ${p.planName} (${p.durationDays} days)`,
      `Amount Paid: ₹${Number(p.amount).toLocaleString('en-IN')}`,
      `Transaction Ref: ${p.paymentRef || p.razorpayOrderId || 'N/A'}`,
      `Issued By: ${company}${owner}`,
      `Billing Email: ${issuer?.supportEmail || 'admin@shikshio.in'}`,
    ].join('\n');

    try {
      await Share.share({ message: msg, title: `Receipt ${p.invoiceNumber}` });
    } catch {
      Alert.alert(p.invoiceNumber, msg);
    }
  };

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.bg }]}>
        <ActivityIndicator size="large" color="#1e3a8a" />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <Header title="ERP Subscription" />
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadData(); }} />
        }
      >
        <Card style={{ marginBottom: 14 }}>
          <View style={styles.rowBetween}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>
              {subscription?.plan?.name || 'Annual Plan'}
            </Text>
            <View style={[styles.badge, { backgroundColor: subscription?.isExpired ? '#fee2e2' : '#dcfce7' }]}>
              <Text style={{ fontSize: 10, fontWeight: '800', color: subscription?.isExpired ? '#991b1b' : '#166534' }}>
                {subscription?.isExpired ? 'EXPIRED' : (subscription?.status || 'ACTIVE').toUpperCase()}
              </Text>
            </View>
          </View>
          <Text style={[styles.meta, { color: colors.subtext }]}>
            Valid Until: {subscription?.endsAt ? new Date(subscription.endsAt).toLocaleDateString('en-IN') : 'N/A'}
          </Text>
          <Text style={[styles.meta, { color: colors.subtext }]}>
            Total Paid to {issuer?.appName || config.APP_NAME}: ₹{Number(totalPaid).toLocaleString('en-IN')}
          </Text>
          <Text style={{ fontSize: 11, color: colors.subtext, marginTop: 6 }}>
            Issued By: {issuer?.parentCompany || config.APP_PARENT_COMPANY}
            {issuer?.ownerName ? ` (${issuer.ownerName})` : ''} • {issuer?.supportEmail || 'admin@shikshio.in'}
          </Text>
        </Card>

        <Card>
          <Text style={[styles.cardTitle, { color: colors.text, marginBottom: 8 }]}>Official Subscription Receipts</Text>
          {payments.length === 0 ? (
            <Text style={{ fontSize: 12, color: colors.subtext, paddingVertical: 12 }}>
              No subscription receipts recorded yet.
            </Text>
          ) : (
            payments.map((p) => (
              <View key={p._id} style={[styles.receiptRow, { borderBottomColor: colors.border }]}>
                <View style={styles.rowBetween}>
                  <Text style={{ fontSize: 13, fontWeight: '800', color: colors.text }}>{p.invoiceNumber}</Text>
                  <Text style={{ fontSize: 14, fontWeight: '800', color: '#059669' }}>
                    ₹{Number(p.amount).toLocaleString('en-IN')}
                  </Text>
                </View>
                <Text style={{ fontSize: 11, color: colors.subtext, marginTop: 2 }}>
                  {p.planName} • {String(p.type || '').toUpperCase()} • {new Date(p.date).toLocaleDateString('en-IN')}
                </Text>
                <Text style={{ fontSize: 11, color: colors.subtext, marginTop: 2, marginBottom: 8 }}>
                  Ref: {p.paymentRef || p.razorpayOrderId || 'N/A'}
                </Text>
                <Button title="Share / View Receipt Summary" size="sm" variant="outline" onPress={() => handleShareReceiptSummary(p)} />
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
  container: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  scroll: { padding: 16 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { fontSize: 16, fontWeight: '800' },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  meta: { fontSize: 12, marginTop: 4, fontWeight: '600' },
  receiptRow: { paddingVertical: 12, borderBottomWidth: 1 },
});
