import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  ActivityIndicator,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { apiClient } from '../services/api.js';
import { useAuth } from '../context/AuthContext.js';
import { useTheme } from '../context/ThemeContext.js';
import { Header } from '../components/Header.js';
import { Card } from '../components/Card.js';
import { Input } from '../components/Input.js';
import { Button } from '../components/Button.js';
import { Footer } from '../components/Footer.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MODES = ['bank_transfer', 'upi', 'cash', 'cheque'];

export function SalaryScreen() {
  const { user } = useAuth();
  const { colors } = useTheme();
  const canManage = user?.role === 'school_admin' || user?.role === 'accountant';

  const [slips, setSlips] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [showForm, setShowForm] = useState(false);
  const [teacherId, setTeacherId] = useState('');
  const [month, setMonth] = useState(String(new Date().getMonth() + 1));
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [baseAmount, setBaseAmount] = useState('35000');
  const [bonus, setBonus] = useState('0');
  const [deductions, setDeductions] = useState('0');
  const [mode, setMode] = useState('bank_transfer');
  const [reference, setReference] = useState('');
  const [saving, setSaving] = useState(false);

  const loadData = async () => {
    try {
      if (canManage) {
        const [salRes, tchRes] = await Promise.all([
          apiClient.get('/salary'),
          apiClient.get('/teachers'),
        ]);
        setSlips(salRes.data.data || []);
        const tList = tchRes.data.data || [];
        setTeachers(tList);
        if (!teacherId && tList.length > 0) setTeacherId(tList[0]._id);
      } else {
        const res = await apiClient.get('/salary/my-slips');
        setSlips(res.data.data || []);
      }
    } catch (err) {
      console.error('Failed to load salary slips', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleMarkSalary = async () => {
    if (!teacherId) return Alert.alert('Validation', 'Select a teacher first.');
    const m = Number(month);
    const y = Number(year);
    const base = Number(baseAmount);
    if (!m || m < 1 || m > 12 || !y || Number.isNaN(base) || base < 0) {
      return Alert.alert('Validation', 'Enter valid month (1-12), year, and base amount.');
    }

    setSaving(true);
    try {
      await apiClient.post('/salary/mark', {
        teacherId,
        month: m,
        year: y,
        baseAmount: base,
        bonus: Number(bonus) || 0,
        deductions: Number(deductions) || 0,
        status: 'paid',
        mode,
        reference: reference.trim(),
      });
      Alert.alert('Success', 'Salary marked as paid!');
      setShowForm(false);
      setReference('');
      loadData();
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'Failed to mark salary');
    } finally {
      setSaving(false);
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
      <Header title={canManage ? 'Faculty Salary & Payroll' : 'My Salary Slips'} />
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadData(); }} />
        }
      >
        {canManage && (
          <View style={{ marginBottom: 12 }}>
            <Button
              title={showForm ? 'Cancel' : '+ Mark Monthly Salary'}
              variant={showForm ? 'outline' : 'primary'}
              onPress={() => setShowForm((v) => !v)}
            />
          </View>
        )}

        {canManage && showForm && (
          <Card>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Mark Salary Paid</Text>
            <Text style={[styles.label, { color: colors.subtext }]}>Select Teacher</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
              {teachers.map((t) => (
                <TouchableOpacity
                  key={t._id}
                  onPress={() => setTeacherId(t._id)}
                  style={[styles.pill, teacherId === t._id && styles.pillActive]}
                >
                  <Text style={[styles.pillText, teacherId === t._id && styles.pillTextActive]}>
                    {t.name} ({t.employeeId || 'Staff'})
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <View style={styles.row}>
              <View style={{ flex: 1, marginRight: 8 }}>
                <Input label="Month (1-12)" value={month} onChangeText={setMonth} keyboardType="numeric" />
              </View>
              <View style={{ flex: 1 }}>
                <Input label="Year" value={year} onChangeText={setYear} keyboardType="numeric" />
              </View>
            </View>

            <Input label="Base Salary (₹)" value={baseAmount} onChangeText={setBaseAmount} keyboardType="numeric" />
            <View style={styles.row}>
              <View style={{ flex: 1, marginRight: 8 }}>
                <Input label="Bonus (₹)" value={bonus} onChangeText={setBonus} keyboardType="numeric" />
              </View>
              <View style={{ flex: 1 }}>
                <Input label="Deductions (₹)" value={deductions} onChangeText={setDeductions} keyboardType="numeric" />
              </View>
            </View>

            <Text style={[styles.label, { color: colors.subtext }]}>Payment Mode</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
              {MODES.map((m) => (
                <TouchableOpacity
                  key={m}
                  onPress={() => setMode(m)}
                  style={[styles.pill, mode === m && styles.pillActive]}
                >
                  <Text style={[styles.pillText, mode === m && styles.pillTextActive]}>
                    {m.replace('_', ' ').toUpperCase()}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <Input label="Reference / UTR (Optional)" value={reference} onChangeText={setReference} placeholder="UTR123456" />
            <Button title="Save Salary Slip" onPress={handleMarkSalary} loading={saving} />
          </Card>
        )}

        {slips.length === 0 ? (
          <Card>
            <Text style={styles.emptyText}>No salary records found.</Text>
          </Card>
        ) : (
          slips.map((s) => (
            <Card key={s._id} style={styles.slipCard}>
              <View style={styles.rowBetween}>
                <View>
                  {canManage && (
                    <Text style={[styles.teacherName, { color: colors.text }]}>
                      {s.teacherId?.name || 'Teacher'} {s.teacherId?.employeeId ? `(${s.teacherId.employeeId})` : ''}
                    </Text>
                  )}
                  <Text style={[styles.periodText, { color: colors.text }]}>
                    {MONTHS[(s.month || 1) - 1]} {s.year}
                  </Text>
                </View>
                <Text style={[styles.badge, s.status === 'paid' ? styles.badgePaid : styles.badgePending]}>
                  {(s.status || 'pending').toUpperCase()}
                </Text>
              </View>

              <Text style={styles.netAmount}>₹{Number(s.netAmount || 0).toLocaleString('en-IN')}</Text>
              <Text style={[styles.breakdown, { color: colors.subtext }]}>
                Base: ₹{s.baseAmount} • Bonus: ₹{s.bonus || 0} • Deductions: ₹{s.deductions || 0}
              </Text>
              {s.reference ? (
                <Text style={[styles.meta, { color: colors.subtext }]}>
                  Mode: {(s.mode || '').toUpperCase()} • Ref: {s.reference}
                </Text>
              ) : null}
            </Card>
          ))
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
  sectionTitle: { fontSize: 16, fontWeight: '700', marginBottom: 12 },
  label: { fontSize: 12, fontWeight: '600', marginBottom: 6 },
  row: { flexDirection: 'row' },
  pill: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, backgroundColor: '#e5e7eb', marginRight: 8 },
  pillActive: { backgroundColor: '#1e3a8a' },
  pillText: { fontSize: 12, fontWeight: '600', color: '#374151' },
  pillTextActive: { color: '#ffffff' },
  emptyText: { fontSize: 13, color: '#9ca3af', textAlign: 'center', paddingVertical: 20 },
  slipCard: { marginBottom: 10 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  teacherName: { fontSize: 14, fontWeight: '700', marginBottom: 2 },
  periodText: { fontSize: 15, fontWeight: '700' },
  badge: { fontSize: 10, fontWeight: '800', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  badgePaid: { backgroundColor: '#dcfce7', color: '#166534' },
  badgePending: { backgroundColor: '#fef3c7', color: '#92400e' },
  netAmount: { fontSize: 22, fontWeight: '800', color: '#1e3a8a', marginTop: 8 },
  breakdown: { fontSize: 12, marginTop: 4 },
  meta: { fontSize: 11, marginTop: 4 },
});
