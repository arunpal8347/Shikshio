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

export function LibraryScreen() {
  const { user } = useAuth();
  const { colors } = useTheme();
  const isStaff = user?.role === 'school_admin' || user?.role === 'teacher';

  const [tab, setTab] = useState('books');
  const [books, setBooks] = useState([]);
  const [issues, setIssues] = useState([]);
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [showAddBook, setShowAddBook] = useState(false);
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [isbn, setIsbn] = useState('');
  const [shelfCode, setShelfCode] = useState('');
  const [totalCopies, setTotalCopies] = useState('3');
  const [saving, setSaving] = useState(false);

  const [issuingBook, setIssuingBook] = useState(null);
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [dueDays, setDueDays] = useState('14');

  const loadData = async () => {
    try {
      const reqs = [
        apiClient.get('/library/books'),
        apiClient.get('/library/issues'),
      ];
      if (isStaff) reqs.push(apiClient.get('/students').catch(() => ({ data: { data: [] } })));

      const [booksRes, issuesRes, stdRes] = await Promise.all(reqs);
      setBooks(booksRes.data.data || []);
      setIssues(issuesRes.data.data || []);
      if (stdRes) {
        const sList = stdRes.data.data || [];
        setStudents(sList);
        if (!selectedStudentId && sList.length > 0) setSelectedStudentId(sList[0]._id);
      }
    } catch (err) {
      console.error('Failed to load library data', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleAddBook = async () => {
    if (!title.trim()) return Alert.alert('Validation', 'Book title is required.');
    setSaving(true);
    try {
      await apiClient.post('/library/books', {
        title: title.trim(),
        author: author.trim(),
        isbn: isbn.trim(),
        shelfCode: shelfCode.trim(),
        totalCopies: Number(totalCopies) || 1,
      });
      Alert.alert('Success', 'Book added to library catalog!');
      setTitle('');
      setAuthor('');
      setIsbn('');
      setShelfCode('');
      setShowAddBook(false);
      loadData();
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'Failed to add book');
    } finally {
      setSaving(false);
    }
  };

  const handleIssueBook = async () => {
    if (!issuingBook || !selectedStudentId) {
      return Alert.alert('Validation', 'Select a student.');
    }
    const days = Math.max(1, Number(dueDays) || 14);
    const dueDate = new Date(Date.now() + days * 86400000).toISOString();
    setSaving(true);
    try {
      await apiClient.post('/library/issue', {
        bookId: issuingBook._id,
        studentId: selectedStudentId,
        dueDate,
      });
      Alert.alert('Issued', `"${issuingBook.title}" issued successfully!`);
      setIssuingBook(null);
      setTab('issued');
      loadData();
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'Failed to issue book');
    } finally {
      setSaving(false);
    }
  };

  const handleReturn = async (issueId) => {
    try {
      await apiClient.post(`/library/return/${issueId}`, {});
      Alert.alert('Returned', 'Book marked as returned.');
      loadData();
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'Failed to mark return');
    }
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
      <Header title="School Library" />
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadData(); }} />
        }
      >
        <View style={styles.tabs}>
          <TouchableOpacity
            onPress={() => setTab('books')}
            style={[styles.tabBtn, tab === 'books' && styles.tabBtnActive]}
          >
            <Text style={[styles.tabText, tab === 'books' && styles.tabTextActive]}>
              Catalog ({books.length})
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setTab('issued')}
            style={[styles.tabBtn, tab === 'issued' && styles.tabBtnActive]}
          >
            <Text style={[styles.tabText, tab === 'issued' && styles.tabTextActive]}>
              Issued ({issues.filter((i) => i.status === 'issued').length})
            </Text>
          </TouchableOpacity>
        </View>

        {isStaff && tab === 'books' && (
          <View style={{ marginBottom: 12 }}>
            <Button
              title={showAddBook ? 'Cancel' : '+ Add New Book'}
              variant={showAddBook ? 'outline' : 'primary'}
              onPress={() => setShowAddBook((v) => !v)}
            />
          </View>
        )}

        {isStaff && showAddBook && tab === 'books' && (
          <Card>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Add Library Book</Text>
            <Input label="Book Title*" value={title} onChangeText={setTitle} placeholder="NCERT Physics Class 10" autoCapitalize="words" />
            <Input label="Author" value={author} onChangeText={setAuthor} placeholder="H.C. Verma" autoCapitalize="words" />
            <Input label="ISBN" value={isbn} onChangeText={setIsbn} placeholder="978-81-..." />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Input label="Shelf Code" value={shelfCode} onChangeText={setShelfCode} placeholder="A-12" />
              </View>
              <View style={{ flex: 1 }}>
                <Input label="Copies*" value={totalCopies} onChangeText={setTotalCopies} keyboardType="numeric" />
              </View>
            </View>
            <Button title="Save Book" onPress={handleAddBook} loading={saving} />
          </Card>
        )}

        {isStaff && issuingBook && tab === 'books' && (
          <Card style={{ borderColor: '#1e3a8a', borderWidth: 1 }}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Issue: {issuingBook.title}</Text>
            <Text style={[styles.meta, { color: colors.subtext, marginBottom: 6 }]}>Select Student:</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
              {students.slice(0, 40).map((s) => (
                <TouchableOpacity
                  key={s._id}
                  onPress={() => setSelectedStudentId(s._id)}
                  style={[styles.pill, selectedStudentId === s._id && styles.pillActive]}
                >
                  <Text style={[styles.pillText, selectedStudentId === s._id && styles.pillTextActive]}>
                    {s.name} ({s.admissionNo})
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <Input label="Due In (Days)" value={dueDays} onChangeText={setDueDays} keyboardType="numeric" />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Button title="Confirm Issue" onPress={handleIssueBook} loading={saving} />
              </View>
              <View style={{ flex: 1 }}>
                <Button title="Cancel" variant="outline" onPress={() => setIssuingBook(null)} />
              </View>
            </View>
          </Card>
        )}

        {tab === 'issued' ? (
          issues.length === 0 ? (
            <Card><Text style={styles.emptyText}>No books issued yet.</Text></Card>
          ) : (
            issues.map((i) => (
              <Card key={i._id} style={styles.itemCard}>
                <View style={styles.rowBetween}>
                  <Text style={[styles.bookTitle, { color: colors.text }]}>{i.bookId?.title || 'Book'}</Text>
                  <Text style={[styles.statusBadge, i.status === 'returned' ? styles.statusReturned : styles.statusIssued]}>
                    {i.status.toUpperCase()}
                  </Text>
                </View>
                {i.studentId?.name ? (
                  <Text style={[styles.meta, { color: colors.subtext }]}>
                    Student: {i.studentId.name} ({i.studentId.admissionNo})
                  </Text>
                ) : null}
                <Text style={[styles.meta, { color: colors.subtext }]}>
                  Issued: {new Date(i.issuedAt).toLocaleDateString()} • Due: {new Date(i.dueDate).toLocaleDateString()}
                </Text>
                {isStaff && i.status === 'issued' && (
                  <TouchableOpacity onPress={() => handleReturn(i._id)} style={styles.returnBtn}>
                    <Text style={styles.returnBtnText}>✓ Mark Returned</Text>
                  </TouchableOpacity>
                )}
              </Card>
            ))
          )
        ) : books.length === 0 ? (
          <Card><Text style={styles.emptyText}>No books in catalog yet.</Text></Card>
        ) : (
          books.map((b) => (
            <Card key={b._id} style={styles.itemCard}>
              <View style={styles.rowBetween}>
                <Text style={[styles.bookTitle, { color: colors.text }]}>{b.title}</Text>
                <Text style={styles.availText}>{b.availableCopies}/{b.totalCopies} avail</Text>
              </View>
              <Text style={[styles.meta, { color: colors.subtext }]}>
                {b.author || 'Unknown Author'} • Shelf {b.shelfCode || 'N/A'}
              </Text>
              {isStaff && b.availableCopies > 0 && (
                <TouchableOpacity onPress={() => setIssuingBook(b)} style={styles.issueLinkBtn}>
                  <Text style={styles.issueLinkText}>Issue to Student →</Text>
                </TouchableOpacity>
              )}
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
  sectionTitle: { fontSize: 16, fontWeight: '700', marginBottom: 10 },
  tabs: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  tabBtn: { flex: 1, paddingVertical: 10, backgroundColor: '#ffffff', borderRadius: 10, alignItems: 'center', borderWidth: 1, borderColor: '#e5e7eb' },
  tabBtnActive: { backgroundColor: '#1e3a8a', borderColor: '#1e3a8a' },
  tabText: { fontSize: 13, fontWeight: '600', color: '#374151' },
  tabTextActive: { color: '#ffffff' },
  pill: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8, backgroundColor: '#e5e7eb', marginRight: 8 },
  pillActive: { backgroundColor: '#1e3a8a' },
  pillText: { fontSize: 12, fontWeight: '600', color: '#374151' },
  pillTextActive: { color: '#ffffff' },
  emptyText: { fontSize: 13, color: '#9ca3af', textAlign: 'center', paddingVertical: 16 },
  itemCard: { marginBottom: 10 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  bookTitle: { fontSize: 15, fontWeight: '700', flex: 1, marginRight: 8 },
  meta: { fontSize: 12, marginTop: 4 },
  availText: { fontSize: 12, fontWeight: '700', color: '#16a34a' },
  statusBadge: { fontSize: 10, fontWeight: '700', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  statusIssued: { backgroundColor: '#fef3c7', color: '#92400e' },
  statusReturned: { backgroundColor: '#dcfce7', color: '#166534' },
  issueLinkBtn: { marginTop: 8, alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 6, backgroundColor: '#eff6ff' },
  issueLinkText: { fontSize: 12, fontWeight: '700', color: '#1e3a8a' },
  returnBtn: { marginTop: 8, alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 6, backgroundColor: '#dcfce7' },
  returnBtnText: { fontSize: 12, fontWeight: '700', color: '#166534' },
});
