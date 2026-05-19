import { MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Modal, StyleSheet, Text, TouchableOpacity, View, useColorScheme } from 'react-native';
import { AlertButton, AlertConfig } from '../types';

// 1. Modificamos la interfaz para soportar un arreglo de botones personalizados

export const GlobalAlertRef = {
  show: (config: AlertConfig) => {},
  hide: () => {}
};

export const GlobalAlert = () => {
  const isDark = useColorScheme() === 'dark';
  const [visible, setVisible] = useState(false);
  const [config, setConfig] = useState<AlertConfig>({ title: '', message: '', type: 'info' });

  GlobalAlertRef.show = (newConfig: AlertConfig) => {
    setConfig({ type: 'info', ...newConfig });
    setVisible(true);
  };

  GlobalAlertRef.hide = () => {
    setVisible(false);
  };

  const getTypeColor = () => {
    switch (config.type) {
      case 'error': return '#9e0000';
      case 'success': return '#008000';
      case 'warning': return '#f97316';
      case 'info':
      default: return '#7C3AED';
    }
  };

  const getIconName = () => {
    switch (config.type) {
      case 'error': return 'alert-circle';
      case 'success': return 'check-circle';
      case 'warning': return 'alert-decagram';
      case 'info':
      default: return 'information-outline';
    }
  };

  // Función para manejar el clic en botones personalizados
  const handleButtonPress = async (button: AlertButton) => {
    GlobalAlertRef.hide();
    if (button.onPress) {
      await button.onPress();
    }
    if (config.onClose) config.onClose();
  };

  return (
    <Modal transparent visible={visible} animationType="fade">
      <View style={styles.overlay}>
        <View style={[styles.container, { backgroundColor: isDark ? '#1e1e1e' : '#fff' }]}>
          
          <MaterialCommunityIcons name={getIconName()} size={40} color={getTypeColor()} />
          
          <Text style={[styles.title, { color: isDark ? '#ded1b8' : '#18181b' }]}>
            {config.title.toUpperCase()}
          </Text>
          
          <Text style={[styles.message, { color: isDark ? '#aaa' : '#555' }]}>
            {config.message}
          </Text>

          {/* 2. RENDERIZADO DINÁMICO DE BOTONES */}
          <View style={styles.buttonsContainer}>
            {config.buttons && config.buttons.length > 0 ? (
              config.buttons.map((btn, index) => {
                const isDestructive = btn.style === 'destructive';
                const isCancel = btn.style === 'cancel';
                
                let btnBg = getTypeColor();
                if (isCancel) btnBg = isDark ? '#3f3f46' : '#e4e4e7';
                if (isDestructive) btnBg = '#e11d48';

                return (
                  <TouchableOpacity
                    key={index}
                    style={[styles.button, { backgroundColor: btnBg, flex: config.buttons!.length <= 2 ? 1 : 0 }]}
                    onPress={() => handleButtonPress(btn)}
                  >
                    <Text style={[styles.buttonText, { color: isCancel && !isDark ? '#18181b' : '#fff' }]}>
                      {btn.text.toUpperCase()}
                    </Text>
                  </TouchableOpacity>
                );
              })
            ) : (
              <TouchableOpacity 
                style={[styles.button, { backgroundColor: getTypeColor(), width: '100%' }]} 
                onPress={() => { GlobalAlertRef.hide(); if (config.onClose) config.onClose(); }}
              >
                <Text style={styles.buttonText}>ENTENDIDO</Text>
              </TouchableOpacity>
            )}
          </View>

        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center', paddingHorizontal: 20 },
  container: { width: '90%', padding: 25, borderRadius: 20, alignItems: 'center', gap: 12, elevation: 10, shadowColor: '#000', shadowOffset: { width: 0, height: 5 }, shadowOpacity: 0.3, shadowRadius: 5 },
  title: { fontWeight: 'bold', fontSize: 16, letterSpacing: 1, textAlign: 'center', marginTop: 5 },
  message: { fontSize: 14, textAlign: 'center', lineHeight: 20, marginBottom: 10 },
  buttonsContainer: { flexDirection: 'row', width: '100%', gap: 10, justifyContent: 'center', marginTop: 5 },
  button: { paddingVertical: 12, paddingHorizontal: 15, borderRadius: 10, alignItems: 'center', minWidth: 100 },
  buttonText: { fontWeight: 'bold', letterSpacing: 1, fontSize: 13, textAlign: 'center' }
});