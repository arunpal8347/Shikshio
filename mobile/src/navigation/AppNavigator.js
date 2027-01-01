import React from 'react';
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useTenant } from '../context/TenantContext.js';
import { useAuth } from '../context/AuthContext.js';

import { SchoolCodeScreen } from '../screens/SchoolCodeScreen.js';
import { LoginScreen } from '../screens/LoginScreen.js';
import { ForcePasswordChangeScreen } from '../screens/ForcePasswordChangeScreen.js';
import { StudentDashboardScreen } from '../screens/StudentDashboardScreen.js';
import { ParentDashboardScreen } from '../screens/ParentDashboardScreen.js';
import { TeacherDashboardScreen } from '../screens/TeacherDashboardScreen.js';
import { AttendanceScreen } from '../screens/AttendanceScreen.js';
import { FeesScreen } from '../screens/FeesScreen.js';
import { HomeworkScreen } from '../screens/HomeworkScreen.js';
import { NoticesScreen } from '../screens/NoticesScreen.js';
import { TimetableScreen } from '../screens/TimetableScreen.js';
import { ResultsScreen } from '../screens/ResultsScreen.js';
import { LibraryScreen } from '../screens/LibraryScreen.js';
import { SalaryScreen } from '../screens/SalaryScreen.js';
import { AdminDashboardScreen } from '../screens/AdminDashboardScreen.js';
import { AccountantDashboardScreen } from '../screens/AccountantDashboardScreen.js';
import { AdminStudentsScreen } from '../screens/AdminStudentsScreen.js';
import { AdminTeachersScreen } from '../screens/AdminTeachersScreen.js';
import { AdminAcademicsScreen } from '../screens/AdminAcademicsScreen.js';
import { AdminFeesScreen } from '../screens/AdminFeesScreen.js';
import { AdminRazorpayScreen } from '../screens/AdminRazorpayScreen.js';
import { AdminSubscriptionScreen } from '../screens/AdminSubscriptionScreen.js';
import { AdminSettingsScreen } from '../screens/AdminSettingsScreen.js';
import { ExamsManageScreen } from '../screens/ExamsManageScreen.js';
import { StudentProfileScreen } from '../screens/StudentProfileScreen.js';

const Stack = createNativeStackNavigator();

export function AppNavigator() {
  const { schoolSlug, isLoading: tenantLoading } = useTenant();
  const { user, isRestricted, isAuthenticated, isLoading: authLoading } = useAuth();

  if (tenantLoading || authLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#1e3a8a" />
      </View>
    );
  }

  // 1. No School Selected -> Enter School Code
  if (!schoolSlug) {
    return (
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        <Stack.Screen name="SchoolCode" component={SchoolCodeScreen} />
      </Stack.Navigator>
    );
  }

  // 2. Restricted Token -> Force Password Change
  if (isRestricted) {
    return (
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        <Stack.Screen name="ForcePasswordChange" component={ForcePasswordChangeScreen} />
      </Stack.Navigator>
    );
  }

  // 3. Not Authenticated -> Login Screen
  if (!isAuthenticated) {
    return (
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        <Stack.Screen name="Login" component={LoginScreen} />
      </Stack.Navigator>
    );
  }

  // 4. Authenticated -> Role Main Dashboard + Feature Screens
  const getInitialDashboard = () => {
    switch (user?.role) {
      case 'school_admin':
        return AdminDashboardScreen;
      case 'accountant':
        return AccountantDashboardScreen;
      case 'parent':
        return ParentDashboardScreen;
      case 'teacher':
        return TeacherDashboardScreen;
      case 'student':
      default:
        return StudentDashboardScreen;
    }
  };

  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: '#1e3a8a' },
        headerTintColor: '#ffffff',
        headerTitleStyle: { fontWeight: '700' },
      }}
    >
      <Stack.Screen
        name="MainDashboard"
        component={getInitialDashboard()}
        options={{ headerShown: false }}
      />
      <Stack.Screen name="Attendance" component={AttendanceScreen} />
      <Stack.Screen name="Fees" component={FeesScreen} />
      <Stack.Screen name="Homework" component={HomeworkScreen} />
      <Stack.Screen name="Notices" component={NoticesScreen} />
      <Stack.Screen name="Timetable" component={TimetableScreen} />
      <Stack.Screen name="Results" component={ResultsScreen} />
      <Stack.Screen name="Library" component={LibraryScreen} />
      <Stack.Screen name="Salary" component={SalaryScreen} />
      <Stack.Screen name="StudentProfile" component={StudentProfileScreen} options={{ title: 'Student ID Card' }} />
      <Stack.Screen name="ExamsManage" component={ExamsManageScreen} options={{ title: 'Exams & Marks' }} />
      <Stack.Screen name="AdminStudents" component={AdminStudentsScreen} options={{ title: 'Manage Students' }} />
      <Stack.Screen name="AdminTeachers" component={AdminTeachersScreen} options={{ title: 'Manage Faculty' }} />
      <Stack.Screen name="AdminAcademics" component={AdminAcademicsScreen} options={{ title: 'Academics' }} />
      <Stack.Screen name="AdminFees" component={AdminFeesScreen} options={{ title: 'Fee Counter & Reports' }} />
      <Stack.Screen name="AdminRazorpay" component={AdminRazorpayScreen} options={{ title: 'Razorpay Setup' }} />
      <Stack.Screen name="AdminSubscription" component={AdminSubscriptionScreen} options={{ title: 'ERP Subscription' }} />
      <Stack.Screen name="AdminSettings" component={AdminSettingsScreen} options={{ title: 'School Profile' }} />
    </Stack.Navigator>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f3f4f6',
  },
});
