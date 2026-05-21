import { GlobalAlertRef } from '@/src/components/GlobalAlert';
import { LoadingOverlay } from '@/src/components/LoadingOverlay';
import Logo from '@/src/components/Logo2';
import { MyText } from '@/src/components/ThemedText';
import Typewriter from '@/src/components/Typewriter';
import { supabase } from '@/src/lib/supabase';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useIsFocused } from '@react-navigation/native';
import { decode } from 'base64-arraybuffer';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
// Añade esto arriba en settings.tsx junto a tus otros imports:
import { registerForPushNotificationsAsync } from '@/src/lib/notifications'; // Usa la ruta relativa exacta
import React, { useEffect, useState } from 'react';
import {
  Appearance,
  Image,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  TextInput,
  TouchableOpacity,
  useColorScheme,
  View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function SettingsScreen() {
  const router = useRouter();
  const systemScheme = useColorScheme();
  const isDark = systemScheme === 'dark';
  const isFocused = useIsFocused();

  // --- ESTADOS DE PERFIL ---
  const [loading, setLoading] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [nombre, setNombre] = useState('');
  const [username, setUsername] = useState('');
  const [bio, setBio] = useState('');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);

  // Estados para inputs editables (visibilidad)
  const [isEditingName, setIsEditingName] = useState(false);
  const [isEditingBio, setIsEditingBio] = useState(false);
  const [isEditingUsername, setIsEditingUsername] = useState(false);

  //Estados para seguridad y acceso
  const [isEditingPassword, setIsEditingPassword] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Estados para Notificaciones
  const [notifEnsayo, setNotifEnsayo] = useState(true);
  const [notifFuncion, setNotifFuncion] = useState(true);
  const [notifEvento, setNotifEvento] = useState(false);

  const dynamicBg = isDark ? '#121212' : '#dedede';
  const dynamicText = isDark ? '#ded1b8' : '#000000'; 
  const cardBg = isDark ? '#1e1e1e' : '#bebebe'; 
  const titles = isDark ? '#cc00ff' : '#9c0000';
  const typewriter = isDark ? '#ded1b8' : '#776837';
  const placeholderText = isDark ? '#555' : '#aaa';

  // --- CARGAR DATOS DE SUPABASE ---
useEffect(() => {
    if (isFocused) {
      getProfile();
    }
  }, [isFocused]);

async function getProfile() {
    try {
      setLoading(true);
      
      // 1. Verificar primero si existe una sesión guardada de forma segura (sin lanzar excepciones)
      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      
      // Si no hay sesión o hay un error de sesión, simplemente salimos pacíficamente al login
      if (sessionError || !session?.user) {
        console.log("No hay sesión activa en el almacenamiento local.");
        setLoading(false);
        router.replace('/(auth)/login');
        return; 
      }

      const user = session.user;
      setUserId(user.id);
        
      // 2. Traer los detalles del perfil desde la tabla 'profiles'
      const { data, error } = await supabase
        .from('profiles')
        .select('full_name, bio, avatar_url, username, notification_ensayo, notification_funcion, notification_evento')
        .eq('id', user.id)
        .maybeSingle();

      // Si hay un error real de red/base de datos al traer el perfil
      if (error) throw error;

      // 3. Si el registro existe, cargamos los datos
      if (data) {
        setNombre(data.full_name || '');
        setUsername(data.username || '');
        setBio(data.bio || '');
        if (data.avatar_url) setAvatarUrl(data.avatar_url);

        setNotifEnsayo(data.notification_ensayo ?? true);
        setNotifFuncion(data.notification_funcion ?? true);
        setNotifEvento(data.notification_evento ?? false);
      } else {
        // Cuenta nueva: El usuario está loggeado en Auth pero no tiene fila en 'profiles' aún
        console.log("Primer inicio de sesión: Perfil listo para ser creado.");
        setNombre(user.user_metadata?.full_name || '');
        setUsername('');
        setBio('');
      }
      
    } catch (error: any) {
      console.error("Error detallado en getProfile:", error);
      GlobalAlertRef.show({
        title: 'Error de Conexión',
        message: 'Hubo un problema al sincronizar los datos de tu perfil. Intenta de nuevo.',
        type: 'error'
      });
    } finally {
      setLoading(false);
    }
  }

  
  // FUNCIÓN PARA SELECCIONAR LA FOTO
  async function handlePickImage() {
    try {
      setLoading(true);

      // Solicitar permisos de galería
      const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permissionResult.granted) {
           GlobalAlertRef.show({
            title: 'Permiso requerido',
            message: 'Necesitamos acceso a tus fotos para cambiar la imagen de perfil.',
            type: 'error'
          });
        return;
      }

      // Abrir la galería
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: 'images',
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.5,
      });

      if (!result.canceled && result.assets[0].uri) {
        const imageUri = result.assets[0].uri;
        
        // Iniciar el proceso de subida a Supabase Storage
        await uploadAvatar(imageUri);
      }
    } catch (error: any) {
         GlobalAlertRef.show({
          title: 'Error',
          message: 'Hubo un problema al seleccionar la imagen.',
          type: 'error'
        });
    } finally {
      setLoading(false);
    }
  }

  // FUNCIÓN PARA SUBIR LA FOTO AL STORAGE
async function uploadAvatar(fileUri: string) {
  if (!userId) return;

  try {
    setLoading(true);

    // Usamos el módulo legacy que garantiza estabilidad absoluta en Expo
    const FileSystem = require('expo-file-system/legacy');
    
    // Leemos el archivo local convirtiéndolo a texto plano Base64
    const base64Data = await FileSystem.readAsStringAsync(fileUri, {
      encoding: 'base64', 
    });

    console.log("¡Imagen codificada en Base64 de forma estable!");

    // Extraer la extensión correcta
    const fileExt = fileUri.split('.').pop() || 'jpg';
    const fileName = `${userId}_${Date.now()}.${fileExt}`;
    const filePath = `${fileName}`;

    // Subir el ArrayBuffer decodificado a Supabase Storage
    const { error: uploadError } = await supabase.storage
      .from('avatars')
      .upload(filePath, decode(base64Data), {
        upsert: true,
        contentType: `image/${fileExt}`
      });

    if (uploadError) throw uploadError;

    // Obtener la URL pública del archivo recién subido
    const { data: { publicUrl } } = supabase.storage
      .from('avatars')
      .getPublicUrl(filePath);

    // Actualizar el estado local para la UI
    setAvatarUrl(publicUrl);
    
      GlobalAlertRef.show({
        title: '¡Imagen lista!',
        message: 'Foto cargada temporalmente. No olvides presionar "GUARDAR CAMBIOS" para confirmar.',
        type: 'success'
      });
    } catch (error: any) {
       GlobalAlertRef.show({
        title: 'Error de subida',
        message: 'El túnel o el storage rechazó la petición',
        type: 'error'
      });
  } finally {
    setLoading(false);
  }
}

  // --- ACCIÓN: GUARDAR CAMBIOS EN BD ---
  async function updateProfile() {
    if (!userId) return;

    try {
      setLoading(true);

      const updates = {
        id: userId,
        full_name: nombre,
        bio: bio,
        avatar_url: avatarUrl,
        updated_at: new Date(),
        username: username,
      };

      const { error } = await supabase.from('profiles').upsert(updates);

      if (error) throw error;
      
         GlobalAlertRef.show({
          title: '¡Éxito!',
          message: 'Tu perfil de StageBook ha sido actualizado con éxito.',
          type: 'success'
        });
      setIsEditingBio(false);
      setIsEditingName(false);
      setIsEditingUsername(false);
    } catch (error: any) {
         GlobalAlertRef.show({
          title: 'Error',
          message: 'Hubo un drama al guardar los cambio. ',
          type: 'error'
        });
    } finally {
      setLoading(false);
    }
  }

  //Funcion para Contraseña
  async function handleChangePassword() {
  if (!newPassword || !confirmPassword) {
   GlobalAlertRef.show({
    title: 'Campos incompletos',
    message: ' Por favor, llena ambos campos de contraseña.',
    type: 'error'
   });
   return
  }

  if (newPassword.length < 6) {
   GlobalAlertRef.show({
    title: 'Contraseña débil',
    message: 'La contraseña debe tener minimo 6 caracteres.',
    type: 'error'
   });
   return
  }

  if (newPassword !== confirmPassword) {
   GlobalAlertRef.show({
    title: 'Error de concordancia',
    message: 'Las contraseñas no coinciden.',
    type: 'error'
   });
   return
  }

  try {
    // 1. Esto encenderá el modal de carga automáticamente
    setLoading(true);

    const { error } = await supabase.auth.updateUser({
      password: newPassword
    });

    if (error) throw error;

       GlobalAlertRef.show({
        title: '¡ÉXITO!',
        message: 'La contraseña ha sido actualizada correctamente.',
        type: 'error'
      });
   
    
    setNewPassword('');
    setConfirmPassword('');
    setIsEditingPassword(false);

  } catch (error: any) {
   // --- DETECTAR CONTRASEÑA REPETIDA ---
    const isSamePasswordError = error.message?.toLowerCase().includes('same password') || error.message?.toLowerCase().includes('nueva contraseña igual') || error.status === 422;

    if (isSamePasswordError) {
      GlobalAlertRef.show({
        title: 'Drama en el Libreto',
        message: 'La nueva contraseña debe ser diferente a la contraseña anterior.',
        type: 'error' 
      });
    } else {
      // Cualquier otro error de red o servidor
      GlobalAlertRef.show({
        title: 'Error de Seguridad',
        message: 'No se pudo cambiar la contraseña: ' + error.message,
        type: 'error'
      });
    }
  } finally {
    // 2. Esto apagará el modal tanto si salió bien como si hubo un error
    setLoading(false);
  }
}

const handleLogout = () => {
  GlobalAlertRef.show({
    title: 'Finalizar Función',
    message: '¿Estás seguro de que quieres abandonar el camerino?',
    type: 'warning', 
    buttons: [
      { 
        text: 'Cancelar', 
        style: 'cancel' 
      },
      { 
        text: 'Salir', 
        style: 'destructive', 
        onPress: async () => {
          const { error } = await supabase.auth.signOut();
          if (!error) router.replace('/(auth)/login');
        } 
      }
    ]
  });
};
const handleDeleteAccount = () => {
  GlobalAlertRef.show({
    title: '⚠️ ELIMINAR CUENTA ⚠️',
    message: '¿Estás completamente seguro de que deseas abandonar el escenario de StageBook? Esta acción es irreversible y perderás todos tus proyectos, libretos y configuraciones.',
    type: 'error', // Rojo dramático de advertencia crítica
    buttons: [
      {
        text: 'CONSERVAR CUENTA',
        style: 'cancel' // Cierra el modal sin hacer nada
      },
      {
        text: 'SÍ, ELIMINAR',
        style: 'destructive',
        onPress: async () => {
          try {
            setLoading(true);

            if (!userId) return;

            // 1. Eliminamos el perfil de la base de datos (Tabla: profiles)
            const { error: dbError } = await supabase
              .from('profiles')
              .delete()
              .eq('id', userId);

            if (dbError) throw dbError;

            // 2. Cerramos la sesión en el dispositivo
            await supabase.auth.signOut();

            // 3. Redirigimos al Login limpianzo el historial de navegación
            router.replace('/(auth)/login');

          } catch (error: any) {
            GlobalAlertRef.show({
              title: 'Error de Red',
              message: 'No se pudo procesar la baja en este momento: ' + error.message,
              type: 'error'
            });
          } finally {
            setLoading(false);
          }
        }
      }
    ]
  });
};

async function handleToggleNotification(type: 'ensayo' | 'funcion' | 'evento', newValue: boolean) {
  // 1. Actualizar el estado visual de inmediato para que el switch se mueva fluido
  if (type === 'ensayo') setNotifEnsayo(newValue);
  if (type === 'funcion') setNotifFuncion(newValue);
  if (type === 'evento') setNotifEvento(newValue);

  try {
    let pushToken = null;

    // 2. Si está activando una notificación, nos aseguramos de pedir/confirmar permisos del teléfono
    if (newValue) {
      pushToken = await registerForPushNotificationsAsync();
      
      if (!pushToken) {
        // Si el usuario denegó los permisos en el sistema operativo, regresamos el switch a false
        GlobalAlertRef.show({
          title: 'Permisos Requeridos',
          message: 'Para recibir alertas debes activar los permisos de notificación en los ajustes de tu teléfono.',
          type: 'warning'
        });
        if (type === 'ensayo') setNotifEnsayo(false);
        if (type === 'funcion') setNotifFuncion(false);
        if (type === 'evento') setNotifEvento(false);
        return;
      }
    }

    // 3. Guardar las preferencias en Supabase para que el backend sepa a quién notificar
    if (userId) {
      const { error } = await supabase
        .from('profiles') // O tu tabla de preferencias dedicada
        .update({
          // Asumiendo que agregas estas columnas a tu tabla 'profiles' en Supabase
          notification_ensayo: type === 'ensayo' ? newValue : notifEnsayo,
          notification_funcion: type === 'funcion' ? newValue : notifFuncion,
          notification_evento: type === 'evento' ? newValue : notifEvento,
          push_token: pushToken || undefined // Guardamos el token si se generó uno nuevo
        })
        .eq('id', userId);

      if (error) throw error;
    }

  } catch (error: any) {
    console.log("Error al guardar preferencias de notificación:", error.message);
  }
}

  const SettingRow = ({ label, icon, onPress, children }: any) => (
    <TouchableOpacity onPress={onPress} style={styles.rowItem}>
      <View style={styles.rowLeft}>
        {icon && <MaterialCommunityIcons name={icon} size={20} color="#52525b" style={{ marginRight: 12 }} />}
        <MyText style={[styles.rowText, { color: dynamicText }]}>{label}</MyText>
      </View>
      {children}
    </TouchableOpacity>
  );

  return (
    <SafeAreaView edges={['top']} style={[styles.safeArea, { backgroundColor: dynamicBg }]}>
      {isFocused && <LoadingOverlay visible={loading} message="ACTUALIZANDO SEGURIDAD..." />}
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.headerContainer}>
          <Typewriter 
            text="CONFIGURACION DE LA CUENTA" 
            speed={80} 
            style={[styles.headerTitle, { color: typewriter }]} 
          />
        </View>

        {/* AJUSTES DE PERFIL */}
        <View style={styles.section}>
          <MyText style={[styles.sectionLabel, {color: titles}]}>Ajustes de Perfil</MyText>
          <View style={[styles.cardContainer, { backgroundColor: cardBg }]}>

            {/* Fila Username */}
            <SettingRow label="Nombre de Usuario" onPress={() => setIsEditingUsername(!isEditingUsername)}>
              {!isEditingUsername && <MyText style={{color: '#71717a'}}>{username ? `@${username}` : 'Configurar'}</MyText>}
            </SettingRow>
            {isEditingUsername && (
              <View style={styles.usernameContainer}>
                <TextInput
                  style={[styles.inputInline, { color: dynamicText, borderColor: titles, marginBottom: 5 }]}
                  value={username}
                  onChangeText={(text) => setUsername(text.toLowerCase().replace(/[^a-z0-9_.]/g, ''))}
                  placeholder="ej: juan_perez"
                  placeholderTextColor={placeholderText}
                  autoCapitalize="none"
                />
                <View style={styles.alertNotice}>
                  <MaterialCommunityIcons name="alert-circle-outline" size={16} color="#e11d48" style={{ marginRight: 6 }} />
                  <MyText style={styles.alertText}>
                    Tu username sirve para que te encuentren e inviten a nuevos proyectos teatrales.
                  </MyText>
                </View>
              </View>
            )}
            
            {/* Fila Nombre */}
            <SettingRow label="Cambiar Nombre" onPress={() => setIsEditingName(!isEditingName)}>
              {!isEditingName && <MyText style={{color: '#71717a'}}>{nombre || 'Configurar'}</MyText>}
            </SettingRow>
            {isEditingName && (
              <TextInput
                style={[styles.inputInline, { color: dynamicText, borderColor: titles }]}
                value={nombre}
                onChangeText={setNombre}
                placeholder="Escribe tu nombre artístico"
                placeholderTextColor={placeholderText}
              />
            )}

            {/* Fila Bio */}
            <SettingRow label="Editar Bio" onPress={() => setIsEditingBio(!isEditingBio)}>
              {!isEditingBio && <MyText numberOfLines={1} style={{color: '#71717a', maxWidth: 150}}>{bio || 'Configurar'}</MyText>}
            </SettingRow>
            {isEditingBio && (
              <TextInput
                style={[styles.inputInline, { color: dynamicText, borderColor: titles }]}
                value={bio}
                onChangeText={setBio}
                placeholder="Cuéntanos tu trayectoria..."
                placeholderTextColor={placeholderText}
                multiline
              />
            )}

            {/* Fila Foto de Perfil */}
            <SettingRow label="Cambiar foto de perfil" onPress={handlePickImage}>
              {avatarUrl ? (
                <Image 
                  source={{ uri: avatarUrl }} 
                  style={styles.miniAvatar} 
                />
              ) : (
                <Logo width={30} style={styles.miniAvatarLogo} />
              )}
            </SettingRow>
          </View>
        </View>

        {/* SEGURIDAD Y ACCESO */}
        <View style={styles.section}>
          <MyText style={[styles.sectionLabel, {color: titles}]}>Seguridad y Acceso</MyText>
          <View style={[styles.cardContainer, { backgroundColor: cardBg }]}>
            
            {/* Fila Cambiar Contraseña */}
            <SettingRow label="Cambiar Contraseña" onPress={() => setIsEditingPassword(!isEditingPassword)}>
              <MaterialCommunityIcons 
                name={isEditingPassword ? "chevron-up" : "chevron-down"} 
                size={20} 
                color="#71717a" 
              />
            </SettingRow>
            
            {isEditingPassword && (
              <View style={{ paddingBottom: 15 }}>
                
                {/* Contenedor del primer Input con Ojito */}
                <View style={[styles.passwordInputContainer, { borderColor: titles }]}>
                  <TextInput
                    style={[styles.inputInlineWrapper, { color: dynamicText }]}
                    value={newPassword}
                    onChangeText={setNewPassword}
                    placeholder="Nueva contraseña"
                    placeholderTextColor={placeholderText}
                    secureTextEntry={!showPassword} // Si showPassword es true, secureTextEntry será false (visible)
                    autoCapitalize="none"
                  />
                  <TouchableOpacity 
                    onPress={() => setShowPassword(!showPassword)}
                    style={styles.eyeButton}
                  >
                    <MaterialCommunityIcons 
                      name={showPassword ? "eye-off" : "eye"} 
                      size={20} 
                      color="#71717a" 
                    />
                  </TouchableOpacity>
                </View>

                {/* Segundo Input (Confirmar) se queda normal */}
                <TextInput
                  style={[styles.inputInline, { color: dynamicText, borderColor: titles }]}
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  placeholder="Confirmar nueva contraseña"
                  placeholderTextColor={placeholderText}
                  secureTextEntry // Este siempre se queda oculto por seguridad
                  autoCapitalize="none"
                />
                
                <TouchableOpacity 
                  style={[styles.saveBtn, { marginHorizontal: 15, marginTop: 5, backgroundColor: titles }]}
                  onPress={handleChangePassword}
                  disabled={loading}
                >
                  <MyText style={styles.saveBtnText}>ACTUALIZAR CONTRASEÑA</MyText>
                </TouchableOpacity>
              </View>

            )}
          </View>
        </View>

      {/* NOTIFICACIONES */}
      <View style={styles.section}>
        <MyText style={[styles.sectionLabel, {color: titles}]}>Notificaciones</MyText>
        <View style={[styles.cardContainer, { backgroundColor: cardBg }]}>
          
          {/* Switch Ensayo */}
          <View style={styles.rowItem}>
            <View style={styles.rowLeft}>
              <MyText style={[styles.rowText, {color: dynamicText}]}>Notificaciones de </MyText>
              <View style={[styles.tag, { backgroundColor: '#f97316' }]}><MyText style={styles.tagText}>Ensayo</MyText></View>
            </View>
            <Switch 
              value={notifEnsayo} 
              onValueChange={(val) => handleToggleNotification('ensayo', val)} // <-- CAMBIADO
              trackColor={{ true: '#7C3AED' }} 
            />
          </View>

          {/* Switch Función */}
          <View style={styles.rowItem}>
            <View style={styles.rowLeft}>
              <MyText style={[styles.rowText, {color: dynamicText}]}>Alertas de </MyText>
              <View style={[styles.tag, { backgroundColor: '#0000ff' }]}><MyText style={styles.tagText}>Función</MyText></View>
            </View>
            <Switch 
              value={notifFuncion} 
              onValueChange={(val) => handleToggleNotification('funcion', val)} // <-- CAMBIADO
              trackColor={{ true: '#7C3AED' }} 
            />
          </View>

          {/* Switch Evento */}
          <View style={styles.rowItem}>
            <View style={styles.rowLeft}>
              <MyText style={[styles.rowText, {color: dynamicText}]}>Alerta de </MyText>
              <View style={[styles.tag, { backgroundColor: '#008000' }]}><MyText style={styles.tagText}>Evento</MyText></View>
            </View>
            <Switch 
              value={notifEvento} 
              onValueChange={(val) => handleToggleNotification('evento', val)} // <-- CAMBIADO
              trackColor={{ true: '#7C3AED' }} 
            />
          </View>

        </View>
      </View>

        {/* TEMA */}
        <View style={styles.section}>
          <MyText style={[styles.sectionLabel, {color: titles}]}>Tema</MyText>
          <View style={[styles.cardContainer, { backgroundColor: cardBg }]}>
            <SettingRow label="Claro" onPress={() => Appearance.setColorScheme('light')} />
            <SettingRow label="Oscuro" onPress={() => Appearance.setColorScheme('dark')} />
            <SettingRow label="Igual al del sistema" onPress={() => Appearance.setColorScheme(null)} />
          </View>
        </View>

        {/* BOTONES DE ACCIÓN */}
        <TouchableOpacity 
          style={[styles.saveBtn, { opacity: loading ? 0.6 : 1 }]} 
          onPress={updateProfile}
          disabled={loading}
        >
          <MyText style={styles.saveBtnText}>{loading ? 'GUARDANDO...' : 'GUARDAR CAMBIOS'}</MyText>
        </TouchableOpacity>

        <TouchableOpacity onPress={handleLogout} style={styles.logoutBtnFull}>
          <MyText style={styles.logoutBtnTextFull}>CERRAR SESIÓN</MyText>
        </TouchableOpacity>

        <TouchableOpacity 
          style={[styles.logoutButton, { borderColor: '#dc2626', marginTop: 12 }]} 
          onPress={handleDeleteAccount}
        >
          <MyText style={[styles.logoutButtonText, { color: '#dc2626' }]}>ELIMINAR CUENTA</MyText>
        </TouchableOpacity>

        <MyText style={styles.footerVersion}>StageBook v1.0.0 — 2026</MyText>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  scrollContent: { paddingHorizontal: 20, paddingBottom: 40 },
  section: { marginBottom: 25 },
  sectionLabel: { fontSize: 13, fontWeight: '600', color: '#3f3f46', marginBottom: 10, textTransform: 'uppercase' },
  cardContainer: { borderRadius: 12, overflow: 'hidden' },
  rowItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 12, paddingHorizontal: 15 },
  rowLeft: { flexDirection: 'row', alignItems: 'center' },
  rowText: { fontSize: 15, color: '#18181b' },
  tag: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6, marginLeft: 5 },
  tagText: { color: '#fff', fontSize: 12, fontWeight: 'bold' },
  saveBtn: { backgroundColor: '#000', padding: 15, borderRadius: 8, alignItems: 'center', marginTop: 10 },
  saveBtnText: { color: '#fff', fontWeight: 'bold', letterSpacing: 1 },
  logoutBtnFull: { backgroundColor: '#e11d48', padding: 15, borderRadius: 8, alignItems: 'center', marginTop: 15 },
  logoutBtnTextFull: { color: '#fff', fontWeight: 'bold', letterSpacing: 1 },
  footerVersion: { textAlign: 'center', color: '#71717a', fontSize: 10, marginTop: 30 },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    textAlign: 'center',
    letterSpacing: -1,
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
  },
  headerContainer: { alignItems: 'center', marginBottom: 40, justifyContent: 'center' },
  inputInline: {
    paddingHorizontal: 15,
    paddingBottom: 12,
    fontSize: 15,
    borderBottomWidth: 1,
    marginHorizontal: 15,
    marginBottom: 10
  },
  usernameContainer: {
    paddingBottom: 10,
  },
  alertNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 15,
    marginTop: 2,
    marginBottom: 5,
  },
  alertText: {
    fontSize: 12,
    color: '#71717a',
    flex: 1,
    lineHeight: 16,
  },
  miniAvatar: { 
    width: 26, 
    height: 26, 
    borderRadius: 13, 
    borderWidth: 1, 
    borderColor: '#000' 
  },
  miniAvatarLogo: {
    width: 36,
    height: 36, 
    borderRadius: 18, 
    borderWidth: 1,
    overflow: 'hidden', 
    resizeMode: 'cover'
  },
  passwordInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    marginHorizontal: 15,
    marginBottom: 10,
    justifyContent: 'space-between',
  },
  inputInlineWrapper: {
    flex: 1,
    paddingHorizontal: 0, // Quitamos el padding horizontal para que se alinee al borde izquierdo
    paddingBottom: 12,
    fontSize: 15,
  },
  eyeButton: {
    paddingBottom: 12, // Alineado con el padding inferior del texto
    paddingLeft: 10,
  },
  logoutButton: {
    borderWidth: 1,
    borderColor: '#71717a', // Gris neutro elegante para el botón de cerrar sesión
    padding: 15,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 15,
    backgroundColor: 'transparent', // Fondo transparente para que resalte el borde estilizado
  },
  logoutButtonText: {
    color: '#71717a', 
    fontWeight: 'bold',
    letterSpacing: 1,
    fontSize: 14,
    textTransform: 'uppercase',
  },
});