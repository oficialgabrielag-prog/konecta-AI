import React, { useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { BrandHeader } from '../components/BrandHeader';
import { Screen } from '../components/Screen';
import { supabase } from '../lib/supabase';
import { theme } from '../lib/theme';

type SearchProfile = { user_id: string; username?: string | null; display_name?: string | null; bio?: string | null; province?: string | null };

export function ExploreScreen() {
  const [term, setTerm] = useState('');
  const [results, setResults] = useState<SearchProfile[]>([]);
  const [busy, setBusy] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function search() {
    const clean = term.trim().replace(/^@/, '');
    if (!clean) return;
    setBusy(true);
    setError(null);
    setSearched(true);
    try {
      const { data, error: queryError } = await supabase
        .from('profiles')
        .select('user_id,username,display_name,bio,province')
        .or(`username.ilike.%${clean}%,display_name.ilike.%${clean}%`)
        .limit(30);
      if (queryError) throw queryError;
      setResults((data ?? []) as SearchProfile[]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível pesquisar.');
      setResults([]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <BrandHeader subtitle="Descobre pessoas e talentos." />
      <View style={styles.content}>
        <Text style={styles.title}>Explorar</Text>
        <Text style={styles.subtitle}>Encontra pessoas da comunidade KONECTA.</Text>
        <View style={styles.searchRow}>
          <TextInput value={term} onChangeText={setTerm} onSubmitEditing={search} returnKeyType="search" placeholder="Nome ou nome de utilizador" placeholderTextColor={theme.colors.muted} style={styles.input} />
          <Pressable onPress={search} disabled={busy} style={styles.searchButton}><Text style={styles.searchButtonText}>Pesquisar</Text></Pressable>
        </View>
        {busy ? <ActivityIndicator color={theme.colors.blue} style={{ marginTop: 24 }} /> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <FlatList
          data={results}
          keyExtractor={(item) => item.user_id}
          contentContainerStyle={styles.results}
          renderItem={({ item }) => (
            <View style={styles.resultCard}>
              <View style={styles.avatar}><Text style={styles.avatarText}>{(item.display_name || item.username || 'K').slice(0,1).toUpperCase()}</Text></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{item.display_name || item.username || 'Membro KONECTA'}</Text>
                {item.username ? <Text style={styles.username}>@{item.username}</Text> : null}
                {item.province ? <Text style={styles.location}>{item.province}</Text> : null}
                {item.bio ? <Text style={styles.bio} numberOfLines={2}>{item.bio}</Text> : null}
              </View>
            </View>
          )}
          ListEmptyComponent={searched && !busy && !error ? () => <Text style={styles.empty}>Não foram encontrados perfis.</Text> : undefined}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { flex: 1, padding: 18 },
  title: { color: theme.colors.text, fontSize: 25, fontWeight: '900' },
  subtitle: { color: theme.colors.muted, marginTop: 4, marginBottom: 18 },
  searchRow: { flexDirection: 'row', gap: 8 },
  input: { flex: 1, minHeight: 48, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 12, paddingHorizontal: 13, backgroundColor: '#fff', color: theme.colors.text },
  searchButton: { backgroundColor: theme.colors.blue, borderRadius: 12, paddingHorizontal: 15, justifyContent: 'center' },
  searchButtonText: { color: '#fff', fontWeight: '800', fontSize: 13 },
  results: { paddingTop: 16, gap: 10 },
  resultCard: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#fff', borderWidth: 1, borderColor: theme.colors.border, borderRadius: 14, padding: 13 },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: theme.colors.navy, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: theme.colors.yellow, fontSize: 18, fontWeight: '900' },
  name: { color: theme.colors.text, fontWeight: '800', fontSize: 14 },
  username: { color: theme.colors.blue, fontSize: 12, marginTop: 2 },
  location: { color: theme.colors.muted, fontSize: 11, marginTop: 2 },
  bio: { color: theme.colors.text, fontSize: 12, marginTop: 5 },
  empty: { color: theme.colors.muted, textAlign: 'center', marginTop: 26 },
  error: { color: theme.colors.danger, marginTop: 16 }
});