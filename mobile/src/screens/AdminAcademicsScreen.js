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

export function AdminAcademicsScreen() {
  const { colors } = useTheme();
  const [tab, setTab] = useState('classes');
  const [classes, setClasses] = useState([]);
  const [sections, setSections] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [timetable, setTimetable] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [newClassName, setNewClassName] = useState('');
  const [newSectionName, setNewSectionName] = useState('');
  const [selectedClassId, setSelectedClassId] = useState('');
  const [newSubjectName, setNewSubjectName] = useState('');
  const [newSubjectCode, setNewSubjectCode] = useState('');

  const loadAll = async () => {
    try {
      const [clsRes, secRes, subRes, tchRes, ttRes] = await Promise.all([
        apiClient.get('/academics/classes'),
        apiClient.get('/academics/sections'),
        apiClient.get('/academics/subjects'),
        apiClient.get('/teachers?limit=100'),
        apiClient.get('/timetable'),
      ]);
      const clsList = clsRes.data.data || [];
      setClasses(clsList);
      setSections(secRes.data.data || []);
      setSubjects(subRes.data.data || []);
      setTeachers(tchRes.data.data || []);
      setTimetable(ttRes.data.data || []);
      if (!selectedClassId && clsList.length > 0) setSelectedClassId(clsList[0]._id);
    } catch (err) {
      console.error('Failed to load academics', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const createClass = async () => {
    if (!newClassName.trim()) return;
    try {
      await apiClient.post('/academics/classes', { name: newClassName.trim(), order: classes.length + 1 });
      setNewClassName('');
      await loadAll();
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'Failed to add class');
    }
  };

  const createSection = async () => {
    if (!newSectionName.trim() || !selectedClassId) return;
    try {
      await apiClient.post('/academics/sections', { name: newSectionName.trim(), classId: selectedClassId });
      setNewSectionName('');
      await loadAll();
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'Failed to add section');
    }
  };

  const createSubject = async () => {
    if (!newSubjectName.trim()) return;
    try {
      await apiClient.post('/academics/subjects', { name: newSubjectName.trim(), code: newSubjectCode.trim() });
      setNewSubjectName('');
      setNewSubjectCode('');
      await loadAll();
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'Failed to add subject');
    }
  };

  const assignClassTeacher = async (clsId, teacherId) => {
    try {
      await apiClient.put(`/academics/classes/${clsId}/teacher`, { classTeacherId: teacherId });
      Alert.alert('Assigned', 'Class teacher assigned.');
      await loadAll();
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
      <Header title="Academics & Timetable" />
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadAll(); }} />
        }
      >
        <View style={styles.tabs}>
          {['classes', 'sections', 'subjects', 'timetable'].map((t) => (
            <TouchableOpacity
              key={t}
              onPress={() => setTab(t)}
              style={[styles.tabBtn, tab === t && styles.tabActive]}
            >
              <Text style={[styles.tabText, tab === t && styles.tabTextActive]}>
                {t.toUpperCase()}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {tab === 'classes' && (
          <>
            <Card>
              <Input label="New Class Name" value={newClassName} onChangeText={setNewClassName} placeholder="e.g. Class 10" />
              <Button title="+ Add Class" onPress={createClass} />
            </Card>
            {classes.map((c) => (
              <Card key={c._id} style={{ marginTop: 10 }}>
                <Text style={[styles.itemTitle, { color: colors.text }]}>{c.name}</Text>
                <Text style={{ fontSize: 12, color: colors.subtext, marginBottom: 8 }}>
                  Class Teacher: {c.classTeacherId?.name || 'Not assigned'}
                </Text>
                {teachers.length > 0 && (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    {teachers.slice(0, 6).map((t) => (
                      <TouchableOpacity
                        key={t._id}
                        onPress={() => assignClassTeacher(c._id, t._id)}
                        style={styles.chip}
                      >
                        <Text style={styles.chipText}>Assign: {t.name.split(' ')[0]}</Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                )}
              </Card>
            ))}
          </>
        )}

        {tab === 'sections' && (
          <>
            <Card>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
                {classes.map((c) => (
                  <TouchableOpacity
                    key={c._id}
                    onPress={() => setSelectedClassId(c._id)}
                    style={[styles.chip, selectedClassId === c._id && styles.tabActive]}
                  >
                    <Text style={[styles.chipText, selectedClassId === c._id && styles.tabTextActive]}>{c.name}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
              <Input label="New Section Name" value={newSectionName} onChangeText={setNewSectionName} placeholder="e.g. A" />
              <Button title="+ Add Section" onPress={createSection} />
            </Card>
            {sections.map((s) => (
              <Card key={s._id} style={{ marginTop: 10 }}>
                <Text style={[styles.itemTitle, { color: colors.text }]}>
                  {s.classId?.name || 'Class'} - Section {s.name}
                </Text>
                <Text style={{ fontSize: 12, color: colors.subtext }}>
                  Teacher: {s.classTeacherId?.name || 'Unassigned'}
                </Text>
              </Card>
            ))}
          </>
        )}

        {tab === 'subjects' && (
          <>
            <Card>
              <Input label="Subject Name" value={newSubjectName} onChangeText={setNewSubjectName} placeholder="Mathematics" />
              <Input label="Code" value={newSubjectCode} onChangeText={setNewSubjectCode} placeholder="MATH" />
              <Button title="+ Add Subject" onPress={createSubject} />
            </Card>
            {subjects.map((sub) => (
              <Card key={sub._id} style={{ marginTop: 10 }}>
                <Text style={[styles.itemTitle, { color: colors.text }]}>
                  {sub.name} {sub.code ? `(${sub.code})` : ''}
                </Text>
              </Card>
            ))}
          </>
        )}

        {tab === 'timetable' &&
          timetable.slice(0, 30).map((tt) => (
            <Card key={tt._id} style={{ marginBottom: 8 }}>
              <Text style={[styles.itemTitle, { color: colors.text }]}>
                {tt.dayOfWeek?.toUpperCase()} • {tt.startTime}-{tt.endTime}
              </Text>
              <Text style={{ fontSize: 12, color: colors.subtext }}>
                {tt.classId?.name} {tt.sectionId?.name} • {tt.subjectId?.name} • {tt.teacherId?.name}
              </Text>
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
  tabs: { flexDirection: 'row', gap: 6, marginBottom: 14, flexWrap: 'wrap' },
  tabBtn: { paddingHorizontal: 10, paddingVertical: 8, borderRadius: 10, backgroundColor: '#e5e7eb' },
  tabActive: { backgroundColor: '#1e3a8a' },
  tabText: { fontSize: 11, fontWeight: '700', color: '#374151' },
  tabTextActive: { color: '#ffffff' },
  itemTitle: { fontSize: 15, fontWeight: '700' },
  chip: { backgroundColor: '#eff6ff', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, marginRight: 6 },
  chipText: { fontSize: 11, fontWeight: '700', color: '#1d4ed8' },
});
