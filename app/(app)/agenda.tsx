import Typewriter from '@/src/components/Typewriter';
import { supabase } from '@/src/lib/supabase';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, useColorScheme, View } from 'react-native';
import { Calendar, LocaleConfig } from 'react-native-calendars';

// Configuración en español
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
    const [dbEvents, setDbEvents] = useState<any[]>([]); // 🆕 Estado para ensayos y eventos
    const [loading, setLoading] = useState(true);
    const isDark = useColorScheme() === 'dark';

    useEffect(() => {
        fetchDataAndMarkCalendar();
    }, []);

    const fetchDataAndMarkCalendar = async () => {
        setLoading(true);
        try {
            // Traer proyectos activos y eventos/ensayos personalizados en paralelo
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

        // 1. Mapear Funciones calculadas (Rango de fechas de proyectos) -> Siguen con el color del proyecto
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
                            color: proyecto.theme_color || '#7C3AED' // Mantiene color de la obra
                        });
                    }
                }
            }
        });

        // 2. 🎨 NUEVO: Mapear Ensayos (Naranja) y Eventos (Verde) en las marcas del calendario
        eventos.forEach(evt => {
            if (!evt.date_time) return;
            const dateString = evt.date_time.split('T')[0];

            // Forzar colores específicos según el tipo solo para los puntos del calendario
            const colorDot = evt.type === 'ensayo' ? '#f97316' : '#22c55e'; // Naranja (#f97316) o Verde (#22c55e)

            if (!marks[dateString]) {
                marks[dateString] = { dots: [], selected: true, selectedColor: isDark ? '#262626' : '#f4f4f5' };
            }

            // Evitamos duplicar el mismo evento si se refresca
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
    const targetDateStr = day.dateString; // "YYYY-MM-DD"
    let listaDelDia: any[] = [];

    // 1. Buscar si cae en función automatizada de algún proyecto
    const dicDias: { [key: string]: number } = { 'Dom': 0, 'Lun': 1, 'Mar': 2, 'Mié': 3, 'Jue': 4, 'Vie': 5, 'Sáb': 6 };
    const fechaSeleccionada = new Date(targetDateStr + 'T00:00:00');

    projects.forEach(p => {
        const inicio = new Date(p.start_date + 'T00:00:00');
        const fin = new Date(p.end_date + 'T00:00:00');
        const diasPermitidos = p.dias_funcion?.map((d: string) => dicDias[d]) || [];

        if (fechaSeleccionada >= inicio && fechaSeleccionada <= fin && diasPermitidos.includes(fechaSeleccionada.getDay())) {
            listaDelDia.push({
                id: `fun-display-${p.id}`,
                title: p.title,
                type: 'Función',
                timeDisplay: 'Durante el día',
                location: 'Teatro asignado',
                color: p.theme_color || '#7C3AED', // 🎨 Borde con color del proyecto
                badgeColor: '#3b82f6' // 🔵 Azul para Función
            });
        }
    });

    // 2. Buscar Ensayos o Eventos específicos de la BD para este día
    dbEvents.forEach(evt => {
        const evtDateStr = evt.date_time.split('T')[0];
        if (evtDateStr === targetDateStr) {
            const proj = projects.find(p => p.id === evt.project_id);
            const horaCompleta = new Date(evt.date_time).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });

            // 🎨 Color fijo para la etiqueta según el tipo
            const colorBadgePorTipo = evt.type === 'ensayo' ? '#f97316' : '#22c55e'; // 🟠 Naranja o 🟢 Verde

            listaDelDia.push({
                id: evt.id,
                title: evt.title,
                type: evt.type === 'ensayo' ? 'Ensayo 📝' : 'Evento 🎉',
                timeDisplay: `${horaCompleta} hrs`,
                location: evt.location || 'No especificada',
                color: proj ? proj.theme_color : '#7C3AED', // 🎨 Borde con color del proyecto
                badgeColor: colorBadgePorTipo // 🏷️ Color de la etiqueta por tipo
            });
        }
    });

    setSelectedDayEvents(listaDelDia);
};

    const typewriter = isDark ? '#ded1b8' : '#776837';
    const dynamicBg = isDark ? '#121212' : '#dedede';
    const titles = isDark ? '#cc00ff' : '#9c0000';
    const calendarBg = isDark ? '#121212' : '#a2a2a2'


    return (
        <View style={[styles.container, { backgroundColor: dynamicBg }]}>
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
                <View style={styles.headerWrapper}>
                    <Typewriter text="AGENDA" speed={80} style={[styles.headerTitle, { color: typewriter }]} />
                </View>
                                
                <Calendar
                    theme={{
                        calendarBackground:calendarBg,
                        textSectionTitleColor: titles,
                        todayTextColor: '#dc2626',
                        dayTextColor: isDark ? '#fff' : '#2d4150',
                        monthTextColor: isDark ? '#fff' : '#2d4150',
                        arrowColor: '#dc2626'
                    }}
                    markingType={'multi-dot'} // 🆕 Permite múltiples puntos de colores por día
                    markedDates={markedDates}
                    onDayPress={handleDayPress}
                    style={styles.calendar}
                />

                <View style={styles.detailsContainer}>
                    <Text style={[styles.sectionLabel, { color: titles }]}>
                        Cronograma del Día seleccionado:
                    </Text>
                    
                    {loading ? (
                        <ActivityIndicator color="#dc2626" size="large" style={{ marginTop: 20 }} />
                    ) : selectedDayEvents.length > 0 ? (
                        selectedDayEvents.map(evt => (
                            <View 
                                key={evt.id} 
                                style={[
                                    styles.eventCard, 
                                    { borderLeftColor: evt.color, backgroundColor: isDark ? '#1e1e1e' : '#fff' }
                                ]}
                            >
                                <View style={styles.cardHeaderRow}>
                                    <Text style={[styles.eventTitle, { color: isDark ? '#fff' : '#000' }]}>{evt.title}</Text>
                                    <View style={[styles.typeBadge, { backgroundColor: evt.badgeColor + '20' }]}>
                                        <Text style={[styles.typeBadgeText, { color: evt.badgeColor }]}>{evt.type}</Text>
                                    </View>
                                </View>
                                <Text style={styles.eventSubtitle}>🕒 {evt.timeDisplay}</Text>
                                <Text style={styles.eventLocation}>📍 {evt.location}</Text>
                            </View>
                        ))
                    ) : (
                        <Text style={styles.emptyText}>Selecciona una fecha del calendario para ver sus actividades.</Text>
                    )}
                </View>
            </ScrollView>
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