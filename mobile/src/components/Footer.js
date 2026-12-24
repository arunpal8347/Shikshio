import React from 'react';
import { View, Text, TouchableOpacity, Linking, StyleSheet } from 'react-native';
import { config } from '../config/env.js';

export function Footer() {
  const openParentCompany = () => {
    Linking.openURL(config.APP_PARENT_URL).catch(() => {});
  };

  return (
    <View style={styles.footer}>
      <Text style={styles.brand}>
        {config.APP_NAME} — {config.APP_TAGLINE}
      </Text>
      <TouchableOpacity onPress={openParentCompany} activeOpacity={0.7}>
        <Text style={styles.text}>
          A product of <Text style={styles.link}>{config.APP_PARENT_COMPANY}</Text>
        </Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  footer: {
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brand: {
    fontSize: 11,
    fontWeight: '700',
    color: '#6b7280',
    marginBottom: 4,
  },
  text: {
    fontSize: 12,
    color: '#9ca3af',
  },
  link: {
    color: '#4b5563',
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
});
