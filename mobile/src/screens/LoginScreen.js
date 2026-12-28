import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Image,
} from 'react-native';
import { useAuth } from '../context/AuthContext.js';
import { useTenant } from '../context/TenantContext.js';
import { useTheme } from '../context/ThemeContext.js';
import { config } from '../config/env.js';
import { Input } from '../components/Input.js';
import { Button } from '../components/Button.js';
import { Footer } from '../components/Footer.js';

const ROLES = [
  { id: 'student', label: 'Student', isMobile: true },
  { id: 'parent', label: 'Parent', isMobile: true },
  { id: 'teacher', label: 'Teacher', isMobile: true },
  { id: 'accountant', label: 'Accountant', isMobile: false },
  { id: 'school_admin', label: 'Admin', isMobile: false },
];

export function LoginScreen() {
  const { login, requestAdminOtp, verifyAdminOtp } = useAuth();
  const { schoolSlug, schoolInfo, resolveMediaUrl, changeSchool } = useTenant();
  const { colors } = useTheme();
  const logoUri = resolveMediaUrl(schoolInfo?.logo);

  const [selectedRole, setSelectedRole] = useState('student');
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const activeRoleConfig = ROLES.find((r) => r.id === selectedRole);
  const isAdminOtpOnly = selectedRole === 'school_admin';

  useEffect(() => {
    if (!otpSent || secondsLeft <= 0) return;
    const t = setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(t);
  }, [otpSent, secondsLeft]);

  const sendOtp = async () => {
    setError('');
    setNotice('');
    if (!loginId.trim()) {
      setError('Please enter your School Admin email address');
      return;
    }
    setLoading(true);
    try {
      const res = await requestAdminOtp(loginId.trim());
      setOtpSent(true);
      setOtp('');
      setSecondsLeft(res?.data?.resendCooldownSeconds || 60);
      setNotice(res.message || '6-digit OTP sent. Valid for 1 minute.');
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to send OTP');
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async () => {
    setError('');
    setNotice('');
    if (!loginId.trim()) {
      setError(`Please enter your ${activeRoleConfig.isMobile ? 'mobile number' : 'email'}`);
      return;
    }

    if (isAdminOtpOnly) {
      if (!otpSent) {
        await sendOtp();
        return;
      }
      if (!/^\d{6}$/.test(otp.trim())) {
        setError('Enter the 6-digit OTP code');
        return;
      }
      setLoading(true);
      try {
        await verifyAdminOtp(loginId.trim(), otp.trim());
      } catch (err) {
        setError(err.response?.data?.message || 'Invalid or expired OTP');
      } finally {
        setLoading(false);
      }
      return;
    }

    if (!password) {
      setError('Please enter your password');
      return;
    }

    setLoading(true);
    try {
      await login(selectedRole, loginId.trim(), password);
    } catch (err) {
      setError(err.response?.data?.message || 'Invalid credentials or login failed');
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
          <View style={styles.headerRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
              {logoUri ? (
                <Image
                  source={{ uri: logoUri }}
                  style={{ width: 44, height: 44, borderRadius: 10, backgroundColor: '#ffffff' }}
                />
              ) : (
                <View
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 10,
                    backgroundColor: '#1e3a8a',
                    justifyContent: 'center',
                    alignItems: 'center',
                  }}
                >
                  <Text style={{ color: '#ffffff', fontSize: 16, fontWeight: '800' }}>
                    {(schoolInfo?.name || schoolSlug || 'SC')
                      .split(/\s+/)
                      .slice(0, 2)
                      .map((w) => w[0]?.toUpperCase() || '')
                      .join('') || 'SC'}
                  </Text>
                </View>
              )}
              <View style={{ flex: 1 }}>
                <Text style={[styles.schoolTitle, { color: colors.text }]} numberOfLines={2}>
                  {schoolInfo?.name || schoolSlug}
                </Text>
                <Text style={[styles.subtitle, { color: colors.subtext }]}>
                  {schoolSlug}.{config.ROOT_DOMAIN}
                </Text>
              </View>
            </View>
            <TouchableOpacity onPress={changeSchool} style={styles.changeSchoolBtn}>
              <Text style={styles.changeSchoolText}>Change School</Text>
            </TouchableOpacity>
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabsContainer}>
            {ROLES.map((role) => (
              <TouchableOpacity
                key={role.id}
                onPress={() => {
                  setSelectedRole(role.id);
                  setError('');
                  setOtpSent(false);
                  setOtp('');
                  setSecondsLeft(0);
                  setNotice('');
                }}
                style={[styles.tab, selectedRole === role.id && styles.activeTab]}
              >
                <Text style={[styles.tabText, selectedRole === role.id && styles.activeTabText]}>
                  {role.label}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          {error ? <Text style={styles.errorBanner}>{error}</Text> : null}
          {notice ? <Text style={[styles.errorBanner, { backgroundColor: '#ecfdf5', color: '#065f46', borderColor: '#a7f3d0' }]}>{notice}</Text> : null}

          <Input
            label={activeRoleConfig.isMobile ? 'Mobile Number' : 'Email Address'}
            placeholder={activeRoleConfig.isMobile ? 'e.g. 9876543210' : 'e.g. admin@school.com'}
            value={loginId}
            onChangeText={(txt) => {
              setLoginId(txt);
              if (error) setError('');
            }}
            keyboardType={activeRoleConfig.isMobile ? 'phone-pad' : 'email-address'}
          />

          {isAdminOtpOnly ? (
            otpSent ? (
              <View style={{ marginBottom: 10 }}>
                <Input
                  label={`Enter 6-Digit Gmail OTP (${secondsLeft > 0 ? `${secondsLeft}s` : 'Expired'})`}
                  placeholder="123456"
                  value={otp}
                  onChangeText={(txt) => setOtp(txt.replace(/\D/g, '').slice(0, 6))}
                  keyboardType="number-pad"
                />
                {secondsLeft === 0 ? (
                  <TouchableOpacity onPress={sendOtp} disabled={loading}>
                    <Text style={{ fontSize: 13, fontWeight: '700', color: '#2563eb' }}>Resend OTP</Text>
                  </TouchableOpacity>
                ) : (
                  <Text style={{ fontSize: 12, color: colors.subtext }}>
                    Resend available after {secondsLeft}s (max 5 / 15 min)
                  </Text>
                )}
              </View>
            ) : null
          ) : (
            <Input
              label="Password"
              placeholder="Enter password"
              value={password}
              onChangeText={(txt) => {
                setPassword(txt);
                if (error) setError('');
              }}
              secureTextEntry
            />
          )}

          <Button
            title={
              isAdminOtpOnly
                ? otpSent ? 'Verify OTP & Sign In' : 'Send 6-Digit Gmail OTP'
                : `Log in as ${activeRoleConfig.label}`
            }
            onPress={handleLogin}
            loading={loading}
          />

          {activeRoleConfig.isMobile && (
            <View style={styles.helpBox}>
              <Text style={styles.helpTitle}>First time logging in?</Text>
              <Text style={styles.helpText}>
                Default password is FIRSTNAME + DDMMYYYY (e.g. RAHUL15082012). You will be prompted to set a new password upon login.
              </Text>
            </View>
          )}
        </View>

        <Footer />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: 20 },
  card: {
    borderRadius: 16,
    padding: 20,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 4,
  },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  schoolTitle: { fontSize: 18, fontWeight: '700' },
  subtitle: { fontSize: 12, marginTop: 2 },
  changeSchoolBtn: { paddingHorizontal: 8, paddingVertical: 4, backgroundColor: '#eff6ff', borderRadius: 6 },
  changeSchoolText: { fontSize: 12, color: '#1d4ed8', fontWeight: '600' },
  tabsContainer: { flexDirection: 'row', marginBottom: 20, borderBottomWidth: 1, borderBottomColor: '#e5e7eb', paddingBottom: 4 },
  tab: { paddingVertical: 8, paddingHorizontal: 14, borderRadius: 8, marginRight: 6 },
  activeTab: { backgroundColor: '#1e3a8a' },
  tabText: { fontSize: 14, color: '#4b5563', fontWeight: '500' },
  activeTabText: { color: '#ffffff', fontWeight: '700' },
  errorBanner: {
    backgroundColor: '#fef2f2',
    color: '#b91c1c',
    padding: 10,
    borderRadius: 8,
    fontSize: 13,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#fecaca',
  },
  helpBox: {
    marginTop: 16,
    backgroundColor: '#f8fafc',
    padding: 12,
    borderRadius: 8,
    borderLeftWidth: 3,
    borderLeftColor: '#3b82f6',
  },
  helpTitle: { fontSize: 13, fontWeight: '600', color: '#1e3a8a', marginBottom: 4 },
  helpText: { fontSize: 12, color: '#475569' },
});
