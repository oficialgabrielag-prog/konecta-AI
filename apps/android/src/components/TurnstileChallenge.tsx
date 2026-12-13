import React, { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { theme } from '../lib/theme';

const SITE_KEY = '0x4AAAAAAGgUz0p-NMolDnFR';
const BASE_URL = 'https://konectaangola.online';

const challengeHtml = `<!doctype html>
<html lang="pt">
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
  <style>html,body{margin:0;padding:0;background:#fff;font-family:Arial,sans-serif;overflow:hidden}#turnstile{min-height:66px;display:flex;align-items:center;justify-content:flex-start}</style>
  <script>
    function send(type, token) {
      if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify({type:type,token:token||''}));
    }
    function onTurnstileReady() {
      try {
        turnstile.render('#turnstile', {
          sitekey: '${SITE_KEY}',
          theme: 'light',
          language: 'pt-PT',
          callback: function(token){send('success',token)},
          'expired-callback': function(){send('expired','')},
          'error-callback': function(){send('error','')}
        });
      } catch(e) { send('error',''); }
    }
  </script>
  <script src="https://challenges.cloudflare.com/turnstile/v0/api.js?onload=onTurnstileReady" async defer></script>
</head>
<body><div id="turnstile"></div></body>
</html>`;

type Props = { onToken: (token: string) => void };

export function TurnstileChallenge({ onToken }: Props) {
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const onMessage = useCallback((event: WebViewMessageEvent) => {
    try {
      const message = JSON.parse(event.nativeEvent.data) as { type?: string; token?: string };
      if (message.type === 'success' && message.token) {
        setFailed(false);
        onToken(message.token);
      } else {
        onToken('');
        if (message.type === 'error') setFailed(true);
      }
    } catch {
      onToken('');
      setFailed(true);
    }
  }, [onToken]);

  return (
    <View style={styles.container}>
      <WebView
        source={{ html: challengeHtml, baseUrl: BASE_URL }}
        originWhitelist={['https://*']}
        javaScriptEnabled
        domStorageEnabled
        mixedContentMode="never"
        scrollEnabled={false}
        bounces={false}
        onLoadEnd={() => setLoading(false)}
        onError={() => { setLoading(false); setFailed(true); onToken(''); }}
        onMessage={onMessage}
        style={styles.webview}
      />
      {loading ? <View style={styles.loading}><ActivityIndicator color={theme.colors.blue} size="small" /></View> : null}
      {failed ? <Text style={styles.error}>A verificação de segurança não carregou. Verifica a ligação e tenta novamente.</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { minHeight: 72, marginTop: 16 },
  webview: { height: 72, backgroundColor: 'transparent' },
  loading: { position: 'absolute', right: 8, top: 8 },
  error: { color: theme.colors.danger, fontSize: 12, marginTop: 4 }
});