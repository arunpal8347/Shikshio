import React, { useState, useEffect } from 'react';
import { View, Text, Image, StyleSheet, ScrollView, ActivityIndicator } from 'react-native';
import { apiClient } from '../services/api.js';
import { useTenant } from '../context/TenantContext.js';
import { useTheme } from '../context/ThemeContext.js';
import { Header } from '../components/Header.js';
import { Card } from '../components/Card.js';
import { Footer } from '../components/Footer.js';

export function StudentProfileScreen({ route }) {
  const { schoolInfo, resolveMediaUrl } = useTenant();
  const { colors } = useTheme();
  const paramStudentId = route?.params?.studentId;
  const [student, setStudent] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        let sid = paramStudentId;
        if (!sid) {
          const dashRes = await apiClient.get('/dashboard');
          sid = dashRes.data.data?.student?.id || dashRes.data.data?.activeChild?.student?.id;
        }
        if (sid) {
          const res = await apiClient.get(`/students/${sid}`);
          setStudent(res.data.data);
        }
      } catch (err) {
        console.error('Failed to load profile ID card', err);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [paramStudentId]);

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.bg }]}>
        <ActivityIndicator size="large" color="#1e3a8a" />
      </View>
    );
  }

  const schoolLogo = resolveMediaUrl(schoolInfo?.logo);
  const photoUri = resolveMediaUrl(student?.photoUrl);

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <Header title="Digital Student ID Card" />
      <ScrollView contentContainerStyle={styles.scroll}>
        <Card style={styles.idCard}>
          <View style={styles.idBanner}>
            {schoolLogo ? (
              <Image source={{ uri: schoolLogo }} style={styles.schoolLogo} />
            ) : (
              <View style={[styles.schoolLogo, { backgroundColor: '#1e40af', justifyContent: 'center', alignItems: 'center' }]}>
                <Text style={{ color: '#ffffff', fontWeight: '800', fontSize: 14 }}>
                  {(schoolInfo?.name || 'SC')
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((w) => w[0]?.toUpperCase() || '')
                    .join('') || 'SC'}
                </Text>
              </View>
            )}
            <View style={{ flex: 1 }}>
              <Text style={styles.schoolName}>{schoolInfo?.name || 'School'}</Text>
              <Text style={styles.idSub}>OFFICIAL STUDENT IDENTITY CARD</Text>
            </View>
          </View>

          <View style={styles.photoWrap}>
            {photoUri ? (
              <Image source={{ uri: photoUri }} style={styles.photo} />
            ) : (
              <View style={[styles.photo, { backgroundColor: '#e2e8f0', justifyContent: 'center', alignItems: 'center' }]}>
                <Text style={{ fontSize: 28 }}>🎓</Text>
              </View>
            )}
            <Text style={[styles.stuName, { color: colors.text }]}>{student?.name || 'Student'}</Text>
            <Text style={{ fontSize: 13, fontWeight: '700', color: '#1d4ed8' }}>
              {student?.admissionNo || ''}
            </Text>
          </View>

          <View style={styles.details}>
            <Text style={[styles.detailRow, { color: colors.text }]}>
              Class: {student?.classId?.name || '-'} {student?.sectionId?.name || ''} • Roll No: {student?.rollNo || '-'}
            </Text>
            <Text style={[styles.detailRow, { color: colors.text }]}>
              DOB: {student?.dob ? new Date(student.dob).toLocaleDateString('en-IN') : '-'}
            </Text>
            <Text style={[styles.detailRow, { color: colors.text }]}>
              Mobile: {student?.mobile || '-'}
            </Text>
            <Text style={[styles.detailRow, { color: colors.text }]}>
              Parent: {student?.parentId?.name || '-'} ({student?.parentId?.mobile || '-'})
            </Text>
          </View>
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
  idCard: { borderWidth: 2, borderColor: '#1e3a8a', padding: 0, overflow: 'hidden' },
  idBanner: { backgroundColor: '#1e3a8a', padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
  schoolLogo: { width: 40, height: 40, borderRadius: 8, backgroundColor: '#fff' },
  schoolName: { color: '#ffffff', fontSize: 15, fontWeight: '800' },
  idSub: { color: '#bfdbfe', fontSize: 10, fontWeight: '700', letterSpacing: 0.6 },
  photoWrap: { alignItems: 'center', paddingVertical: 18 },
  photo: { width: 96, height: 96, borderRadius: 14, marginBottom: 10 },
  stuName: { fontSize: 18, fontWeight: '800' },
  details: { paddingHorizontal: 18, paddingBottom: 18, gap: 6 },
  detailRow: { fontSize: 13, fontWeight: '500' },
});
