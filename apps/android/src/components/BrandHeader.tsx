import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { theme } from '../lib/theme';

export function BrandHeader({ subtitle }: { subtitle?: string }) {
  return (
    <View style={styles.container}>
      <View style={styles.mark}><Text style={styles.markText}>K</Text></View>
      <View>
        <Text style={styles.title}>KONECTA</Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, paddingVertical: 14, backgroundColor: theme.colors.surface, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.colors.border },
  mark: { width: 42, height: 42, borderRadius: 14, backgroundColor: theme.colors.navy, alignItems: 'center', justifyContent: 'center' },
  markText: { color: theme.colors.yellow, fontSize: 26, fontWeight: '900' },
  title: { color: theme.colors.blue, fontSize: 18, fontWeight: '900', letterSpacing: 0.3 },
  subtitle: { color: theme.colors.muted, fontSize: 12, marginTop: 2 }
});