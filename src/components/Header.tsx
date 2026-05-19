import Logo from '@/src/components/Logo2';
import { supabase } from '@/src/lib/supabase';
import { Ionicons } from '@expo/vector-icons';
import { useIsFocused } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View, useColorScheme } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

interface HeaderProps {
  avatarUrl: string | null;
}

export const Header: React.FC<HeaderProps> = ({ avatarUrl: initialAvatarUrl }) => {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const isFocused = useIsFocused();

  const scheme = useColorScheme();
  const isDark = scheme === 'dark';

  const shadowColor = isDark ? '#121212' : '#dedede';
  const mainRed = isDark ? '#9d0000' : '#dc2626';
  const book = isDark ? '#D4AF37' : '#dc2626';

  const logoSource = isDark 
    ? require('../../assets/images/LogoEditado.png')
    : require('../../assets/images/logo.png');

  const [hasNotifications, setHasNotifications] = useState(false);
  const [currentAvatarUrl, setCurrentAvatarUrl] = useState<string | null>(initialAvatarUrl);

  // --- LÓGICA PARA CONTROLAR EL ENCENDIDO/APAGADO DE NOTIFICACIONES ---
  useEffect(() => {
    let subscription: any = null;

    async function checkNotifications() {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;

        // 1. Consulta inicial al enfocar la pantalla
        const { data, error } = await supabase
          .from('notifications') // <--- Cambia por tu tabla real si es distinta
          .select('id')
          .eq('user_id', user.id) // <--- Tu columna de relación de usuario
          .eq('read', false)     // <--- Tu columna booleana para saber si está leída
          .limit(1);

        if (error) throw error;

        setHasNotifications(data && data.length > 0);

        // 2. Suscripción en tiempo real para escuchar cambios (Inserts o Updates)
        subscription = supabase
          .channel(`user-notifications-${user.id}`)
          .on(
            'postgres_changes',
            {
              event: '*', 
              schema: 'public',
              table: 'notifications', // <--- Mismo nombre de tabla
              filter: `user_id=eq.${user.id}`,
            },
            async () => {
              // Re-verificamos si quedan alertas sin leer tras el cambio detectado
              const { data: freshData } = await supabase
                .from('notifications')
                .select('id')
                .eq('user_id', user.id)
                .eq('read', false)
                .limit(1);
              
              setHasNotifications(!!(data && data.length > 0));
            }
          )
          .subscribe();

      } catch (err) {
        console.log("Error con las notificaciones en el Header:", err);
      }
    }

    if (isFocused) {
      checkNotifications();
    }

    // Limpieza del canal al desmontar o perder foco
    return () => {
      if (subscription) {
        supabase.removeChannel(subscription);
      }
    };
  }, [isFocused]);

  // --- EFECTO PARA ACTUALIZAR EL AVATAR ---
  useEffect(() => {
    async function fetchFreshAvatar() {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;

        const { data, error } = await supabase
          .from('profiles')
          .select('avatar_url')
          .eq('id', user.id)
          .single();

        if (error) throw error;

        if (data && data.avatar_url) {
          setCurrentAvatarUrl(data.avatar_url);
        }
      } catch (err) {
        console.log("Error al refrescar el avatar en el Header:", err);
      }
    }

    if (isFocused) {
      fetchFreshAvatar();
    }
  }, [isFocused]);

  useEffect(() => {
    setCurrentAvatarUrl(initialAvatarUrl);
  }, [initialAvatarUrl]);

  return (
    <LinearGradient
      colors={[mainRed, shadowColor]} 
      start={{ x: 0.5, y: 0 }} 
      end={{ x: 0.5, y: 1 }}
      style={[styles.headerContainer, { paddingTop: insets.top, height: 110 + insets.top }]}
    >
      <View style={styles.headerTitleContainer}>
        <Image source={logoSource} style={styles.logo} resizeMode="contain" />
        <View style={styles.brandContainer}>
          <Text style={styles.brandStage}>Stage</Text>
          <Text style={[styles.brandBook, {color: book}]}>Book</Text>
        </View>
      </View>

      <View style={styles.actionsContainer}>
        <TouchableOpacity 
          onPress={() => router.push('/(auth)/notifications')}
          activeOpacity={0.7}
          style={styles.iconBadgeContainer}
        >
          <Ionicons 
            name={hasNotifications ? "notifications" : "notifications-outline"} 
            size={26} 
            color="#FFFFFF" 
          />
          {hasNotifications && <View style={styles.badge} />}
        </TouchableOpacity>
        
        <TouchableOpacity onPress={() => router.push('/perfilScreen')} activeOpacity={0.7}>
          {currentAvatarUrl ? (
            <Image 
              source={{ uri: currentAvatarUrl }} 
              style={styles.avatar} 
            />
          ) : (
            <Logo width={36} style={styles.miniAvatarLogo} />
          )}
        </TouchableOpacity>
      </View>
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  headerContainer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16 },
  headerTitleContainer: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  logo: { width: 60, height: 60 },
  brandContainer: { flexDirection: 'row', alignItems: 'center' },
  brandStage: { fontWeight: 'bold', fontSize: 20, color: '#FFFFFF' },
  brandBook: { fontWeight: 'bold', fontSize: 20 },
  avatar: { width: 34, height: 32, borderRadius: 16, borderWidth: 1, borderColor: '#00c8cf' },
  actionsContainer: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  iconBadgeContainer: { position: 'relative', padding: 4 },
  badge: {
    position: 'absolute',
    right: 4,
    top: 4,
    backgroundColor: '#ff3b30',
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: '#9d0000',
  },
  miniAvatarLogo: {
    width: 36,
    height: 36, 
    borderRadius: 18, 
    borderWidth: 1,
    overflow: 'hidden', 
    resizeMode: 'cover'
  },
});