import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  RefreshControl,
} from 'react-native';
import { apiClient } from '../services/api.js';
import { useAuth } from '../context/AuthContext.js';
import { useTheme } from '../context/ThemeContext.js';
import { Header } from '../components/Header.js';
import { Card } from '../components/Card.js';
import { Input } from '../components/Input.js';
import { Button } from '../components/Button.js';
import { Footer } from '../components/Footer.js';

export function AdminFeesScreen() {
  const { user } = useAuth();
  const { colors } = useTheme();
  const isAdmin = user?.role === 'school_admin';

  const [tab, setTab] = useState('collect');
  const [students, setStudents] = useState([]);
  const [receipts, setReceipts] = useState([]);
  const [reports, setReports] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [amount, setAmount] = useState('');
  const [mode, setMode] = useState('cash');
  const [reference, setReference] = useState('');
  const [saving, setSaving] = useState(false);

  const [headName, setHeadName] = useState('');

  const loadAll = async () => {
    try {
      const [stuRes, recRes, repRes] = await Promise.all([
        apiClient.get('/students?limit=50'),
        apiClient.get('/fees/receipts?limit=25'),
        apiClient.get('/fees/reports'),
      ]);
      const stuList = stuRes.data.data || [];
      setStudents(stuList);
      setReceipts(recRes.data.data || []);
      setReports(repRes.data.data || null);
      if (!selectedStudentId && stuList.length > 0) setSelectedStudentId(stuList[0]._id);
    } catch (err) {
      console.error('Failed to load fees data', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const recordOfflinePayment = async () => {
    const num = Number(amount);
    if (!selectedStudentId || !num || num <= 0) {
      Alert.alert('Validation', 'Select a student and enter a positive amount.');
      return;
    }
    setSaving(true);
    try {
      const res = await apiClient.post('/fees/pay/offline', {
        studentId: selectedStudentId,
        amount: num,
        mode,
        reference: reference.trim(),
      });
      Alert.alert('Success', `Receipt ${res.data?.data?.receipt?.receiptNo || ''} generated!`);
      setAmount('');
      setReference('');
      await loadAll();
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'Payment failed');
    } finally {
      setSaving(false);
    }
  };

  const addFeeHead = async () => {
    if (!headName.trim()) return;
    try {
      await apiClient.post('/fees/heads', { name: headName.trim(), type: 'tuition' });
      setHeadName('');
      Alert.alert('Created', 'Fee head added.');
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'Failed');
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
      <Header title="Fees & Receipts" />
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadAll(); }} />
        }
      >
        <View style={styles.tabs}>
          {['collect', 'receipts', ...(isAdmin ? ['setup'] : [])].map((t) => (
            <TouchableOpacity
              key={t}
              onPress={() => setTab(t)}
              style={[styles.tabBtn, tab === t && styles.tabActive]}
            >
              <Text style={[styles.tabText, tab === t && styles.tabTextActive]}>{t.toUpperCase()}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {reports && (
          <Card style={{ marginBottom: 12, backgroundColor: '#1e3a8a' }}>
            <Text style={{ color: '#bfdbfe', fontSize: 12, fontWeight: '600' }}>Total Collections</Text>
            <Text style={{ color: '#ffffff', fontSize: 24, fontWeight: '800', marginTop: 4 }}>
              ₹{Number(reports.totalCollections || 0).toLocaleString('en-IN')}
            </Text>
          </Card>
        )}

        {tab === 'collect' && (
          <Card>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Record Offline Fee Payment</Text>
            <Text style={{ fontSize: 12, color: colors.subtext, marginBottom: 6 }}>Select Student</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
              {students.map((s) => (
                <TouchableOpacity
                  key={s._id}
                  onPress={() => setSelectedStudentId(s._id)}
                  style={[styles.chip, selectedStudentId === s._id && styles.tabActive]}
                >
                  <Text style={[styles.chipText, selectedStudentId === s._id && styles.tabTextActive]}>
                    {s.name} ({s.admissionNo})
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <Input label="Amount (INR) *" value={amount} onChangeText={setAmount} keyboardType="numeric" placeholder="e.g. 2500" />
            <View style={styles.modeRow}>
              {['cash', 'upi', 'bank_transfer', 'cheque'].map((m) => (
                <TouchableOpacity
                  key={m}
                  onPress={() => setMode(m)}
                  style={[styles.chip, mode === m && styles.tabActive]}
                >
                  <Text style={[styles.chipText, mode === m && styles.tabTextActive]}>{m.toUpperCase()}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <Input label="Reference / Note" value={reference} onChangeText={setReference} placeholder="UPI ref / Receipt note" />
            <Button title="Collect Fee & Issue Receipt" onPress={recordOfflinePayment} loading={saving} />
          </Card>
        )}

        {tab === 'receipts' &&
          receipts.map((r) => (
            <Card key={r._id} style={{ marginBottom: 10 }}>
              <View style={styles.rowBetween}>
                <View>
                  <Text style={[styles.sectionTitle, { color: colors.text, marginBottom: 2 }]}>{r.studentName}</Text>
                  <Text style={{ fontSize: 12, color: colors.subtext }}>
                    {r.receiptNo} • {r.admissionNo} • {r.mode?.toUpperCase()}
                  </Text>
                </View>
                <Text style={{ fontSize: 16, fontWeight: '800', color: '#16a34a' }}>
                  ₹{Number(r.amount).toLocaleString('en-IN')}
                </Text>
              </View>
            </Card>
          ))}

        {tab === 'setup' && isAdmin && (
          <Card>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Add Fee Head</Text>
            <Input label="Fee Head Name" value={headName} onChangeText={setHeadName} placeholder="e.g. Tuition Fee" />
            <Button title="Create Fee Head" onPress={addFeeHead} />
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
  tabs: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  tabBtn: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, backgroundColor: '#e5e7eb' },
  tabActive: { backgroundColor: '#1e3a8a' },
  tabText: { fontSize: 11, fontWeight: '700', color: '#374151' },
  tabTextActive: { color: '#ffffff' },
  sectionTitle: { fontSize: 15, fontWeight: '700', marginBottom: 10 },
  chip: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 12, backgroundColor: '#e5e7eb', marginRight: 6 },
  chipText: { fontSize: 11, fontWeight: '700', color: '#374151' },
  modeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
