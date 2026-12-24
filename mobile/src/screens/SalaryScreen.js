import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl, ActivityIndicator } from 'react-native';
import { apiClient } from '../services/api.js';
import { Header } from '../components/Header.js';
import { Card } from '../components/Card.js';
import { Footer } from '../components/Footer.js';

export function SalaryScreen() {
  const [slips, setSlips] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadSlips = async () => {
    try {
      const res = await apiClient.get('/salary/my-slips');
      setSlips(res.data.data || []);
    } catch (err) {
      console.error('Failed to load salary slips', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadSlips();
  }, []);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#1e3a8a" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Header title="My Salary Slips" />
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadSlips(); }} />
        }
      >
        {slips.length === 0 ? (
          <Card>
            <Text style={styles.emptyText}>No salary slips posted yet.</Text>
          </Card>
        ) : (
          slips.map((s) => (
            <Card key={s._id} style={styles.slipCard}>
              <View style={styles.rowBetween}>
                <Text style={styles.period}>{s.month}/{s.year}</Text>
                <Text style={[styles.statusBadge, s.status === 'paid' ? styles.paid : styles.pending]}>
                  {s.status.toUpperCase()}
                </Text>
              </View>
              <Text style={styles.amount}>₹{(s.netAmount || 0).toLocaleString('en-IN')}</Text>
              <Text style={styles.breakdown}>
                Base: ₹{s.baseAmount || 0} • Bonus: ₹{s.bonus || 0} • Deductions: ₹{s.deductions || 0}
              </Text>
              {s.reference ? <Text style={styles.ref}>Ref: {s.reference}</Text> : null}
            </Card>
          ))
        )}
        <Footer />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f3f4f6' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  scroll: { padding: 16 },
  emptyText: { fontSize: 13, color: '#9ca3af', textAlign: 'center', paddingVertical: 16 },
  slipCard: { marginBottom: 12 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  period: { fontSize: 15, fontWeight: '700', color: '#111827' },
  amount: { fontSize: 22, fontWeight: '800', color: '#1e3a8a', marginVertical: 6 },
  breakdown: { fontSize: 12, color: '#4b5563' },
  ref: { fontSize: 11, color: '#9ca3af', marginTop: 4 },
  statusBadge: { fontSize: 10, fontWeight: '700', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  paid: { backgroundColor: '#dcfce7', color: '#166534' },
  pending: { backgroundColor: '#fef3c7', color: '#92400e' },
});

