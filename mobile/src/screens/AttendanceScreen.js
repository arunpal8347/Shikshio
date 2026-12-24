import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, Alert, ActivityIndicator, TouchableOpacity } from 'react-native';
import { apiClient } from '../services/api.js';
import { Header } from '../components/Header.js';
import { Card } from '../components/Card.js';
import { Button } from '../components/Button.js';
import { Footer } from '../components/Footer.js';
import { useAuth } from '../context/AuthContext.js';

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

const STATUS_STYLE = {
  present: { bg: '#dcfce7', text: '#166534', tag: 'P' },
  absent: { bg: '#fee2e2', text: '#b91c1c', tag: 'A' },
  late: { bg: '#fef3c7', text: '#92400e', tag: 'L' },
  half_day: { bg: '#ffedd5', text: '#c2410c', tag: 'H' },
  leave: { bg: '#e0f2fe', text: '#0369a1', tag: 'LV' },
};

function currentMonthStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function shiftMonth(monthStr, delta) {
  const [y, m] = monthStr.split('-').map(Number);
  const dt = new Date(y, m - 1 + delta, 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
}

export function AttendanceScreen({ route }) {
  const { user } = useAuth();
  const isTeacher = user?.role === 'teacher' || user?.role === 'school_admin';
  const paramStudentId = route?.params?.studentId;

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [classes, setClasses] = useState([]);
  const [sections, setSections] = useState([]);
  const [selectedClassId, setSelectedClassId] = useState('');
  const [selectedSectionId, setSelectedSectionId] = useState('');
  const [students, setStudents] = useState([]);
  const [attendanceMap, setAttendanceMap] = useState({});

  const [resolvedStudentId, setResolvedStudentId] = useState(paramStudentId || null);
  const [month, setMonth] = useState(currentMonthStr());
  const [mySummary, setMySummary] = useState(null);
  const [myRecords, setMyRecords] = useState([]);

  const loadStudentMonth = useCallback(async (sid, mStr) => {
    if (!sid) return;
    try {
      const res = await apiClient.get(`/attendance/student/${sid}?month=${mStr}`);
      setMySummary(res.data.data?.summary || null);
      setMyRecords(res.data.data?.records || []);
    } catch (err) {
      console.error('Failed to load attendance calendar', err);
    }
  }, []);

  useEffect(() => {
    async function loadData() {
      try {
        if (isTeacher) {
          const [clsRes, secRes] = await Promise.all([
            apiClient.get('/academics/classes'),
            apiClient.get('/academics/sections'),
          ]);
          const clsList = clsRes.data.data || [];
          const secList = secRes.data.data || [];
          setClasses(clsList);
          setSections(secList);
          if (clsList.length > 0) {
            setSelectedClassId(clsList[0]._id);
            const firstSec = secList.find((s) => (s.classId?._id || s.classId) === clsList[0]._id);
            if (firstSec) setSelectedSectionId(firstSec._id);
          }
        } else {
          let sid = paramStudentId;
          if (!sid) {
            const dashRes = await apiClient.get('/dashboard');
            sid = dashRes.data.data?.student?.id || dashRes.data.data?.activeChild?.student?.id;
          }
          setResolvedStudentId(sid);
          if (sid) {
            await loadStudentMonth(sid, month);
          }
        }
      } catch (err) {
        console.error('Failed to load attendance view', err);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, [isTeacher, paramStudentId]);

  useEffect(() => {
    if (!isTeacher && resolvedStudentId) {
      loadStudentMonth(resolvedStudentId, month);
    }
  }, [isTeacher, resolvedStudentId, month, loadStudentMonth]);

  useEffect(() => {
    if (!isTeacher || !selectedClassId || !selectedSectionId) return;

    async function loadStudents() {
      try {
        const res = await apiClient.get(`/students?classId=${selectedClassId}&sectionId=${selectedSectionId}`);
        const stdList = Array.isArray(res.data.data) ? res.data.data : res.data.data?.students || [];
        setStudents(stdList);

        const initMap = {};
        for (const s of stdList) initMap[s._id] = 'present';
        setAttendanceMap(initMap);
      } catch (err) {
        console.error('Failed to load students for attendance', err);
      }
    }
    loadStudents();
  }, [isTeacher, selectedClassId, selectedSectionId]);

  const setStatus = (studentId, status) => {
    setAttendanceMap((prev) => ({ ...prev, [studentId]: status }));
  };

  const submitAttendance = async () => {
    setSubmitting(true);
    try {
      const todayStr = new Date().toISOString().slice(0, 10);
      const records = Object.entries(attendanceMap).map(([studentId, status]) => ({
        studentId,
        status,
      }));

      await apiClient.post('/attendance/mark', {
        classId: selectedClassId,
        sectionId: selectedSectionId,
        date: todayStr,
        records,
      });

      Alert.alert('Success', 'Class attendance saved successfully!');
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'Failed to save attendance');
    } finally {
      setSubmitting(false);
    }
  };

  const filteredSections = sections.filter(
    (s) => (s.classId?._id || s.classId) === selectedClassId
  );

  const [yr, mo] = month.split('-').map(Number);
  const firstWeekday = new Date(yr, mo - 1, 1).getDay();
  const daysInMonth = new Date(yr, mo, 0).getDate();
  const recordByDay = new Map();
  for (const r of myRecords) {
    const dt = new Date(r.date);
    if (dt.getUTCFullYear() === yr && dt.getUTCMonth() + 1 === mo) {
      recordByDay.set(dt.getUTCDate(), r.status);
    }
  }
  const calCells = [];
  for (let i = 0; i < firstWeekday; i++) calCells.push(null);
  for (let d = 1; d <= daysInMonth; d++) calCells.push(d);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#1e3a8a" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Header title={isTeacher ? 'Mark Attendance' : 'Attendance Calendar'} />
      <ScrollView contentContainerStyle={styles.scroll}>
        {isTeacher ? (
          <View>
            <Card>
              <Text style={styles.sectionTitle}>Select Class & Section</Text>
              <Text style={styles.dateLabel}>Date: {new Date().toDateString()}</Text>

              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabRow}>
                {classes.map((c) => (
                  <TouchableOpacity
                    key={c._id}
                    onPress={() => {
                      setSelectedClassId(c._id);
                      const sec = sections.find((s) => (s.classId?._id || s.classId) === c._id);
                      setSelectedSectionId(sec ? sec._id : '');
                    }}
                    style={[styles.classTab, selectedClassId === c._id && styles.classTabActive]}
                  >
                    <Text style={[styles.classTabText, selectedClassId === c._id && styles.classTabTextActive]}>
                      {c.name}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={[styles.tabRow, { marginTop: 8 }]}>
                {filteredSections.map((s) => (
                  <TouchableOpacity
                    key={s._id}
                    onPress={() => setSelectedSectionId(s._id)}
                    style={[styles.classTab, selectedSectionId === s._id && styles.classTabActive]}
                  >
                    <Text style={[styles.classTabText, selectedSectionId === s._id && styles.classTabTextActive]}>
                      Sec {s.name}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </Card>

            <Card>
              <Text style={styles.sectionTitle}>Students ({students.length})</Text>
              {students.length === 0 ? (
                <Text style={styles.emptyText}>No students found in this section.</Text>
              ) : (
                students.map((std) => {
                  const currentStatus = attendanceMap[std._id] || 'present';
                  return (
                    <View key={std._id} style={styles.studentRow}>
                      <View style={styles.studentInfo}>
                        <Text style={styles.stdName}>{std.name}</Text>
                        <Text style={styles.stdRoll}>Roll: {std.rollNo || 'N/A'}</Text>
                      </View>
                      <View style={styles.statusButtons}>
                        <TouchableOpacity
                          onPress={() => setStatus(std._id, 'present')}
                          style={[styles.statusBtn, currentStatus === 'present' && styles.statusBtnPresent]}
                        >
                          <Text style={[styles.statusBtnText, currentStatus === 'present' && styles.textWhite]}>P</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          onPress={() => setStatus(std._id, 'absent')}
                          style={[styles.statusBtn, currentStatus === 'absent' && styles.statusBtnAbsent]}
                        >
                          <Text style={[styles.statusBtnText, currentStatus === 'absent' && styles.textWhite]}>A</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          onPress={() => setStatus(std._id, 'late')}
                          style={[styles.statusBtn, currentStatus === 'late' && styles.statusBtnLate]}
                        >
                          <Text style={[styles.statusBtnText, currentStatus === 'late' && styles.textWhite]}>L</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  );
                })
              )}

              {students.length > 0 && (
                <Button
                  title="Submit Attendance"
                  onPress={submitAttendance}
                  loading={submitting}
                  style={styles.submitBtn}
                />
              )}
            </Card>
          </View>
        ) : (
          <View>
            <Card>
              <View style={styles.statBox}>
                <Text style={styles.bigPct}>{mySummary?.percentage ?? 100}%</Text>
                <Text style={styles.statLabel}>Overall Attendance</Text>
                <Text style={styles.statSub}>
                  Present: {mySummary?.presentDays || 0} • Absent: {mySummary?.absentDays || 0} • Total: {mySummary?.totalDays || 0}
                </Text>
              </View>
            </Card>

            <Card>
              <View style={styles.calHeader}>
                <TouchableOpacity onPress={() => setMonth((m) => shiftMonth(m, -1))} style={styles.navBtn}>
                  <Text style={styles.navBtnText}>‹ Prev</Text>
                </TouchableOpacity>
                <Text style={styles.monthLabel}>{MONTH_NAMES[mo - 1]} {yr}</Text>
                <TouchableOpacity onPress={() => setMonth((m) => shiftMonth(m, 1))} style={styles.navBtn}>
                  <Text style={styles.navBtnText}>Next ›</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.calGrid}>
                {WEEKDAYS.map((w, i) => (
                  <View key={i} style={styles.calHeaderCell}>
                    <Text style={styles.calWeekday}>{w}</Text>
                  </View>
                ))}
                {calCells.map((day, idx) => {
                  const st = day ? recordByDay.get(day) : null;
                  const meta = st ? STATUS_STYLE[st] : null;
                  return (
                    <View
                      key={idx}
                      style={[
                        styles.calCell,
                        day && { backgroundColor: meta ? meta.bg : '#f8fafc', borderColor: meta ? meta.text : '#e5e7eb' },
                      ]}
                    >
                      {day ? (
                        <>
                          <Text style={[styles.calDayNum, meta && { color: meta.text }]}>{day}</Text>
                          {meta ? <Text style={[styles.calTag, { color: meta.text }]}>{meta.tag}</Text> : null}
                        </>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            </Card>
          </View>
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
  sectionTitle: { fontSize: 16, fontWeight: '700', color: '#111827', marginBottom: 8 },
  dateLabel: { fontSize: 13, color: '#6b7280', marginBottom: 12 },
  tabRow: { flexDirection: 'row', marginBottom: 6 },
  classTab: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 6, backgroundColor: '#f3f4f6', marginRight: 8 },
  classTabActive: { backgroundColor: '#1e3a8a' },
  classTabText: { fontSize: 13, color: '#374151', fontWeight: '500' },
  classTabTextActive: { color: '#ffffff', fontWeight: '700' },
  emptyText: { fontSize: 13, color: '#9ca3af', fontStyle: 'italic', paddingVertical: 8 },
  studentRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#f3f4f6' },
  studentInfo: { flex: 1 },
  stdName: { fontSize: 14, fontWeight: '600', color: '#111827' },
  stdRoll: { fontSize: 12, color: '#6b7280' },
  statusButtons: { flexDirection: 'row', gap: 6 },
  statusBtn: { width: 34, height: 34, borderRadius: 17, borderWidth: 1, borderColor: '#d1d5db', justifyContent: 'center', alignItems: 'center', backgroundColor: '#f9fafb' },
  statusBtnPresent: { backgroundColor: '#16a34a', borderColor: '#16a34a' },
  statusBtnAbsent: { backgroundColor: '#dc2626', borderColor: '#dc2626' },
  statusBtnLate: { backgroundColor: '#d97706', borderColor: '#d97706' },
  statusBtnText: { fontSize: 13, fontWeight: '700', color: '#374151' },
  textWhite: { color: '#ffffff' },
  submitBtn: { marginTop: 16 },
  statBox: { alignItems: 'center', paddingVertical: 14 },
  bigPct: { fontSize: 36, fontWeight: '800', color: '#1e3a8a', marginBottom: 4 },
  statLabel: { fontSize: 14, fontWeight: '600', color: '#4b5563' },
  statSub: { fontSize: 12, color: '#6b7280', marginTop: 4 },
  calHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  navBtn: { paddingHorizontal: 10, paddingVertical: 6, backgroundColor: '#f3f4f6', borderRadius: 8 },
  navBtnText: { fontSize: 12, fontWeight: '600', color: '#1e3a8a' },
  monthLabel: { fontSize: 15, fontWeight: '700', color: '#111827' },
  calGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  calHeaderCell: { width: '14.28%', alignItems: 'center', paddingVertical: 4 },
  calWeekday: { fontSize: 11, fontWeight: '700', color: '#9ca3af' },
  calCell: { width: '13.28%', margin: '0.5%', height: 42, borderRadius: 8, borderWidth: 1, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  calDayNum: { fontSize: 12, fontWeight: '600', color: '#374151' },
  calTag: { fontSize: 9, fontWeight: '800', marginTop: 1 },
});
