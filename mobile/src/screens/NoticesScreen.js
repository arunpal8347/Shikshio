import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl, ActivityIndicator } from 'react-native';
import { apiClient } from '../services/api.js';
import { Header } from '../components/Header.js';
import { Card } from '../components/Card.js';
import { Footer } from '../components/Footer.js';

export function NoticesScreen() {
  const [notices, setNotices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchNotices = async () => {
    try {
      const res = await apiClient.get('/notices');
      setNotices(res.data.data || []);
    } catch (err) {
      console.error('Failed to load notices', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchNotices();
  }, []);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#1e3a8a" />
      </View>
    );
  }

  const getPriorityStyle = (priority) => {
    if (priority === 'urgent') return styles.badgeUrgent;
    if (priority === 'high') return styles.badgeHigh;
    return styles.badgeNormal;
  };

  return (
    <View style={styles.container}>
      <Header title="Notice Board" />
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchNotices(); }} />
        }
      >
        {notices.length === 0 ? (
          <Card>
            <Text style={styles.emptyText}>No active announcements found.</Text>
          </Card>
        ) : (
          notices.map((n) => (
            <Card key={n._id} style={styles.noticeCard}>
              <View style={styles.headerRow}>
                <Text style={[styles.priorityBadge, getPriorityStyle(n.priority)]}>
                  {n.priority?.toUpperCase() || 'NORMAL'}
                </Text>
                <Text style={styles.dateText}>{new Date(n.publishedAt || n.createdAt).toLocaleDateString()}</Text>
              </View>

              <Text style={styles.titleText}>{n.title}</Text>
              <Text style={styles.contentText}>{n.content}</Text>

              <View style={styles.footerRow}>
                <Text style={styles.postedBy}>Posted by: {n.createdBy?.name || 'Administration'}</Text>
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
  container: { flex: 1, backgroundColor: '#f3f4f6' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  scroll: { padding: 16 },
  emptyText: { fontSize: 14, color: '#9ca3af', textAlign: 'center', paddingVertical: 20 },
  noticeCard: { marginBottom: 12 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  priorityBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, fontSize: 11, fontWeight: '700' },
  badgeUrgent: { backgroundColor: '#fee2e2', color: '#b91c1c' },
  badgeHigh: { backgroundColor: '#fef3c7', color: '#b45309' },
  badgeNormal: { backgroundColor: '#eff6ff', color: '#1d4ed8' },
  dateText: { fontSize: 12, color: '#6b7280' },
  titleText: { fontSize: 16, fontWeight: '700', color: '#111827', marginBottom: 6 },
  contentText: { fontSize: 14, color: '#374151', lineHeight: 20, marginBottom: 10 },
  footerRow: { borderTopWidth: 1, borderTopColor: '#f3f4f6', paddingTop: 8 },
  postedBy: { fontSize: 12, color: '#9ca3af', fontStyle: 'italic' },
});
