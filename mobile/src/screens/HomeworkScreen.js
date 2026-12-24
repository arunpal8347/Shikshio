import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  ActivityIndicator,
  TouchableOpacity,
  TextInput,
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

export function HomeworkScreen({ route }) {
  const { user } = useAuth();
  const { colors } = useTheme();
  const paramStudentId = route?.params?.studentId;
  const isStudent = user?.role === 'student';
  const isStaff = user?.role === 'school_admin' || user?.role === 'teacher';

  const [homework, setHomework] = useState([]);
  const [classes, setClasses] = useState([]);
  const [sections, setSections] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Student submission state
  const [activeHwId, setActiveHwId] = useState(null);
  const [textAnswer, setTextAnswer] = useState('');
  const [mcqAnswers, setMcqAnswers] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  // Staff composer state
  const [showCreate, setShowCreate] = useState(false);
  const [hwType, setHwType] = useState('text');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dueDate, setDueDate] = useState(new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10));
  const [classId, setClassId] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [qText, setQText] = useState('');
  const [optA, setOptA] = useState('');
  const [optB, setOptB] = useState('');
  const [optC, setOptC] = useState('');
  const [optD, setOptD] = useState('');
  const [correctIdx, setCorrectIdx] = useState('0');
  const [creating, setCreating] = useState(false);

  const loadHomework = async () => {
    try {
      const qs = paramStudentId ? `?studentId=${paramStudentId}` : '';
      const reqs = [apiClient.get(`/homework${qs}`)];
      if (isStaff) {
        reqs.push(
          apiClient.get('/academics/classes'),
          apiClient.get('/academics/sections'),
          apiClient.get('/academics/subjects')
        );
      }
      const [hwRes, clsRes, secRes, subRes] = await Promise.all(reqs);
      setHomework(hwRes.data.data || []);

      if (isStaff) {
        const cls = clsRes.data.data || [];
        const secs = secRes.data.data || [];
        const subs = subRes.data.data || [];
        setClasses(cls);
        setSections(secs);
        setSubjects(subs);
        if (!classId && cls.length > 0) {
          setClassId(cls[0]._id);
          const matchingSec = secs.find((s) => (s.classId?._id || s.classId) === cls[0]._id);
          if (matchingSec) setSectionId(matchingSec._id);
          const matchingSub = subs.find((sb) => (sb.classId?._id || sb.classId) === cls[0]._id);
          if (matchingSub) setSubjectId(matchingSub._id);
        }
      }
    } catch (err) {
      console.error('Failed to load homework', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadHomework();
  }, [paramStudentId]);

  const startAttempt = (hw) => {
    if (activeHwId === hw._id) {
      setActiveHwId(null);
      return;
    }
    setActiveHwId(hw._id);
    if (hw.type === 'mcq') {
      setMcqAnswers(hw.mySubmission?.answers || (hw.questions || []).map(() => 0));
    } else {
      setTextAnswer(hw.mySubmission?.textAnswer || '');
    }
  };

  const handleSubmit = async (hw) => {
    setSubmitting(true);
    try {
      const payload = hw.type === 'mcq' ? { answers: mcqAnswers } : { textAnswer: textAnswer.trim() };
      const res = await apiClient.post(`/homework/${hw._id}/submit`, payload);
      const saved = res.data.data;
      Alert.alert(
        'Submitted',
        hw.type === 'mcq' && saved?.totalMarks != null
          ? `Quiz submitted! Score: ${saved.score}/${saved.totalMarks}`
          : 'Homework submitted successfully.'
      );
      setActiveHwId(null);
      loadHomework();
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'Failed to submit homework');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateHomework = async () => {
    if (!classId || !sectionId || !subjectId || !title.trim() || !description.trim()) {
      return Alert.alert('Validation', 'Select class, section, subject and enter title + description.');
    }

    const payload = {
      classId,
      sectionId,
      subjectId,
      type: hwType,
      title: title.trim(),
      description: description.trim(),
      dueDate: new Date(`${dueDate}T18:00:00Z`).toISOString(),
    };

    if (hwType === 'mcq') {
      const options = [optA, optB, optC, optD].map((s) => s.trim()).filter(Boolean);
      if (!qText.trim() || options.length < 2) {
        return Alert.alert('Validation', 'Enter an MCQ question and at least 2 options.');
      }
      const cIdx = Math.min(options.length - 1, Math.max(0, Number(correctIdx) || 0));
      payload.questions = [{ questionText: qText.trim(), options, correctIndex: cIdx, marks: 1 }];
    }

    setCreating(true);
    try {
      await apiClient.post('/homework', payload);
      Alert.alert('Posted', 'Homework assignment created!');
      setTitle('');
      setDescription('');
      setQText('');
      setOptA('');
      setOptB('');
      setOptC('');
      setOptD('');
      setShowCreate(false);
      loadHomework();
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'Failed to post homework');
    } finally {
      setCreating(false);
    }
  };

  const classSections = sections.filter((s) => (s.classId?._id || s.classId) === classId);
  const classSubjects = subjects.filter((s) => !s.classId || (s.classId?._id || s.classId) === classId);

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.bg }]}>
        <ActivityIndicator size="large" color="#1e3a8a" />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <Header title="Homework & MCQ" />
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadHomework(); }} />
        }
      >
        {isStaff && (
          <View style={{ marginBottom: 12 }}>
            <Button
              title={showCreate ? 'Cancel' : '+ Assign Homework (Text / MCQ)'}
              variant={showCreate ? 'outline' : 'primary'}
              onPress={() => setShowCreate((v) => !v)}
            />
          </View>
        )}

        {isStaff && showCreate && (
          <Card>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>New Homework Assignment</Text>

            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
              {['text', 'mcq'].map((t) => (
                <TouchableOpacity key={t} onPress={() => setHwType(t)} style={[styles.pill, hwType === t && styles.pillActive]}>
                  <Text style={[styles.pillText, hwType === t && styles.pillTextActive]}>
                    {t === 'mcq' ? 'MCQ Quiz' : 'Text Assignment'}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={[styles.label, { color: colors.subtext }]}>Class</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
              {classes.map((c) => (
                <TouchableOpacity
                  key={c._id}
                  onPress={() => {
                    setClassId(c._id);
                    const sec = sections.find((s) => (s.classId?._id || s.classId) === c._id);
                    setSectionId(sec?._id || '');
                    const sub = subjects.find((sb) => (sb.classId?._id || sb.classId) === c._id);
                    setSubjectId(sub?._id || subjects[0]?._id || '');
                  }}
                  style={[styles.pill, classId === c._id && styles.pillActive]}
                >
                  <Text style={[styles.pillText, classId === c._id && styles.pillTextActive]}>{c.name}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <Text style={[styles.label, { color: colors.subtext }]}>Section & Subject</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
              {classSections.map((s) => (
                <TouchableOpacity key={s._id} onPress={() => setSectionId(s._id)} style={[styles.pill, sectionId === s._id && styles.pillActive]}>
                  <Text style={[styles.pillText, sectionId === s._id && styles.pillTextActive]}>Sec {s.name}</Text>
                </TouchableOpacity>
              ))}
              {classSubjects.map((sb) => (
                <TouchableOpacity key={sb._id} onPress={() => setSubjectId(sb._id)} style={[styles.pill, subjectId === sb._id && styles.pillActive]}>
                  <Text style={[styles.pillText, subjectId === sb._id && styles.pillTextActive]}>{sb.name}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <Input label="Title*" value={title} onChangeText={setTitle} placeholder="Chapter 3 Practice" autoCapitalize="sentences" />
            <Input label="Instructions*" value={description} onChangeText={setDescription} placeholder="Complete questions 1-10" autoCapitalize="sentences" />
            <Input label="Due Date (YYYY-MM-DD)*" value={dueDate} onChangeText={setDueDate} placeholder="2026-12-30" />

            {hwType === 'mcq' && (
              <View style={styles.attemptBox}>
                <Input label="Question*" value={qText} onChangeText={setQText} placeholder="What is 12 x 12?" autoCapitalize="sentences" />
                <Input label="Option 0*" value={optA} onChangeText={setOptA} placeholder="144" />
                <Input label="Option 1*" value={optB} onChangeText={setOptB} placeholder="124" />
                <Input label="Option 2" value={optC} onChangeText={setOptC} placeholder="132" />
                <Input label="Option 3" value={optD} onChangeText={setOptD} placeholder="156" />
                <Input label="Correct Option Index (0-3)" value={correctIdx} onChangeText={setCorrectIdx} keyboardType="numeric" />
              </View>
            )}

            <Button title="Publish Homework" onPress={handleCreateHomework} loading={creating} />
          </Card>
        )}

        {homework.length === 0 ? (
          <Card>
            <Text style={styles.emptyText}>No homework assignments found.</Text>
          </Card>
        ) : (
          homework.map((hw) => {
            const isDueSoon = new Date(hw.dueDate) <= new Date(Date.now() + 2 * 24 * 3600 * 1000);
            const sub = hw.mySubmission;
            const isOpen = activeHwId === hw._id;

            return (
              <Card key={hw._id} style={styles.hwCard}>
                <View style={styles.headerRow}>
                  <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                    <Text style={styles.subjectBadge}>{hw.subjectId?.name || 'Subject'}</Text>
                    <Text style={styles.typeBadge}>{hw.type === 'mcq' ? 'MCQ' : 'Text'}</Text>
                  </View>
                  <Text style={[styles.dueDate, isDueSoon && styles.dueSoon]}>
                    Due: {new Date(hw.dueDate).toLocaleDateString()}
                  </Text>
                </View>

                <Text style={[styles.hwTitle, { color: colors.text }]}>{hw.title}</Text>
                <Text style={[styles.hwDescription, { color: colors.subtext }]}>{hw.description}</Text>

                {sub ? (
                  <View style={styles.subBanner}>
                    <Text style={styles.subText}>
                      Submitted {new Date(sub.submittedAt).toLocaleDateString()}
                      {hw.type === 'mcq' && sub.totalMarks != null ? ` • Score: ${sub.score}/${sub.totalMarks}` : ''}
                    </Text>
                  </View>
                ) : null}

                {isStudent && (
                  <TouchableOpacity onPress={() => startAttempt(hw)} style={styles.attemptToggle}>
                    <Text style={styles.attemptToggleText}>
                      {isOpen ? 'Hide Attempt Form' : sub ? 'Review / Update Answer' : hw.type === 'mcq' ? 'Attempt MCQ Quiz →' : 'Write Answer →'}
                    </Text>
                  </TouchableOpacity>
                )}

                {isOpen && (
                  <View style={styles.attemptBox}>
                    {hw.type === 'text' ? (
                      <TextInput
                        multiline
                        numberOfLines={4}
                        value={textAnswer}
                        onChangeText={setTextAnswer}
                        placeholder="Type your text answer..."
                        style={styles.textArea}
                      />
                    ) : (
                      (hw.questions || []).map((q, qIdx) => (
                        <View key={qIdx} style={styles.qBox}>
                          <Text style={styles.qTitle}>Q{qIdx + 1}. {q.questionText}</Text>
                          {(q.options || []).map((opt, oIdx) => {
                            const selected = mcqAnswers[qIdx] === oIdx;
                            return (
                              <TouchableOpacity
                                key={oIdx}
                                onPress={() => setMcqAnswers((prev) => prev.map((a, idx) => (idx === qIdx ? oIdx : a)))}
                                style={[styles.optBtn, selected && styles.optBtnSelected]}
                              >
                                <Text style={[styles.optText, selected && styles.optTextSelected]}>
                                  {selected ? '● ' : '○ '}{opt}
                                </Text>
                              </TouchableOpacity>
                            );
                          })}
                        </View>
                      ))
                    )}
                    <Button title="Submit Homework" onPress={() => handleSubmit(hw)} loading={submitting} />
                  </View>
                )}

                <View style={styles.metaRow}>
                  <Text style={styles.metaText}>
                    Class: {hw.classId?.name} - {hw.sectionId?.name} • Teacher: {hw.teacherId?.name || 'Assigned'}
                  </Text>
                </View>
              </Card>
            );
          })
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
  pill: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8, backgroundColor: '#e5e7eb', marginRight: 8 },
  pillActive: { backgroundColor: '#1e3a8a' },
  pillText: { fontSize: 12, fontWeight: '600', color: '#374151' },
  pillTextActive: { color: '#ffffff' },
  emptyText: { fontSize: 14, color: '#9ca3af', textAlign: 'center', paddingVertical: 20 },
  hwCard: { marginBottom: 12 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  subjectBadge: { backgroundColor: '#eff6ff', color: '#1d4ed8', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6, fontSize: 12, fontWeight: '700' },
  typeBadge: { backgroundColor: '#eef2ff', color: '#4338ca', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, fontSize: 11, fontWeight: '700' },
  dueDate: { fontSize: 12, color: '#6b7280', fontWeight: '500' },
  dueSoon: { color: '#dc2626', fontWeight: '700' },
  hwTitle: { fontSize: 16, fontWeight: '700', marginBottom: 6 },
  hwDescription: { fontSize: 14, lineHeight: 20, marginBottom: 10 },
  subBanner: { backgroundColor: '#ecfdf5', borderWidth: 1, borderColor: '#a7f3d0', padding: 8, borderRadius: 8, marginBottom: 8 },
  subText: { fontSize: 12, fontWeight: '600', color: '#065f46' },
  attemptToggle: { paddingVertical: 6 },
  attemptToggleText: { fontSize: 13, fontWeight: '700', color: '#2563eb' },
  attemptBox: { backgroundColor: '#f8fafc', padding: 10, borderRadius: 10, marginVertical: 8, borderWidth: 1, borderColor: '#e2e8f0' },
  textArea: { backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 8, padding: 10, minHeight: 80, textAlignVertical: 'top', marginBottom: 10, fontSize: 13 },
  qBox: { marginBottom: 12 },
  qTitle: { fontSize: 13, fontWeight: '700', color: '#111827', marginBottom: 6 },
  optBtn: { padding: 8, borderRadius: 8, borderWidth: 1, borderColor: '#e2e8f0', backgroundColor: '#ffffff', marginBottom: 4 },
  optBtnSelected: { backgroundColor: '#eff6ff', borderColor: '#2563eb' },
  optText: { fontSize: 12, color: '#374151' },
  optTextSelected: { color: '#1e3a8a', fontWeight: '700' },
  metaRow: { borderTopWidth: 1, borderTopColor: '#f3f4f6', paddingTop: 8, marginTop: 4 },
  metaText: { fontSize: 12, color: '#9ca3af' },
});
