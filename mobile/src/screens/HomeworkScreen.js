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
import { Header } from '../components/Header.js';
import { Card } from '../components/Card.js';
import { Button } from '../components/Button.js';
import { Footer } from '../components/Footer.js';

export function HomeworkScreen() {
  const { user } = useAuth();
  const isStudent = user?.role === 'student';

  const [homework, setHomework] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [activeHwId, setActiveHwId] = useState(null);
  const [textAnswer, setTextAnswer] = useState('');
  const [mcqAnswers, setMcqAnswers] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  const fetchHomework = async () => {
    try {
      const res = await apiClient.get('/homework');
      setHomework(res.data.data || []);
    } catch (err) {
      console.error('Failed to load homework', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchHomework();
  }, []);

  const startAttempt = (hw) => {
    if (activeHwId === hw._id) {
      setActiveHwId(null);
      return;
    }
    setActiveHwId(hw._id);
    setTextAnswer(hw.mySubmission?.textAnswer || '');
    setMcqAnswers(
      hw.mySubmission?.answers?.length
        ? hw.mySubmission.answers
        : new Array(hw.questions?.length || 0).fill(0)
    );
  };

  const handleSubmit = async (hw) => {
    setSubmitting(true);
    try {
      await apiClient.post(`/homework/${hw._id}/submit`, {
        textAnswer: hw.type === 'text' ? textAnswer.trim() : '',
        answers: hw.type === 'mcq' ? mcqAnswers : [],
      });
      setActiveHwId(null);
      Alert.alert('Success', 'Homework submitted!');
      await fetchHomework();
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'Submission failed');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#1e3a8a" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Header title="Homework & Quizzes" />
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchHomework(); }} />
        }
      >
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

                <Text style={styles.hwTitle}>{hw.title}</Text>
                <Text style={styles.hwDescription}>{hw.description}</Text>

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
  container: { flex: 1, backgroundColor: '#f3f4f6' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  scroll: { padding: 16 },
  emptyText: { fontSize: 14, color: '#9ca3af', textAlign: 'center', paddingVertical: 20 },
  hwCard: { marginBottom: 12 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  subjectBadge: { backgroundColor: '#eff6ff', color: '#1d4ed8', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6, fontSize: 12, fontWeight: '700' },
  typeBadge: { backgroundColor: '#eef2ff', color: '#4338ca', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, fontSize: 11, fontWeight: '700' },
  dueDate: { fontSize: 12, color: '#6b7280', fontWeight: '500' },
  dueSoon: { color: '#dc2626', fontWeight: '700' },
  hwTitle: { fontSize: 16, fontWeight: '700', color: '#111827', marginBottom: 6 },
  hwDescription: { fontSize: 14, color: '#4b5563', lineHeight: 20, marginBottom: 10 },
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
