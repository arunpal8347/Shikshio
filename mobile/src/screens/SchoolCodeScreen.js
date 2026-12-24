import React, { useState } from 'react';
import { View, Text, Image, StyleSheet, Alert, KeyboardAvoidingView, Platform, ScrollView, TouchableOpacity, Linking } from 'react-native';
import { useTenant } from '../context/TenantContext.js';
import { useTheme } from '../context/ThemeContext.js';
import { config } from '../config/env.js';
import { Input } from '../components/Input.js';
import { Button } from '../components/Button.js';
import { Footer } from '../components/Footer.js';

export function SchoolCodeScreen() {
  const { selectSchool } = useTenant();
  const { colors } = useTheme();
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    setError('');
    const slug = code.trim().toLowerCase();

    if (!slug) {
      setError('Please enter your school code');
      return;
    }

    if (slug.length < 3 || slug.length > 30 || !/^[a-z0-9-]+$/.test(slug)) {
      setError('School code must be 3-30 lowercase letters, numbers, or hyphens');
      return;
    }

    setLoading(true);
    try {
      await selectSchool(slug);
    } catch (err) {
      setError(err.message || 'Invalid school code. Please verify with your school.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.container, { backgroundColor: colors.bg }]}
    >
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={[styles.card, { backgroundColor: colors.card }]}>
          <View style={{ alignItems: 'center', marginBottom: 14 }}>
            <Image
              source={require('../../assets/icon.png')}
              style={{ width: 84, height: 84, borderRadius: 18, resizeMode: 'contain' }}
            />
            <Text style={{ fontSize: 12, fontWeight: '700', color: '#1e3a8a', marginTop: 4 }}>
              {config.APP_NAME} — {config.APP_TAGLINE}
            </Text>
          </View>
          <Text style={[styles.heading, { color: colors.text }]}>Enter School Code</Text>
          <Text style={styles.subtext}>
            Enter the unique school code provided by your institution (e.g. greenwood-high).
          </Text>

          <Input
            label="School Code"
            placeholder="e.g. greenwood-high"
            value={code}
            onChangeText={(txt) => {
              setCode(txt);
              if (error) setError('');
            }}
            error={error}
            autoCapitalize="none"
          />

          <Button
            title="Continue to Login"
            onPress={handleSubmit}
            loading={loading}
          />

          <TouchableOpacity
            onPress={() => Linking.openURL(`${config.DEFAULT_PROTOCOL}://app.${config.ROOT_DOMAIN}`)}
            style={{ marginTop: 16, alignItems: 'center' }}
          >
            <Text style={{ fontSize: 12, fontWeight: '600', color: '#2563eb' }}>
              New school? Register on web & return here to log in →
            </Text>
          </TouchableOpacity>
        </View>

        <Footer />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f3f4f6',
  },
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 24,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 4,
  },
  heading: {
    fontSize: 22,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 8,
    textAlign: 'center',
  },
  subtext: {
    fontSize: 14,
    color: '#6b7280',
    textAlign: 'center',
    marginBottom: 24,
    lineHeight: 20,
  },
});
