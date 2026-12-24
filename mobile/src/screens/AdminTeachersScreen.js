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
import { useTheme } from '../context/ThemeContext.js';
import { Header } from '../components/Header.js';
import { Card } from '../components/Card.js';
import { Input } from '../components/Input.js';
import { Button } from '../components/Button.js';
import { Footer } from '../components/Footer.js';

export function AdminTeachersScreen() {
  const { colors } = useTheme();
  const [teachers, setTeachers] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);

  const [employeeId, setEmployeeId] = useState('');
  const [name, setName] = useState('');
  const [dob, setDob] = useState('1988-06-15');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [qualification, setQualification] = useState('');
  const [address, setAddress] = useState('');

  const fetchTeachers = async (q = search) => {
    try {
      const res = await apiClient.get(`/teachers?limit=100${q ? `&search=${encodeURIComponent(q)}` : ''}`);
      setTeachers(res.data.data || []);
    } catch (err) {
      console.error('Failed to load teachers', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchTeachers();
  }, []);

  const openAdd = async () => {
    setEditingId(null);
    setName('');
    setDob('1988-06-15');
    setMobile('');
    setEmail('');
    setQualification('');
    setAddress('');
    try {
      const res = await apiClient.get('/teachers/next-employee-id');
      setEmployeeId(res.data?.data?.nextEmployeeId || '');
    } catch {
      setEmployeeId('');
    }
    setShowForm(true);
  };

  const openEdit = (t) => {
    setEditingId(t._id);
    setEmployeeId(t.employeeId || '');
    setName(t.name || '');
    setDob(t.dob ? new Date(t.dob).toISOString().slice(0, 10) : '1988-06-15');
    setMobile(t.mobile || '');
    setEmail(t.email || '');
    setQualification(t.qualification || '');
    setAddress(t.address || '');
    setShowForm(true);
  };

  const handleSave = async () => {
    if (!name.trim() || !/^\d{10}$/.test(mobile.trim())) {
      Alert.alert('Validation', 'Teacher Name and 10-digit Mobile are required.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        employeeId: employeeId.trim(),
        name: name.trim(),
        dob,
        mobile: mobile.trim(),
        email: email.trim(),
        qualification: qualification.trim(),
        address: address.trim(),
      };
      if (editingId) {
        await apiClient.put(`/teachers/${editingId}`, payload);
        Alert.alert('Updated', 'Teacher updated successfully.');
      } else {
        await apiClient.post('/teachers', payload);
        Alert.alert('Created', 'Teacher account created.');
      }
      setShowForm(false);
      await fetchTeachers();
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'Unable to save teacher');
    } finally {
      setSaving(false);
    }
  };

  const handleMarkOut = async (t) => {
    try {
      await apiClient.post(`/teachers/${t._id}/mark-out`, { reason: 'resigned' });
      Alert.alert('Done', `${t.name} marked out.`);
      await fetchTeachers();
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
      <Header title="Faculty & Teachers" />
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchTeachers(); }} />
        }
      >
        <View style={styles.topRow}>
          <View style={{ flex: 1 }}>
            <Input
              placeholder="Search teacher / EMP ID..."
              value={search}
              onChangeText={(txt) => {
                setSearch(txt);
                fetchTeachers(txt);
              }}
            />
          </View>
          <TouchableOpacity onPress={showForm ? () => setShowForm(false) : openAdd} style={styles.addBtn}>
            <Text style={styles.addBtnText}>{showForm ? 'Close' : '+ Add'}</Text>
          </TouchableOpacity>
        </View>

        {showForm && (
          <Card style={{ marginBottom: 14 }}>
            <Text style={[styles.formTitle, { color: colors.text }]}>
              {editingId ? 'Edit Teacher' : 'Add Teacher'}
            </Text>
            <Input label="Employee ID" value={employeeId} onChangeText={setEmployeeId} placeholder="Auto" />
            <Input label="Full Name *" value={name} onChangeText={setName} />
            <Input label="DOB (YYYY-MM-DD) *" value={dob} onChangeText={setDob} />
            <Input label="Mobile (10 digits) *" value={mobile} onChangeText={setMobile} keyboardType="numeric" />
            <Input label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" />
            <Input label="Qualification" value={qualification} onChangeText={setQualification} />
            <Input label="Address" value={address} onChangeText={setAddress} />
            <Button title={editingId ? 'Save Changes' : 'Create Teacher'} onPress={handleSave} loading={saving} />
          </Card>
        )}

        {teachers.map((t) => (
          <Card key={t._id} style={styles.card}>
            <Text style={[styles.name, { color: colors.text }]}>{t.name}</Text>
            <Text style={{ fontSize: 12, color: colors.subtext }}>
              {t.employeeId} • {t.qualification || 'Faculty'} • {t.mobile}
            </Text>
            <View style={styles.actionRow}>
              <TouchableOpacity onPress={() => openEdit(t)} style={styles.smallBtn}>
                <Text style={styles.smallBtnText}>Edit</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => handleMarkOut(t)} style={[styles.smallBtn, { backgroundColor: '#fee2e2' }]}>
                <Text style={[styles.smallBtnText, { color: '#b91c1c' }]}>Mark Out</Text>
              </TouchableOpacity>
            </View>
          </Card>
        ))}

        <Footer />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  scroll: { padding: 16 },
  topRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', marginBottom: 8 },
  addBtn: { backgroundColor: '#1e3a8a', paddingHorizontal: 14, paddingVertical: 12, borderRadius: 10, marginTop: 2 },
  addBtnText: { color: '#ffffff', fontWeight: '700', fontSize: 13 },
  formTitle: { fontSize: 16, fontWeight: '700', marginBottom: 10 },
  card: { marginBottom: 10 },
  name: { fontSize: 15, fontWeight: '700' },
  actionRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  smallBtn: { backgroundColor: '#eff6ff', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
  smallBtnText: { fontSize: 12, fontWeight: '700', color: '#1d4ed8' },
});
