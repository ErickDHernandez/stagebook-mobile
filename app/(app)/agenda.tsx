import EventDetailModal from '@/src/components/EventDetailModal'; // <- IMPORTAMOS EL NUEVO MODAL
import { GlobalAlertRef } from '@/src/components/GlobalAlert';
import Typewriter from '@/src/components/Typewriter';
import { supabase } from '@/src/lib/supabase';
import React, { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    useColorScheme,
    View
} from 'react-native';
import { Calendar, LocaleConfig } from 'react-native-calendars';

LocaleConfig.locales['es'] = {
  monthNames: ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'],
  monthNamesShort: ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'],
  dayNames: ['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'],
  dayNamesShort: ['Dom','Lun','Mar','Mié','Jue','Vie','Sáb'],
  today: 'Hoy'
};
LocaleConfig.defaultLocale = 'es';

export default function AgendaCalendarScreen() {
    const [markedDates, setMarkedDates] = useState<any>({});
    const [selectedDayEvents, setSelectedDayEvents] = useState<any[]>([]);
    const [projects, setProjects] = useState<any[]>([]);
    const [dbEvents, setDbEvents] = useState<any[]>([]); 
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false); 
    const isDark = useColorScheme() === 'dark';
    
    // Estados para controlar el modal externo
    const [selectedDetailEvent, setSelectedDetailEvent] = useState<any>(null);
    const [isDetailModalVisible, setIsDetailModalVisible] = useState(false);

    useEffect(() => {
        fetchDataAndMarkCalendar();
    }, []);

    const handleRefresh = async () => {
        setRefreshing(true);
        await fetchDataAndMarkCalendar();
        setRefreshing(false);
    };

    const fetchDataAndMarkCalendar = async () => {
        if (!refreshing) setLoading(true);
        try {
            const [projectsRes, eventsRes] = await Promise.all([
                supabase.from('projects').select('*').eq('status', 'Activo'),
                supabase.from('project_events').select('*')
            ]);

            const proyectosData = projectsRes.data || [];
            const eventosData = eventsRes.data || [];

            setProjects(proyectosData);
            setDbEvents(eventosData);

            generarMarcasCalendario(proyectosData, eventosData);
        } catch (error) {
            console.error("Error cargando agenda:", error);
        } finally {
            setLoading(false);
        }
    };

    const generarMarcasCalendario = (proyectos: any[], eventos: any[]) => {
        let marks: any = {};
        const dicDias: { [key: string]: number } = { 'Dom': 0, 'Lun': 1, 'Mar': 2, 'Mié': 3, 'Jue': 4, 'Vie': 5, 'Sáb': 6 };

        proyectos.forEach(proyecto => {
            if (!proyecto.start_date || !proyecto.end_date || !proyecto.dias_funcion) return;

            const inicio = new Date(proyecto.start_date + 'T00:00:00');
            const fin = new Date(proyecto.end_date + 'T00:00:00');
            const diasPermitidos = proyecto.dias_funcion.map((d: string) => dicDias[d]);

            for (let d = new Date(inicio); d <= fin; d.setDate(d.getDate() + 1)) {
                const dateString = d.toISOString().split('T')[0];
                const esDiaDeFuncion = diasPermitidos.includes(d.getDay());

                if (esDiaDeFuncion) {
                    if (!marks[dateString]) {
                        marks[dateString] = { dots: [], selected: true, selectedColor: isDark ? '#262626' : '#f4f4f5' };
                    }
                    if (!marks[dateString].dots.some((dot: any) => dot.key === `fun-${proyecto.id}`)) {
                        marks[dateString].dots.push({
                            key: `fun-${proyecto.id}`,
                            color: proyecto.theme_color || '#7C3AED'
                        });
                    }
                }
            }
        });

        eventos.forEach(evt => {
            if (!evt.date_time) return;
            
            const fechaLocal = new Date(evt.date_time);
            const año = fechaLocal.getFullYear();
            const mes = String(fechaLocal.getMonth() + 1).padStart(2, '0');
            const dia = String(fechaLocal.getDate()).padStart(2, '0');
            const dateString = `${año}-${mes}-${dia}`;

            const colorDot = evt.type === 'ensayo' ? '#f97316' : '#22c55e';

            if (!marks[dateString]) {
                marks[dateString] = { dots: [], selected: true, selectedColor: isDark ? '#262626' : '#f4f4f5' };
            }

            if (!marks[dateString].dots.some((dot: any) => dot.key === evt.id)) {
                marks[dateString].dots.push({
                    key: evt.id,
                    color: colorDot
                });
            }
        });

        setMarkedDates(marks);
    };

    const handleDayPress = (day: any) => {
        const targetDateStr = day.dateString; 
        let listaDelDia: any[] = [];

        const dicDias: { [key: string]: number } = { 'Dom': 0, 'Lun': 1, 'Mar': 2, 'Mié': 3, 'Jue': 4, 'Vie': 5, 'Sáb': 6 };
        const fechaSeleccionada = new Date(targetDateStr + 'T00:00:00');
        const fechaVisualModal = fechaSeleccionada.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });

        projects.forEach(p => {
            const inicio = new Date(p.start_date + 'T00:00:00');
            const fin = new Date(p.end_date + 'T00:00:00');
            const diasPermitidos = p.dias_funcion?.map((d: string) => dicDias[d]) || [];

            if (fechaSeleccionada >= inicio && fechaSeleccionada <= fin && diasPermitidos.includes(fechaSeleccionada.getDay())) {
                const horaDisplay = p.tentative_time ? `${p.tentative_time} hrs` : 'Durante el día';
                const lugarDisplay = p.location || 'Teatro asignado';

                listaDelDia.push({
                    id: `fun-display-${p.id}`,
                    title: p.title,
                    type: 'Función 🎭', 
                    timeDisplay: horaDisplay,   
                    location: lugarDisplay,     
                    description: 'Función programada de forma automatizada según los días activos del proyecto.',
                    dateDisplay: fechaVisualModal,
                    color: p.theme_color || '#7C3AED', 
                    badgeColor: '#3b82f6',
                    isEditable: false 
                });
            }
        });

        dbEvents.forEach(evt => {
            if (!evt.date_time) return;

            const fechaEvt = new Date(evt.date_time);
            const año = fechaEvt.getFullYear();
            const mes = String(fechaEvt.getMonth() + 1).padStart(2, '0');
            const dia = String(fechaEvt.getDate()).padStart(2, '0');
            const evtDateStr = `${año}-${mes}-${dia}`;

            if (evtDateStr === targetDateStr) {
                const proj = projects.find(p => p.id === evt.project_id);
                const horaCompleta = fechaEvt.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
                const colorBadgePorTipo = evt.type === 'ensayo' ? '#f97316' : '#22c55e'; 

                listaDelDia.push({
                    id: evt.id,
                    title: evt.title,
                    type: evt.type === 'ensayo' ? 'Ensayo 📝' : 'Evento 🎉',
                    timeDisplay: `${horaCompleta} hrs`,
                    location: evt.location || 'No especificada',
                    description: evt.description || '',
                    dateDisplay: fechaVisualModal,
                    color: proj ? proj.theme_color : '#7C3AED', 
                    badgeColor: colorBadgePorTipo,
                    isEditable: true 
                });
            }
        });

        setSelectedDayEvents(listaDelDia);
    };

    // Callback de actualización ejecutado desde el Modal hijo
    const handleUpdateEvent = async (updatedFields: { title: string; location: string; description: string }) => {
        if (!updatedFields.title.trim()) {
            GlobalAlertRef.show({
                title: 'Campo obligatorio',
                message: 'Por favor, escribe un título para continuar.',
                type: 'warning'
            });
            throw new Error('Missing title');
        }

        const { error } = await supabase
            .from('project_events')
            .update({
                title: updatedFields.title,
                location: updatedFields.location,
                description: updatedFields.description
            })
            .eq('id', selectedDetailEvent.id);

        if (error) {
            GlobalAlertRef.show({
                title: 'Error de Red',
                message: error.message || 'No se pudieron actualizar los datos.',
                type: 'error'
            });
            throw error;
        }

        setIsDetailModalVisible(false);
        GlobalAlertRef.show({
            title: '¡Éxito!',
            message: 'Los cambios fueron guardados de forma segura.',
            type: 'success'
        });

        await fetchDataAndMarkCalendar();
        setSelectedDayEvents([]);
    };

    // Callback de eliminación ejecutado desde el Modal hijo
    const handleDeleteEvent = () => {
        setIsDetailModalVisible(false); // Cierra para evitar problemas de capas

        GlobalAlertRef.show({
            title: 'Cancelar Actividad',
            message: `¿Estás completamente seguro de eliminar permanentemente "${selectedDetailEvent.title}"?`,
            type: 'warning',
            buttons: [
                {
                    text: 'Volver',
                    style: 'cancel',
                    onPress: () => setIsDetailModalVisible(true) // Reabre si cancela
                },
                {
                    text: 'Eliminar',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            setLoading(true);
                            const { error } = await supabase
                                .from('project_events')
                                .delete()
                                .eq('id', selectedDetailEvent.id);

                            if (error) throw error;
                            
                            GlobalAlertRef.show({
                                title: 'Eliminado',
                                message: 'La actividad fue removida de la base de datos exitosamente.',
                                type: 'success'
                            });

                            await fetchDataAndMarkCalendar();
                            setSelectedDayEvents([]);
                        } catch (e: any) {
                            GlobalAlertRef.show({
                                title: 'Error',
                                message: e.message || 'No se pudo eliminar el evento.',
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

    const typewriter = isDark ? '#ded1b8' : '#776837';
    const dynamicBg = isDark ? '#121212' : '#dedede';
    const titles = isDark ? '#cc00ff' : '#9c0000';
    const calendarBg = isDark ? '#121212' : '#a2a2a2';

    const modalColors = {
        cardBg: isDark ? '#1e1e1e' : '#ffffff',
        text: isDark ? '#ffffff' : '#18181b',
        subText: isDark ? '#a1a1aa' : '#71717a',
        inputBg: isDark ? '#121212' : '#f4f4f5',
        border: isDark ? '#333' : '#e4e4e7'
    };

    return (
        <View style={[styles.container, { backgroundColor: dynamicBg }]}>
            <ScrollView 
                showsVerticalScrollIndicator={false} 
                contentContainerStyle={styles.scrollContent}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={handleRefresh}
                        tintColor="#dc2626"
                        colors={["#dc2626"]}
                    />
                }
            >
                <View style={styles.headerWrapper}>
                    <Typewriter text="AGENDA" speed={80} style={[styles.headerTitle, { color: typewriter }]} />
                </View>
                                    
                <Calendar
                    theme={{
                        calendarBackground: calendarBg,
                        textSectionTitleColor: titles,
                        todayTextColor: '#dc2626',
                        dayTextColor: isDark ? '#fff' : '#2d4150',
                        monthTextColor: isDark ? '#fff' : '#2d4150',
                        arrowColor: '#dc2626'
                    }}
                    markingType={'multi-dot'} 
                    markedDates={markedDates}
                    onDayPress={handleDayPress}
                    style={styles.calendar}
                    enableSwipeMonths={false} 
                />

                <View style={styles.detailsContainer}>
                    <Text style={[styles.sectionLabel, { color: titles }]}>
                        Cronograma del Día seleccionado:
                    </Text>
                    
                    {loading ? (
                        <ActivityIndicator color="#dc2626" size="large" style={{ marginTop: 20 }} />
                    ) : selectedDayEvents.length > 0 ? (
                        selectedDayEvents.map(evt => (
                            <TouchableOpacity 
                                key={evt.id} 
                                activeOpacity={0.8}
                                onPress={() => {
                                    setSelectedDetailEvent(evt);
                                    setIsDetailModalVisible(true);
                                }}
                            >
                                <View style={[styles.eventCard, { borderLeftColor: evt.color, backgroundColor: isDark ? '#1e1e1e' : '#fff' }]}>
                                    <View style={styles.cardHeaderRow}>
                                        <Text style={[styles.eventTitle, { color: isDark ? '#fff' : '#000' }]}>{evt.title}</Text>
                                        <View style={[styles.typeBadge, { backgroundColor: evt.badgeColor + '20' }]}>
                                            <Text style={[styles.typeBadgeText, { color: evt.badgeColor }]}>{evt.type}</Text>
                                        </View>
                                    </View>
                                    <Text style={styles.eventSubtitle}>🕒 {evt.timeDisplay}</Text>
                                    <Text style={styles.eventLocation}>📍 {evt.location}</Text>
                                </View>
                            </TouchableOpacity>
                        ))
                    ) : (
                        <Text style={styles.emptyText}>Selecciona una fecha del calendario para ver sus actividades.</Text>
                    )}
                </View>
            </ScrollView>

            {/* AQUÍ INYECTAMOS TU NUEVO COMPONENTE EXTRAÍDO */}
            <EventDetailModal 
                isVisible={isDetailModalVisible}
                event={selectedDetailEvent}
                onClose={() => setIsDetailModalVisible(false)}
                onUpdate={handleUpdateEvent}
                onDelete={handleDeleteEvent}
                modalColors={modalColors}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1 },
    scrollContent: { paddingTop: 60, paddingBottom: 40 },
    headerWrapper: { alignItems: 'center', marginBottom: 15 },
    headerTitle: { fontSize: 28, fontWeight: 'bold' },
    calendar: { borderRadius: 15, marginHorizontal: 20, elevation: 5, shadowOpacity: 0.1 },
    detailsContainer: { padding: 25 },
    sectionLabel: { fontWeight: 'bold', marginBottom: 15, fontSize: 13, textTransform: 'uppercase' },
    eventCard: { padding: 15, borderLeftWidth: 5, borderRadius: 8, marginBottom: 10, elevation: 2 },
    eventTitle: { fontSize: 16, fontWeight: 'bold', flex: 1 },
    eventSubtitle: { color: '#888', fontSize: 13, marginTop: 6, fontWeight: '500' },
    eventLocation: { color: '#aaa', fontSize: 12, marginTop: 2 },
    emptyText: { color: '#888', fontStyle: 'italic', marginTop: 10, textAlign: 'center' },
    cardHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    typeBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
    typeBadgeText: { fontSize: 11, fontWeight: 'bold', textTransform: 'uppercase' }
});