import { supabase } from '@/src/lib/supabase';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';

export default function AuthCallback() {
  const router = useRouter();

  useEffect(() => {
    // Verificamos si ya hay una sesión activa tras el regreso de Google
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) {
        // Si hay sesión, mandamos al usuario directo a la app principal
        router.replace('/(app)');
      } else {
        // Si algo falló, lo regresamos al login
        router.replace('/(auth)/login'); // Ajusta la ruta a tu login real
      }
    });
  }, []);

  return (
    <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#121212' }}>
      <ActivityIndicator size="large" color="#7C3AED" />
    </View>
  );
}
