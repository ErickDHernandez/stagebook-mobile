import { supabase } from '@/src/lib/supabase';
import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

export default function AuthCallback() {
  const router = useRouter();
  const url = Linking.useURL();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    async function handleRedirect() {
      if (!url) return;

      // Parseamos la URL que viene del navegador externo
      const { queryParams } = Linking.parse(url);
      
      // Supabase suele mandar los tokens en el hash (#access_token=...)
      // Si expo-linking los procesa en queryParams, los extraemos directamente:
      const accessToken = queryParams?.access_token as string;
      const refreshToken = queryParams?.refresh_token as string;

      if (accessToken && refreshToken) {
        try {
          // Establecemos la sesión global en Supabase de forma manual
          const { error } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });

          if (error) throw error;

          // Si todo sale bien, tu _layout.tsx principal detectará la sesión
          // y te mandará a la página de inicio automáticamente.
        } catch (err: any) {
          console.error('Error al establecer sesión de Google:', err.message);
          setErrorMsg('No se pudo iniciar sesión. Regresando...');
          setTimeout(() => router.replace('/(auth)/login'), 3000);
        }
      } else {
        // Si entramos aquí y no hay tokens, es probable que la URL traiga un error o esté vacía
        console.log('No se encontraron tokens en la URL de redirección');
      }
    }

    handleRedirect();
  }, [url]);

  return (
    <View
      style={{
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#121212', // Manteniendo tu estilo oscuro preferido
      }}
    >
      {errorMsg ? (
        <Text style={{ color: '#ef4444', marginBottom: 16 }}>{errorMsg}</Text>
      ) : null}
      <ActivityIndicator size="large" color="#7C3AED" />
    </View>
  );
}