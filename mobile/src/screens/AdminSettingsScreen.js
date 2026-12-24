import React, { useState, useEffect } from 'react';
import { View, Text, Image, StyleSheet, ScrollView, Switch, ActivityIndicator, Alert } from 'react-native';
import { apiClient } from '../services/api.js';
import { useTenant } from '../context/TenantContext.js';
import { useTheme } from '../context/ThemeContext.js';
import { Header } from '../components/Header.js';
import { Card } from '../components/Card.js';
import { Input } from '../components/Input.js';
import { Button } from '../components/Button.js';
import { Footer } from '../components/Footer.js';

export function AdminSettingsScreen() {
  const { resolveMediaUrl, refreshSchoolInfo } = useTenant();
  const { colors } = useTheme();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [lockDays, setLockDays] = useState('7');
  const [feeReceiptEmail, setFeeReceiptEmail] = useState(true);
  const [logoUrl, setLogoUrl] = useState('');

  useEffect(() => {
    async function load() {
      try {
        const res = await apiClient.get('/settings/school');
        const s = res.data.data;
        setName(s.name || '');
        setAddress(s.address || '');
        setPhone(s.phone || '');
        setEmail(s.email || '');
        setLockDays(String(s.attendanceLockDays ?? 7));
        setFeeReceiptEmail(s.feeReceiptEmailEnabled !== false);
        setLogoUrl(s.logo || '');
      } catch (err) {
        console.error('Failed to load school settings', err);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      await apiClient.put('/settings/school', {
        name: name.trim(),
        address: address.trim(),
        phone: phone.trim(),
        email: email.trim(),
        attendanceLockDays: Math.max(1, Math.min(90, Number(lockDays) || 7)),
        feeReceiptEmailEnabled: feeReceiptEmail,
      });
      await refreshSchoolInfo();
      Alert.alert('Saved', 'School settings updated!');
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'Failed to update settings');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.bg }]}>
        <ActivityIndicator size="large" color="#1e3a8a" />
      </View>
    );
  }

  const resolvedLogo = resolveMediaUrl(logoUrl);

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <Header title="School Profile" />
      <ScrollView contentContainerStyle={styles.scroll}>
        <Card>
          {resolvedLogo ? (
            <View style={{ alignItems: 'center', marginBottom: 12 }}>
              <Image source={{ uri: resolvedLogo }} style={{ width: 64, height: 64, borderRadius: 12, backgroundColor: '#fff' }} />
            </View>
          ) : null}
          <Input label="School Name" value={name} onChangeText={setName} />
          <Input label="Campus Address" value={address} onChangeText={setAddress} />
          <Input label="Phone" value={phone} onChangeText={setPhone} />
          <Input label="Contact Email" value={email} onChangeText={setEmail} autoCapitalize="none" />
          <Input label="Attendance Lock Window (Days)" value={lockDays} onChangeText={setLockDays} keyboardType="numeric" />
          <View style={styles.switchRow}>
            <Text style={{ fontSize: 13, fontWeight: '600', color: colors.text }}>Fee Receipt Emails</Text>
            <Switch value={feeReceiptEmail} onValueChange={setFeeReceiptEmail} />
          </View>
          <Button title="Save Profile" onPress={handleSave} loading={saving} />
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
  switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
});
