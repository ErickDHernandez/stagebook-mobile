// CharacterModal.tsx
import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Image, Keyboard, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, TouchableWithoutFeedback, View } from 'react-native';
import { supabase } from '../lib/supabase';
import { GlobalAlertRef } from './GlobalAlert';

interface CharacterModalProps {
    visible: boolean;
    onClose: () => void;
    onSave: (characterData: any) => void;
    nuevoChar: any;
    setNuevoChar: (char: any) => void;
    busquedaActores: any[]; 
    buscando: boolean;
    onBuscarActor: (texto: string) => void;
    setBusquedaActores: (data: any[]) => void;
    theme: {
        cardBg: string;
        dynamicText: string;
        secondaryText: string;
        borderCol: string;
    };
}

// Imagen por defecto del sistema (Assets locales se importan con require)
const LOGO_DEFECTO = require('@/assets/images/Logo-Adaptativo.jpg');

export const CharacterModal = ({ 
    visible, onClose, onSave, nuevoChar, setNuevoChar, theme, 
    busquedaActores, buscando, onBuscarActor, setBusquedaActores 
}: CharacterModalProps) => {
    return (
        <Modal visible={visible} animationType="fade" transparent={true}>
            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                style={styles.modalOverlay}
            >
                {/* Cierra el teclado de forma segura si el usuario toca el fondo oscuro */}
                <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
                    <View style={StyleSheet.absoluteFillObject} />
                </TouchableWithoutFeedback>

                <ScrollView 
                    style={{ width: '100%' }}
                    contentContainerStyle={styles.scrollContainer}
                    keyboardShouldPersistTaps="handled" 
                >
                    <View style={[styles.modalContent, { backgroundColor: theme.cardBg }]}>
                        <Text style={[styles.modalTitle, { color: theme.dynamicText }]}>DETALLES DEL PERSONAJE</Text>
                        
                        {nuevoChar.assigned_profile_id && (
                            <View style={styles.perfilAsignadoHeader}>
                                {(() => {
                                    const urlAvatar = nuevoChar.actor_avatar_url;
                                    // Quitamos restricciones excesivas, si es un string con contenido, intentamos cargarlo
                                    const tieneFoto = urlAvatar && typeof urlAvatar === 'string' && urlAvatar.trim().length > 0;

                                    return (
                                        <Image 
                                            source={tieneFoto ? { uri: urlAvatar } : require('@/assets/images/Logo-Adaptativo.jpg')} 
                                            style={[styles.modalAvatarImage, { backgroundColor: theme.borderCol }]} 
                                            resizeMode="cover"
                                        />
                                    );
                                })()}
                                <View style={{ flex: 1 }}>
                                    <Text style={{ color: theme.dynamicText, fontWeight: 'bold', fontSize: 15 }}>
                                        {nuevoChar.actor_dessigned || 'Yo'}
                                    </Text>
                                    <Text style={{ color: theme.secondaryText, fontSize: 12 }}>
                                        Actor asignado al elenco
                                    </Text>
                                </View>
                            </View>
                        )}

                        <TextInput
                            style={[styles.modalInput, { color: theme.dynamicText, borderColor: theme.borderCol }]}
                            placeholder="Nombre del personaje*"
                            placeholderTextColor={theme.secondaryText}
                            value={nuevoChar.character_name}
                            onChangeText={(t) => setNuevoChar({...nuevoChar, character_name: t})}
                        />
                        
                        <TextInput
                            style={[styles.modalInput, { color: theme.dynamicText, borderColor: theme.borderCol, height: 60 }]}
                            placeholder="Descripción (edad, personalidad...)"
                            placeholderTextColor={theme.secondaryText}
                            multiline
                            value={nuevoChar.description}
                            onChangeText={(t) => setNuevoChar({...nuevoChar, description: t})}
                        />

                        <TextInput
                            style={[styles.modalInput, { color: theme.dynamicText, borderColor: theme.borderCol }]}
                            placeholder="URL Imagen de referencia"
                            placeholderTextColor={theme.secondaryText}
                            value={nuevoChar.image_ref_url}
                            onChangeText={(t) => setNuevoChar({...nuevoChar, image_ref_url: t})}
                        />
                        <TextInput
                            style={[styles.modalInput, { color: theme.dynamicText, borderColor: theme.borderCol }]}
                            placeholder="URL Video de referencia"
                            placeholderTextColor={theme.secondaryText}
                            value={nuevoChar.video_ref_url}
                            onChangeText={(t) => setNuevoChar({...nuevoChar, video_ref_url: t})}
                        />

                        {/* --- SECCIÓN DE ASIGNACIÓN --- */}
                        <View style={{ gap: 10 }}>
                            <TouchableOpacity 
                                style={{
                                    flexDirection: 'row',
                                    alignItems: 'center',
                                    backgroundColor: theme.borderCol + '30', 
                                    padding: 12,
                                    borderRadius: 10,
                                    borderWidth: 1,
                                    borderColor: theme.borderCol
                                }}
                                onPress={async () => {
                                    const { data: { user } } = await supabase.auth.getUser();
                                    if (user) {
                                        // Obtener también el avatar del director actual para mantener consistencia
                                        const { data: perfil } = await supabase
                                            .from('profiles')
                                            .select('username, avatar_url')
                                            .eq('id', user.id)
                                            .single();

                                        setNuevoChar({
                                            ...nuevoChar,
                                            actor_dessigned: perfil?.username || "Yo (Director)",
                                            assigned_profile_id: user.id,
                                            actor_avatar_url: perfil?.avatar_url || '' 
                                        });
                                        setBusquedaActores([]); 
                                    }
                                }}
                            >
                                <Ionicons name="person-circle-outline" size={24} color={theme.dynamicText} />
                                <Text style={{ color: theme.dynamicText, marginLeft: 10, fontWeight: '600' }}>
                                    Yo interpretaré este personaje
                                </Text>
                            </TouchableOpacity>

                            <View style={{ zIndex: 2000, elevation: 5 }}> 
                                <TextInput
                                    style={[styles.modalInput, { color: theme.dynamicText, borderColor: theme.borderCol }]}
                                    placeholder="O busca a otro actor..."
                                    placeholderTextColor={theme.secondaryText}
                                    value={nuevoChar.actor_dessigned}
                                    onChangeText={(t) => {
                                        setNuevoChar({...nuevoChar, actor_dessigned: t});
                                        onBuscarActor(t);
                                    }}
                                />

                                {busquedaActores.length > 0 && (
                                    <View style={[styles.resultadosBusqueda, { backgroundColor: theme.cardBg, borderColor: theme.borderCol }]}>
                                        {busquedaActores.map((actor) => {
                                            const tieneAvatar = actor.avatar_url && typeof actor.avatar_url === 'string' && actor.avatar_url.trim().length > 0;
                                            
                                            // 1. Resolvemos la URL correcta del CDN de tu Supabase Storage
                                            let uriFinal = actor.avatar_url;
                                            if (tieneAvatar && !actor.avatar_url.startsWith('http')) {
                                                const { data } = supabase.storage.from('avatars').getPublicUrl(actor.avatar_url);
                                                uriFinal = data.publicUrl;
                                            }
                                            
                                            return (
                                                <TouchableOpacity
                                                    key={actor.id}
                                                    style={styles.actorItem}
                                                    onPress={() => {
                                                        setNuevoChar({ 
                                                            ...nuevoChar, 
                                                            actor_dessigned: actor.username, 
                                                            assigned_profile_id: actor.id,
                                                            // 2. ¡Arreglado! Pasamos la URL pública resuelta (uriFinal) para que el modal la dibuje arriba
                                                            actor_avatar_url: uriFinal || '', 
                                                            image_ref_url: nuevoChar.image_ref_url || ''
                                                        });
                                                        setBusquedaActores([]);
                                                    }}
                                                >
                                                    <View style={styles.avatarContainer}>
                                                        {tieneAvatar ? (
                                                            <Image source={{ uri: uriFinal }} style={styles.avatarImage} />
                                                        ) : (
                                                            <View style={[styles.avatarPlaceholder, { backgroundColor: theme.borderCol }]}>
                                                                <Ionicons name="person" size={14} color={theme.secondaryText} />
                                                            </View>
                                                        )}
                                                    </View>
                                                    <View style={{ flex: 1 }}>
                                                        <Text style={{ color: theme.dynamicText, fontWeight: 'bold' }}>@{actor.username}</Text>
                                                    </View>
                                                </TouchableOpacity>
                                            );
                                        })}
                                    </View>
                                )}
                            </View>
                        </View>

                        <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
                            <TouchableOpacity style={[styles.modalBtn, { backgroundColor: theme.borderCol }]} onPress={onClose}>
                                <Text style={{ color: theme.dynamicText }}>Cerrar</Text>
                            </TouchableOpacity>
                                <TouchableOpacity 
                                    style={[styles.modalBtn, { backgroundColor: '#dc2626' }]} 
                                    onPress={() => {
                                        // Validamos que exista el nombre y que no sean solo espacios en blanco
                                        if (!nuevoChar.character_name || nuevoChar.character_name.trim().length === 0) {
                                            GlobalAlertRef.show({
                                                title: "Campo requerido",
                                                message: "El nombre del personaje no puede quedar vacío.",
                                                buttons: [{ text: "Entendido" }]
                                            }

                                            );
                                            return; // Detiene la función para que no guarde ni cierre el modal
                                        }

                                        // Si pasa la validación, guarda y cierra normalmente
                                        onSave(nuevoChar); 
                                        onClose();
                                    }}
                                >
                                    <Text style={{ color: '#fff', fontWeight: 'bold' }}>Guardar</Text>
                                </TouchableOpacity>
                        </View>
                    </View>
                </ScrollView>
            </KeyboardAvoidingView>
        </Modal>
    );
};

const styles = StyleSheet.create({
    modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center', alignItems: 'center', padding: 20 },
    scrollContainer: { flexGrow: 1, justifyContent: 'center', width: '100%' },
    modalContent: { padding: 25, borderRadius: 20, gap: 15, width: '100%' },
    modalTitle: { fontSize: 18, fontWeight: 'bold', marginBottom: 10 },
    modalInput: { borderWidth: 1, padding: 12, borderRadius: 10 },
    modalBtn: { flex: 1, padding: 15, borderRadius: 10, alignItems: 'center' },
    resultadosBusqueda: {
        position: 'absolute',
        top: 55, 
        left: 0,
        right: 0,
        borderRadius: 10,
        borderWidth: 1,
        elevation: 5, 
        shadowColor: '#000', 
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.25,
        zIndex: 999,
    },
    avatarContainer: { marginRight: 12 },
    avatarImage: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#ccc' },
    avatarPlaceholder: { width: 36, height: 36, borderRadius: 18, justifyContent: 'center', alignItems: 'center' },
    actorItem: { flexDirection: 'row', padding: 10, alignItems: 'center', borderBottomWidth: 0.5, borderBottomColor: '#ccc' },
    modalAvatarImage: {
        width: 44,
        height: 44,
        borderRadius: 22
    },
    perfilAsignadoHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 8,
        marginBottom: 5
    },
});