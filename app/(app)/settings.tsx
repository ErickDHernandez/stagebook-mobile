import { GlobalAlertRef } from '@/src/components/GlobalAlert';
import Logo from '@/src/components/Logo2';
import { MyText } from '@/src/components/ThemedText';
import Typewriter from '@/src/components/Typewriter';
import { registerForPushNotificationsAsync } from '@/src/lib/notifications';
import { supabase } from '@/src/lib/supabase';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useIsFocused } from '@react-navigation/native';
import { decode } from 'base64-arraybuffer';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  Appearance,
  Image,
  KeyboardAvoidingView,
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
  const [usernameError, setUsernameError] = useState<string | null>(null);

  // Estados para seguridad y acceso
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
      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      
      if (sessionError || !session?.user) {
        setLoading(false);
        router.replace('/(auth)/login');
        return; 
      }

      const user = session.user;
      setUserId(user.id);
        
      const { data, error } = await supabase
        .from('profiles')
        .select('full_name, bio, avatar_url, username, notification_ensayo, notification_funcion, notification_evento')
        .eq('id', user.id)
        .maybeSingle();

      if (error) throw error;

      if (data) {
        setNombre(data.full_name || '');
        setUsername(data.username || '');
        setBio(data.bio || '');
        if (data.avatar_url) setAvatarUrl(data.avatar_url);

        setNotifEnsayo(data.notification_ensayo ?? true);
        setNotifFuncion(data.notification_funcion ?? true);
        setNotifEvento(data.notification_evento ?? false);
      } else {
        setNombre(user.user_metadata?.full_name || '');
        setUsername('');
        setBio('');
      }
      
    } catch (error: any) {
      console.error("Error en getProfile:", error);
      GlobalAlertRef.show({
        title: 'Error de Conexión',
        message: 'Hubo un problema al sincronizar los datos de tu perfil. Intenta de nuevo.',
        type: 'error'
      });
    } finally {
      setLoading(false);
    }
  }

  async function handlePickImage() {
    try {
      setLoading(true);
      const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permissionResult.granted) {
           GlobalAlertRef.show({
            title: 'Permiso requerido',
            message: 'Necesitamos acceso a tus fotos para cambiar la imagen de perfil.',
            type: 'error'
          });
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: 'images',
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.5,
      });

      if (!result.canceled && result.assets[0].uri) {
        await uploadAvatar(result.assets[0].uri);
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

async function uploadAvatar(fileUri: string) {
  if (!userId) return;

  try {
    setLoading(true);

    // Ya no hay 'require' aquí adentro interrumpiendo el hilo de ejecución
    const base64Data = await FileSystem.readAsStringAsync(fileUri, {
      encoding: FileSystem.EncodingType.Base64, // Es más seguro usar la constante nativa
    });

    console.log("¡Imagen codificada en Base64 de forma estable!");

    const fileExt = fileUri.split('.').pop() || 'jpg';
    const fileName = `${userId}_${Date.now()}.${fileExt}`;
    const filePath = `${userId}/${fileName}`;

    const { error: uploadError } = await supabase.storage
      .from('avatars')
      .upload(filePath, decode(base64Data), {
        upsert: true,
        contentType: `image/${fileExt}`
      });

    if (uploadError) throw uploadError;

    const { data: { publicUrl } } = supabase.storage
      .from('avatars')
      .getPublicUrl(filePath);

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

async function handleRemoveAvatar() {
  if (!userId) return;

  try {
    setLoading(true);

    // 1. Actualizamos la base de datos para limpiar la URL del avatar
    const { error: dbError } = await supabase
      .from('profiles')
      .update({ avatar_url: null })
      .eq('id', userId);

    if (dbError) throw dbError;

    // 2. Intentamos limpiar su carpeta en el storage (con un try/catch interno para que no rompa el flujo si falla)
    try {
      const { data: files } = await supabase.storage.from('avatars').list(userId);
      if (files && files.length > 0) {
        const filesToDelete = files
          .filter(f => f.name !== '.emptyFolderPlaceholder')
          .map(f => `${userId}/${f.name}`);
        
        if (filesToDelete.length > 0) {
          await supabase.storage.from('avatars').remove(filesToDelete);
        }
      }
    } catch (storageErr) {
      console.log("Aviso: No se pudieron borrar físicamente los archivos del storage:", storageErr);
    }

    // 3. Actualizamos el estado local de la UI
    setAvatarUrl(null);

    GlobalAlertRef.show({
      title: 'Foto removida',
      message: 'Tu foto de perfil ha sido eliminada por privacidad.',
      type: 'success'
    });

  } catch (error: any) {
    console.error("Error al quitar avatar:", error);
    GlobalAlertRef.show({
      title: 'Error',
      message: 'Hubo un drama al intentar quitar la foto de perfil.',
      type: 'error'
    });
  } finally {
    setLoading(false);
  }
}

  async function updateProfile() {
    if (!userId) return;
      if (/[A-Z\s]/.test(username)) {
      GlobalAlertRef.show({
        title: 'Formato incorrecto',
        message: 'Por favor, corrige tu nombre de usuario (debe ser en minúsculas y sin espacios) antes de guardar.',
        type: 'error'
      });
      return;
    }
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
        message: 'Hubo un drama al guardar los cambios.',
        type: 'error'
      });
    } finally {
      setLoading(false);
    }
  }

  async function handleChangePassword() {
    if (!newPassword || !confirmPassword) {
      GlobalAlertRef.show({ title: 'Campos incompletos', message: 'Por favor, llena ambos campos de contraseña.', type: 'error' });
      return;
    }
    if (newPassword.length < 6) {
      GlobalAlertRef.show({ title: 'Contraseña débil', message: 'La contraseña debe tener mínimo 6 caracteres.', type: 'error' });
      return;
    }
    if (newPassword !== confirmPassword) {
      GlobalAlertRef.show({ title: 'Error de concordancia', message: 'Las contraseñas no coinciden.', type: 'error' });
      return;
    }

    try {
      setLoading(true);
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;

      GlobalAlertRef.show({ title: '¡ÉXITO!', message: 'La contraseña ha sido actualizada correctamente.', type: 'success' });
      setNewPassword('');
      setConfirmPassword('');
      setIsEditingPassword(false);
    } catch (error: any) {
      const isSamePasswordError = error.message?.toLowerCase().includes('same password') || error.message?.toLowerCase().includes('nueva contraseña igual') || error.status === 422;
      if (isSamePasswordError) {
        GlobalAlertRef.show({ title: 'Drama en el Libreto', message: 'La nueva contraseña debe ser diferente a la contraseña anterior.', type: 'warning' });
      } else {
        GlobalAlertRef.show({ title: 'Error de Seguridad', message: 'No se pudo cambiar la contraseña: ' + error.message, type: 'error' });
      }
    } finally {
      setLoading(false);
    }
  }

  const handleLogout = () => {
    GlobalAlertRef.show({
      title: 'Finalizar Función',
      message: '¿Estás seguro de que quieres abandonar el camerino?',
      type: 'warning', 
      buttons: [
        { text: 'Cancelar', style: 'cancel' },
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
      type: 'warning',
      buttons: [
        { text: 'CONSERVAR CUENTA', style: 'cancel' },
        {
          text: 'SÍ, ELIMINAR',
          style: 'destructive',
          onPress: async () => {
            try {
              setLoading(true);
              if (!userId) return;

              // 🧽 LIMPIEZA DEL STORAGE (Protegida para que no detenga el flujo)
              try {
                const { data: files } = await supabase.storage
                  .from('avatars')
                  .list(userId);

                // Solo intentamos borrar si realmente hay archivos válidos dentro
                if (files && files.length > 0) {
                  // Filtramos por si acaso viene el archivo fantasma '.emptyFolderPlaceholder'
                  const validFiles = files.filter(f => f.name !== '.emptyFolderPlaceholder');
                  
                  if (validFiles.length > 0) {
                    const filesToDelete = validFiles.map((file) => `${userId}/${file.name}`);
                    await supabase.storage.from('avatars').remove(filesToDelete);
                    console.log("Storage del usuario limpiado.");
                  }
                }
              } catch (storageErr) {
                // Si falla el storage, solo lo logeamos para que no sature, pero NO detenemos el borrado de cuenta
                console.log("Aviso: No se pudo limpiar el storage, continuando con el borrado...", storageErr);
              }

              // 💥 2. BORRADO CRÍTICO DEL PERFIL 💥
              // Esto ahora se ejecutará pase lo que pase con las fotos
              const { error: dbError } = await supabase
                .from('profiles')
                .delete()
                .eq('id', userId);
                
              if (dbError) throw dbError;

              // 3. Salida de la sesión
              await supabase.auth.signOut();
              router.replace('/(auth)/login');
            } catch (error: any) {
              console.error("Error completo en handleDeleteAccount:", error);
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

  const handleUsernameChange = (text: string) => {
    setUsername(text);

    // Validamos si contiene mayúsculas o espacios en blanco
    const hasUppercaseOrSpaces = /[A-Z\s]/.test(text);

    if (hasUppercaseOrSpaces) {
      setUsernameError("Tu usuario tiene que ser en minúsculas y sin espacios.");
    } else {
      setUsernameError(null);
    }
  };

  async function handleToggleNotification(type: 'ensayo' | 'funcion' | 'evento', newValue: boolean) {
    if (type === 'ensayo') setNotifEnsayo(newValue);
    if (type === 'funcion') setNotifFuncion(newValue);
    if (type === 'evento') setNotifEvento(newValue);

    try {
      let pushToken = null;
      if (newValue) {
        pushToken = await registerForPushNotificationsAsync();
        if (!pushToken) {
          GlobalAlertRef.show({ title: 'Permisos Requeridos', message: 'Para recibir alertas debes activar los permisos de notificación en los ajustes de tu teléfono.', type: 'warning' });
          if (type === 'ensayo') setNotifEnsayo(false);
          if (type === 'funcion') setNotifFuncion(false);
          if (type === 'evento') setNotifEvento(false);
          return;
        }
      }

      if (userId) {
        const { error } = await supabase
          .from('profiles')
          .update({
            notification_ensayo: type === 'ensayo' ? newValue : notifEnsayo,
            notification_funcion: type === 'funcion' ? newValue : notifFuncion,
            notification_evento: type === 'evento' ? newValue : notifEvento,
            push_token: pushToken || undefined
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
      
      {/* 1. ENVOLTORIO PRINCIPAL RESPONSIVO AL TECLADO */}
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'padding'}
        style={{ flex: 1 }}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 40 : 10}
      >
        {/* 2. SCROLLVIEW CON CORRECCIÓN DE AJUSTE AUTOMÁTICO */}
        <ScrollView 
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets={true}
        >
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

                <SettingRow label="Nombre de Usuario" onPress={() => setIsEditingUsername(!isEditingUsername)}>
                  {!isEditingUsername && <MyText style={{color: '#71717a'}}>{username ? `@${username}` : 'Configurar'}</MyText>}
                </SettingRow>
                {isEditingUsername && (
                  <View style={styles.usernameContainer}>
                    <TextInput
                      style={[
                        styles.inputInline, 
                        { 
                          color: dynamicText, 
                          borderColor: usernameError ? '#e11d48' : titles, 
                          marginBottom: 5 
                        }
                      ]}
                      value={username}
                      onChangeText={handleUsernameChange} 
                      placeholder="ej: juan_perez"
                      placeholderTextColor={placeholderText}
                      autoCapitalize="none"
                    />
                    
                    {/* Mensaje dinámico de Error */}
                    {usernameError ? (
                      <View style={styles.alertNotice}>
                        <MaterialCommunityIcons name="alert-circle" size={16} color="#e11d48" style={{ marginRight: 6 }} />
                        <MyText style={[styles.alertText, { color: '#e11d48', fontWeight: '600' }]}>
                          {usernameError}
                        </MyText>
                      </View>
                    ) : (
                      /* Aviso informativo por defecto si todo está bien */
                      <View style={styles.alertNotice}>
                        <MaterialCommunityIcons name="alert-circle-outline" size={16} color="#71717a" style={{ marginRight: 6 }} />
                        <MyText style={styles.alertText}>
                          Tu username sirve para que te encuentren e inviten a nuevos proyectos teatrales.
                        </MyText>
                      </View>
                    )}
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
              <View style={[styles.rowItem, { paddingVertical: 8 }]}>
                  <TouchableOpacity 
                    onPress={handlePickImage} 
                    style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }}
                  >
                    <MaterialCommunityIcons name="image-outline" size={20} color="#52525b" style={{ marginRight: 12 }} />
                    <MyText style={[styles.rowText, { color: dynamicText }]}>Foto de perfil</MyText>
                  </TouchableOpacity>

                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 15 }}>
                  {avatarUrl ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                      <TouchableOpacity
                        onPress={() => {
                          GlobalAlertRef.show({
                            title: '¿Quitar foto?',
                            message: 'Tu foto actual se eliminará del camerino.',
                            type: 'warning',
                            buttons: [
                              { text: 'Cancelar', style: 'cancel' as const },
                              { text: 'Eliminar', style: 'destructive' as const, onPress: handleRemoveAvatar }
                            ]
                          });
                        }}
                        style={{ padding: 6 }}
                    >
                      <MaterialCommunityIcons name="trash-can-outline" size={22} color="#e11d48" />
                    </TouchableOpacity>

                    <TouchableOpacity onPress={handlePickImage}>
                      <Image source={{ uri: avatarUrl }} style={styles.miniAvatar} />
                    </TouchableOpacity>
                  </View>
                  ) : (
                  <TouchableOpacity onPress={handlePickImage}>
                    <Logo width={30} style={styles.miniAvatarLogo} />
                  </TouchableOpacity>
                  )}
              </View>
            </View>
            </View>
          </View>

          {/* SEGURIDAD Y ACCESO */}
          <View style={styles.section}>
            <MyText style={[styles.sectionLabel, {color: titles}]}>Security y Acceso</MyText>
            <View style={[styles.cardContainer, { backgroundColor: cardBg }]}>
              
              <SettingRow label="Cambiar contraseña" onPress={() => setIsEditingPassword(!isEditingPassword)}>
                <MaterialCommunityIcons name={isEditingPassword ? "chevron-up" : "chevron-down"} size={20} color="#71717a" />
              </SettingRow>
              
              {isEditingPassword && (
                <View style={{ paddingBottom: 15 }}>
                  <View style={[styles.passwordInputContainer, { borderColor: titles }]}>
                    <TextInput
                      style={[styles.inputInlineWrapper, { color: dynamicText }]}
                      value={newPassword}
                      onChangeText={setNewPassword}
                      placeholder="Nueva contraseña"
                      placeholderTextColor={placeholderText}
                      secureTextEntry={!showPassword}
                      autoCapitalize="none"
                    />
                    <TouchableOpacity onPress={() => setShowPassword(!showPassword)} style={styles.eyeButton}>
                      <MaterialCommunityIcons name={showPassword ? "eye-off" : "eye"} size={20} color="#71717a" />
                    </TouchableOpacity>
                  </View>

                  <TextInput
                    style={[styles.inputInline, { color: dynamicText, borderColor: titles }]}
                    value={confirmPassword}
                    onChangeText={setConfirmPassword}
                    placeholder="Confirmar nueva contraseña"
                    placeholderTextColor={placeholderText}
                    secureTextEntry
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
              
              <View style={styles.rowItem}>
                <View style={styles.rowLeft}>
                  <MyText style={[styles.rowText, {color: dynamicText}]}>Notificaciones de </MyText>
                  <View style={[styles.tag, { backgroundColor: '#f97316' }]}><MyText style={styles.tagText}>Ensayo</MyText></View>
                </View>
                <Switch value={notifEnsayo} onValueChange={(val) => handleToggleNotification('ensayo', val)} trackColor={{ true: '#7C3AED' }} />
              </View>

              <View style={styles.rowItem}>
                <View style={styles.rowLeft}>
                  <MyText style={[styles.rowText, {color: dynamicText}]}>Alertas de </MyText>
                  <View style={[styles.tag, { backgroundColor: '#0000ff' }]}><MyText style={styles.tagText}>Función</MyText></View>
                </View>
                <Switch value={notifFuncion} onValueChange={(val) => handleToggleNotification('funcion', val)} trackColor={{ true: '#7C3AED' }} />
              </View>

              <View style={styles.rowItem}>
                <View style={styles.rowLeft}>
                  <MyText style={[styles.rowText, {color: dynamicText}]}>Alerta de </MyText>
                  <View style={[styles.tag, { backgroundColor: '#008000' }]}><MyText style={styles.tagText}>Evento</MyText></View>
                </View>
                <Switch value={notifEvento} onValueChange={(val) => handleToggleNotification('evento', val)} trackColor={{ true: '#7C3AED' }} />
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
          <TouchableOpacity style={[styles.saveBtn, { opacity: loading ? 0.6 : 1 }]} onPress={updateProfile} disabled={loading}>
            <MyText style={styles.saveBtnText}>{loading ? 'GUARDANDO...' : 'GUARDAR CAMBIOS'}</MyText>
          </TouchableOpacity>

          <TouchableOpacity onPress={handleLogout} style={styles.logoutBtnFull}>
            <MyText style={styles.logoutBtnTextFull}>CERRAR SESIÓN</MyText>
          </TouchableOpacity>
            <TouchableOpacity 
              style={styles.deleteLinkContainer} 
              onPress={handleDeleteAccount}
            >
              <MyText style={styles.deleteLinkText}>Eliminar cuenta</MyText>
            </TouchableOpacity>

            <MyText style={styles.footerVersion}>StageBook v1.0.0 — 2026</MyText>
        </ScrollView>
      </KeyboardAvoidingView>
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
  usernameContainer: { paddingBottom: 10 },
  alertNotice: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 15, marginTop: 2, marginBottom: 5 },
  alertText: { fontSize: 12, color: '#71717a', flex: 1, lineHeight: 16 },
  miniAvatar: { width: 26, height: 26, borderRadius: 13, borderWidth: 1, borderColor: '#000' },
  miniAvatarLogo: { width: 36, height: 36, borderRadius: 18, borderWidth: 1, overflow: 'hidden', resizeMode: 'cover' },
  passwordInputContainer: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, marginHorizontal: 15, marginBottom: 10, justifyContent: 'space-between' },
  inputInlineWrapper: { flex: 1, paddingHorizontal: 0, paddingBottom: 12, fontSize: 15 },
  eyeButton: { paddingBottom: 12, paddingLeft: 10 },
  logoutButton: {
    borderWidth: 1,
    borderColor: '#71717a',
    padding: 15,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 15,
    backgroundColor: 'transparent',
  },
  logoutButtonText: {
    color: '#71717a', 
    fontWeight: 'bold',
    letterSpacing: 1,
    fontSize: 14,
    textTransform: 'uppercase',
  },
  deleteLinkContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 25,
    paddingVertical: 10,
    backgroundColor: 'transparent',
  },
  deleteLinkText: {
    color: '#71717a', // Un gris apagado que se confunde con el pie de página
    fontSize: 13,
    textDecorationLine: 'underline', // Estilo de enlace tradicional sutil
    fontWeight: '400', // Sin negritas emotivas
  },
  footerVersion: { 
    textAlign: 'center', 
    color: '#71717a', 
    fontSize: 10, 
    marginTop: 15 // Reducido un poco para que quede cerca del enlace sutil
  },
});