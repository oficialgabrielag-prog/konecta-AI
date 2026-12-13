import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { BrandHeader } from '../components/BrandHeader';
import { Screen } from '../components/Screen';
import { TurnstileChallenge } from '../components/TurnstileChallenge';
import { useAuth } from '../auth/AuthProvider';
import { theme } from '../lib/theme';

export function SignInScreen() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [captchaToken, setCaptchaToken] = useState('');
  const [busy, setBusy] = useState(false);
  const handleToken = useCallback((token: string) => setCaptchaToken(token), []);

  async function submit() {
    if (!email.trim() || !password) {
      Alert.alert('Dados em falta', 'Preenche o e-mail e a palavra-passe.');
      return;
    }
    if (!captchaToken) {
      Alert.alert('Verificação necessária', 'Conclui a verificação de segurança antes de entrar.');
      return;
    }
    setBusy(true);
    try {
      await signIn(email, password, captchaToken);
    } catch (error) {
      setCaptchaToken('');
      Alert.alert('Não foi possível entrar', error instanceof Error ? error.message : 'Verifica a ligação e tenta novamente.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <BrandHeader subtitle="A tua rede de conexão e oportunidades." />
      <KeyboardAvoidingView style={styles.center} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.form}>
          <Text style={styles.eyebrow}>BEM-VINDO DE VOLTA</Text>
          <Text style={styles.heading}>Entra na tua conta</Text>
          <Text style={styles.description}>Liga-te a pessoas, ideias e oportunidades em Angola.</Text>
          <Text style={styles.label}>E-mail</Text>
          <TextInput value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" textContentType="emailAddress" placeholder="O teu endereço de e-mail" placeholderTextColor={theme.colors.muted} style={styles.input} />
          <Text style={styles.label}>Palavra-passe</Text>
          <TextInput value={password} onChangeText={setPassword} secureTextEntry textContentType="password" placeholder="A tua palavra-passe" placeholderTextColor={theme.colors.muted} style={styles.input} onSubmitEditing={submit} />
          <TurnstileChallenge onToken={handleToken} />
          <Pressable onPress={submit} disabled={busy} style={({ pressed }) => [styles.button, pressed && styles.buttonPressed, busy && styles.buttonDisabled]}>
            {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Entrar na KONECTA</Text>}
          </Pressable>
          <Text style={styles.note}>A autenticação usa a conta KONECTA e o mesmo desafio de segurança da versão web.</Text>
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', padding: 22 },
  form: { backgroundColor: theme.colors.surface, borderRadius: theme.radius.large, padding: 22, borderWidth: 1, borderColor: theme.colors.border },
  eyebrow: { color: theme.colors.blue, fontSize: 12, fontWeight: '800', letterSpacing: 1 },
  heading: { color: theme.colors.text, fontSize: 27, fontWeight: '800', marginTop: 8 },
  description: { color: theme.colors.muted, fontSize: 14, lineHeight: 21, marginTop: 8, marginBottom: 24 },
  label: { color: theme.colors.text, fontSize: 13, fontWeight: '700', marginBottom: 7, marginTop: 12 },
  input: { minHeight: 50, borderWidth: 1, borderColor: theme.colors.border, borderRadius: theme.radius.small, paddingHorizontal: 14, color: theme.colors.text, backgroundColor: '#fff', fontSize: 15 },
  button: { minHeight: 52, borderRadius: theme.radius.small, backgroundColor: theme.colors.blue, alignItems: 'center', justifyContent: 'center', marginTop: 22 },
  buttonPressed: { backgroundColor: theme.colors.blueDark },
  buttonDisabled: { opacity: 0.65 },
  buttonText: { color: '#fff', fontWeight: '800', fontSize: 15 },
  note: { color: theme.colors.muted, fontSize: 11, lineHeight: 16, marginTop: 16, textAlign: 'center' }
});