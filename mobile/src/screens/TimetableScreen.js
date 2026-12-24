import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl, ActivityIndicator, TouchableOpacity } from 'react-native';
import { apiClient } from '../services/api.js';
import { Header } from '../components/Header.js';
import { Card } from '../components/Card.js';
import { Footer } from '../components/Footer.js';

const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

export function TimetableScreen() {
  const [schedule, setSchedule] = useState([]);
  const [selectedDay, setSelectedDay] = useState('monday');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchTimetable = async () => {
    try {
      const res = await apiClient.get('/timetable/my-schedule');
      setSchedule(res.data.data || []);
    } catch (err) {
      console.error('Failed to load timetable', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    const todayIndex = new Date().getDay(); // 0 = sun, 1 = mon
    if (todayIndex >= 1 && todayIndex <= 6) {
      setSelectedDay(DAYS[todayIndex - 1]);
    }
    fetchTimetable();
  }, []);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#1e3a8a" />
      </View>
    );
  }

  const dayPeriods = schedule.filter((s) => s.dayOfWeek === selectedDay);

  return (
    <View style={styles.container}>
      <Header title="Class Timetable" />
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchTimetable(); }} />
        }
      >
        {/* Day of Week Selector */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.daySelector}>
          {DAYS.map((day) => (
            <TouchableOpacity
              key={day}
              onPress={() => setSelectedDay(day)}
              style={[styles.dayTab, selectedDay === day && styles.dayTabActive]}
            >
              <Text style={[styles.dayText, selectedDay === day && styles.dayTextActive]}>
                {day.slice(0, 3).toUpperCase()}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {/* Periods List */}
        <Card>
          <Text style={styles.sectionTitle}>
            {selectedDay.toUpperCase()} Schedule ({dayPeriods.length} periods)
          </Text>

          {dayPeriods.length === 0 ? (
            <Text style={styles.emptyText}>No classes scheduled for {selectedDay}.</Text>
          ) : (
            dayPeriods.map((p, idx) => (
              <View key={idx} style={styles.periodItem}>
                <View style={styles.periodTime}>
                  <Text style={styles.timeStart}>{p.startTime}</Text>
                  <Text style={styles.timeEnd}>{p.endTime}</Text>
                </View>
                <View style={styles.periodDetails}>
                  <Text style={styles.subjectName}>{p.subjectId?.name || 'Subject'}</Text>
                  <Text style={styles.periodMeta}>
                    Teacher: {p.teacherId?.name || 'Teacher'} {p.roomNo ? `• Room ${p.roomNo}` : ''}
                  </Text>
                </View>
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
  daySelector: { flexDirection: 'row', marginBottom: 14 },
  dayTab: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 8, backgroundColor: '#ffffff', marginRight: 8, borderWidth: 1, borderColor: '#e5e7eb' },
  dayTabActive: { backgroundColor: '#1e3a8a', borderColor: '#1e3a8a' },
  dayText: { fontSize: 13, fontWeight: '600', color: '#4b5563' },
  dayTextActive: { color: '#ffffff', fontWeight: '700' },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: '#111827', marginBottom: 12 },
  emptyText: { fontSize: 13, color: '#9ca3af', fontStyle: 'italic', paddingVertical: 12 },
  periodItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#f3f4f6' },
  periodTime: { backgroundColor: '#eff6ff', padding: 8, borderRadius: 8, alignItems: 'center', width: 72 },
  timeStart: { fontSize: 13, fontWeight: '700', color: '#1d4ed8' },
  timeEnd: { fontSize: 11, color: '#60a5fa' },
  periodDetails: { marginLeft: 14, flex: 1 },
  subjectName: { fontSize: 15, fontWeight: '600', color: '#111827' },
  periodMeta: { fontSize: 12, color: '#6b7280', marginTop: 2 },
});
