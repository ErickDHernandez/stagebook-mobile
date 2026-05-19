import { GlobalAlertRef } from '@/src/components/GlobalAlert';
import Typewriter from '@/src/components/Typewriter';
import { supabase } from '@/src/lib/supabase';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useState } from 'react';
import { FlatList, Platform, StyleSheet, Text, TouchableOpacity, View, useColorScheme } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function NotificationsScreen() {
    const insets = useSafeAreaInsets();
    const scheme = useColorScheme();
    const isDark = scheme === 'dark';

    const [invitations, setInvitations] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    const fetchInvitations = async (isRefreshing = false) => {
        if (isRefreshing) setRefreshing(true);
        else setLoading(true);

        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;

            const { data, error } = await supabase
                .from('project_invitations')
                .select('*, projects(title, description, theme_color)')
                .eq('receiver_id', user?.id)
                .eq('status', 'pending');

            if (error) throw error;
            setInvitations(data || []);
        } catch (error) {
            console.error("Error fetching invitations:", error);
               GlobalAlertRef.show({
                title: 'Error',
                message: 'No se pudieron cargar las invitaciones.',
                type: 'error'
            });
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    const handleAction = async (invitation: any, action: 'accepted' | 'rejected') => {
        try {
            if (action === 'accepted') {
                if (invitation.role === 'Actor') {
                    await supabase.from('project_characters').insert([{
                        project_id: invitation.project_id,
                        character_name: invitation.character_data.character_name,
                        assigned_profile_id: invitation.receiver_id
                    }]);
                }
            }
            
            await supabase.from('project_invitations')
                .update({ status: action })
                .eq('id', invitation.id);
                
            fetchInvitations();
               GlobalAlertRef.show({
                title: 'Éxito',
                message: `Has ${action === 'accepted' ? 'aceptado' : 'rechazado'} la invitación.`,
                type: 'success'
            });
        } catch (error) {
               GlobalAlertRef.show({
                title: 'Error',
                message: 'No se pudo procesar la solicitud',
                type: 'error'
            });
        }
    };

    useEffect(() => { 
        fetchInvitations(); 
    }, []);

    const renderEmptyState = () => (
        <View style={styles.emptyContainer}>
            <Text style={[styles.emptyText, { color: dynamicText }]}>🎉 ¡Al día!</Text>
            <Text style={styles.emptySubtext}>No tienes invitaciones pendientes por ahora.</Text>
        </View>
    );

    // Paletas dinámicas basadas en tu configuración original
    const dynamicBg = isDark ? '#121212' : '#dedede';
    const dynamicText = isDark ? '#ded1b8' : '#18181b';
    const cardBg = isDark ? '#1e1e1e' : '#ffffff';
    const mainRed = isDark ? '#9d0000' : '#dc2626';
    const typewriterColor = isDark ? '#ded1b8' : '#776837';

    return (
        <View style={{ flex: 1, backgroundColor: dynamicBg }}>
            
            {/* HEADER DIFUMINADO (Sin botones secundarios) */}
            <LinearGradient
                colors={[mainRed, dynamicBg]} 
                start={{ x: 0.5, y: 0 }} 
                end={{ x: 0.5, y: 1 }}
                style={[styles.headerGradient, { paddingTop: insets.top, height: 90 + insets.top }]}
            >
                <View style={styles.headerContainer}>
                    <Typewriter text="INVITACIONES" speed={80} style={[styles.headerTitle, { color: typewriterColor }]} />
                </View>
            </LinearGradient>

            {/* LISTA DE INVITACIONES */}
            <FlatList 
                data={invitations}
                keyExtractor={(item) => item.id.toString()}
                contentContainerStyle={styles.listContainer}
                refreshing={refreshing}
                onRefresh={() => fetchInvitations(true)}
                // Aquí es donde hacemos magia para mostrar el estado vacío:
                ListEmptyComponent={!loading ? renderEmptyState : null}
                renderItem={({ item }) => (
                    <View style={[styles.card, { backgroundColor: cardBg }]}>
                        <Text style={{ color: dynamicText, fontSize: 16 }}>
                            Te invitaron a <Text style={{ fontWeight: 'bold' }}>{item.projects?.title}</Text> como <Text style={{ fontWeight: 'bold' }}>{item.role}</Text>.
                        </Text>
                        <View style={styles.buttonContainer}>
                            <TouchableOpacity onPress={() => handleAction(item, 'accepted')} style={[styles.button, styles.acceptButton]}>
                                <Text style={styles.buttonText}>Aceptar</Text>
                            </TouchableOpacity>
                            <TouchableOpacity onPress={() => handleAction(item, 'rejected')} style={[styles.button, styles.rejectButton]}>
                                <Text style={styles.buttonText}>Rechazar</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                )}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    headerGradient: {
        justifyContent: 'center',
        paddingHorizontal: 16,
    },
    headerContainer: { 
        alignItems: 'center', 
        justifyContent: 'center',
    },
    headerTitle: {
        fontSize: 22,
        fontWeight: 'bold',
        textAlign: 'center',
        letterSpacing: 1,
        fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    },
    listContainer: {
        padding: 16,
        flexGrow: 1, // Crucial para que el ListEmptyComponent se centre verticalmente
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
        fontWeight: '600',
        fontSize: 15
    },
    emptyContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        paddingVertical: 40,
    },
    emptyText: {
        fontSize: 22,
        fontWeight: 'bold',
        marginBottom: 8,
    },
    emptySubtext: {
        color: '#64748b',
        fontSize: 15,
        textAlign: 'center',
    },
});