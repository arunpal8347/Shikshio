import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  TextInput,
} from 'react-native';
import { apiClient } from '../services/api.js';
import { useAuth } from '../context/AuthContext.js';
import { useTheme } from '../context/ThemeContext.js';
import { Header } from '../components/Header.js';
import { Card } from '../components/Card.js';
import { Input } from '../components/Input.js';
import { Button } from '../components/Button.js';
import { Footer } from '../components/Footer.js';

export function ExamsManageScreen() {
  const { user } = useAuth();
  const { colors } = useTheme();
  const isAdmin = user?.role === 'school_admin';

  const [exams, setExams] = useState([]);
  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [students, setStudents] = useState([]);
  const [selectedExamId, setSelectedExamId] = useState('');
  const [selectedSubjectId, setSelectedSubjectId] = useState('');
  const [marksMap, setMarksMap] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [newExamName, setNewExamName] = useState('');
  const [newExamClassId, setNewExamClassId] = useState('');

  const loadInitial = async () => {
    try {
      const [exRes, clsRes, subRes] = await Promise.all([
        apiClient.get('/exams'),
        apiClient.get('/academics/classes'),
        apiClient.get('/academics/subjects'),
      ]);
      const exList = exRes.data.data || [];
      const clsList = clsRes.data.data || [];
      const subList = subRes.data.data || [];
      setExams(exList);
      setClasses(clsList);
      setSubjects(subList);
      if (exList.length > 0 && !selectedExamId) setSelectedExamId(exList[0]._id);
      if (clsList.length > 0 && !newExamClassId) setNewExamClassId(clsList[0]._id);
      if (subList.length > 0 && !selectedSubjectId) setSelectedSubjectId(subList[0]._id);
    } catch (err) {
      console.error('Failed to load exams', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInitial();
  }, []);

  useEffect(() => {
    if (!selectedExamId) return;
    const examObj = exams.find((e) => e._id === selectedExamId);
    const clsId = examObj?.classId?._id || examObj?.classId;
    if (!clsId) return;

    async function loadMarksAndStudents() {
      try {
        const [stuRes, markRes] = await Promise.all([
          apiClient.get(`/students?classId=${clsId}&limit=100`),
          apiClient.get(`/exams/${selectedExamId}/marks${selectedSubjectId ? `?subjectId=${selectedSubjectId}` : ''}`),
        ]);
        const stuList = stuRes.data.data || [];
        setStudents(stuList);
        const existing = {};
        for (const m of markRes.data.data || []) {
          const sid = m.studentId?._id || m.studentId;
          existing[sid] = String(m.marksObtained ?? '');
        }
        setMarksMap(existing);
      } catch (err) {
        console.error('Failed to load exam students', err);
      }
    }
    loadMarksAndStudents();
  }, [selectedExamId, selectedSubjectId, exams]);

  const createExam = async () => {
    if (!newExamName.trim() || !newExamClassId) return;
    try {
      const nowIso = new Date().toISOString();
      const endIso = new Date(Date.now() + 7 * 86400000).toISOString();
      await apiClient.post('/exams', {
        name: newExamName.trim(),
        classId: newExamClassId,
        startDate: nowIso,
        endDate: endIso,
      });
      setNewExamName('');
      await loadInitial();
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'Unable to create exam');
    }
  };

  const saveMarks = async () => {
    if (!selectedExamId || !selectedSubjectId) return;
    const payloadMarks = Object.entries(marksMap)
      .filter(([, val]) => val !== '' && !isNaN(Number(val)))
      .map(([studentId, val]) => ({
        studentId,
        marksObtained: Math.min(100, Math.max(0, Number(val))),
        maxMarks: 100,
      }));

    if (payloadMarks.length === 0) {
      Alert.alert('Notice', 'Enter marks for at least one student.');
      return;
    }

    setSaving(true);
    try {
      await apiClient.post('/exams/marks', {
        examId: selectedExamId,
        subjectId: selectedSubjectId,
        marks: payloadMarks,
      });
      Alert.alert('Saved', 'Marks updated successfully.');
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'Failed to save marks');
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
      <Header title="Exams & Marks Entry" />
      <ScrollView contentContainerStyle={styles.scroll}>
        {isAdmin && (
          <Card style={{ marginBottom: 14 }}>
            <Text style={[styles.title, { color: colors.text }]}>Create New Exam</Text>
            <Input label="Exam Title" value={newExamName} onChangeText={setNewExamName} placeholder="e.g. Unit Test 2" />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
              {classes.map((c) => (
                <TouchableOpacity
                  key={c._id}
                  onPress={() => setNewExamClassId(c._id)}
                  style={[styles.chip, newExamClassId === c._id && styles.chipActive]}
                >
                  <Text style={[styles.chipText, newExamClassId === c._id && styles.chipTextActive]}>{c.name}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <Button title="+ Create Exam" onPress={createExam} />
          </Card>
        )}

        <Card>
          <Text style={[styles.title, { color: colors.text }]}>Upload / Edit Marks (Out of 100)</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
            {exams.map((ex) => (
              <TouchableOpacity
                key={ex._id}
                onPress={() => setSelectedExamId(ex._id)}
                style={[styles.chip, selectedExamId === ex._id && styles.chipActive]}
              >
                <Text style={[styles.chipText, selectedExamId === ex._id && styles.chipTextActive]}>
                  {ex.name} ({ex.classId?.name || ''})
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
            {subjects.map((sub) => (
              <TouchableOpacity
                key={sub._id}
                onPress={() => setSelectedSubjectId(sub._id)}
                style={[styles.chip, selectedSubjectId === sub._id && styles.chipActive]}
              >
                <Text style={[styles.chipText, selectedSubjectId === sub._id && styles.chipTextActive]}>{sub.name}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          {students.map((s) => (
            <View key={s._id} style={[styles.markRow, { borderBottomColor: colors.border }]}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 13, fontWeight: '700', color: colors.text }}>{s.name}</Text>
                <Text style={{ fontSize: 11, color: colors.subtext }}>{s.admissionNo}</Text>
              </View>
              <TextInput
                value={marksMap[s._id] ?? ''}
                onChangeText={(txt) => setMarksMap((prev) => ({ ...prev, [s._id]: txt }))}
                keyboardType="numeric"
                placeholder="0-100"
                style={[styles.markInput, { color: colors.text, borderColor: colors.border }]}
              />
            </View>
          ))}

          {students.length > 0 && (
            <Button title="Save Marks" onPress={saveMarks} loading={saving} style={{ marginTop: 12 }} />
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
  title: { fontSize: 15, fontWeight: '700', marginBottom: 10 },
  chip: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 12, backgroundColor: '#e5e7eb', marginRight: 6 },
  chipActive: { backgroundColor: '#1e3a8a' },
  chipText: { fontSize: 11, fontWeight: '700', color: '#374151' },
  chipTextActive: { color: '#ffffff' },
  markRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1 },
  markInput: { width: 72, borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6, textAlign: 'center', fontWeight: '700' },
});
