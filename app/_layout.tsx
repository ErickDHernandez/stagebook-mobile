import { supabase } from '@/src/lib/supabase';
import { Session, User } from '@supabase/supabase-js';
import { Stack, useRouter, useSegments } from 'expo-router';
import React, { createContext, useContext, useEffect, useState } from 'react';
import { ActivityIndicator, useColorScheme, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

// 1. CREAMOS EL CONTEXTO DE AUTENTICACIÓN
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

// Hook personalizado para usarlo fácilmente
export const useAuth = () => useContext(AuthContext);

export default function RootLayout() {
  const [session, setSession] = useState<Session | null>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [initialized, setInitialized] = useState(false);
  const segments = useSegments();
  const router = useRouter();
  const scheme = useColorScheme();
  const isDark = scheme === 'dark';

  // 2. ESCUCHA CAMBIOS DE SESIÓN Y TRAE SU AVATAR DE INMEDIATO
  useEffect(() => {
    // Función para obtener datos extras como el avatar cuando el usuario cambia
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

    const { data: authListener } = supabase.auth.onAuthStateChange(async (_event, currentSession) => {
      setSession(currentSession);
      
      if (currentSession?.user) {
        // Traemos el avatar una sola vez desde la raíz
        await fetchUserProfile(currentSession.user.id);
      } else {
        setAvatarUrl(null);
      }
      
      setInitialized(true);
    });

    return () => authListener.subscription.unsubscribe();
  }, []);

  // Redirecciones según sesión
  useEffect(() => {
    if (!initialized) return;

    const inAppGroup = segments[0] === '(app)';
    const isNewProject = segments[0] === 'new-project';
    const isPerfilScreen = segments[0] === 'perfilScreen';
    const isNotificationScreen = (segments as string[]).includes('notifications');

    const isInsideProtectedZone = inAppGroup || isNewProject || isPerfilScreen || isNotificationScreen;

    const timer = setTimeout(() => {
      if (session) {
        if (!isInsideProtectedZone) {
          router.replace('/(app)');
        }
      } else {
        if (isInsideProtectedZone) {
          router.replace('/(auth)/login');
        }
      }
    }, 1);

    return () => clearTimeout(timer);
  }, [session, initialized, segments]);

  if (!initialized) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', backgroundColor: isDark ? '#121212' : '#fff' }}>
        <ActivityIndicator size="large" color="#f80000" />
      </View>
    );
  }

  // 3. PROVEEMOS LOS DATOS A TODA LA APP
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