import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Image, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { BrandHeader } from '../components/BrandHeader';
import { Screen } from '../components/Screen';
import { supabase } from '../lib/supabase';
import { theme } from '../lib/theme';
import type { KonectaPost, KonectaProfile } from '../types';

function PostCard({ post }: { post: KonectaPost }) {
  const author = post.profiles?.display_name || post.profiles?.username || 'Membro KONECTA';
  const avatar = post.profiles?.avatar_url;
  const body = post.content || post.body || '';
  return (
    <View style={styles.card}>
      <View style={styles.authorRow}>
        {avatar ? <Image source={{ uri: avatar }} style={styles.avatar} /> : <View style={[styles.avatar, styles.avatarFallback]}><Text style={styles.avatarLetter}>{author.slice(0, 1).toUpperCase()}</Text></View>}
        <View style={styles.authorMeta}>
          <Text style={styles.author}>{author}</Text>
          <Text style={styles.date}>{new Date(post.created_at).toLocaleString('pt-AO')}</Text>
        </View>
      </View>
      {body ? <Text style={styles.body}>{body}</Text> : null}
      {post.image_url ? <Image source={{ uri: post.image_url }} resizeMode="cover" style={styles.postImage} /> : null}
      <View style={styles.stats}><Text style={styles.stat}>♡  {post.likes_count ?? 0}</Text><Text style={styles.stat}>Comentários  {post.comments_count ?? 0}</Text></View>
    </View>
  );
}

export function FeedScreen() {
  const [posts, setPosts] = useState<KonectaPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadPosts = useCallback(async () => {
    setError(null);
    const { data, error: queryError } = await supabase
      .from('posts')
      .select('id,user_id,content,body,image_url,audio_url,status,created_at,likes_count,comments_count')
      .eq('status', 'published')
      .order('created_at', { ascending: false })
      .limit(30);
    if (queryError) throw queryError;
    const rows = (data ?? []) as KonectaPost[];
    const userIds = [...new Set(rows.map((post) => post.user_id).filter(Boolean))];
    let profiles: KonectaProfile[] = [];
    if (userIds.length) {
      const { data: profileRows, error: profileError } = await supabase
        .from('profiles')
        .select('user_id,username,display_name,avatar_url,bio,province,municipality,is_verified')
        .in('user_id', userIds);
      if (profileError) throw profileError;
      profiles = (profileRows ?? []) as KonectaProfile[];
    }
    const byUser = new Map(profiles.map((profile) => [profile.user_id, profile]));
    setPosts(rows.map((post) => ({ ...post, profiles: byUser.get(post.user_id) ?? null })));
  }, []);

  useEffect(() => {
    loadPosts().catch((cause) => setError(cause instanceof Error ? cause.message : 'Erro ao carregar o feed.')).finally(() => setLoading(false));
  }, [loadPosts]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try { await loadPosts(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Erro ao atualizar o feed.'); }
    finally { setRefreshing(false); }
  }, [loadPosts]);

  return (
    <Screen>
      <BrandHeader subtitle="Ideias que unem. Pessoas que realizam." />
      {loading ? <View style={styles.center}><ActivityIndicator color={theme.colors.blue} size="large" /></View> : error ? (
        <View style={styles.center}><Text style={styles.errorTitle}>Não foi possível carregar o feed</Text><Text style={styles.errorText}>{error}</Text></View>
      ) : (
        <FlatList
          data={posts}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <PostCard post={item} />}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={theme.colors.blue} />}
          ListEmptyComponent={<View style={styles.center}><Text style={styles.emptyTitle}>Ainda não há publicações para mostrar.</Text><Text style={styles.errorText}>Quando houver conteúdo publicado, aparecerá aqui.</Text></View>}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28 },
  list: { padding: 14, gap: 12 },
  card: { backgroundColor: theme.colors.surface, borderRadius: theme.radius.medium, borderWidth: 1, borderColor: theme.colors.border, padding: 15, gap: 12 },
  authorRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: theme.colors.background },
  avatarFallback: { alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.navy },
  avatarLetter: { color: theme.colors.yellow, fontWeight: '900', fontSize: 17 },
  authorMeta: { flex: 1 },
  author: { color: theme.colors.text, fontWeight: '800', fontSize: 14 },
  date: { color: theme.colors.muted, fontSize: 11, marginTop: 2 },
  body: { color: theme.colors.text, fontSize: 14, lineHeight: 21 },
  postImage: { width: '100%', aspectRatio: 1, borderRadius: theme.radius.small, backgroundColor: theme.colors.background },
  stats: { flexDirection: 'row', gap: 20, borderTopWidth: 1, borderTopColor: theme.colors.border, paddingTop: 10 },
  stat: { color: theme.colors.muted, fontSize: 12, fontWeight: '600' },
  errorTitle: { color: theme.colors.text, fontWeight: '800', fontSize: 16, textAlign: 'center' },
  errorText: { color: theme.colors.muted, textAlign: 'center', fontSize: 13, marginTop: 7 },
  emptyTitle: { color: theme.colors.text, fontWeight: '700', textAlign: 'center' }
});