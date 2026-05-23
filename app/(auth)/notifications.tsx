import { GlobalAlertRef } from '@/src/components/GlobalAlert';
import Typewriter from '@/src/components/Typewriter';
import { supabase } from '@/src/lib/supabase';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Platform, StyleSheet, Text, TouchableOpacity, View, useColorScheme } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type TabType = 'invitations' | 'history';

export default function NotificationsScreen() {
    const insets = useSafeAreaInsets();
    const scheme = useColorScheme();
    const isDark = scheme === 'dark';

    // Colores de tema
    const backgroundColor = isDark ? '#121212' : '#f5f5f5';
    const textColor = isDark ? '#ffffff' : '#111111';
    const subTextColor = isDark ? '#aaaaaa' : '#666666';
    const cardBg = isDark ? '#1e1e1e' : '#ffffff';
    const mainRed = isDark ? '#9d0000' : '#dc2626';

    const [activeTab, setActiveTab] = useState<TabType>('invitations');
    
    // Estados de datos
    const [invitations, setInvitations] = useState<any[]>([]);
    const [historyNotifications, setHistoryNotifications] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    // 1. Cargar las Invitaciones Pendientes
    const fetchInvitations = async () => {
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;

            const { data, error } = await supabase
                .from('project_invitations')
                .select('*, projects(title, description, theme_color)')
                .eq('receiver_id', user.id)
                .eq('status', 'pending');

            if (error) throw error;
            setInvitations(data || []);
        } catch (error) {
            console.error("Error cargando invitaciones:", error);
        }
    };

    // 2. Cargar el Historial de Alertas (Tabla nueva 'notifications')
    const fetchHistoryNotifications = async () => {
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;

            const { data, error } = await supabase
                .from('notifications')
                .select('*')
                .eq('user_id', user.id)
                .order('created_at', { ascending: false });

            if (error) throw error;
            setHistoryNotifications(data || []);
        } catch (error) {
            console.error("Error cargando historial:", error);
        }
    };

    const loadData = async (isManualRefresh = false) => {
        if (isManualRefresh) setRefreshing(true);
        else setLoading(true);

        await Promise.all([fetchInvitations(), fetchHistoryNotifications()]);

        setLoading(false);
        setRefreshing(false);
    };

    // Escucha en tiempo real para cuando lleguen nuevas alertas al historial
    useEffect(() => {
        loadData();

        let realtimeChannel: any;

        const setupRealtime = async () => {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;

            realtimeChannel = supabase
                .channel('screen-notifications-history')
                .on(
                    'postgres_changes',
                    { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${user.id}` },
                    (payload) => {
                        // Insertar la nueva notificación al principio de la lista automáticamente
                        setHistoryNotifications((prev) => [payload.new, ...prev]);
                    }
                )
                .subscribe();
        };

        setupRealtime();

        return () => {
            if (realtimeChannel) supabase.removeChannel(realtimeChannel);
        };
    }, []);

    // Acción para Aceptar / Rechazar Invitaciones
    const handleAction = async (invitation: any, action: 'accepted' | 'rejected') => {
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;

            // --- 1. VALIDACIÓN PREVENTIVA CRUCIAL ---
            // Hacemos una consulta rápida para comprobar si el proyecto realmente existe en la BD
            const { data: projectCheck, error: projectError } = await supabase
                .from('projects')
                .select('id')
                .eq('id', invitation.project_id)
                .maybeSingle(); // Usamos maybeSingle para que devuelva null si no existe, en vez de un error 406

            // Si la consulta falla o no encuentra el proyecto, asumimos que fue eliminado
            if (projectError || !projectCheck) {
                console.log("El proyecto ya no existe en la base de datos. Cancelando operaciones.");
                
                GlobalAlertRef.show({
                    title: 'Proyecto eliminado',
                    message: 'El creador ha eliminado este proyecto recientemente. La invitación ya no es válida.',
                    type: 'error'
                });

                // Opcional: Si pusiste el ON DELETE CASCADE en la base de datos, la invitación se borrará sola.
                // Si por alguna razón sigue ahí, puedes borrarla manualmente para limpiar la pantalla de StageBook:
                await supabase.from('project_invitations').delete().eq('id', invitation.id);

                fetchInvitations(); // Refrescar la pantalla para limpiar la tarjeta fantasma
                return; // 🔥 AQUÍ CORTE DE RAÍZ. Ya no intenta insertar personajes ni actualizar nada.
            }

            // --- 2. LOGICA NORMAL (El proyecto SÍ existe) ---
            
            // Si es actor aceptado, se asigna al personaje
            if (action === 'accepted' && invitation.role === 'Actor') {
                const { error: charError } = await supabase.from('project_characters').insert([{
                    project_id: invitation.project_id,
                    character_name: invitation.character_data?.character_name || 'Personaje',
                    assigned_profile_id: invitation.receiver_id
                }]);

                if (charError) {
                    console.error("Error al asignar personaje:", charError);
                    if (charError.code === '42501') {
                        GlobalAlertRef.show({
                            title: 'Error de permisos',
                            message: 'No tienes autorización para unirte a este personaje.',
                            type: 'error'
                        });
                    } else {
                        GlobalAlertRef.show({
                            title: 'Error',
                            message: 'No se pudo procesar la solicitud.',
                            type: 'error'
                        });
                    }
                    return;
                }
            }
            
            // Actualizar estado de la invitación
            const { error: inviteError } = await supabase.from('project_invitations')
                .update({ status: action })
                .eq('id', invitation.id);

            if (inviteError) throw inviteError;

            // Insertar notificación dirigida al creador (sender_id) avisando del resultado
            const { data: profile } = await supabase
                .from('profiles')
                .select('full_name')
                .eq('id', user.id)
                .single();

            const senderName = profile?.full_name || 'Un integrante';
            const projectTitle = invitation.projects?.title || 'tu proyecto';

            await supabase.from('notifications').insert([{
                user_id: invitation.sender_id, 
                title: action === 'accepted' ? '🎉 Invitación Aceptada' : '❌ Invitación Rechazada',
                message: `${senderName} ha ${action === 'accepted' ? 'aceptado' : 'rechazado'} unirse a "${projectTitle}" como ${invitation.role}.`,
                type: 'invitation_response'
            }]);
                
            fetchInvitations();
            
            GlobalAlertRef.show({
                title: 'Éxito',
                message: `Has ${action === 'accepted' ? 'aceptado' : 'rechazado'} la invitación.`,
                type: 'success'
            });

        } catch (error) {
            console.error("Error crítico en handleAction:", error);
            GlobalAlertRef.show({
                title: 'Error',
                message: 'No se pudo procesar la solicitud',
                type: 'error'
            });
        }
    };

    // Marcar una notificación del historial como leída
    const markAsRead = async (id: string) => {
        try {
            await supabase.from('notifications').update({ is_read: true }).eq('id', id);
            setHistoryNotifications((prev) =>
                prev.map((n) => (n.id === id ? { ...n, is_read: true } : n))
            );
        } catch (err) {
            console.log(err);
        }
    };

    // Obtener iconos representativos según el tipo de alerta del Trigger
    const getIconByType = (type: string) => {
        switch (type) {
            case 'project_canceled': return { name: 'alert-circle', color: '#dc2626' };
            case 'event_new': return { name: 'calendar', color: '#16a34a' };
            case 'event_updated': return { name: 'time', color: '#eab308' };
            case 'project_updated': return { name: 'create', color: '#2563eb' };
            default: return { name: 'notifications', color: '#8b5cf6' };
        }
    };

    return (
        <View style={[styles.container, { backgroundColor }]}> 
            {/* Header Superior */}
            <LinearGradient
                colors={[mainRed, isDark ? '#000000' : '#ffffff']}
                start={{ x: 0.5, y: 0 }}
                end={{ x: 0.5, y: 1 }}
                style={[styles.headerContainer, { paddingTop: insets.top }]}
            >
                <View style={styles.headerTitleWrapper}>
                    <Text style={[styles.headerTitle, { color: textColor }]}>CONSOLA DE ALERTAS</Text>
                </View>
            </LinearGradient>

            {/* Selectores de Pestaña (Tabs) */}
            <View style={styles.tabContainer}>
                <TouchableOpacity 
                    style={[styles.tabButton, activeTab === 'invitations' && { borderBottomColor: mainRed, borderBottomWidth: 3 }]}
                    onPress={() => setActiveTab('invitations')}
                >
                    <Text style={[styles.tabText, { color: textColor }, activeTab === 'invitations' && styles.activeTabText]}>
                        Invitaciones ({invitations.length})
                    </Text>
                </TouchableOpacity>

                <TouchableOpacity 
                    style={[styles.tabButton, activeTab === 'history' && { borderBottomColor: mainRed, borderBottomWidth: 3 }]}
                    onPress={() => setActiveTab('history')}
                >
                    <Text style={[styles.tabText, { color: textColor }, activeTab === 'history' && styles.activeTabText]}>
                        Historial ({historyNotifications.filter(n => !n.is_read).length} nuevas)
                    </Text>
                </TouchableOpacity>
            </View>

            {/* Contenedor Principal */}
            {loading ? (
                <View style={styles.centered}>
                    <ActivityIndicator size="large" color={mainRed} />
                </View>
            ) : (
                <FlatList
                    data={activeTab === 'invitations' ? invitations : historyNotifications}
                    keyExtractor={(item) => item.id}
                    refreshing={refreshing}
                    onRefresh={() => loadData(true)}
                    contentContainerStyle={styles.listContainer}
                    ListEmptyComponent={
                        <View style={styles.emptyContainer}>
                            <Typewriter 
                                text={activeTab === 'invitations' ? "No hay solicitudes pendientes..." : "Bandeja de historial vacía..."} 
                                speed={40} 
                                style={[styles.emptyText, { color: subTextColor }]} 
                            />
                        </View>
                    }
                    renderItem={({ item }) => {
                        if (activeTab === 'invitations') {
                            // RENDER DE INVITACIONES
                            return (
                                <View style={[styles.card, { backgroundColor: cardBg }]}> 
                                    <Text style={[styles.cardTitle, { color: textColor }]}>
                                        🎬 Proyecto: {item.projects?.title}
                                    </Text>
                                    <Text style={[styles.cardRole, { color: mainRed }]}>
                                        Rol Propuesto: {item.role} {item.character_data?.character_name ? `(${item.character_data.character_name})` : ''}
                                    </Text>
                                    <Text style={[styles.cardDescription, { color: subTextColor }]}>
                                        {item.projects?.description || 'Sin descripción disponible.'}
                                    </Text>
                                    <View style={styles.buttonContainer}>
                                        <TouchableOpacity 
                                            style={[styles.button, styles.acceptButton]} 
                                            onPress={() => handleAction(item, 'accepted')}
                                        >
                                            <Text style={styles.buttonText}>Aceptar</Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity 
                                            style={[styles.button, styles.rejectButton]} 
                                            onPress={() => handleAction(item, 'rejected')}
                                        >
                                            <Text style={styles.buttonText}>Rechazar</Text>
                                        </TouchableOpacity>
                                    </View>
                                </View>
                            );
                        } else {
                            // RENDER DEL HISTORIAL (TRIGGERS)
                            const icon = getIconByType(item.type);
                            return (
                                <TouchableOpacity 
                                    activeOpacity={0.8}
                                    onPress={() => markAsRead(item.id)}
                                    style={[
                                        styles.card, 
                                        { backgroundColor: cardBg },
                                        !item.is_read && { borderLeftWidth: 4, borderLeftColor: mainRed }
                                    ]}
                                >
                                    <View style={styles.historyHeader}>
                                        <View style={styles.iconTitleRow}>
                                            <Ionicons name={icon.name as any} size={20} color={icon.color} />
                                            <Text style={[styles.cardTitle, { color: textColor }, !item.is_read && { fontWeight: 'bold' }]}>
                                                {item.title}
                                            </Text>
                                        </View>
                                        {!item.is_read && <View style={styles.unreadDot} />}
                                    </View>
                                    <Text style={[styles.cardDescription, { color: subTextColor, marginTop: 6 }]}>
                                        {item.message}
                                    </Text>
                                    <Text style={styles.timeAgo}>
                                        {new Date(item.created_at).toLocaleDateString()} - {new Date(item.created_at).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                                    </Text>
                                </TouchableOpacity>
                            );
                        }
                    }}
                />
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1 },
    centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    headerContainer: {
        height: 100,
        justifyContent: 'center',
        paddingHorizontal: 16,
    },
    headerTitleWrapper: {
        alignItems: 'center', 
        justifyContent: 'center',
    },
    headerTitle: {
        fontSize: 20,
        fontWeight: 'bold',
        textAlign: 'center',
        letterSpacing: 1.5,
        fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    },
    tabContainer: {
        flexDirection: 'row',
        height: 50,
        borderBottomWidth: 1,
        borderBottomColor: '#333333',
    },
    tabButton: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    tabText: {
        fontSize: 14,
        fontWeight: '500',
    },
    activeTabText: {
        fontWeight: 'bold',
    },
    listContainer: {
        padding: 16,
        flexGrow: 1,
    },
    emptyContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        marginTop: 40,
    },
    emptyText: {
        fontSize: 16,
        textAlign: 'center',
        fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    },
    card: { 
        padding: 16, 
        borderRadius: 12, 
        marginBottom: 12,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
        elevation: 3,
    },
    cardTitle: {
        fontSize: 16,
        fontWeight: '600',
    },
    cardRole: {
        fontSize: 14,
        fontWeight: '500',
        marginTop: 4,
    },
    cardDescription: {
        fontSize: 14,
        marginTop: 8,
        lineHeight: 18,
    },
    buttonContainer: { 
        flexDirection: 'row', 
        gap: 12, 
        marginTop: 14 
    },
    button: {
        flex: 1,
        paddingVertical: 10, 
        borderRadius: 8,
        alignItems: 'center',
    },
    acceptButton: { 
        backgroundColor: '#16a34a' 
    },
    rejectButton: { 
        backgroundColor: '#dc2626' 
    },
    buttonText: { 
        color: '#fff', 
        fontWeight: 'bold',
    },
    historyHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    iconTitleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        flex: 1,
    },
    unreadDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
        backgroundColor: '#dc2626',
    },
    timeAgo: {
        fontSize: 11,
        color: '#777777',
        marginTop: 8,
        textAlign: 'right',
    },
});