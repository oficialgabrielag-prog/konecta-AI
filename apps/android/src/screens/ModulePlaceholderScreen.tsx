import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { BrandHeader } from '../components/BrandHeader';
import { Screen } from '../components/Screen';
import { theme } from '../lib/theme';

export function ModulePlaceholderScreen({ title, detail }: { title: string; detail: string }) {
  return (
    <Screen>
      <BrandHeader subtitle={title} />
      <View style={styles.content}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.detail}>{detail}</Text>
        <Text style={styles.note}>Este módulo está na fila de migração nativa. A versão web continua disponível e não foi alterada.</Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { flex: 1, justifyContent: 'center', padding: 28 },
  title: { color: theme.colors.text, fontSize: 24, fontWeight: '800' },
  detail: { color: theme.colors.muted, fontSize: 15, lineHeight: 23, marginTop: 8 },
  note: { color: theme.colors.blue, fontSize: 12, lineHeight: 18, marginTop: 20 }
});