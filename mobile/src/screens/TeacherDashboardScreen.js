import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl, TouchableOpacity, ActivityIndicator } from 'react-native';
import { apiClient } from '../services/api.js';
import { useTheme } from '../context/ThemeContext.js';
import { Header } from '../components/Header.js';
import { Card } from '../components/Card.js';
import { Button } from '../components/Button.js';
import { Footer } from '../components/Footer.js';

export function TeacherDashboardScreen({ navigation }) {
  const { colors } = useTheme();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchDashboard = async () => {
    try {
      const res = await apiClient.get('/dashboard');
      setData(res.data.data);
    } catch (err) {
      console.error('Failed to load teacher dashboard', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchDashboard();
  }, []);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#1e3a8a" />
      </View>
    );
  }

  const teacher = data?.teacher;
  const classes = data?.assignedClasses || [];
  const schedule = data?.todaySchedule || [];
  const notices = data?.recentNotices || [];

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <Header title="Teacher Portal" />
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchDashboard(); }} />
        }
      >
        {/* Profile Card */}
        <Card style={styles.profileCard}>
          <Text style={styles.teacherName}>{teacher?.name || 'Teacher'}</Text>
          <Text style={styles.profileMeta}>Employee ID: {teacher?.employeeId || 'N/A'}</Text>
          <Text style={styles.profileMeta}>Assigned Classes: {classes.length}</Text>
        </Card>

        {/* Quick Actions */}
        <Card>
          <Text style={styles.sectionTitle}>Quick Actions</Text>
          <View style={styles.actionGrid}>
            <TouchableOpacity
              style={styles.actionBtn}
              onPress={() => navigation.navigate('Attendance')}
            >
              <Text style={styles.actionIcon}>📝</Text>
              <Text style={styles.actionText}>Mark Attendance</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.actionBtn}
              onPress={() => navigation.navigate('Homework')}
            >
              <Text style={styles.actionIcon}>📚</Text>
              <Text style={styles.actionText}>Homework</Text>
            </TouchableOpacity>
          </View>
          <View style={[styles.actionGrid, { marginTop: 10 }]}>
            <TouchableOpacity
              style={styles.actionBtn}
              onPress={() => navigation.navigate('Salary')}
            >
              <Text style={styles.actionIcon}>💼</Text>
              <Text style={styles.actionText}>My Salary Slips</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.actionBtn}
              onPress={() => navigation.navigate('Library')}
            >
              <Text style={styles.actionIcon}>🏛️</Text>
              <Text style={styles.actionText}>Library</Text>
            </TouchableOpacity>
          </View>
        </Card>

        {/* Today's Schedule */}
        <Card>
          <Text style={styles.sectionTitle}>Today's Classes</Text>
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
                  <Text style={styles.classText}>
                    Class: {item.classId?.name} - {item.sectionId?.name} {item.roomNo ? `• ${item.roomNo}` : ''}
                  </Text>
                </View>
              </View>
            ))
          )}
        </Card>

        {/* Academic Tools */}
        <Card>
          <Text style={styles.sectionTitle}>Faculty Modules</Text>
          <View style={styles.actionGrid}>
            <TouchableOpacity style={styles.actionBtn} onPress={() => navigation.navigate('ExamsManage')}>
              <Text style={styles.actionIcon}>📝</Text>
              <Text style={styles.actionText}>Exams & Marks</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.actionBtn} onPress={() => navigation.navigate('Timetable')}>
              <Text style={styles.actionIcon}>🗓️</Text>
              <Text style={styles.actionText}>Timetable</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.actionBtn} onPress={() => navigation.navigate('Library')}>
              <Text style={styles.actionIcon}>🏛️</Text>
              <Text style={styles.actionText}>Library</Text>
            </TouchableOpacity>
          </View>
        </Card>

        {/* Notices */}
        <Card>
          <Text style={styles.sectionTitle}>School Notices</Text>
          {notices.length === 0 ? (
            <Text style={styles.emptyText}>No notices posted.</Text>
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
  profileCard: { backgroundColor: '#1e3a8a', padding: 20 },
  teacherName: { fontSize: 20, fontWeight: '700', color: '#ffffff', marginBottom: 4 },
  profileMeta: { fontSize: 13, color: '#bfdbfe', marginTop: 2 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: '#111827', marginBottom: 12 },
  actionGrid: { flexDirection: 'row', gap: 12 },
  actionBtn: { flex: 1, backgroundColor: '#eff6ff', borderRadius: 10, padding: 16, alignItems: 'center', borderWidth: 1, borderColor: '#dbeafe' },
  actionIcon: { fontSize: 24, marginBottom: 6 },
  actionText: { fontSize: 13, fontWeight: '600', color: '#1e3a8a' },
  emptyText: { fontSize: 13, color: '#9ca3af', fontStyle: 'italic', paddingVertical: 6 },
  scheduleItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#f3f4f6' },
  timeBadge: { backgroundColor: '#eff6ff', padding: 6, borderRadius: 6, alignItems: 'center', width: 68 },
  timeText: { fontSize: 12, fontWeight: '700', color: '#1d4ed8' },
  timeSub: { fontSize: 10, color: '#60a5fa' },
  scheduleDetails: { marginLeft: 12, flex: 1 },
  subjectText: { fontSize: 14, fontWeight: '600', color: '#111827' },
  classText: { fontSize: 12, color: '#6b7280', marginTop: 2 },
  noticeItem: { paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#f3f4f6' },
  noticeTitle: { fontSize: 14, fontWeight: '600', color: '#111827' },
  noticeDate: { fontSize: 11, color: '#9ca3af', marginTop: 1 },
  noticeContent: { fontSize: 13, color: '#4b5563', marginTop: 4 },
});
