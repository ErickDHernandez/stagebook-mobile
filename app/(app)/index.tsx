import { GlobalAlertRef } from '@/src/components/GlobalAlert';
import { ProjectDetailModal } from "@/src/components/ProjectDetailModal";
import { MyText } from "@/src/components/ThemedText";
import Typewriter from "@/src/components/Typewriter";
import { supabase } from "@/src/lib/supabase";
import { EventoCalculado, ProjectSummary } from '@/src/types';
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useNavigation } from '@react-navigation/native';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Animated,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  useColorScheme,
  View
} from "react-native";
import {
  BuildingOfficeIcon,
  CalendarDaysIcon,
  PlusIcon,
  QueueListIcon
} from "react-native-heroicons/outline";
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function ActiveSummaryScreen() {
  const [eventosProximos, setEventosProximos] = useState<EventoCalculado[]>([]);
  const navigation = useNavigation<any>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const scheme = useColorScheme();
  const isDark = scheme === 'dark';

  // Modales existentes
  const [selectedProject, setSelectedProject] = useState<any>(null);
  const [isModalVisible, setIsModalVisible] = useState(false);
  const [proyectosPlegados, setProyectosPlegados] = useState(true);

  // Nuevos estados para el Modal de Creación (Ensayo / Evento)
  const [isCreateModalVisible, setIsCreateModalVisible] = useState(false);
  const [createModalType, setCreateModalType] = useState<'ensayo' | 'evento'>('ensayo');
  const [showWheelPicker, setShowWheelPicker] = useState(false);
  
  // Estado del Formulario con project_id
  const [formData, setFormData] = useState({ 
    projectId: '', 
    title: '', 
    date: '', 
    location: '', 
    description: '' 
  });
  const [showProjectDropdown, setShowProjectDropdown] = useState(false);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  // 🆕 Filtrará solo los proyectos creados por el usuario actual
  const [myOwnedProjects, setMyOwnedProjects] = useState<ProjectSummary[]>([]);

  const [showActions, setShowActions] = useState(false);
  const animation = useRef(new Animated.Value(0)).current; 

  const handleProjectPress = (project: any) => {
    setSelectedProject(project);
    setIsModalVisible(true);
  };
  
  const toggleProyectos = () => {
    setProyectosPlegados(!proyectosPlegados);
  };

  // 🎬 LÓGICA DE EVENTOS (SEMANA ACTUAL Y PRÓXIMA)
  const calcularProximosEventos = useCallback((proyectos: any[], dbEvents: any[] = []) => {
    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);
    
    const horizonteMaximo = new Date(hoy);
    horizonteMaximo.setDate(hoy.getDate() + 14);
    
    const dicDias: { [key: string]: number } = { 
      'Dom': 0, 'Lun': 1, 'Mar': 2, 'Mié': 3, 'Jue': 4, 'Vie': 5, 'Sáb': 6 
    };

    let listaEventos: any[] = [];

    // 1. Calcular funciones automatizadas basadas en días de la semana
    proyectos.filter(p => p.status === 'Activo').forEach(proyecto => {
      if (!proyecto.start_date || !proyecto.end_date || !proyecto.dias_funcion) return;

      const inicio = new Date(proyecto.start_date + 'T00:00:00');
      const fin = new Date(proyecto.end_date + 'T00:00:00');
      const diasPermitidos = proyecto.dias_funcion.map((d: string) => dicDias[d]);

      for (let d = new Date(hoy); d <= fin && d <= horizonteMaximo; d.setDate(d.getDate() + 1)) {
        if (d < inicio) continue; 
        
        if (diasPermitidos.includes(d.getDay())) {
          const fechaEvento = new Date(d);
          
          const diffTime = fechaEvento.getTime() - hoy.getTime();
          const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
          const countdownText = diffDays === 0 ? "HOY" : `Faltan ${diffDays} días`;

          listaEventos.push({
            id: `${proyecto.id}-${fechaEvento.getTime()}`,
            projectTitle: proyecto.title,
            type: "Función", 
            dateDisplay: fechaEvento.toLocaleDateString('es-ES', { 
              weekday: 'long', day: 'numeric', month: 'long' 
            }),
            countdown: countdownText,
            color: proyecto.theme_color,
            rawDate: fechaEvento.getTime()
          });
        }
      }
    });

    // 2. 🆕 Inyectar los Ensayos y Eventos personalizados guardados en Supabase
    dbEvents.forEach(evt => {
      const fechaEvt = new Date(evt.date_time);
      if (fechaEvt < hoy) return; // Omitir pasados

      const diffTime = fechaEvt.getTime() - hoy.getTime();
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      const countdownText = diffDays === 0 ? "HOY" : `Faltan ${diffDays} días`;
      
      const proj = proyectos.find(p => p.id === evt.project_id);

      listaEventos.push({
        id: evt.id,
        projectTitle: proj ? proj.title : 'Proyecto Desconocido',
        type: evt.type === 'ensayo' ? 'Ensayo' : 'Evento',
        dateDisplay: fechaEvt.toLocaleDateString('es-ES', { 
          weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit'
        }),
        countdown: countdownText,
        color: proj ? proj.theme_color : '#7C3AED',
        rawDate: fechaEvt.getTime()
      });
    });

    listaEventos.sort((a, b) => a.rawDate - b.rawDate);
    setEventosProximos(listaEventos);
  }, []);

  // 1. FUNCIÓN MAESTRA PARA ENVIAR A EXPO (Soporta múltiples tokens en bloque)
async function enviarNotificacionAExpo(tokens: string[], titulo: string, cuerpo: string) {
  if (tokens.length === 0) return;
  try {
    const mensajes = tokens.map(token => ({
      to: token,
      title: titulo,
      body: cuerpo,
      sound: 'default',
      badge: 1
    }));

    await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'Accept-encoding': 'gzip, deflate',
      },
      body: JSON.stringify(mensajes),
    });
    console.log(`🚀 Disparo autónomo enviado con éxito a ${tokens.length} dispositivos.`);
  } catch (error) {
    console.error('Error de red al conectar con Expo:', error);
  }
}

// 2. FUNCIÓN INTELIGENTE PARA GENERAR EL TEXTO PERSONALIZADO ("hoy", "mañana" y la hora)
function generarMensajePersonalizado(tipo: 'ensayo' | 'evento', fechaString: string, tituloEvento: string): { titulo: string; cuerpo: string } {
  const fechaEvento = new Date(fechaString);
  const hoy = new Date();
  const mañana = new Date();
  mañana.setDate(hoy.getDate() + 1);

  // Determinar si es Hoy, Mañana o una fecha posterior
  let temporalidad = 'el';
  if (fechaEvento.toDateString() === hoy.toDateString()) {
    temporalidad = 'hoy';
  } else if (fechaEvento.toDateString() === mañana.toDateString()) {
    temporalidad = 'mañana';
  }

  // Extraer y formatear la hora (Ej: 18:30)
  const horas = fechaEvento.getHours().toString().padStart(2, '0');
  const minutos = fechaEvento.getMinutes().toString().padStart(2, '0');
  const horaFormateada = `${horas}:${minutos}`;

  // Personalizar el título según el tipo
  const tipoTexto = tipo === 'ensayo' ? 'Ensayo agendado' : 'Nuevo Evento';
  const titulo = `¡${tipoTexto}! 🎬`;

  // Construir el cuerpo exacto que querías
  let cuerpo = '';
  if (temporalidad === 'hoy' || temporalidad === 'mañana') {
    cuerpo = `Recuerda que tienes ${tipo === 'ensayo' ? 'ensayo' : 'un evento'} ("${tituloEvento}") ${temporalidad} a las ${horaFormateada}.`;
  } else {
    // Respaldo por si agendan un evento para la próxima semana
    const opciones: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' };
    const fechaCorta = fechaEvento.toLocaleDateString('es-MX', opciones);
    cuerpo = `Tienes ${tipo === 'ensayo' ? 'ensayo' : 'un evento'} ("${tituloEvento}") el ${fechaCorta} a las ${horaFormateada}.`;
  }

  return { titulo, cuerpo };
}

  const fetchData = async () => {
    try {
      setLoading(true);
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) return;

      const { error: rpcError } = await supabase.rpc('desactivar_proyectos_vencidos');
      if (rpcError) console.error("Error al ejecutar el rpc de desactivación:", rpcError);

      const [invsResult, charsResult] = await Promise.all([
        supabase.from('project_invitations').select('project_id, role').eq('receiver_id', user.id).eq('status', 'accepted'),
        supabase.from('project_characters').select('project_id, character_name').eq('assigned_profile_id', user.id)
      ]);

      const idsInvitaciones = invsResult.data?.map(i => i.project_id) || [];
      const idsPersonajes = charsResult.data?.map(d => d.project_id) || [];
      const todosMisIds = [...new Set([...idsInvitaciones, ...idsPersonajes])];

      let query = supabase.from('projects').select('*, project_characters(id)');

      if (todosMisIds.length > 0) {
        query = query.or(`founder_id.eq.${user.id},id.in.(${todosMisIds.join(',')})`);
      } else {
        query = query.eq('founder_id', user.id);
      }

      const { data: projectsData, error } = await query.order('created_at', { ascending: false });
      if (error) throw error;

      if (projectsData) {
        const transformed = projectsData.map(p => {
          const character = charsResult.data?.find(c => c.project_id === p.id);
          const invitation = invsResult.data?.find(i => i.project_id === p.id);
          
          let userRole = 'Director / Fundador';
          let isOwner = p.founder_id === user.id;

          if (character) userRole = character.character_name;
          else if (invitation) userRole = invitation.role;

          return {
            ...p,
            charactersCount: p.project_characters?.length || 0,
            myRole: userRole,
            isActor: !!character,
            isOwner, // Guardamos flag si es dueño
            theme_color: p.theme_color || '#7C3AED'
          };
        });

        const proyectosActivos = transformed.filter(p => p.status === 'Activo');
        setProjects(proyectosActivos);

        // Filtrar solo donde el usuario actual es Fundador/Creador
        const owned = proyectosActivos.filter(p => p.isOwner === true);
        setMyOwnedProjects(owned);

        // 🆕 Traer los Ensayos/Eventos guardados en Supabase
        const { data: dbEvents, error: eventsError } = await supabase
          .from('project_events')
          .select('*');

        calcularProximosEventos(proyectosActivos, dbEvents || []);
      }
    } catch (e) {
      console.error("Error en fetchData:", e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchData();
  }, []);

  useEffect(() => {
    fetchData();
  }, []);

  const toggleMenu = () => {
    const toValue = showActions ? 0 : 1;
    Animated.spring(animation, {
      toValue,
      friction: 6,
      useNativeDriver: true,
    }).start();
    setShowActions(!showActions);
  };

  const openCreateModal = (type: 'ensayo' | 'evento') => {
    toggleMenu();
    setCreateModalType(type);
    // Reiniciar formulario y auto-seleccionar el primer proyecto si existe uno solo
    setFormData({ 
      projectId: myOwnedProjects.length === 1 ? myOwnedProjects[0].id : '', 
      title: '', 
      date: new Date().toISOString().slice(0, 16).replace('T', ' '), // Temp placeholder fecha actual
      location: '', 
      description: '' 
    }); 
    setShowProjectDropdown(false);
    setIsCreateModalVisible(true);
  };

  //  GUARDAR EN SUPABASE
  const handleSaveCreate = async () => {
    if (!formData.projectId) {
        GlobalAlertRef.show({
          title: 'Campos incompletos',
          message: 'Debes seleccionar un proyecto activo tuyo para asociarlo.',
          type: 'error'
        });
      return;
    }
    if (!formData.title || !formData.date) {
         GlobalAlertRef.show({
          title: 'Campos incompletos',
          message: 'Por favor ingresa un título y una fecha.',
          type: 'error'
        });
      return;
    }

    try {
      setLoading(true);
      const { data: { user } } = await supabase.auth.getUser();

      const fechaISO = new Date(formData.date).toISOString();

      const { error } = await supabase
        .from('project_events')
        .insert([{
          project_id: formData.projectId,
          title: formData.title,
          type: createModalType,
          date_time: fechaISO, // Convertir a formato ISO
          location: formData.location,
          description: formData.description,
          created_by: user?.id
        }]);

      if (error) throw error;

      setIsCreateModalVisible(false);
         GlobalAlertRef.show({
          title: '¡ÉXITO!',
          message: `${createModalType === 'ensayo' ? 'Ensayo agendado' : 'Evento creado'} correctamente.`,
          type: 'success'
        });
      fetchData(); // Recargar datos y mandar a llamar las notificaciones

try {
      // Paso 1: Buscar los IDs de los usuarios en la tabla intermedia REAL: 'production_team'
      const { data: equipo, error: equipoError } = await supabase
        .from('production_team') 
        .select('user_id')
        .eq('project_id', formData.projectId);

      // Si hay miembros en el equipo de producción
      if (equipo && equipo.length > 0) {
        const idsMiembros = equipo
          .map(m => m.user_id)
          .filter(id => id !== user?.id); // Quitar el ID del director/creador actual para que no se autonotifique

        if (idsMiembros.length > 0) {
          // Paso 2: Ir a la tabla 'profiles' a traer los push_token de esos miembros
          const { data: perfiles } = await supabase
            .from('profiles')
            .select('push_token')
            .in('id', idsMiembros); // Trae todos los perfiles de los involucrados

          if (perfiles) {
            // Filtramos únicamente los usuarios que tengan un token generado y válido
            const tokensValidos = perfiles
              .map(p => p.push_token)
              .filter(token => token !== null && token !== undefined && token !== '');

            // Paso 3: Lanzar el disparo en la nube de Expo
            if (tokensValidos.length > 0) {
              const { titulo, cuerpo } = generarMensajePersonalizado(
                  createModalType, // 'ensayo' o 'evento'
                  formData.date,   // La fecha/hora cruda seleccionada en el modal
                  formData.title   // El nombre del ensayo
                );

              await enviarNotificacionAExpo(tokensValidos, titulo, cuerpo);

            }
          }
        }
      }
    } catch (pushErr) {
      // Catch secundario para que un fallo de red en la notificación no rompa la experiencia de guardado
      console.error('Error silencioso al procesar el envío push:', pushErr);
    }

    } catch (err: any) {
      console.error(err);
        GlobalAlertRef.show({
          title: 'Error',
          message: 'No se pudo guardar en la base de datos: ',
          type: 'error'
        });
    } finally {
      setLoading(false);
    }
  };

  // Función rápida para mostrar la fecha elegida de forma amigable en el botón
const formatVisualDate = (dateString: string) => {
  if (!dateString) return "Seleccionar Fecha y Hora...";
  const d = new Date(dateString);
  return d.toLocaleDateString('es-ES', {
    weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'
  });
};

  const actionStyle = {
    transform: [
      { scale: animation },
      {
        translateY: animation.interpolate({
          inputRange: [0, 1],
          outputRange: [100, 0],
        }),
      },
    ],
    opacity: animation,
  };

// 1. Esta función maneja el cambio de fecha de forma unificada
// 1. Maneja el cambio de fecha y hora de forma unificada
// Maneja el cambio de fecha y hora de forma unificada en Android e iOS
// Maneja el cambio de fecha y hora por separado en Android, y unificado en iOS
  const onDateChange = (event: any, selectedDate?: Date, tipoPicker?: 'date' | 'time') => {
    if (event.type === 'dismissed') {
      setShowWheelPicker(false);
      return;
    }

    if (selectedDate) {
      if (Platform.OS === 'android') {
        // Base de fecha: si ya existe una guardada en el formulario la usamos, si no, la fecha actual
        const fechaBase = formData.date ? new Date(formData.date) : new Date();

        if (tipoPicker === 'date') {
          // Guardamos Año, Mes y Día elegidos, manteniendo la hora actual por ahora
          fechaBase.setFullYear(selectedDate.getFullYear());
          fechaBase.setMonth(selectedDate.getMonth());
          fechaBase.setDate(selectedDate.getDate());
          
          setFormData(prev => ({ ...prev, date: fechaBase.toISOString() }));

          // 🔥 PASO 2 AUTOMÁTICO: Una vez elegida la fecha, abrimos la hora de inmediato
          setTimeout(() => {
            DateTimePickerAndroid.open({
              value: fechaBase,
              mode: 'time',
              is24Hour: true,
              onChange: (e, timeDate) => onDateChange(e, timeDate, 'time'),
            });
          }, 100); // Pequeño delay para que no se traslapen los modales nativos

        } else if (tipoPicker === 'time') {
          // Guardamos Horas y Minutos elegidos sobre la fecha que ya teníamos
          fechaBase.setHours(selectedDate.getHours());
          fechaBase.setMinutes(selectedDate.getMinutes());
          fechaBase.setSeconds(0);
          fechaBase.setMilliseconds(0);

          setFormData(prev => ({ ...prev, date: fechaBase.toISOString() }));
        }
      } else {
        // En iOS se sigue manejando directo con la rueda unificada en vivo
        setFormData(prev => ({ ...prev, date: selectedDate.toISOString() }));
      }
    }
  };

// 2. Decide cómo abrir el picker según el Sistema Operativo
const openDateTimePicker = () => {
    if (Platform.OS === 'android') {
      // Android abre PRIMERO el calendario (date)
      DateTimePickerAndroid.open({
        value: formData.date ? new Date(formData.date) : new Date(),
        mode: 'date', 
        is24Hour: true,
        minimumDate: new Date(),
        onChange: (event, selectedDate) => onDateChange(event, selectedDate, 'date'),
      });
    } else {
      // iOS sigue usando la rueda de JSX
      setShowWheelPicker(true);
    }
  };

  const dynamicBg = isDark ? '#121212' : '#dedede';
  const titles = isDark ? '#cc00ff' : '#9c0000';
  const typewriter = isDark ? '#ded1b8' : '#776837';

  // Buscar el título del proyecto seleccionado en el formulario
  const selectedProjectTitle = myOwnedProjects.find(p => p.id === formData.projectId)?.title || "Selecciona un proyecto...";

  return (
    <View style={{ flex: 1, backgroundColor: dynamicBg }}>
      <ScrollView 
        style={styles.container} 
        contentContainerStyle={{ paddingBottom: insets.bottom + 100 }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#dc2626" />
        }
      >
        <View style={styles.headerContainer}>
          <Typewriter text="RESUMEN DE ACTIVIDAD" speed={80} style={[styles.headerTitle, { color: typewriter }]} />
        </View>

        {/* SECCIÓN PROYECTOS EN CURSO */}
        <View style={styles.sectionDivider}>
          <TouchableOpacity 
            activeOpacity={0.7} 
            onPress={toggleProyectos}
            style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 5 }}
          >
            <MyText style={[styles.sectionTitleGreen, { marginBottom: 0, color: titles }]}>
              🟢 Proyectos en Curso ({projects.length})
            </MyText>
            <Ionicons name={proyectosPlegados ? "chevron-down" : "chevron-up"} size={22} color={titles} />
          </TouchableOpacity>

          {!proyectosPlegados && (
            <View>
              {projects.map((item) => (
                <TouchableOpacity 
                  key={item.id} 
                  activeOpacity={0.8}
                  onPress={() => handleProjectPress(item)} 
                  style={[
                    styles.projectCard, 
                    { 
                      backgroundColor: isDark ? '#1e1e1e' : '#FFFFFF', 
                      borderLeftColor: item.theme_color || '#7C3AED',
                      padding: 0,
                      borderLeftWidth: 6,
                      marginBottom: 12
                    }
                  ]}
                >
                  <View style={{ padding: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.cardTitle, { color: isDark ? '#ded1b8' : '#18181b', fontSize: 18 }]}>
                        {item.title}
                      </Text>
                      <View style={[styles.roleBadgeSmall, { backgroundColor: (item.theme_color || '#7C3AED') + '20' }]}>
                        <Text style={[styles.roleBadgeTextSmall, { color: item.theme_color || '#7C3AED' }]}>
                          {item.myRole}
                        </Text>
                      </View>
                    </View>
                    <MaterialCommunityIcons name="chevron-right" size={20} color={isDark ? "#52525b" : "#a1a1aa"} />
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>

        <ProjectDetailModal visible={isModalVisible} project={selectedProject} onClose={() => setIsModalVisible(false)} isDark={isDark} />

        {/* SECCIÓN PRÓXIMOS EVENTOS */}
        <View style={styles.eventSection}>
          <Text style={[styles.sectionTitleNormal, { color: titles }]}>
            🎬 Próximos Eventos y Ensayos
          </Text>

          {eventosProximos.length > 0 ? (
            eventosProximos.map((event) => (
              <View key={event.id} style={[styles.eventCard, { backgroundColor: isDark ? "#1e1e1e" : "#f4f4f5" }]}>
                <View style={[styles.eventColorBar, { backgroundColor: event.color }]} />
                <View style={styles.eventInfo}>
                  <View style={styles.eventHeaderRow}>
                    <Text style={[styles.eventProject, { color: isDark ? "#fff" : "#18181b" }]} numberOfLines={1}>
                      {event.projectTitle}
                    </Text>
                    <View style={[
                      styles.typeBadge, 
                      { backgroundColor: event.type === 'Función' ? '#2563eb' : event.type === 'Ensayo' ? '#f97316' : '#16a34a' }
                    ]}>
                      <Text style={styles.typeBadgeText}>{event.type}</Text>
                    </View>
                  </View>
                      
                  <Text style={[styles.eventDateText, { color: isDark ? "#a1a1aa" : "#71717a" }]}>
                    {event.dateDisplay}
                  </Text>
                  <Text style={[styles.eventCountdown, { color: event.color }]}>
                    {event.countdown}
                  </Text>
                </View>
              </View>
            ))
          ) : (
            <Text style={styles.emptyText}>No hay actividades programadas próximamente.</Text>
          )}
        </View>
      </ScrollView>

      {/* MODAL MENÚ DE ACCIONES (FAB) */}
      <Modal visible={showActions} transparent animationType="fade">
        <TouchableWithoutFeedback onPress={toggleMenu}>
          <View style={styles.modalOverlay}>
            <View style={[styles.actionsContainer, { bottom: insets.bottom + 90 }]}>
              <Animated.View style={[styles.actionItem, actionStyle]}>
                <Text style={styles.actionLabel}>NUEVO PROYECTO</Text>
                <TouchableOpacity style={[styles.iconCircle, { backgroundColor: isDark ? '#1e1e1e' : '#fff' }]} onPress={() => { toggleMenu(); router.push('/new-project'); }}>
                  <QueueListIcon color="#dc2626" size={20} />
                </TouchableOpacity>
              </Animated.View>

              <Animated.View style={[styles.actionItem, actionStyle]}>
                <Text style={styles.actionLabel}>AGENDAR ENSAYO</Text>
                <TouchableOpacity style={[styles.iconCircle, { backgroundColor: isDark ? '#1e1e1e' : '#fff' }]} onPress={() => openCreateModal('ensayo')}>
                  <BuildingOfficeIcon color="#dc2626" size={20} />
                </TouchableOpacity>
              </Animated.View>

              <Animated.View style={[styles.actionItem, actionStyle]}>
                <Text style={styles.actionLabel}>NUEVO EVENTO</Text>
                <TouchableOpacity style={[styles.iconCircle, { backgroundColor: isDark ? '#1e1e1e' : '#fff' }]} onPress={() => openCreateModal('evento')}>
                  <CalendarDaysIcon color="#dc2626" size={20} />
                </TouchableOpacity>
              </Animated.View>
            </View>
          </View>
        </TouchableWithoutFeedback>
      </Modal>

   {/* MODAL ADAPTATIVO PARA CREACIÓN DE ENSAYO / EVENTO */}
<Modal visible={isCreateModalVisible} transparent animationType="slide" onRequestClose={() => setIsCreateModalVisible(false)}>
  <View style={styles.modalCenteredOverlay}>
    <View style={[styles.inlineModalContainer, { backgroundColor: isDark ? '#1e1e1e' : '#ffffff' }]}>
      
      {/* Header del Modal */}
      <View style={styles.inlineModalHeader}>
        <Text style={[styles.inlineModalTitle, { color: isDark ? '#fff' : '#18181b' }]}>
          {createModalType === 'ensayo' ? '📝 Agendar Ensayo' : '🎉 Crear Nuevo Evento'}
        </Text>
        <TouchableOpacity onPress={() => setIsCreateModalVisible(false)}>
          <Ionicons name="close" size={24} color={isDark ? '#a1a1aa' : '#71717a'} />
        </TouchableOpacity>
      </View>

      {/* Formulario */}
      <ScrollView style={{ maxHeight: 440 }} showsVerticalScrollIndicator={false}>
        
        {/* SELECTOR DE PROYECTOS PROPIOS */}
        <Text style={[styles.inputLabel, { color: isDark ? '#a1a1aa' : '#71717a' }]}>Asociar a Proyecto Activo</Text>
        {myOwnedProjects.length === 0 ? (
          <Text style={{ color: '#dc2626', fontSize: 13, fontWeight: 'bold', marginVertical: 4 }}>
            ⚠️ No eres creador de ningún proyecto activo.
          </Text>
        ) : (
          <View style={{ marginBottom: 4 }}>
            <TouchableOpacity 
              style={[styles.dropdownTrigger, { borderColor: isDark ? '#333' : '#e4e4e7', backgroundColor: isDark ? '#121212' : '#f4f4f5' }]}
              onPress={() => setShowProjectDropdown(!showProjectDropdown)}
            >
              <Text style={{ color: formData.projectId ? (isDark ? '#fff' : '#000') : '#71717a' }}>
                {selectedProjectTitle}
              </Text>
              <Ionicons name={showProjectDropdown ? "chevron-up" : "chevron-down"} size={18} color="#71717a" />
            </TouchableOpacity>

            {showProjectDropdown && (
              <View style={[styles.dropdownMenu, { backgroundColor: isDark ? '#262626' : '#fff', borderColor: isDark ? '#444' : '#e4e4e7' }]}>
                {myOwnedProjects.map((p) => (
                  <TouchableOpacity 
                    key={p.id}
                    style={styles.dropdownItem}
                    onPress={() => {
                      setFormData({ ...formData, projectId: p.id });
                      setShowProjectDropdown(false);
                    }}
                  >
                    <Text style={{ color: isDark ? '#fff' : '#000' }}>{p.title}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </View>
        )}

        <Text style={[styles.inputLabel, { color: isDark ? '#a1a1aa' : '#71717a' }]}>Título / Nombre</Text>
        <TextInput 
          style={[styles.inputField, { color: isDark ? '#fff' : '#000', borderColor: isDark ? '#333' : '#e4e4e7', backgroundColor: isDark ? '#121212' : '#f4f4f5' }]}
          placeholder="Ej. Ensayo General / Estreno"
          placeholderTextColor="#71717a"
          value={formData.title}
          onChangeText={(text) => setFormData({ ...formData, title: text })}
        />

{/* 🎡 SELECTOR DE FECHA Y HORA */}
        <Text style={[styles.inputLabel, { color: isDark ? '#a1a1aa' : '#71717a' }]}>Fecha y Hora</Text>
        
        <TouchableOpacity 
          activeOpacity={0.7}
          style={[styles.datePickerButton, { borderColor: isDark ? '#333' : '#e4e4e7', backgroundColor: isDark ? '#121212' : '#f4f4f5' }]}
          onPress={openDateTimePicker}
        >
          <Ionicons name="calendar-outline" size={20} color="#dc2626" style={{ marginRight: 10 }} />
          <Text style={{ color: formData.date ? (isDark ? '#fff' : '#000') : '#71717a', fontSize: 15, fontWeight: '500' }}>
            {formatVisualDate(formData.date)}
          </Text>
        </TouchableOpacity>

        {/* 🍏 Rueda exclusiva para iOS (Muestra fecha y hora juntos de forma nativa) */}
        {Platform.OS === 'ios' && showWheelPicker && (
          <View>
            <DateTimePicker
              value={formData.date ? new Date(formData.date) : new Date()}
              mode="datetime"
              display="spinner"
              is24Hour={true}
              minimumDate={new Date()}
              onChange={(event, date) => onDateChange(event, date)}
            />
            <TouchableOpacity 
              style={styles.iosConfirmButton}
              onPress={() => setShowWheelPicker(false)}
            >
              <Text style={styles.iosConfirmButtonText}>Confirmar Fecha y Hora 📅</Text>
            </TouchableOpacity>
          </View>
        )}
        {showWheelPicker && (
          <DateTimePicker
            value={formData.date ? new Date(formData.date) : new Date()}
            mode="datetime" // Combina Fecha y Hora en un solo selector de ruedas
            display={Platform.OS === 'ios' ? 'spinner' : 'default'} // 'spinner' fuerza las ruedas en iOS
            is24Hour={true}
            minimumDate={new Date()} // No permite fechas del pasado
            onChange={(event, selectedDate) => {
              // En Android se cierra inmediatamente al confirmar, en iOS se interactúa en vivo
              if (Platform.OS === 'android') {
                setShowWheelPicker(false);
              }
              if (selectedDate) {
                // Guardamos el string ISO directamente para Supabase
                setFormData({ ...formData, date: selectedDate.toISOString() });
              }
            }}
          />
        )}

        {/* Botón de confirmación rápido obligatorio solo para iOS (ya que las ruedas se quedan abiertas) */}
        {Platform.OS === 'ios' && showWheelPicker && (
          <TouchableOpacity 
            style={styles.iosConfirmButton}
            onPress={() => setShowWheelPicker(false)}
          >
            <Text style={styles.iosConfirmButtonText}>Confirmar Fecha 📅</Text>
          </TouchableOpacity>
        )}

        <Text style={[styles.inputLabel, { color: isDark ? '#a1a1aa' : '#71717a' }]}>Ubicación / Lugar</Text>
        <TextInput 
          style={[styles.inputField, { color: isDark ? '#fff' : '#000', borderColor: isDark ? '#333' : '#e4e4e7', backgroundColor: isDark ? '#121212' : '#f4f4f5' }]}
          placeholder="Ej. Teatro Principal / Sala B"
          placeholderTextColor="#71717a"
          value={formData.location}
          onChangeText={(text) => setFormData({ ...formData, location: text })}
        />

        <Text style={[styles.inputLabel, { color: isDark ? '#a1a1aa' : '#71717a' }]}>Notas / Descripción</Text>
        <TextInput 
          style={[styles.inputField, { color: isDark ? '#fff' : '#000', borderColor: isDark ? '#333' : '#e4e4e7', backgroundColor: isDark ? '#121212' : '#f4f4f5', height: 60 }]}
          placeholder="Detalles adicionales..."
          placeholderTextColor="#71717a"
          multiline
          numberOfLines={2}
          value={formData.description}
          onChangeText={(text) => setFormData({ ...formData, description: text })}
        />
      </ScrollView>

      {/* Acciones del Formulario */}
      <View style={styles.formActionsRow}>
        <TouchableOpacity style={[styles.btnCancel, { borderColor: isDark ? '#333' : '#e4e4e7' }]} onPress={() => setIsCreateModalVisible(false)}>
          <Text style={[styles.btnCancelText, { color: isDark ? '#fff' : '#18181b' }]}>Cancelar</Text>
        </TouchableOpacity>
        
        <TouchableOpacity 
          style={[styles.btnSave, { opacity: myOwnedProjects.length === 0 ? 0.5 : 1 }]} 
          onPress={handleSaveCreate}
          disabled={myOwnedProjects.length === 0}
        >
          <Text style={styles.btnSaveText}>Guardar</Text>
        </TouchableOpacity>
      </View>

    </View>
  </View>
</Modal>

      {/* FAB */}
      <TouchableOpacity style={[styles.fab, { bottom: insets.bottom + 16 }]} onPress={toggleMenu} activeOpacity={0.9}>
        <Animated.View style={{ transform: [{ rotate: animation.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '45deg'] }) }] }}>
          <PlusIcon color="white" />
        </Animated.View>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 20, paddingTop: 24 },
  headerContainer: { alignItems: 'center', marginBottom: 40, justifyContent: 'center' },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    textAlign: 'center',
    letterSpacing: -1,
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
  },
  sectionDivider: { marginBottom: 32, borderBottomWidth: 1, borderBottomColor: '#e4e4e7', paddingBottom: 24 },
  sectionTitleGreen: { fontSize: 18, fontWeight: 'bold', marginBottom: 16 },
  sectionTitleNormal: { fontSize: 18, fontWeight: 'bold', marginBottom: 16 },
  projectCard: {
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderLeftWidth: 4,
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
  },
  cardTitle: { fontSize: 16, fontWeight: 'bold' },
  eventSection: { marginBottom: 40 },
  eventCard: {
    flexDirection: 'row',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    alignItems: 'center',
    overflow: 'hidden',
  },
  fab: {
    position: 'absolute',
    right: 20,
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#dc2626',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    zIndex: 999,
  },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)' },
  actionsContainer: { position: 'absolute', right: 25, alignItems: 'flex-end', gap: 15 },
  actionItem: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  actionLabel: {
    color: '#fff',
    fontSize: 11,
    fontWeight: 'bold',
    textTransform: 'uppercase',
    backgroundColor: 'rgba(0,0,0,0.7)',
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 6,
    overflow: 'hidden',
  },
  iconCircle: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#1e1e1e',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#333',
    elevation: 5,
  },
  roleBadgeSmall: {
    alignSelf: 'flex-start', 
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 8,
    marginTop: 8,
  },
  roleBadgeTextSmall: {
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase', 
    letterSpacing: 0.5,
  },
  eventColorBar: {
    width: 5,
    height: '100%',
    borderRadius: 2,
    marginRight: 12, 
  },
  eventInfo: {
    flex: 1,
    justifyContent: 'center',
  },
  eventProject: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 2,
  },
  emptyText: {
    color: '#888',
    fontStyle: 'italic',
    marginLeft: 10,
    textAlign: 'center',
    marginTop: 10,
  },
  eventHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    width: '100%',
  },
  eventDateText: {
    fontSize: 14,
    textTransform: 'capitalize',
    marginBottom: 4,
  },
  eventCountdown: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  typeBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginLeft: 10,
  },
  typeBadgeText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '900',
    textTransform: 'uppercase',
  },
  
  /* ESTILOS PARA EL MODAL DE FORMULARIO */
  modalCenteredOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  inlineModalContainer: {
    width: '100%',
    borderRadius: 16,
    padding: 20,
    elevation: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 5,
  },
  inlineModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 15,
  },
  inlineModalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 6,
    marginTop: 10,
  },
  inputField: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
  formActionsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
    marginTop: 20,
  },
  btnCancel: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    borderWidth: 1,
  },
  btnCancelText: {
    fontSize: 15,
    fontWeight: '600',
  },
  btnSave: {
    backgroundColor: '#dc2626',
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  btnSaveText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '600',
  },

  /* 🆕 ESTILOS DEL DROPDOWN SELECTOR */
  dropdownTrigger: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  dropdownMenu: {
    borderWidth: 1,
    borderRadius: 8,
    marginTop: 4,
    paddingVertical: 4,
    maxHeight: 120,
    overflow: 'scroll',
  },
  dropdownItem: {
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  carouselContainer: {
    paddingVertical: 5,
    gap: 10,
    flexDirection: 'row',
  },
  carouselCard: {
    width: 65,
    height: 85,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 6,
  },
  carouselDayName: {
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  carouselDayNumber: {
    fontSize: 20,
    fontWeight: 'bold',
    marginVertical: 2,
  },
  carouselMonth: {
    fontSize: 10,
    textTransform: 'uppercase',
    fontWeight: '700',
  }, 
  datePickerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 12,
    marginBottom: 4,
  },
  iosConfirmButton: {
    backgroundColor: '#2563eb',
    padding: 10,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 8,
    marginBottom: 4,
  },
  iosConfirmButtonText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 14,
  },
});
