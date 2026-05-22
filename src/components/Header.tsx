import Logo from '@/src/components/Logo2';
import { supabase } from '@/src/lib/supabase';
import { Ionicons } from '@expo/vector-icons';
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

  const scheme = useColorScheme();
  const isDark = scheme === 'dark';

  const shadowColor = isDark ? '#121212' : '#dedede';
  const mainRed = isDark ? '#9d0000' : '#dc2626';
  const book = isDark ? '#D4AF37' : '#dc2626';

  const logoSource = isDark 
    ? require('../../assets/images/LogoEditado.png')
    : require('../../assets/images/logo.png');

  const [userId, setUserId] = useState<string | null>(null);
  const [hasNotifications, setHasNotifications] = useState(false);
  const [currentAvatarUrl, setCurrentAvatarUrl] = useState<string | null>(initialAvatarUrl);

 // 1. EFECTO ULTRA-RÁPIDO: Solo para obtener el ID y el conteo inicial de alertas
useEffect(() => {
  let isMounted = true;

  async function fetchInitialData() {
    try {
      // Intentamos usar la sesión actual que es mucho más rápida que getUser() completo
      const { data: { session } } = await supabase.auth.getSession();
      const user = session?.user;
      
      if (!user && isMounted) {
        // Fallback seguro si la sesión no ha cargado
        const { data: { user: freshUser } } = await supabase.auth.getUser();
        if (freshUser && isMounted) setUserId(freshUser.id);
        return;
      }

      if (!user || !isMounted) return;
      setUserId(user.id);

      // ⚡ OPTIMIZACIÓN: Quitamos la consulta del perfil aquí. 
      // Si ya tenemos 'initialAvatarUrl', no necesitamos volver a pedirlo a la DB en el arranque.
      const { count } = await supabase
        .from('notifications')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', user.id)
        .eq('is_read', false);

      if (isMounted) {
        setHasNotifications(count ? count > 0 : false);
      }
    } catch (err) {
      console.log("Error veloz de carga inicial:", err);
    }
  }

  fetchInitialData();
  return () => { isMounted = false; };
}, []);

// 2. EFECTO EN TIEMPO REAL (Aislado y único por render)
useEffect(() => {
  if (!userId) return;

  let isMounted = true;
  const uniqueRenderId = Date.now();
  const channelName = `header_realtime_${userId}_${uniqueRenderId}`;

  const realtimeChannel = supabase
    .channel(channelName)
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'profiles', filter: `id=eq.${userId}` },
      (payload) => {
        // Si el usuario cambia su foto en otra pantalla, aquí se actualiza en tiempo real de inmediato
        if (isMounted && payload.new && 'avatar_url' in payload.new) {
          setCurrentAvatarUrl(payload.new.avatar_url);
        }
      }
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` },
      async () => {
        if (!isMounted) return;
        const { count: freshCount } = await supabase
          .from('notifications')
          .select('*', { count: 'exact', head: true })
          .eq('user_id', userId)
          .eq('is_read', false);

        if (isMounted) {
          setHasNotifications(freshCount ? freshCount > 0 : false);
        }
      }
    );

  realtimeChannel.subscribe((status) => {
    if (!isMounted && status === 'SUBSCRIBED') {
      supabase.removeChannel(realtimeChannel);
    }
  });

  return () => {
    isMounted = false;
    supabase.removeChannel(realtimeChannel);
  };
}, [userId]);

// 3. Sincronizar si el componente padre cambia la prop externamente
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
          <Text style={[styles.brandBook, { color: book }]}>Book</Text>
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