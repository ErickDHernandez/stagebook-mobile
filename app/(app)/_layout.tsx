import { GlobalAlert } from '@/src/components/GlobalAlert';
import { Header } from '@/src/components/Header';
import { Ionicons } from '@expo/vector-icons';
import { createMaterialTopTabNavigator } from '@react-navigation/material-top-tabs';
import * as NavigationBar from 'expo-navigation-bar';
import React, { ComponentProps, useEffect } from 'react';
import { Platform, useColorScheme, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../_layout';
import AgendaScreen from './agenda';
import ArchiveScreen from './archive';
import ActiveSummaryScreen from './index';
import LibraryScreen from './library';
import SettingsScreen from './settings';

const Tab = createMaterialTopTabNavigator();

function TabNavigator({ avatarUrl }: { avatarUrl: string | null }) {
  const insets = useSafeAreaInsets();
  const scheme = useColorScheme();
  const isDark = scheme === 'dark';

  // CONTROLADO: Ya no se ejecuta en cada maldito render de la navegación
  useEffect(() => {
    if (Platform.OS === 'android') {
      NavigationBar.setButtonStyleAsync('light').catch(err => 
        console.log("Error en NavigationBar:", err)
      );
    }
  }, []);

  return (
    <View style={{ flex: 1, backgroundColor: '#121212' }}>  
      <Header avatarUrl={avatarUrl} />

      <Tab.Navigator
        initialRouteName="index" 
        tabBarPosition="bottom"
        screenOptions={({ route }) => ({
          tabBarActiveTintColor: '#f80000',
          tabBarInactiveTintColor: isDark ? '#888' : '#666',
          tabBarIndicatorStyle: { backgroundColor: '#f80000', height: 3, marginBottom: insets.bottom > 0 ? insets.bottom : 0, },
          tabBarStyle: {
            backgroundColor: '#121212',
            elevation: 0,
            shadowColor: '#000',
            height: 65 + insets.bottom,
            paddingBottom: insets.bottom > 0 ? insets.bottom : 10,
            shadowOffset: { width: 0, height: -2 },
            shadowOpacity: 0,
            borderTopWidth: 0,
            shadowRadius: 4,
          },
          tabBarLabelStyle: {
            fontSize: 10,
            fontWeight: 'bold',
            textTransform: 'none',
          },
          tabBarIcon: ({ color }) => {
            let iconName: ComponentProps<typeof Ionicons>['name'];
            switch (route.name) {
              case 'index':
                iconName = 'home-outline';
                break;
              case 'library':
                iconName = 'book-outline';
                break;
              case 'archive':
                iconName = 'folder-outline';
                break;
              case 'agenda':
                iconName = 'calendar-outline';
                break;
              case 'Ajustes':
                iconName = 'settings-outline';
                break;
              default:
                iconName = 'help-circle-outline';
            }
            return <Ionicons name={iconName} size={20} color={color} />;
          },
        })}
      >
        <Tab.Screen name="archive" component={ArchiveScreen} options={{ title: 'Archivo' }} />
        <Tab.Screen name="agenda" component={AgendaScreen} options={{ title: 'Agenda' }} />
        <Tab.Screen name="index" component={ActiveSummaryScreen} options={{ title: 'Inicio' }} />
        <Tab.Screen name="library" component={LibraryScreen} options={{ title: 'Libretos' }} />
        <Tab.Screen name="Ajustes" component={SettingsScreen} options={{ title: 'Ajustes' }} />
      </Tab.Navigator>
    </View>
  );
}

export default function AppLayout() {
  // Consumimos el avatar que ya se mantiene actualizado en tiempo real de forma global
  const { avatarUrl } = useAuth(); 

  return (
    <SafeAreaProvider>
      <TabNavigator avatarUrl={avatarUrl} />
      <GlobalAlert />
    </SafeAreaProvider>
  );
}
