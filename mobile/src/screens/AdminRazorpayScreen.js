import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, Alert } from 'react-native';
import { apiClient } from '../services/api.js';
import { useTheme } from '../context/ThemeContext.js';
import { Header } from '../components/Header.js';
import { Card } from '../components/Card.js';
import { Input } from '../components/Input.js';
import { Button } from '../components/Button.js';
import { Footer } from '../components/Footer.js';

export function AdminRazorpayScreen() {
  const { colors } = useTheme();
  const [info, setInfo] = useState(null);
  const [keyId, setKeyId] = useState('');
  const [keySecret, setKeySecret] = useState('');
  const [webhookSecret, setWebhookSecret] = useState('');
  const [mode, setMode] = useState('test');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toggling, setToggling] = useState(false);

  const loadSettings = async () => {
    try {
      const res = await apiClient.get('/settings/razorpay');
      setInfo(res.data.data);
      setMode(res.data.data?.mode || 'test');
    } catch (err) {
      console.error('Failed to load Razorpay settings', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const handleSave = async () => {
    if (!keyId.trim() || !keySecret.trim() || !webhookSecret.trim()) {
      Alert.alert('Validation', 'Key ID, Key Secret, and Webhook Secret are required.');
      return;
    }
    setSaving(true);
    try {
      await apiClient.post('/settings/razorpay', {
        keyId: keyId.trim(),
        keySecret: keySecret.trim(),
        webhookSecret: webhookSecret.trim(),
        mode,
      });
      setKeySecret('');
      setWebhookSecret('');
      Alert.alert('Saved', 'Razorpay credentials encrypted & saved!');
      await loadSettings();
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'Unable to save Razorpay keys');
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    try {
      const res = await apiClient.post('/settings/razorpay/test');
      Alert.alert('Connection Test', res.data?.message || 'Connection verified!');
    } catch (err) {
      Alert.alert('Failed', err.response?.data?.message || 'Connection failed');
    }
  };

  const handleToggle = async () => {
    const nextState = !(info?.isEnabled !== false);
    setToggling(true);
    try {
      await apiClient.patch('/settings/razorpay/toggle', { enabled: nextState });
      await loadSettings();
      Alert.alert(
        nextState ? 'Enabled' : 'Turned OFF',
        nextState ? 'Online fee payments enabled for students & parents.' : 'Online fee payments hidden from students & parents.'
      );
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'Unable to update toggle');
    } finally {
      setToggling(false);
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
      <Header title="Razorpay Gateway" />
      <ScrollView contentContainerStyle={styles.scroll}>
        <Card style={{ marginBottom: 14 }}>
          <Text style={[styles.title, { color: colors.text }]}>
            Status: {info?.isConfigured
              ? info?.isEnabled !== false
                ? `ACTIVE (${(info.mode || 'test').toUpperCase()})`
                : 'PAUSED / DISABLED'
              : 'NOT CONFIGURED'}
          </Text>
          {info?.maskedKeyId && (
            <Text style={{ fontSize: 12, color: colors.subtext, marginBottom: 6 }}>
              Active Key ID: {info.maskedKeyId}
            </Text>
          )}
          <Text style={{ fontSize: 11, color: colors.subtext }}>
            Webhook URL: {info?.webhookUrl || '-'}
          </Text>
          {info?.isConfigured && (
            <View style={{ gap: 8, marginTop: 12 }}>
              <Button
                title={info?.isEnabled !== false ? 'Turn OFF Online Payments' : 'Turn ON Online Payments'}
                variant={info?.isEnabled !== false ? 'danger' : 'primary'}
                onPress={handleToggle}
                loading={toggling}
              />
              <Button title="Test Razorpay Connection" variant="outline" onPress={handleTest} />
            </View>
          )}
        </Card>

        <Card style={{ marginBottom: 14 }}>
          <Text style={[styles.title, { color: colors.text }]}>Razorpay Transaction Charges</Text>
          <Text style={{ fontSize: 12, fontWeight: '700', color: '#1e3a8a', marginBottom: 4 }}>
            Standard Fee: 2.00% + 18% GST (= 2.36% per transaction)
          </Text>
          <Text style={{ fontSize: 12, color: colors.subtext, lineHeight: 18 }}>
            Example: On ₹10,000 online fee payment, Razorpay deducts ~₹236 and settles ~₹9,764 to the school bank account (T+2 days). International cards ~3% + GST.
          </Text>
        </Card>

        <Card>
          <Text style={[styles.title, { color: colors.text }]}>Update Encrypted Keys</Text>
          <Input label="Razorpay Key ID *" value={keyId} onChangeText={setKeyId} placeholder="rzp_test_..." autoCapitalize="none" />
          <Input label="Razorpay Key Secret *" value={keySecret} onChangeText={setKeySecret} secureTextEntry autoCapitalize="none" />
          <Input label="Razorpay Webhook Secret *" value={webhookSecret} onChangeText={setWebhookSecret} secureTextEntry autoCapitalize="none" />
          <View style={styles.modeRow}>
            {['test', 'live'].map((m) => (
              <TouchableOpacity
                key={m}
                onPress={() => setMode(m)}
                style={[styles.chip, mode === m && styles.chipActive]}
              >
                <Text style={[styles.chipText, mode === m && styles.chipTextActive]}>{m.toUpperCase()} MODE</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Button title="Encrypt & Save Keys" onPress={handleSave} loading={saving} />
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
  title: { fontSize: 15, fontWeight: '700', marginBottom: 8 },
  modeRow: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10, backgroundColor: '#e5e7eb' },
  chipActive: { backgroundColor: '#1e3a8a' },
  chipText: { fontSize: 12, fontWeight: '700', color: '#374151' },
  chipTextActive: { color: '#ffffff' },
});
