import React, { createContext, useContext, useState, useEffect } from 'react';
import { storage } from '../services/storage.js';

const ThemeContext = createContext(null);
const STORAGE_KEY = 'shikshio_mobile_theme';

const LIGHT_COLORS = {
  bg: '#f3f4f6',
  card: '#ffffff',
  border: '#e5e7eb',
  text: '#111827',
  subtext: '#6b7280',
  inputBg: '#f9fafb',
  inputBorder: '#d1d5db',
};

const DARK_COLORS = {
  bg: '#0f172a',
  card: '#1e293b',
  border: '#334155',
  text: '#f8fafc',
  subtext: '#94a3b8',
  inputBg: '#0f172a',
  inputBorder: '#475569',
};

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState('light');

  useEffect(() => {
    storage.getItem(STORAGE_KEY).then((saved) => {
      if (saved === 'dark' || saved === 'light') {
        setTheme(saved);
      }
    }).catch(() => {});
  }, []);

  const updateTheme = (next) => {
    setTheme(next);
    storage.setItem(STORAGE_KEY, next).catch(() => {});
  };

  const toggleTheme = () => updateTheme(theme === 'dark' ? 'light' : 'dark');
  const isDark = theme === 'dark';

  return (
    <ThemeContext.Provider
      value={{
        theme,
        isDark,
        setTheme: updateTheme,
        toggleTheme,
        colors: isDark ? DARK_COLORS : LIGHT_COLORS,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
  return ctx;
}
