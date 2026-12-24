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

export function AdminStudentsScreen({ navigation }) {
  const { colors } = useTheme();
  const [students, setStudents] = useState([]);
  const [classes, setClasses] = useState([]);
  const [sections, setSections] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);

  const [admissionNo, setAdmissionNo] = useState('');
  const [name, setName] = useState('');
  const [dob, setDob] = useState('2012-05-10');
  const [gender, setGender] = useState('male');
  const [classId, setClassId] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [rollNo, setRollNo] = useState('');
  const [mobile, setMobile] = useState('');
  const [address, setAddress] = useState('');
  const [parentName, setParentName] = useState('');
  const [parentMobile, setParentMobile] = useState('');

  const fetchAll = async (q = search) => {
    try {
      const [stuRes, clsRes, secRes] = await Promise.all([
        apiClient.get(`/students?limit=100${q ? `&search=${encodeURIComponent(q)}` : ''}`),
        apiClient.get('/academics/classes'),
        apiClient.get('/academics/sections'),
      ]);
      const list = stuRes.data.data || [];
      setStudents(list);
      const clsList = clsRes.data.data || [];
      const secList = secRes.data.data || [];
      setClasses(clsList);
      setSections(secList);
      if (!classId && clsList.length > 0) {
        setClassId(clsList[0]._id);
        const s = secList.find((x) => (x.classId?._id || x.classId) === clsList[0]._id);
        if (s) setSectionId(s._id);
      }
    } catch (err) {
      console.error('Failed to load students', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchAll();
  }, []);

  const openAddForm = async () => {
    setEditingId(null);
    setName('');
    setDob('2012-05-10');
    setGender('male');
    setRollNo('');
    setMobile('');
    setAddress('');
    setParentName('');
    setParentMobile('');
    try {
      const res = await apiClient.get('/students/next-admission-no');
      setAdmissionNo(res.data?.data?.nextAdmissionNo || '');
    } catch {
      setAdmissionNo('');
    }
    setShowForm(true);
  };

  const openEditForm = (s) => {
    setEditingId(s._id);
    setAdmissionNo(s.admissionNo || '');
    setName(s.name || '');
    setDob(s.dob ? new Date(s.dob).toISOString().slice(0, 10) : '2012-05-10');
    setGender(s.gender || 'male');
    setClassId(s.classId?._id || s.classId || '');
    setSectionId(s.sectionId?._id || s.sectionId || '');
    setRollNo(s.rollNo || '');
    setMobile(s.mobile || '');
    setAddress(s.address || '');
    setShowForm(true);
  };

  const handleSave = async () => {
    if (!name.trim() || !classId || !sectionId || !/^\d{10}$/.test(mobile.trim())) {
      Alert.alert('Validation', 'Name, Class, Section, and 10-digit Mobile are required.');
      return;
    }
    setSaving(true);
    try {
      if (editingId) {
        await apiClient.put(`/students/${editingId}`, {
          name: name.trim(),
          dob,
          gender,
          classId,
          sectionId,
          rollNo: rollNo.trim(),
          mobile: mobile.trim(),
          address: address.trim(),
        });
        Alert.alert('Updated', 'Student details updated.');
      } else {
        if (!parentName.trim() || !/^\d{10}$/.test(parentMobile.trim())) {
          Alert.alert('Validation', 'Parent Name and 10-digit Parent Mobile are required.');
          setSaving(false);
          return;
        }
        await apiClient.post('/students', {
          admissionNo: admissionNo.trim(),
          name: name.trim(),
          dob,
          gender,
          classId,
          sectionId,
          rollNo: rollNo.trim(),
          mobile: mobile.trim(),
          address: address.trim(),
          parentName: parentName.trim(),
          parentMobile: parentMobile.trim(),
        });
        Alert.alert('Created', 'Student & parent accounts created.');
      }
      setShowForm(false);
      await fetchAll();
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'Unable to save student');
    } finally {
      setSaving(false);
    }
  };

  const handleMarkOut = async (s) => {
    try {
      await apiClient.post(`/students/${s._id}/mark-out`, { reason: 'left_school' });
      Alert.alert('Done', `${s.name} marked inactive.`);
      await fetchAll();
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'Failed to mark out');
    }
  };

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.bg }]}>
        <ActivityIndicator size="large" color="#1e3a8a" />
      </View>
    );
  }

  const classSections = sections.filter((sec) => (sec.classId?._id || sec.classId) === classId);

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <Header title="Students Manager" />
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchAll(); }} />
        }
      >
        <View style={styles.topActions}>
          <View style={{ flex: 1 }}>
            <Input
              placeholder="Search name / admission no..."
              value={search}
              onChangeText={(txt) => {
                setSearch(txt);
                fetchAll(txt);
              }}
            />
          </View>
          <TouchableOpacity onPress={showForm ? () => setShowForm(false) : openAddForm} style={styles.addBtn}>
            <Text style={styles.addBtnText}>{showForm ? 'Close' : '+ Add'}</Text>
          </TouchableOpacity>
        </View>

        {showForm && (
          <Card style={{ marginBottom: 14 }}>
            <Text style={[styles.formTitle, { color: colors.text }]}>
              {editingId ? 'Edit Student' : 'New Student Admission'}
            </Text>
            {!editingId && (
              <Input label="Admission No" value={admissionNo} onChangeText={setAdmissionNo} placeholder="Auto" />
            )}
            <Input label="Full Name *" value={name} onChangeText={setName} placeholder="Student Name" />
            <Input label="Date of Birth (YYYY-MM-DD) *" value={dob} onChangeText={setDob} />
            <Input label="Student Mobile (10 digits) *" value={mobile} onChangeText={setMobile} keyboardType="numeric" />
            <Input label="Roll No" value={rollNo} onChangeText={setRollNo} />
            <Input label="Address" value={address} onChangeText={setAddress} />

            <Text style={[styles.label, { color: colors.text }]}>Class *</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
              {classes.map((c) => (
                <TouchableOpacity
                  key={c._id}
                  onPress={() => {
                    setClassId(c._id);
                    const first = sections.find((x) => (x.classId?._id || x.classId) === c._id);
                    setSectionId(first?._id || '');
                  }}
                  style={[styles.chip, classId === c._id && styles.chipActive]}
                >
                  <Text style={[styles.chipText, classId === c._id && styles.chipTextActive]}>{c.name}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <Text style={[styles.label, { color: colors.text }]}>Section *</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
              {classSections.map((sec) => (
                <TouchableOpacity
                  key={sec._id}
                  onPress={() => setSectionId(sec._id)}
                  style={[styles.chip, sectionId === sec._id && styles.chipActive]}
                >
                  <Text style={[styles.chipText, sectionId === sec._id && styles.chipTextActive]}>{sec.name}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            {!editingId && (
              <>
                <Input label="Parent Name *" value={parentName} onChangeText={setParentName} />
                <Input label="Parent Mobile (10 digits) *" value={parentMobile} onChangeText={setParentMobile} keyboardType="numeric" />
              </>
            )}

            <Button title={editingId ? 'Save Changes' : 'Create Student'} onPress={handleSave} loading={saving} />
          </Card>
        )}

        {students.map((s) => (
          <Card key={s._id} style={styles.itemCard}>
            <View style={styles.rowBetween}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.stuName, { color: colors.text }]}>{s.name}</Text>
                <Text style={{ fontSize: 12, color: colors.subtext }}>
                  {s.admissionNo} • {s.classId?.name || ''} {s.sectionId?.name || ''} • Roll {s.rollNo || '-'}
                </Text>
                <Text style={{ fontSize: 11, color: colors.subtext }}>
                  Mobile: {s.mobile} • Login: {s.userId?.loginId || s.mobile}
                </Text>
              </View>
            </View>
            <View style={styles.actionRow}>
              <TouchableOpacity onPress={() => openEditForm(s)} style={styles.smallBtn}>
                <Text style={styles.smallBtnText}>Edit</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => navigation.navigate('Fees', { studentId: s._id })}
                style={styles.smallBtn}
              >
                <Text style={styles.smallBtnText}>Fees</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => navigation.navigate('Results', { studentId: s._id })}
                style={styles.smallBtn}
              >
                <Text style={styles.smallBtnText}>Results</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => handleMarkOut(s)} style={[styles.smallBtn, { backgroundColor: '#fee2e2' }]}>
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
  topActions: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', marginBottom: 8 },
  addBtn: { backgroundColor: '#1e3a8a', paddingHorizontal: 14, paddingVertical: 12, borderRadius: 10, marginTop: 2 },
  addBtnText: { color: '#ffffff', fontWeight: '700', fontSize: 13 },
  formTitle: { fontSize: 16, fontWeight: '700', marginBottom: 10 },
  label: { fontSize: 12, fontWeight: '600', marginBottom: 6 },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 14, backgroundColor: '#e5e7eb', marginRight: 8 },
  chipActive: { backgroundColor: '#1e3a8a' },
  chipText: { fontSize: 12, fontWeight: '600', color: '#374151' },
  chipTextActive: { color: '#ffffff' },
  itemCard: { marginBottom: 10 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between' },
  stuName: { fontSize: 15, fontWeight: '700' },
  actionRow: { flexDirection: 'row', gap: 8, marginTop: 10, flexWrap: 'wrap' },
  smallBtn: { backgroundColor: '#eff6ff', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  smallBtnText: { fontSize: 12, fontWeight: '700', color: '#1d4ed8' },
});
