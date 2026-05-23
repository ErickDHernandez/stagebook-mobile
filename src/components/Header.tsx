import { supabase } from '@/src/lib/supabase';
import { Ionicons } from '@expo/vector-icons';
import { useIsFocused } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View, useColorScheme } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Spark } from '../types';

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
  const [sparks, setSparks] = useState<Spark[]>([]);

  // --- LÓGICA DE NOTIFICACIONES Y AVATAR EN UN SOLO EFECTO EFICIENTE ---
  useEffect(() => {
    let subscription: any = null;

    async function loadHeaderData() {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;

        // 1. Cargar Avatar y Notificaciones en paralelo (¡Mucho más rápido!)
        const [avatarRes, promoRes] = await Promise.all([
          supabase.from('profiles').select('avatar_url').eq('id', user.id).single(),
          supabase.from('notifications').select('id').eq('user_id', user.id).eq('read', false).limit(1)
        ]);

        if (avatarRes.data?.avatar_url) {
          setCurrentAvatarUrl(avatarRes.data.avatar_url);
        }

        setHasNotifications(!!(promoRes.data && promoRes.data.length > 0));

        // 2. Suscripción en tiempo real corregida
        subscription = supabase
          .channel(`user-notifications-${user.id}`)
          .on(
            'postgres_changes',
            {
              event: '*', 
              schema: 'public',
              table: 'notifications',
              filter: `user_id=eq.${user.id}`,
            },
            async () => {
              // Re-verificamos de manera limpia
              const { data: freshData } = await supabase
                .from('notifications')
                .select('id')
                .eq('user_id', user.id)
                .eq('id_read', false)
                .limit(1);
              
              // ¡Corregido! Ahora usa freshData
              setHasNotifications(!!(freshData && freshData.length > 0));
            }
          )
          .subscribe();

      } catch (err) {
        console.log("Error en el Header:", err);
      }
    }

    if (isFocused) {
      loadHeaderData();
    }

    return () => {
      if (subscription) {
        supabase.removeChannel(subscription);
      }
    };
  }, [isFocused]);

  // Sincronizar si el padre cambia la prop
  useEffect(() => {
    setCurrentAvatarUrl(initialAvatarUrl);
  }, [initialAvatarUrl]);

  useEffect(() => {
    if (sparks.length === 0) return;

    const frameId = setInterval(() => {
      setSparks((prevSparks) =>
        prevSparks
          .map((spark) => ({
            ...spark,
            // Las chispas se dispersan radialmente reduciendo ligeramente su tamaño
            x: spark.x * 1.15,
            y: spark.y * 1.15 + 0.5, // Añade un toque leve de gravedad hacia abajo
            size: Math.max(0, spark.size - 0.2),
          }))
          .filter((spark) => spark.size > 0.5) // Eliminamos las que desaparecen
      );
    }, 16); // ~60 FPS aproximados

    return () => clearInterval(frameId);
  }, [sparks]);

  // Función detonadora del efecto al presionar la foto
  const triggerSparksEffect = () => {
    const colors = isDark 
      ? ['#D4AF37', '#FFD700', '#FF4500', '#FFFFFF'] // Chispas doradas/fuego para modo oscuro
      : ['#dc2626', '#FF6B6B', '#FFD93D', '#4D96FF']; // Confeti colorido para modo claro

    const newSparks: Spark[] = Array.from({ length: 12 }).map((_, index) => {
      // Ángulo aleatorio en radianes para una dispersión completa de 360 grados
      const angle = Math.random() * Math.PI * 2;
      const speed = Math.random() * 4 + 2; // Velocidad de explosión inicial

      return {
        id: Date.now() + index,
        x: Math.cos(angle) * speed,
        y: Math.sin(angle) * speed,
        size: Math.random() * 5 + 4, // Tamaños variados entre 4px y 9px
        color: colors[Math.floor(Math.random() * colors.length)],
      };
    });

    setSparks(newSparks);
  };

  const BlockedProfileIndicator = () => {
    return (
      <View style={styles.blockedProfileContainer}>
        <Ionicons name="lock-closed" size={20} color="#fff" />
      </View>
    );
  };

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
        
       <TouchableOpacity 
          onPress={triggerSparksEffect} 
          activeOpacity={0.8}
          style={styles.avatarTouchContainer}
        >
          {currentAvatarUrl ? (
            <Image 
              source={{ uri: currentAvatarUrl }} 
              style={styles.avatar} 
            />
          ) : (
            <BlockedProfileIndicator />
          )}

          {/* Renderizado en tiempo real de las chispas */}
          {sparks.map((spark) => (
            <View
              key={spark.id}
              style={[
                styles.spark,
                {
                  width: spark.size,
                  height: spark.size,
                  borderRadius: spark.size / 2,
                  backgroundColor: spark.color,
                  transform: [
                    { translateX: spark.x },
                    { translateY: spark.y }
                  ],
                },
              ]}
            />
          ))}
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
  },
  avatarTouchContainer: { position: 'relative', justifyContent: 'center', alignItems: 'center' },
  spark: {
    position: 'absolute',
    pointerEvents: 'none', 
  },
  blockedProfileContainer: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#ccc',
    justifyContent: 'center',
    alignItems: 'center',
  },
});