import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl, TouchableOpacity, ActivityIndicator } from 'react-native';
import { apiClient } from '../services/api.js';
import { useTheme } from '../context/ThemeContext.js';
import { Header } from '../components/Header.js';
import { Card } from '../components/Card.js';
import { Footer } from '../components/Footer.js';

const ADMIN_MODULES = [
  { key: 'AdminStudents', icon: '🎓', label: 'Students' },
  { key: 'AdminTeachers', icon: '🧑‍🏫', label: 'Faculty' },
  { key: 'AdminAcademics', icon: '📚', label: 'Academics & Class' },
  { key: 'Attendance', icon: '📅', label: 'Attendance' },
  { key: 'ExamsManage', icon: '📝', label: 'Exams & Marks' },
  { key: 'Homework', icon: '📖', label: 'Homework & MCQ' },
  { key: 'AdminFees', icon: '💳', label: 'Fees & Receipts' },
  { key: 'Salary', icon: '💼', label: 'Salary & Payroll' },
  { key: 'Library', icon: '🏛️', label: 'Library' },
  { key: 'Notices', icon: '📢', label: 'Notice Board' },
  { key: 'AdminRazorpay', icon: '⚙️', label: 'Razorpay Keys' },
  { key: 'AdminSubscription', icon: '🧾', label: 'ERP Receipts' },
  { key: 'AdminSettings', icon: '🏫', label: 'School Profile' },
];

export function AdminDashboardScreen({ navigation }) {
  const { colors } = useTheme();
  const [data, setData] = useState(null);
  const [neverLoggedIn, setNeverLoggedIn] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = async () => {
    try {
      const [dashRes, nliRes] = await Promise.all([
        apiClient.get('/dashboard'),
        apiClient.get('/users/never-logged-in').catch(() => ({ data: { data: [] } })),
      ]);
      setData(dashRes.data.data || {});
      setNeverLoggedIn(nliRes.data.data || []);
    } catch (err) {
      console.error('Failed to load admin dashboard', err);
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
  const todayAtt = metrics.studentAttendanceToday || {};
  const feeMetrics = metrics.fees || {};
  const notices = data?.recentNotices || [];

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <Header title="School Admin" />
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadData(); }} />
        }
      >
        <View style={styles.statsRow}>
          <Card style={styles.statBox}>
            <Text style={[styles.statValue, { color: colors.primary }]}>{metrics.totalStudents ?? 0}</Text>
            <Text style={[styles.statLabel, { color: colors.subtext }]}>Students</Text>
          </Card>
          <Card style={styles.statBox}>
            <Text style={[styles.statValue, { color: '#059669' }]}>{metrics.totalTeachers ?? 0}</Text>
            <Text style={[styles.statLabel, { color: colors.subtext }]}>Teachers</Text>
          </Card>
        </View>

        <View style={styles.statsRow}>
          <Card style={styles.statBox}>
            <Text style={[styles.statValue, { color: '#0284c7' }]}>
              {todayAtt.present ?? 0}/{todayAtt.total ?? 0}
            </Text>
            <Text style={[styles.statLabel, { color: colors.subtext }]}>Today Present</Text>
          </Card>
          <Card style={styles.statBox}>
            <Text style={[styles.statValue, { color: '#16a34a' }]}>
              ₹{Number(feeMetrics.totalCollected ?? 0).toLocaleString('en-IN')}
            </Text>
            <Text style={[styles.statLabel, { color: colors.subtext }]}>Fee Collected</Text>
          </Card>
        </View>

        {neverLoggedIn.length > 0 && (
          <Card style={[styles.alertCard, { borderColor: '#f59e0b' }]}>
            <Text style={[styles.alertTitle, { color: '#b45309' }]}>
              {neverLoggedIn.length} Account(s) Never Logged In
            </Text>
            <Text style={[styles.alertMeta, { color: colors.subtext }]}>
              Default passwords expire automatically if unused. Remind staff & families to sign in.
            </Text>
          </Card>
        )}

        <Card>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>All School Modules</Text>
          <View style={styles.moduleGrid}>
            {ADMIN_MODULES.map((m) => (
              <TouchableOpacity
                key={m.key}
                onPress={() => navigation.navigate(m.key)}
                style={[styles.moduleBtn, { backgroundColor: colors.bg, borderColor: colors.border }]}
              >
                <Text style={styles.moduleIcon}>{m.icon}</Text>
                <Text style={[styles.moduleLabel, { color: colors.text }]} numberOfLines={2}>
                  {m.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </Card>

        {notices.length > 0 && (
          <Card>
            <View style={styles.rowBetween}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Recent Notices</Text>
              <TouchableOpacity onPress={() => navigation.navigate('Notices')}>
                <Text style={{ fontSize: 12, fontWeight: '600', color: colors.primary }}>Manage</Text>
              </TouchableOpacity>
            </View>
            {notices.slice(0, 3).map((n) => (
              <View key={n._id} style={[styles.noticeItem, { borderBottomColor: colors.border }]}>
                <Text style={[styles.noticeTitle, { color: colors.text }]}>{n.title}</Text>
                <Text style={{ fontSize: 11, color: colors.subtext }}>{n.priority?.toUpperCase()}</Text>
              </View>
            ))}
          </Card>
        )}

        <Footer />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  scroll: { padding: 16 },
  statsRow: { flexDirection: 'row', gap: 12, marginBottom: 12 },
  statBox: { flex: 1, alignItems: 'center', paddingVertical: 14 },
  statValue: { fontSize: 20, fontWeight: '800' },
  statLabel: { fontSize: 12, marginTop: 4, fontWeight: '600' },
  alertCard: { marginBottom: 12, borderWidth: 1 },
  alertTitle: { fontSize: 13, fontWeight: '700' },
  alertMeta: { fontSize: 11, marginTop: 3 },
  sectionTitle: { fontSize: 15, fontWeight: '700', marginBottom: 12 },
  moduleGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  moduleBtn: {
    width: '48%',
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 10,
    alignItems: 'center',
  },
  moduleIcon: { fontSize: 22, marginBottom: 6 },
  moduleLabel: { fontSize: 12, fontWeight: '700', textAlign: 'center' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  noticeItem: { paddingVertical: 8, borderBottomWidth: 1 },
  noticeTitle: { fontSize: 13, fontWeight: '600' },
});
