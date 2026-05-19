import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export async function registerForPushNotificationsAsync(): Promise<string | null> {
  let token: string | null = null;

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('stagebook-alerts', {
      name: 'Alertas de StageBook',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#dc2626',
    });
  }

  try {
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== 'granted') {
      console.log('¡Permisos denegados!');
      return null;
    }

    // 🌟 EL CAMBIO CLAVE: Cambiamos a getExpoPushTokenAsync
    const tokenData = await Notifications.getExpoPushTokenAsync();
    token = tokenData.data;
    console.log("🎫 ¡Expo Push Token universal generado!", token);
    
  } catch (error) {
    console.error("Error al registrar las notificaciones push:", error);
    return null;
  }

  return token;
}