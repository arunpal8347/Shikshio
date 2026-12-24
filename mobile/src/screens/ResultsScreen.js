import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl, ActivityIndicator } from 'react-native';
import { apiClient } from '../services/api.js';
import { Header } from '../components/Header.js';
import { Card } from '../components/Card.js';
import { Footer } from '../components/Footer.js';

export function ResultsScreen({ route }) {
  const paramStudentId = route?.params?.studentId;
  const [results, setResults] = useState([]);
  const [studentName, setStudentName] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadResults = async () => {
    try {
      let sid = paramStudentId;
      if (!sid) {
        const dashRes = await apiClient.get('/dashboard');
        sid = dashRes.data.data?.student?.id || dashRes.data.data?.activeChild?.student?.id;
      }
      if (sid) {
        const res = await apiClient.get(`/exams/student/${sid}/results`);
        setResults(res.data.data?.results || []);
        setStudentName(res.data.data?.student?.name || '');
      }
    } catch (err) {
      console.error('Failed to load exam results', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadResults();
  }, [paramStudentId]);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#1e3a8a" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Header title={studentName ? `Results — ${studentName}` : 'Exam Results'} />
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadResults(); }} />
        }
      >
        {results.length === 0 ? (
          <Card>
            <Text style={styles.emptyText}>No exam results published yet.</Text>
          </Card>
        ) : (
          results.map((r) => (
            <Card key={r.exam?._id} style={styles.examCard}>
              <View style={styles.examHeader}>
                <Text style={styles.examName}>{r.exam?.name}</Text>
                <View style={[styles.badge, r.result === 'PASS' ? styles.badgePass : styles.badgeFail]}>
                  <Text style={styles.badgeText}>
                    {r.result} ({r.percentage}%)
                  </Text>
                </View>
              </View>
              <Text style={styles.totalText}>
                Total: {r.totalObtained} / {r.totalMax}
              </Text>

              {(r.subjects || []).map((sub) => (
                <View key={sub._id} style={styles.subjectRow}>
                  <Text style={styles.subjectName}>{sub.subjectId?.name || 'Subject'}</Text>
                  <Text style={styles.subjectScore}>
                    {sub.marksObtained}/{sub.maxMarks} ({sub.grade})
                  </Text>
                </View>
              ))}
            </Card>
          ))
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
  emptyText: { fontSize: 13, color: '#9ca3af', textAlign: 'center', paddingVertical: 16 },
  examCard: { marginBottom: 14 },
  examHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  examName: { fontSize: 16, fontWeight: '700', color: '#111827', flex: 1 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  badgePass: { backgroundColor: '#dcfce7' },
  badgeFail: { backgroundColor: '#fee2e2' },
  badgeText: { fontSize: 11, fontWeight: '700', color: '#111827' },
  totalText: { fontSize: 12, color: '#6b7280', marginTop: 4, marginBottom: 10 },
  subjectRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8, borderTopWidth: 1, borderTopColor: '#f3f4f6' },
  subjectName: { fontSize: 14, color: '#374151', fontWeight: '500' },
  subjectScore: { fontSize: 14, color: '#1e3a8a', fontWeight: '700' },
});

