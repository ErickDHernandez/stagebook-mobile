import { supabase } from '@/src/lib/supabase';
import { Session, User } from '@supabase/supabase-js';
import { Stack, useRouter, useSegments } from 'expo-router';
import React, { createContext, useContext, useEffect, useState } from 'react';
import { ActivityIndicator, useColorScheme, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

// 1. CONTEXTO DE AUTENTICACIÓN (Ligero)
interface AuthContextType {
  session: Session | null;
  user: User | null;
  userId: string | null;
  avatarUrl: string | null;
}

const AuthContext = createContext<AuthContextType>({
  session: null,
  user: null,
  userId: null,
  avatarUrl: null,
});

export const useAuth = () => useContext(AuthContext);

export default function RootLayout() {
  const [session, setSession] = useState<Session | null>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [initialized, setInitialized] = useState(false);
  const segments = useSegments();
  const router = useRouter();
  const scheme = useColorScheme();
  const isDark = scheme === 'dark';

  // 2. ESCUCHA DE SESIÓN OPTIMIZADA (No bloqueante)
// 2. ESCUCHA DE SESIÓN Y REALTIME OPTIMIZADA
useEffect(() => {
  let channel: any = null;

  async function fetchUserProfile(userId: string) {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('avatar_url')
        .eq('id', userId)
        .single();
      
      if (!error && data) {
        setAvatarUrl(data.avatar_url);
      }
    } catch (e) {
      console.log("Error trayendo perfil en Layout", e);
    }
  }

  const { data: authListener } = supabase.auth.onAuthStateChange((_event, currentSession) => {
    setSession(currentSession);
    setInitialized(true); 
    
    // 🧼 Limpieza preventiva de canal si cambia el usuario
    if (channel) {
      supabase.removeChannel(channel);
      channel = null;
    }

    if (currentSession?.user) {
      const userId = currentSession.user.id;
      fetchUserProfile(userId);

      // 💥 CONFIGURACIÓN CORRECTA DE REALTIME
      const channelName = `global_profile_updates_${userId}`;
      channel = supabase.channel(channelName);

      // 1. Añadimos el listener primero
      channel.on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'profiles',
          filter: `id=eq.${userId}`,
        },
        (payload: any) => {
          if (payload.new?.avatar_url) {
            setAvatarUrl(payload.new.avatar_url);
          }
        }
      );

      // 2. Nos suscribimos al final de forma independiente
      channel.subscribe((status: string) => {
        if (status === 'SUBSCRIBED') {
          console.log(`🚀 Realtime conectado globalmente para el usuario: ${userId}`);
        }
      });

    } else {
      setAvatarUrl(null);
    }
  });

  // Limpieza total al desmontar el RootLayout
  return () => {
    authListener.subscription.unsubscribe();
    if (channel) {
      supabase.removeChannel(channel);
    }
  };
}, []);

  // 3. REDIRECCIONES LIMPIAS (Sin setTimeout)
  useEffect(() => {
    if (!initialized) return;

    const inAppGroup = segments[0] === '(app)';
    const isNewProject = segments[0] === 'new-project';
    const isPerfilScreen = segments[0] === 'perfilScreen';
    const isNotificationScreen = (segments as string[]).includes('notifications');

    const isInsideProtectedZone = inAppGroup || isNewProject || isPerfilScreen || isNotificationScreen;

    if (session) {
      if (!isInsideProtectedZone) {
        router.replace('/(app)');
      }
    } else {
      if (isInsideProtectedZone) {
        router.replace('/(auth)/login');
      }
    }
  }, [session, initialized, segments]);

  // Loading mientras inicializa el estado local (ahora es instantáneo)
  if (!initialized) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', backgroundColor: isDark ? '#121212' : '#fff' }}>
        <ActivityIndicator size="large" color="#f80000" />
      </View>
    );
  }

  return (
    <AuthContext.Provider value={{
      session,
      user: session?.user ?? null,
      userId: session?.user?.id ?? null,
      avatarUrl
    }}>
      <SafeAreaProvider>
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="(app)" options={{ headerShown: false }} />
          <Stack.Screen name="new-project" options={{ presentation: 'modal', headerShown: false }} />
          <Stack.Screen name="(auth)/notifications" options={{ headerShown: false, presentation: 'card' }} />
          <Stack.Screen name="(auth)/login" options={{ headerShown: false }} />
        </Stack>
      </SafeAreaProvider>
    </AuthContext.Provider>
  );
}