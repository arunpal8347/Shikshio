import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl, TouchableOpacity, ActivityIndicator } from 'react-native';
import { apiClient } from '../services/api.js';
import { useTheme } from '../context/ThemeContext.js';
import { Header } from '../components/Header.js';
import { Card } from '../components/Card.js';
import { Footer } from '../components/Footer.js';

export function AccountantDashboardScreen({ navigation }) {
  const { colors } = useTheme();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = async () => {
    try {
      const res = await apiClient.get('/dashboard');
      setData(res.data.data || {});
    } catch (err) {
      console.error('Failed to load accountant dashboard', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.bg }]}>
        <ActivityIndicator size="large" color="#1e3a8a" />
      </View>
    );
  }

  const metrics = data?.metrics || {};
  const totalCollections = metrics.monthCollection ?? metrics.todayCollection ?? 0;
  const recentPayments = data?.recentPayments || [];

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <Header title="Accounts Portal" />
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadData(); }} />
        }
      >
        <Card style={styles.heroCard}>
          <Text style={styles.heroLabel}>Total Fee Collections</Text>
          <Text style={styles.heroValue}>₹{Number(totalCollections).toLocaleString('en-IN')}</Text>
        </Card>

        <Card>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Accountant Tools</Text>
          <View style={styles.grid}>
            <TouchableOpacity
              style={[styles.toolBtn, { backgroundColor: colors.bg, borderColor: colors.border }]}
              onPress={() => navigation.navigate('AdminFees')}
            >
              <Text style={styles.toolIcon}>💳</Text>
              <Text style={[styles.toolText, { color: colors.text }]}>Fees & Receipts</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.toolBtn, { backgroundColor: colors.bg, borderColor: colors.border }]}
              onPress={() => navigation.navigate('Salary')}
            >
              <Text style={styles.toolIcon}>💼</Text>
              <Text style={[styles.toolText, { color: colors.text }]}>Teacher Salary</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.toolBtn, { backgroundColor: colors.bg, borderColor: colors.border }]}
              onPress={() => navigation.navigate('Notices')}
            >
              <Text style={styles.toolIcon}>📢</Text>
              <Text style={[styles.toolText, { color: colors.text }]}>Notices</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.toolBtn, { backgroundColor: colors.bg, borderColor: colors.border }]}
              onPress={() => navigation.navigate('Library')}
            >
              <Text style={styles.toolIcon}>🏛️</Text>
              <Text style={[styles.toolText, { color: colors.text }]}>Library</Text>
            </TouchableOpacity>
          </View>
        </Card>

        <Card>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Recent Fee Payments</Text>
          {recentPayments.length === 0 ? (
            <Text style={{ fontSize: 13, color: colors.subtext, textAlign: 'center', paddingVertical: 14 }}>
              No recent payments recorded.
            </Text>
          ) : (
            recentPayments.slice(0, 8).map((p) => (
              <View key={p._id} style={[styles.payRow, { borderBottomColor: colors.border }]}>
                <View>
                  <Text style={{ fontSize: 14, fontWeight: '700', color: colors.text }}>
                    {p.studentId?.name || 'Student'} ({p.mode?.toUpperCase()})
                  </Text>
                  <Text style={{ fontSize: 11, color: colors.subtext }}>
                    {p.receiptNo || 'Receipt'} • {new Date(p.createdAt).toLocaleDateString()}
                  </Text>
                </View>
                <Text style={{ fontSize: 15, fontWeight: '800', color: '#16a34a' }}>
                  +₹{Number(p.amount).toLocaleString('en-IN')}
                </Text>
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
  heroCard: { backgroundColor: '#1e3a8a', alignItems: 'center', paddingVertical: 20, marginBottom: 12 },
  heroLabel: { color: '#bfdbfe', fontSize: 12, fontWeight: '600' },
  heroValue: { color: '#ffffff', fontSize: 28, fontWeight: '800', marginTop: 4 },
  sectionTitle: { fontSize: 15, fontWeight: '700', marginBottom: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  toolBtn: { width: '48%', borderWidth: 1, borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  toolIcon: { fontSize: 22, marginBottom: 6 },
  toolText: { fontSize: 12, fontWeight: '700' },
  payRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1 },
});
