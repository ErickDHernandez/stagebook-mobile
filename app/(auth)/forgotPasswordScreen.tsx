import { GlobalAlertRef } from '@/src/components/GlobalAlert';
import { MyText } from '@/src/components/ThemedText';
import { supabase } from '@/src/lib/supabase';
import * as AuthSession from 'expo-auth-session';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';

import {
  Platform,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  useColorScheme,
  View
} from 'react-native';

export default function ForgotPasswordScreen() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const scheme = useColorScheme();
  const isDark = scheme === 'dark';

  const handleSendReset = async () => {
  if (!email) {
    GlobalAlertRef.show({
      title: 'Error',
      message: 'Por favor introduce tu correo electrónico',
      type: 'error'
    });
    return;
  }

  // 1. Iniciamos el estado de carga y congelamos el botón
  setLoading(true);

  try {
    // 2. Generamos la URI con el esquema nativo de tu app
    const redirectUrl = AuthSession.makeRedirectUri({
      scheme: 'stagebookmobile',
      path: 'reset-password',
    });

    console.log('Intentando enviar a:', redirectUrl);

    // 3. Petición a Supabase
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: redirectUrl,
    });

    // 4. Si Supabase responde, pero con un error controlado de su API
  if (error) {
      console.log('Error controlado de Supabase:', error);

      // Verificamos si el error es por exceso de intentos (Rate Limit)
      if (error.message?.includes('rate limit exceeded') || error.status === 429) {
        GlobalAlertRef.show({
          title: 'Demasiados intentos',
          message: 'Has solicitado demasiados guiones seguidos. Por favor, espera un minuto antes de volver a intentarlo.',
          type: 'error'
        });
      } else {
        // Cualquier otro error de Supabase (ej. correo no registrado si lo tienes configurado así)
        GlobalAlertRef.show({
          title: 'No se pudo enviar',
          message: error.message || 'Asegúrate de que el correo sea válido.',
          type: 'error'
        });
      }
    } else {
      // 5. ¡ÉXITO! Aquí sí o sí se mostrará tu alerta
      console.log('¡Correo enviado con éxito!');
      GlobalAlertRef.show({
        title: 'Correo enviado',
        message: 'Revisa tu bandeja de entrada para recuperar tu guion.',
        type: 'success',
        buttons: [
          {
            text: 'OK',
            onPress: () => router.back() 
          }
        ]
      });
    }

  } catch (caughtError: any) {
    // 6. Si el código crasheó (ej. AuthSession falló o no hay internet)
    console.error('Crash severo en la petición:', caughtError);
    GlobalAlertRef.show({
      title: 'Fallo de conexión',
      message: caughtError.message || 'Ocurrió un error inesperado en la app.',
      type: 'error'
    });
  } finally {
    // 7. PASE LO QUE PASE (éxito o error), liberamos el botón
    setLoading(false);
  }
};

  // Colores dinámicos manuales para el fondo
  const dynamicBg = isDark ? '#121212' : '#FFFFFF';
  const dynamicText = isDark ? '#FFFFFF' : '#000000';

  return (
    <View style={[styles.container, { backgroundColor: dynamicBg }]}>
      <MyText style={[styles.title, { color: dynamicText }]}>
        RECUPERAR <MyText style={styles.brandRed}>GUION</MyText>
      </MyText>
      
      <MyText style={styles.subtitle}>
        Escribe tu correo y te enviaremos las instrucciones.
      </MyText>
      
      <TextInput
        placeholder="Tu correo electrónico..."
        placeholderTextColor={'#e096c380'}
        style={styles.input}
        autoCapitalize="none"
        keyboardType="email-address"
        value={email}
        onChangeText={setEmail}
      />

      <TouchableOpacity 
        onPress={handleSendReset}
        disabled={loading}
        activeOpacity={0.8}
        style={styles.button}
      >
        <MyText style={styles.buttonText}>
          {loading ? "ENVIANDO..." : "ENVIAR INSTRUCCIONES"}
        </MyText>
      </TouchableOpacity>
      
      {/* Botón opcional para volver atrás si el usuario se arrepiente */}
      <TouchableOpacity 
        onPress={() => router.back()} 
        style={styles.backButton}
      >
        <MyText style={styles.backButtonText}>VOLVER AL REPARTO</MyText>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 32,
    justifyContent: 'center',
    alignItems: 'center',
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    marginBottom: 8,
    letterSpacing: -1,
  },
  brandRed: {
    color: '#dc2626',
  },
  subtitle: {
    color: '#71717a',
    textAlign: 'center',
    marginBottom: 32,
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    fontSize: 14,
  },
  input: {
    width: '100%',
    borderBottomWidth: 2,
    borderBottomColor: '#7C3AED', // Color morado de StageBook
    color: '#7C3AED',
    fontSize: 16,
    paddingVertical: 12,
    marginBottom: 32,
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
  },
  button: {
    width: '100%',
    backgroundColor: '#dc2626', // Rojo para acciones de "emergencia" o guion
    paddingVertical: 18,
    borderRadius: 999,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 5,
  },
  buttonText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    textTransform: 'uppercase',
    letterSpacing: 2,
    fontSize: 14,
  },
  backButton: {
    marginTop: 24,
    padding: 10,
  },
  backButtonText: {
    color: '#71717a',
    fontSize: 10,
    fontWeight: 'bold',
    letterSpacing: 1,
    textTransform: 'uppercase',
  }
});