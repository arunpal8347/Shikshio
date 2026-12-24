import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl, ActivityIndicator } from 'react-native';
import { apiClient } from '../services/api.js';
import { Header } from '../components/Header.js';
import { Card } from '../components/Card.js';
import { Footer } from '../components/Footer.js';

export function LibraryScreen() {
  const [tab, setTab] = useState('issues');
  const [books, setBooks] = useState([]);
  const [issues, setIssues] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadLibrary = async () => {
    try {
      const [resBooks, resIssues] = await Promise.all([
        apiClient.get('/library/books'),
        apiClient.get('/library/issues'),
      ]);
      setBooks(resBooks.data.data || []);
      setIssues(resIssues.data.data || []);
    } catch (err) {
      console.error('Failed to load library', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadLibrary();
  }, []);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#1e3a8a" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Header title="School Library" />
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadLibrary(); }} />
        }
      >
        <View style={styles.tabs}>
          <TouchableOpacity
            onPress={() => setTab('issues')}
            style={[styles.tabBtn, tab === 'issues' && styles.tabBtnActive]}
          >
            <Text style={[styles.tabText, tab === 'issues' && styles.tabTextActive]}>
              Issued Books ({issues.length})
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setTab('catalog')}
            style={[styles.tabBtn, tab === 'catalog' && styles.tabBtnActive]}
          >
            <Text style={[styles.tabText, tab === 'catalog' && styles.tabTextActive]}>
              Catalog ({books.length})
            </Text>
          </TouchableOpacity>
        </View>

        {tab === 'issues' ? (
          issues.length === 0 ? (
            <Card><Text style={styles.emptyText}>No issued books found.</Text></Card>
          ) : (
            issues.map((item) => (
              <Card key={item._id} style={styles.itemCard}>
                <View style={styles.rowBetween}>
                  <Text style={styles.bookTitle}>{item.bookId?.title || 'Book'}</Text>
                  <Text style={[styles.statusBadge, item.status === 'returned' ? styles.statusReturned : styles.statusIssued]}>
                    {item.status.toUpperCase()}
                  </Text>
                </View>
                <Text style={styles.meta}>
                  Due: {new Date(item.dueDate).toLocaleDateString()} • Student: {item.studentId?.name || ''}
                </Text>
              </Card>
            ))
          )
        ) : books.length === 0 ? (
          <Card><Text style={styles.emptyText}>No books in catalog.</Text></Card>
        ) : (
          books.map((b) => (
            <Card key={b._id} style={styles.itemCard}>
              <View style={styles.rowBetween}>
                <Text style={styles.bookTitle}>{b.title}</Text>
                <Text style={styles.availText}>{b.availableCopies}/{b.totalCopies} avail</Text>
              </View>
              <Text style={styles.meta}>
                {b.author || 'Unknown Author'} • Shelf {b.shelfCode || 'N/A'}
              </Text>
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
  tabs: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  tabBtn: { flex: 1, paddingVertical: 10, backgroundColor: '#ffffff', borderRadius: 10, alignItems: 'center', borderWidth: 1, borderColor: '#e5e7eb' },
  tabBtnActive: { backgroundColor: '#1e3a8a', borderColor: '#1e3a8a' },
  tabText: { fontSize: 13, fontWeight: '600', color: '#374151' },
  tabTextActive: { color: '#ffffff' },
  emptyText: { fontSize: 13, color: '#9ca3af', textAlign: 'center', paddingVertical: 16 },
  itemCard: { marginBottom: 10 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  bookTitle: { fontSize: 15, fontWeight: '700', color: '#111827', flex: 1, marginRight: 8 },
  meta: { fontSize: 12, color: '#6b7280', marginTop: 4 },
  availText: { fontSize: 12, fontWeight: '700', color: '#16a34a' },
  statusBadge: { fontSize: 10, fontWeight: '700', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  statusIssued: { backgroundColor: '#fef3c7', color: '#92400e' },
  statusReturned: { backgroundColor: '#dcfce7', color: '#166534' },
});

