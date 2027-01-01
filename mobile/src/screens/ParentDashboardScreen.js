import React, { useState, useEffect } from 'react';
import { View, Text, Image, StyleSheet, ScrollView, RefreshControl, TouchableOpacity, ActivityIndicator } from 'react-native';
import { apiClient } from '../services/api.js';
import { useTenant } from '../context/TenantContext.js';
import { useTheme } from '../context/ThemeContext.js';
import { Header } from '../components/Header.js';
import { Card } from '../components/Card.js';
import { Footer } from '../components/Footer.js';

export function ParentDashboardScreen({ navigation }) {
  const { resolveMediaUrl } = useTenant();
  const { colors } = useTheme();
  const [data, setData] = useState(null);
  const [selectedStudentId, setSelectedStudentId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchDashboard = async (studentId) => {
    try {
      const url = studentId ? `/dashboard?studentId=${studentId}` : '/dashboard';
      const res = await apiClient.get(url);
      setData(res.data.data);
      if (!selectedStudentId && res.data.data?.children?.length > 0) {
        setSelectedStudentId(res.data.data.children[0].id);
      }
    } catch (err) {
      console.error('Failed to load parent dashboard', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchDashboard(selectedStudentId);
  }, [selectedStudentId]);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#1e3a8a" />
      </View>
    );
  }

  const children = data?.children || [];
  const activeChild = data?.activeChild;
  const student = activeChild?.student;
  const attendance = activeChild?.attendance;
  const fees = activeChild?.fees;
  const homework = activeChild?.homework || [];
  const schedule = activeChild?.todaySchedule || [];
  const notices = data?.recentNotices || [];

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <Header title="Parent Portal" />
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchDashboard(selectedStudentId); }} />
        }
      >
        {/* Child Switcher Tabs (Multiple children support) */}
        {children.length > 1 && (
          <View style={styles.childSwitcher}>
            <Text style={styles.switcherLabel}>Select Child:</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {children.map((c) => (
                <TouchableOpacity
                  key={c.id}
                  onPress={() => setSelectedStudentId(c.id)}
                  style={[
                    styles.childTab,
                    selectedStudentId === c.id && styles.childTabActive,
                  ]}
                >
                  <Text style={[styles.childTabText, selectedStudentId === c.id && styles.childTabTextActive]}>
                    {c.name} ({c.class})
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}

        {/* Selected Child Profile */}
        <Card style={styles.profileCard}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            {resolveMediaUrl(student?.photoUrl) ? (
              <Image
                source={{ uri: resolveMediaUrl(student.photoUrl) }}
                style={{ width: 56, height: 56, borderRadius: 12, backgroundColor: '#ffffff' }}
              />
            ) : null}
            <View style={{ flex: 1 }}>
              <Text style={styles.studentName}>{student?.name || 'Selected Child'}</Text>
              <Text style={styles.profileMeta}>
                Class: {student?.class} - {student?.section} • Roll No: {student?.rollNo || 'N/A'}
              </Text>
              <Text style={styles.profileMeta}>Admission No: {student?.admissionNo}</Text>
            </View>
          </View>
        </Card>

        {/* Quick Stats Grid */}
        <View style={styles.statsRow}>
          <Card style={styles.statBox}>
            <Text style={styles.statValue}>{attendance?.percentage ?? 0}%</Text>
            <Text style={styles.statLabel}>Attendance</Text>
            <TouchableOpacity onPress={() => navigation.navigate('Attendance', { studentId: student?.id })}>
              <Text style={styles.payLink}>View Calendar →</Text>
            </TouchableOpacity>
          </Card>

          <Card style={styles.statBox}>
            <Text style={[styles.statValue, { color: fees?.pendingAmount > 0 ? '#dc2626' : '#16a34a' }]}>
              ₹{fees?.pendingAmount ?? 0}
            </Text>
            <Text style={styles.statLabel}>Fee Due</Text>
            <TouchableOpacity onPress={() => navigation.navigate('Fees', { studentId: student?.id })}>
              <Text style={styles.payLink}>{data?.onlinePaymentEnabled ? 'Pay Online →' : 'View Fees →'}</Text>
            </TouchableOpacity>
          </Card>
        </View>

        <View style={[styles.statsRow, { marginBottom: 12 }]}>
          <TouchableOpacity
            style={styles.quickBtn}
            onPress={() => navigation.navigate('Results', { studentId: student?.id })}
          >
            <Text style={styles.quickBtnText}>🎓 Exam Results</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.quickBtn}
            onPress={() => navigation.navigate('Library')}
          >
            <Text style={styles.quickBtnText}>🏛️ Library</Text>
          </TouchableOpacity>
        </View>

        <View style={[styles.statsRow, { marginBottom: 12 }]}>
          <TouchableOpacity
            style={styles.quickBtn}
            onPress={() => navigation.navigate('StudentProfile', { studentId: student?.id })}
          >
            <Text style={styles.quickBtnText}>🪪 ID Card</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.quickBtn}
            onPress={() => navigation.navigate('Timetable', { studentId: student?.id })}
          >
            <Text style={styles.quickBtnText}>🗓️ Timetable</Text>
          </TouchableOpacity>
        </View>

        {/* Today's Classes */}
        <Card>
          <Text style={styles.sectionTitle}>Today's Schedule</Text>
          {schedule.length === 0 ? (
            <Text style={styles.emptyText}>No classes scheduled for today.</Text>
          ) : (
            schedule.map((item, idx) => (
              <View key={idx} style={styles.scheduleItem}>
                <View style={styles.timeBadge}>
                  <Text style={styles.timeText}>{item.startTime}</Text>
                  <Text style={styles.timeSub}>{item.endTime}</Text>
                </View>
                <View style={styles.scheduleDetails}>
                  <Text style={styles.subjectText}>{item.subjectId?.name || 'Subject'}</Text>
                  <Text style={styles.teacherText}>
                    {item.teacherId?.name || 'Teacher'} {item.roomNo ? `• ${item.roomNo}` : ''}
                  </Text>
                </View>
              </View>
            ))
          )}
        </Card>

        {/* Homework */}
        <Card>
          <Text style={styles.sectionTitle}>Homework & Assignments</Text>
          {homework.length === 0 ? (
            <Text style={styles.emptyText}>No homework assignments for today.</Text>
          ) : (
            homework.map((hw, idx) => (
              <View key={idx} style={styles.hwItem}>
                <Text style={styles.hwTitle}>{hw.title}</Text>
                <Text style={styles.hwSubject}>{hw.subjectId?.name} • Due: {new Date(hw.dueDate).toLocaleDateString()}</Text>
              </View>
            ))
          )}
        </Card>

        {/* School Notices */}
        <Card>
          <Text style={styles.sectionTitle}>School Notices</Text>
          {notices.length === 0 ? (
            <Text style={styles.emptyText}>No notices posted yet.</Text>
          ) : (
            notices.map((n, idx) => (
              <View key={idx} style={styles.noticeItem}>
                <Text style={styles.noticeTitle}>{n.title}</Text>
                <Text style={styles.noticeDate}>{new Date(n.publishedAt).toLocaleDateString()}</Text>
                <Text numberOfLines={2} style={styles.noticeContent}>{n.content}</Text>
              </View>
            ))
          )}
        </Card>

        <Footer />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f3f4f6' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  scroll: { padding: 16 },
  childSwitcher: { marginBottom: 12 },
  switcherLabel: { fontSize: 13, fontWeight: '600', color: '#4b5563', marginBottom: 6 },
  childTab: { paddingHorizontal: 14, paddingVertical: 8, backgroundColor: '#ffffff', borderRadius: 8, marginRight: 8, borderWidth: 1, borderColor: '#e5e7eb' },
  childTabActive: { backgroundColor: '#1e3a8a', borderColor: '#1e3a8a' },
  childTabText: { fontSize: 13, color: '#374151', fontWeight: '500' },
  childTabTextActive: { color: '#ffffff', fontWeight: '700' },
  profileCard: { backgroundColor: '#1e3a8a', padding: 20 },
  studentName: { fontSize: 20, fontWeight: '700', color: '#ffffff', marginBottom: 4 },
  profileMeta: { fontSize: 13, color: '#bfdbfe', marginTop: 2 },
  statsRow: { flexDirection: 'row', gap: 12 },
  statBox: { flex: 1, alignItems: 'center', paddingVertical: 18 },
  statValue: { fontSize: 24, fontWeight: '800', color: '#1e3a8a', marginBottom: 4 },
  statLabel: { fontSize: 13, fontWeight: '600', color: '#4b5563' },
  statSub: { fontSize: 11, color: '#9ca3af', marginTop: 2 },
  payLink: { fontSize: 12, color: '#2563eb', fontWeight: '600', marginTop: 6 },
  quickBtn: { flex: 1, backgroundColor: '#ffffff', borderRadius: 10, paddingVertical: 12, alignItems: 'center', borderWidth: 1, borderColor: '#e5e7eb' },
  quickBtnText: { fontSize: 13, fontWeight: '700', color: '#1e3a8a' },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: '#111827', marginBottom: 12 },
  emptyText: { fontSize: 13, color: '#9ca3af', fontStyle: 'italic', paddingVertical: 6 },
  scheduleItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#f3f4f6' },
  timeBadge: { backgroundColor: '#eff6ff', padding: 6, borderRadius: 6, alignItems: 'center', width: 68 },
  timeText: { fontSize: 12, fontWeight: '700', color: '#1d4ed8' },
  timeSub: { fontSize: 10, color: '#60a5fa' },
  scheduleDetails: { marginLeft: 12, flex: 1 },
  subjectText: { fontSize: 14, fontWeight: '600', color: '#111827' },
  teacherText: { fontSize: 12, color: '#6b7280', marginTop: 2 },
  hwItem: { paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#f3f4f6' },
  hwTitle: { fontSize: 14, fontWeight: '600', color: '#111827' },
  hwSubject: { fontSize: 12, color: '#6b7280', marginTop: 2 },
  noticeItem: { paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#f3f4f6' },
  noticeTitle: { fontSize: 14, fontWeight: '600', color: '#111827' },
  noticeDate: { fontSize: 11, color: '#9ca3af', marginTop: 1 },
  noticeContent: { fontSize: 13, color: '#4b5563', marginTop: 4 },
});
