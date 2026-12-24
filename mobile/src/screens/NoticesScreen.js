import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  ActivityIndicator,
  TouchableOpacity,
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

const PRIORITIES = ['normal', 'high', 'urgent'];
const TARGETS = ['all', 'student', 'parent', 'teacher', 'accountant'];

export function NoticesScreen() {
  const { user } = useAuth();
  const { colors } = useTheme();
  const canCreate = user?.role === 'school_admin' || user?.role === 'teacher';
  const isAdmin = user?.role === 'school_admin';

  const [notices, setNotices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [priority, setPriority] = useState('normal');
  const [targetRole, setTargetRole] = useState('all');
  const [saving, setSaving] = useState(false);

  const loadNotices = async () => {
    try {
      const res = await apiClient.get('/notices');
      setNotices(res.data.data || []);
    } catch (err) {
      console.error('Failed to fetch notices', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadNotices();
  }, []);

  const handlePublish = async () => {
    if (!title.trim() || !content.trim()) {
      return Alert.alert('Validation', 'Title and message are required.');
    }
    setSaving(true);
    try {
      await apiClient.post('/notices', {
        title: title.trim(),
        content: content.trim(),
        priority,
        targetRoles: [targetRole],
      });
      Alert.alert('Published', 'Notice has been published.');
      setTitle('');
      setContent('');
      setShowForm(false);
      loadNotices();
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'Failed to publish notice');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (id) => {
    Alert.alert('Delete Notice', 'Remove this notice permanently?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await apiClient.delete(`/notices/${id}`);
            loadNotices();
          } catch (err) {
            Alert.alert('Error', err.response?.data?.message || 'Failed to delete notice');
          }
        },
      },
    ]);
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
      <Header title="Notice Board" />
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadNotices(); }} />
        }
      >
        {canCreate && (
          <View style={{ marginBottom: 12 }}>
            <Button
              title={showForm ? 'Cancel' : '+ Publish Notice'}
              variant={showForm ? 'outline' : 'primary'}
              onPress={() => setShowForm((v) => !v)}
            />
          </View>
        )}

        {canCreate && showForm && (
          <Card>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>New School Notice</Text>
            <Input label="Title*" value={title} onChangeText={setTitle} placeholder="Holiday Announcement" autoCapitalize="sentences" />
            <Input label="Message*" value={content} onChangeText={setContent} placeholder="Write announcement details..." autoCapitalize="sentences" />

            <Text style={[styles.label, { color: colors.subtext }]}>Priority</Text>
            <View style={styles.pillRow}>
              {PRIORITIES.map((p) => (
                <TouchableOpacity key={p} onPress={() => setPriority(p)} style={[styles.pill, priority === p && styles.pillActive]}>
                  <Text style={[styles.pillText, priority === p && styles.pillTextActive]}>{p.toUpperCase()}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={[styles.label, { color: colors.subtext }]}>Audience</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
              {TARGETS.map((t) => (
                <TouchableOpacity key={t} onPress={() => setTargetRole(t)} style={[styles.pill, targetRole === t && styles.pillActive]}>
                  <Text style={[styles.pillText, targetRole === t && styles.pillTextActive]}>{t.toUpperCase()}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <Button title="Publish Now" onPress={handlePublish} loading={saving} />
          </Card>
        )}

        {notices.length === 0 ? (
          <Card>
            <Text style={styles.emptyText}>No notices published yet.</Text>
          </Card>
        ) : (
          notices.map((n) => (
            <Card key={n._id} style={styles.noticeCard}>
              <View style={styles.headerRow}>
                <View style={[styles.priorityBadge, n.priority === 'urgent' || n.priority === 'high' ? styles.highBadge : styles.normalBadge]}>
                  <Text style={[styles.priorityText, (n.priority === 'urgent' || n.priority === 'high') && styles.highText]}>
                    {n.priority?.toUpperCase() || 'GENERAL'}
                  </Text>
                </View>
                <Text style={styles.date}>{new Date(n.publishedAt || n.createdAt).toLocaleDateString()}</Text>
              </View>
              <Text style={[styles.title, { color: colors.text }]}>{n.title}</Text>
              <Text style={[styles.content, { color: colors.subtext }]}>{n.content}</Text>
              <View style={styles.footerRow}>
                {n.createdBy ? (
                  <Text style={styles.author}>Posted by: {n.createdBy.name}</Text>
                ) : <View />}
                {isAdmin && (
                  <TouchableOpacity onPress={() => handleDelete(n._id)}>
                    <Text style={styles.deleteLink}>Delete</Text>
                  </TouchableOpacity>
                )}
              </View>
            </Card>
          ))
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
  pillRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  pill: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 8, backgroundColor: '#e5e7eb', marginRight: 6 },
  pillActive: { backgroundColor: '#1e3a8a' },
  pillText: { fontSize: 11, fontWeight: '700', color: '#374151' },
  pillTextActive: { color: '#ffffff' },
  emptyText: { fontSize: 14, color: '#9ca3af', textAlign: 'center', paddingVertical: 20 },
  noticeCard: { marginBottom: 12 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  priorityBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  normalBadge: { backgroundColor: '#eff6ff' },
  highBadge: { backgroundColor: '#fee2e2' },
  priorityText: { fontSize: 10, fontWeight: '700', color: '#1d4ed8' },
  highText: { color: '#dc2626' },
  date: { fontSize: 12, color: '#9ca3af' },
  title: { fontSize: 16, fontWeight: '700', marginBottom: 6 },
  content: { fontSize: 14, lineHeight: 20 },
  footerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 },
  author: { fontSize: 12, color: '#9ca3af', fontStyle: 'italic' },
  deleteLink: { fontSize: 12, fontWeight: '700', color: '#dc2626' },
});
