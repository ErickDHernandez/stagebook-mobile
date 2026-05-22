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

  const [hasNotifications, setHasNotifications] = useState(false);
  const [currentAvatarUrl, setCurrentAvatarUrl] = useState<string | null>(initialAvatarUrl);

  // Escuchar cambios en tiempo real (Avatar e Invitaciones pendientes)
  useEffect(() => {
    let avatarChannel: any;
    let notificationsChannel: any;

    async function setupRealtimeSubscriptions() {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;

        // ==========================================
        // 1. FLUJO DE AVATAR (Tabla: profiles)
        // ==========================================
        const { data: profileData } = await supabase
          .from('profiles')
          .select('avatar_url')
          .eq('id', user.id)
          .single();

        if (profileData?.avatar_url) {
          setCurrentAvatarUrl(profileData.avatar_url);
        }

        avatarChannel = supabase
          .channel(`public:profiles:id=eq.${user.id}`)
          .on(
            'postgres_changes',
            { 
              event: 'UPDATE', 
              schema: 'public', 
              table: 'profiles', 
              filter: `id=eq.${user.id}` 
            },
            (payload) => {
              if (payload.new && 'avatar_url' in payload.new) {
                setCurrentAvatarUrl(payload.new.avatar_url);
              }
            }
          )
          .subscribe();

        // ==========================================
        // 2. FLUJO DE NOTIFICACIONES (Tabla: project_invitations)
        // ==========================================
        // Carga inicial: Verificar si hay invitaciones con estatus 'pending'
        const { count } = await supabase
          .from('project_invitations')
          .select('*', { count: 'exact', head: true })
          .eq('receiver_id', user.id)
          .eq('status', 'pending');

        setHasNotifications(count ? count > 0 : false);

        // Suscripción Realtime para nuevas invitaciones o cambios de estatus
        notificationsChannel = supabase
          .channel(`public:project_invitations:receiver_id=eq.${user.id}`)
          .on(
            'postgres_changes',
            { 
              event: '*', 
              schema: 'public', 
              table: 'project_invitations', 
              filter: `receiver_id=eq.${user.id}` 
            },
            async () => {
              // Volvemos a contar de forma precisa las invitaciones pendientes actuales
              const { count: freshCount } = await supabase
                .from('project_invitations')
                .select('*', { count: 'exact', head: true })
                .eq('receiver_id', user.id)
                .eq('status', 'pending');

              setHasNotifications(freshCount ? freshCount > 0 : false);
            }
          )
          .subscribe();

      } catch (err) {
        console.log("Error al configurar Realtime en el Header:", err);
      }
    }

    setupRealtimeSubscriptions();

    // Limpieza de canales al desmontar el componente para evitar memory leaks
    return () => {
      if (avatarChannel) supabase.removeChannel(avatarChannel);
      if (notificationsChannel) supabase.removeChannel(notificationsChannel);
    };
  }, []);

  // Sincronizar si el componente padre le pasa una prop actualizada directamente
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