import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider, useTheme } from './src/context/ThemeContext.js';
import { TenantProvider } from './src/context/TenantContext.js';
import { AuthProvider } from './src/context/AuthContext.js';
import { AppNavigator } from './src/navigation/AppNavigator.js';

function RootApp() {
  const { isDark } = useTheme();
  return (
    <NavigationContainer>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <AppNavigator />
    </NavigationContainer>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <TenantProvider>
          <AuthProvider>
            <RootApp />
          </AuthProvider>
        </TenantProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
