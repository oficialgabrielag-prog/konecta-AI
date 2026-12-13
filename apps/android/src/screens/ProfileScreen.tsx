import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { BrandHeader } from '../components/BrandHeader';
import { Screen } from '../components/Screen';
import { useAuth } from '../auth/AuthProvider';
import { supabase } from '../lib/supabase';
import { theme } from '../lib/theme';
import type { KonectaProfile } from '../types';

export function ProfileScreen() {
  const { user, signOut } = useAuth();
  const [profile, setProfile] = useState<KonectaProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    if (!user) { setLoading(false); return; }
    supabase.from('profiles')
      .select('user_id,username,display_name,avatar_url,bio,province,municipality,is_verified')
      .eq('user_id', user.id)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) Alert.alert('Perfil', error.message);
        setProfile((data as KonectaProfile | null) ?? null);
        setLoading(false);
      });
    return () => { active = false; };
  }, [user?.id]);

  async function exit() {
    setBusy(true);
    try { await signOut(); }
    catch (error) { Alert.alert('Sessão', error instanceof Error ? error.message : 'Não foi possível terminar a sessão.'); }
    finally { setBusy(false); }
  }

  const displayName = profile?.display_name || profile?.username || user?.email || 'Utilizador KONECTA';

  return (
    <Screen>
      <BrandHeader subtitle="A tua conta KONECTA." />
      <View style={styles.content}>
        {loading ? <ActivityIndicator color={theme.colors.blue} size="large" /> : (
          <>
            <View style={styles.avatar}><Text style={styles.avatarLetter}>{displayName.slice(0,1).toUpperCase()}</Text></View>
            <Text style={styles.name}>{displayName}</Text>
            {profile?.username ? <Text style={styles.username}>@{profile.username}</Text> : null}
            <Text style={styles.email}>{user?.email}</Text>
            {profile?.province || profile?.municipality ? <Text style={styles.location}>{[profile.municipality, profile.province].filter(Boolean).join(', ')}</Text> : null}
            {profile?.bio ? <Text style={styles.bio}>{profile.bio}</Text> : null}
            <View style={styles.infoCard}>
              <Text style={styles.infoTitle}>Conta KONECTA</Text>
              <Text style={styles.infoText}>Esta aplicação utiliza a tua conta e os dados do perfil existentes na plataforma.</Text>
            </View>
            <Pressable onPress={exit} disabled={busy} style={styles.button}>
              {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Terminar sessão</Text>}
            </Pressable>
          </>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { flex: 1, alignItems: 'center', padding: 24, paddingTop: 42 },
  avatar: { width: 92, height: 92, borderRadius: 46, backgroundColor: theme.colors.navy, alignItems: 'center', justifyContent: 'center' },
  avatarLetter: { color: theme.colors.yellow, fontSize: 38, fontWeight: '900' },
  name: { color: theme.colors.text, fontSize: 23, fontWeight: '900', marginTop: 16 },
  username: { color: theme.colors.blue, marginTop: 4 },
  email: { color: theme.colors.muted, marginTop: 8 },
  location: { color: theme.colors.muted, marginTop: 6, fontSize: 12 },
  bio: { color: theme.colors.text, textAlign: 'center', lineHeight: 21, marginTop: 15 },
  infoCard: { width: '100%', backgroundColor: '#fff', borderWidth: 1, borderColor: theme.colors.border, borderRadius: 16, padding: 16, marginTop: 28 },
  infoTitle: { color: theme.colors.text, fontWeight: '800' },
  infoText: { color: theme.colors.muted, fontSize: 12, lineHeight: 18, marginTop: 6 },
  button: { width: '100%', minHeight: 50, borderRadius: 12, backgroundColor: theme.colors.navy, alignItems: 'center', justifyContent: 'center', marginTop: 24 },
  buttonText: { color: '#fff', fontWeight: '800' }
});