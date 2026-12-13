import React from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useAuth } from '../auth/AuthProvider';
import { FeedScreen } from '../screens/FeedScreen';
import { SignInScreen } from '../screens/SignInScreen';
import { ModulePlaceholderScreen } from '../screens/ModulePlaceholderScreen';
import { theme } from '../lib/theme';

const Stack = createNativeStackNavigator();
const Tabs = createBottomTabNavigator();

function MainTabs() {
  return (
    <Tabs.Navigator screenOptions={({ route }) => ({
      headerShown: false,
      tabBarActiveTintColor: theme.colors.blue,
      tabBarInactiveTintColor: theme.colors.muted,
      tabBarStyle: { height: 62, paddingTop: 7, paddingBottom: 7, borderTopColor: theme.colors.border, backgroundColor: '#fff' },
      tabBarLabelStyle: { fontSize: 11, fontWeight: '700' },
      tabBarIcon: ({ focused }) => <Text style={{ color: focused ? theme.colors.blue : theme.colors.muted, fontSize: 18 }}>{({ Feed: '⌂', Explorar: '⌕', Criar: '+', Mensagens: '◌', Perfil: '●' } as Record<string, string>)[route.name]}</Text>
    })}>
      <Tabs.Screen name="Feed" component={FeedScreen} />
      <Tabs.Screen name="Explorar">{() => <ModulePlaceholderScreen title="Explorar" detail="Pesquisa e descoberta de pessoas, publicações e conteúdos." />}</Tabs.Screen>
      <Tabs.Screen name="Criar">{() => <ModulePlaceholderScreen title="Criar" detail="Publicações, fotografias, histórias, ideias e conteúdos multimédia." />}</Tabs.Screen>
      <Tabs.Screen name="Mensagens">{() => <ModulePlaceholderScreen title="Mensagens" detail="Conversas privadas e comunicação em tempo real." />}</Tabs.Screen>
      <Tabs.Screen name="Perfil">{() => <ModulePlaceholderScreen title="Perfil" detail="O teu perfil, publicações, seguidores e definições." />}</Tabs.Screen>
    </Tabs.Navigator>
  );
}

export function RootNavigator() {
  const { user, loading } = useAuth();
  if (loading) return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.background }}><ActivityIndicator size="large" color={theme.colors.blue} /></View>;
  return (
    <NavigationContainer>
      <Stack.Navigator screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.colors.background } }}>
        {user ? <Stack.Screen name="KONECTA" component={MainTabs} /> : <Stack.Screen name="Entrar" component={SignInScreen} />}
      </Stack.Navigator>
    </NavigationContainer>
  );
}