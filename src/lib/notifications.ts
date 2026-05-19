import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

// 1. Configuración de comportamiento cuando la app está ABIERTA (en primer plano)
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,   // Requerido por compatibilidad hacia atrás
    shouldPlaySound: true,   // Hace sonar el dispositivo
    shouldSetBadge: false,   // No altera el globito de la app

    // PROPIEDADES NUEVAS EXIGIDAS POR EL SDK:
    shouldShowBanner: true,  // Muestra el banner flotante en la parte superior de la pantalla
    shouldShowList: true,    // Guarda la notificación en el centro de notificaciones/historial
  }),
});

/**
 * Solicita permisos al sistema operativo y retorna el Push Token único del dispositivo.
 * Retorna `null` si el usuario deniega los permisos.
 */
export async function registerForPushNotificationsAsync(): Promise<string | null> {
  let token: string | null = null;

  // 2. Configuración específica de canales para Android (Requerido a partir de Android 8+)
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('stagebook-alerts', {
      name: 'Alertas de StageBook',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#dc2626', // Rojo temático de la app
    });
  }

  try {
    // 3. Verificar si el dispositivo ya tiene permisos concedidos previamente
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    // 4. Si no los tiene, lanzar la ventana nativa del sistema para pedirlos
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    // 5. Si el usuario batea o bloquea los permisos, salimos con un null
    if (finalStatus !== 'granted') {
      console.log('¡Permisos de notificación denegados por el usuario!');
      return null;
    }

    // 6. Obtener el Token del servicio de Expo (compatible con Apple APNs y Google FCM)
    // Nota: A partir del SDK 50+, si tienes un projectId en tu app.json, Expo lo detecta automáticamente.
    const tokenData = await Notifications.getExpoPushTokenAsync();
    token = tokenData.data;
    
    console.log("¡Token de StageBook generado con éxito!", token);

  } catch (error) {
    console.error("Error al registrar las notificaciones push:", error);
    return null;
  }

  return token;
}