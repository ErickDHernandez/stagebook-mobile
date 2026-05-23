import { CharacterModal } from "@/src/components/CharacterModal";
import { GlobalAlertRef } from '@/src/components/GlobalAlert';
import { LoadingOverlay } from "@/src/components/LoadingOverlay";
import { ProductionModal } from "@/src/components/ProductionModal";
import Typewriter from "@/src/components/Typewriter";
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';

import {
    Image,
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    Text,
    TextInput,
    TouchableOpacity,
    useColorScheme,
    View
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getStyles } from "./(app)/project/newStyles";
import useProjectForm from "./(app)/project/useProjectForm";
export default function NuevoProyectoPage() {
    const { editingId } = useLocalSearchParams();
    const router = useRouter();
    const navigation = useNavigation();
    const insets = useSafeAreaInsets();
    const scheme = useColorScheme();
    const isDark = scheme === 'dark';
    const [showPicker, setShowPicker] = useState({ show: false, mode: 'start' as 'start' | 'end' | 'time' });
    const [isSuccess, setIsSuccess] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [editingCharIndex, setEditingCharIndex] = useState<number | null>(null);
    const [editingMemberIndex, setEditingMemberIndex] = useState<number | null>(null);

    const { 
        formData, setFormData, 
        nuevoChar, setNuevoChar, 
        nuevoMiembro, setNuevoMiembro,
        agregarPersonajeALista, eliminarPersonaje, editarPersonaje,
        toggleDia, agregarMiembroEquipo, eliminarMiembroEquipo, editarMiembroEquipo, resetForm, pickDocument,
        setBusquedaActores, busquedaActores, buscando, buscarActorEnBaseDeDatos,
        guardarProyectoEnBaseDeDatos, cargarDatosParaEditar
    } = useProjectForm(editingId as string);

    useEffect(() => {
        const unsubscribe = navigation.addListener('beforeRemove', (e) => {
            const tieneCambios = 
                formData.title.trim() !== '' || 
                formData.description.trim() !== '' || 
                formData.location.trim() !== '' ||      // <-- AÑADIDO
                formData.tentative_time !== '' ||
                formData.personajes.length > 0 || 
                formData.equipo_produccion.length > 0 ||
                formData.start_date !== '' ||
                formData.end_date !== '';
                

            if (!tieneCambios || isSuccess) {
                return;
            }

            e.preventDefault();

            GlobalAlertRef.show({
                title: '¿CONSERVAR BORRADOR?',
                message: 'Tienes cambios sin guardar en esta producción. Si sales ahora, se perderán las modificaciones.',
                type: 'warning',
                buttons: [
                    { 
                        text: 'QUEDARME AQUÍ', 
                        style: 'cancel' 
                    },
                    { 
                        text: 'SALIR DE TODAS FORMAS', 
                        style: 'destructive', 
                        onPress: () => navigation.dispatch(e.data.action) 
                    }
                ]
            });
        });

        return unsubscribe;
    }, [navigation, formData, isSuccess]);

    useEffect(() => {
        if (editingId) {
            cargarDatosParaEditar(editingId as string);
        }
    }, [editingId]);

// Fecha y Hora
const onDateChange = (event: any, selectedDate?: Date) => {
    if (event.type === 'dismissed') {
        setShowPicker({ show: false, mode: showPicker.mode });
        return;
    }

    if (selectedDate) {
        if (showPicker.mode === 'time') {
            // 1. LÓGICA PARA HORA TENTATIVA
            const horas = selectedDate.getHours().toString().padStart(2, '0');
            const minutos = selectedDate.getMinutes().toString().padStart(2, '0');
            
            setFormData({
                ...formData,
                tentative_time: `${horas}:${minutos}`
            });
            setShowPicker({ show: false, mode: 'time' });
        } else {
            // 2. LÓGICA PARA FECHAS (Estreno y Clausura)
            const year = selectedDate.getFullYear();
            const month = String(selectedDate.getMonth() + 1).padStart(2, '0');
            const day = String(selectedDate.getDate()).padStart(2, '0');
            const formattedDate = `${year}-${month}-${day}`;

            if (showPicker.mode === 'start') {
                // VALIDACIÓN: Estreno no puede ser posterior a clausura
                if (formData.end_date && formattedDate > formData.end_date) {
                    GlobalAlertRef.show({
                        title: 'Error de Cronología',
                        message: 'El estreno no puede ser después de la clausura. Se ha reiniciado la selección.',
                        type: 'error'
                    });
                    setFormData({ ...formData, start_date: '' });
                    setShowPicker({ show: false, mode: 'start' });
                    return;
                }
                setFormData({ ...formData, start_date: formattedDate });
                setShowPicker({ show: false, mode: 'start' });
            } else {
                // VALIDACIÓN: Clausura no puede ser anterior al estreno
                if (formattedDate < formData.start_date) {
                    GlobalAlertRef.show({
                        title: 'Error de Cronología',
                        message: 'La clausura no puede ser antes del estreno. Se ha reiniciado la selección.',
                        type: 'error'
                    });
                    setFormData({ ...formData, end_date: '' });
                    setShowPicker({ show: false, mode: 'end' });
                    return;
                }

                // LÓGICA DE ESTADO ACTIVO/INACTIVO
                const hoy = new Date();
                hoy.setHours(0, 0, 0, 0);
                
                const fechaSeleccionada = new Date(selectedDate);
                fechaSeleccionada.setHours(0, 0, 0, 0);

                if (fechaSeleccionada < hoy) {
                    GlobalAlertRef.show({
                        title: 'Nota de Producción',
                        message: 'Como la fecha de clausura ya pasó, el proyecto se marcará como Inactivo.',
                        type: 'info'
                    });
                    setFormData({ ...formData, end_date: formattedDate, status: 'Inactivo' });
                } else {
                    setFormData({ ...formData, end_date: formattedDate, status: 'Activo' });
                }
                setShowPicker({ show: false, mode: 'end' });
            }
        }
    }
};

    // Modals
    const [showModalProduccion, setShowModalProduccion] = useState(false);
    const [showModalPersonaje, setShowModalPersonaje] = useState(false);

    // Secciones
    const [seccionAbierta, setSeccionAbierta] = useState<number | null>(0);

    // Colores dinámicos 
    const cardBg = isDark ? '#1e1e1e' : '#FFFFFF';
    const secondaryText = isDark ? '#a1a1aa' : '#52525b';
    const borderCol = isDark ? '#27272a' : '#e4e4e7';
    const dynamicBg = isDark ? '#121212' : '#dedede';
    const dynamicText = isDark ? '#ded1b8' : '#18181b';
    const typewriter = isDark ? '#ded1b8' : '#776837';

    const styles = getStyles(isDark, dynamicBg, dynamicText, borderCol, cardBg, secondaryText);

    const toggleSeccion = (index: number) => {
        setSeccionAbierta(seccionAbierta === index ? null : index);
    };

    const RenderHeader = ({ titulo, index, icono }: { titulo: string, index: number, icono: any }) => (
        <TouchableOpacity 
            onPress={() => toggleSeccion(index)}
            style={[styles.accordionHeader, { borderBottomColor: borderCol }]}
        >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Ionicons name={icono} size={20} color={dynamicText} />
                <Text style={[styles.sectionLabel, { color: dynamicText, marginBottom: 0 }]}>{titulo}</Text>
            </View>
            <Ionicons 
                name={seccionAbierta === index ? "chevron-up" : "chevron-down"} 
                size={20} 
                color={secondaryText} 
            />
        </TouchableOpacity>
    );

    const cancelarProduccion = () => {
        GlobalAlertRef.show({
            title: 'CANCELAR PRODUCCIÓN',
            message: "¿Estás seguro de que deseas abandonar este proyecto? Se borrarán todos los personajes, libretos y configuraciones actuales.",
            type: 'error',
            buttons: [
                { text: "SEGUIR EDITANDO", style: "cancel" },
                { 
                    text: "SALIR", 
                    style: "destructive", 
                    onPress: () => {
                        setFormData({
                            id: null,
                            title: '',
                            description: '',
                            script_url: '',
                            start_date: '',
                            theme_color: '#7C3AED',
                            status: 'Activo',
                            personajes: [], 
                            end_date: '',
                            dias_funcion: [],
                            equipo_produccion: [],
                            tentative_time: '',
                            location: '',
                        });
                        
                        setNuevoChar({
                            character_name: '',
                            description: '',
                            image_ref_url: '',
                            video_ref_url: '',
                            actor_dessigned: '',
                            assigned_profile_id: '',
                            actor_avatar_url: ''
                        });
                        setSeccionAbierta(0);
                    }
                }
            ]
        });
    };

    // Manejadores de guardado/edición desde Modales
    const handleSaveCharacter = (characterData: any) => {
        if (editingCharIndex !== null) {
            editarPersonaje(editingCharIndex, characterData);
            setEditingCharIndex(null);
        } else {
            agregarPersonajeALista(characterData);
        }
        setShowModalPersonaje(false);
    };

    const handleSaveProductionMember = (memberData: any) => {
        if (editingMemberIndex !== null) {
            editarMiembroEquipo(editingMemberIndex, memberData);
            setEditingMemberIndex(null);
        } else {
            agregarMiembroEquipo(memberData);
        }
        setShowModalProduccion(false);
    };

 return (
        <View style={{ flex: 1, backgroundColor: dynamicBg, paddingTop: insets.top }}>
            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : 'padding'}
                style={{ flex: 1 }}
                // Offset balanceado para que no tape la barra superior
                keyboardVerticalOffset={Platform.OS === 'ios' ? 80 : 20}
            >
                <ScrollView 
                    contentContainerStyle={[styles.scrollContainer, { paddingTop: 24 }]}
                    keyboardShouldPersistTaps="handled"
                    automaticallyAdjustKeyboardInsets={true} 
                >
                    
                    <View style={styles.headerContainer}>
                        <Typewriter text="SE LEVANTA EL TELÓN" speed={80} style={[styles.headerTitle, { color: typewriter }]} />
                    </View>

                    {/* SECCIÓN 1: IDENTIDAD */}
                    <RenderHeader titulo="1. IDENTIDAD DEL PROYECTO" index={0} icono="pencil-outline" />
                    {seccionAbierta === 0 && (
                        <View style={styles.accordionContent}>
                            <TextInput
                                style={[styles.mainInput, { color: dynamicText, borderBottomColor: dynamicText }]}
                                placeholder="Nombre de la obra..."
                                placeholderTextColor={secondaryText}
                                value={formData.title}
                                onChangeText={(text) => setFormData({ ...formData, title: text})}
                            />
                            <TouchableOpacity 
                                style={[styles.uploadBtn, formData.script_url && { backgroundColor: '#16a34a' }]} 
                                onPress={pickDocument}
                            >
                                <Ionicons name={formData.script_url ? "checkmark-circle" : "cloud-upload"} size={18} color="#fff" />
                                <Text style={styles.uploadBtnText}>
                                    {formData.script_url ? formData.script_url : "Subir libreto (PDF, Word)"}
                                </Text>
                            </TouchableOpacity>
                        </View>
                    )}

                    {/* SECCIÓN 2: VISIÓN ARTÍSTICA */}
                    <RenderHeader titulo="2. VISIÓN Y CONCEPTO" index={1} icono="color-filter-outline" />
                    {seccionAbierta === 1 && (
                        <View style={styles.accordionContent}>
                            <TextInput
                                style={[styles.textArea, { backgroundColor: cardBg, color: dynamicText, borderColor: borderCol }]}
                                placeholder="Describe tu propuesta escénica..."
                                multiline
                                value={formData.description}
                                onChangeText={(text) => setFormData ({ ...formData, description: text})}
                            />
                            <Text style={[styles.sectionLabel, { color: dynamicText, marginTop: 10 }]}>Color del Proyecto</Text>
                            <View style={styles.colorRow}>
                                {['#16a34a', '#7C3AED', '#DC2626', '#00e1ff'].map((color) => (
                                    <TouchableOpacity 
                                        key={color} 
                                        onPress={() => setFormData({ ...formData, theme_color: color })}
                                        style={[
                                            styles.colorCircle, 
                                            { backgroundColor: color },
                                            formData.theme_color === color && { borderWidth: 2, borderColor: dynamicText }
                                        ]} 
                                    />
                                ))}
                            </View>
                        </View>
                    )}

                    {/* SECCIÓN 3: PERSONAJES Y ELENCO */}
                    <RenderHeader titulo="3. PERSONAJES Y ELENCO" index={2} icono="people-outline" />
                    {seccionAbierta === 2 && (
                        <View style={styles.accordionContent}>
                                {formData.personajes.map((char, index) => {
                                    // MODIFICADO: Ahora validamos si el ACTOR tiene una foto de perfil real cargada
                                    const tieneAvatarActor = char.actor_avatar_url && 
                                        typeof char.actor_avatar_url === 'string' && 
                                        char.actor_avatar_url.trim() !== '';

                                    // Si el actor tiene foto, usamos su avatar_url. Si no, usamos el logo por defecto.
                                    const imageSource = tieneAvatarActor 
                                        ? { uri: char.actor_avatar_url }
                                        : require('@/assets/images/Logo-Adaptativo.jpg');

                                    return (
                                        <TouchableOpacity 
                                            key={index} 
                                            style={[
                                                styles.charCard, 
                                                { 
                                                    backgroundColor: cardBg, 
                                                    borderColor: borderCol, 
                                                    flexDirection: 'row', 
                                                    alignItems: 'center', 
                                                    gap: 12 
                                                }
                                            ]}
                                            onPress={() => {
                                                setNuevoChar({
                                                    character_name: char.character_name,
                                                    description: char.description ?? '',
                                                    image_ref_url: char.image_ref_url ?? '',
                                                    video_ref_url: char.video_ref_url ?? '',
                                                    actor_dessigned: char.actor_dessigned ?? '',
                                                    assigned_profile_id: char.assigned_profile_id ?? null,
                                                    actor_avatar_url: char.actor_avatar_url || ''
                                                });
                                                setEditingCharIndex(index);
                                                setShowModalPersonaje(true);
                                            }}
                                        >
                                            {/* Renderizado de la Foto de Perfil del Actor */}
                                            <Image 
                                                source={imageSource} 
                                                style={{ 
                                                    width: 36, // Un poco más grande para que luzca bien
                                                    height: 36, 
                                                    borderRadius: 18, 
                                                    backgroundColor: isDark ? '#27272a' : '#e4e4e7' 
                                                }} 
                                                resizeMode="cover"
                                            />

                                        <View style={{ flex: 1 }}>
                                            <Text style={{ color: dynamicText, fontWeight: 'bold' }}>
                                                {char.actor_dessigned ? `@${char.actor_dessigned}` : 'Sin asignar'} <Text style={{ fontWeight: 'normal', color: secondaryText }}>- {char.character_name}</Text>
                                            </Text>
                                            {char.description ? (
                                                <Text style={{ color: secondaryText, fontSize: 11 }} numberOfLines={1}>{char.description}</Text>
                                            ) : null}
                                        </View>

                                        <TouchableOpacity 
                                            onPress={(e) => {
                                                e.stopPropagation(); 
                                                eliminarPersonaje(index);
                                            }}
                                            style={{ padding: 5 }}
                                        >
                                            <Ionicons name="trash-outline" size={20} color="#dc2626" />
                                        </TouchableOpacity>
                                    </TouchableOpacity>
                                );
                            })}

                            <TouchableOpacity 
                                style={styles.addMemberRow} 
                                onPress={() => {
                                    setNuevoChar({
                                        character_name: '',
                                        description: '',
                                        image_ref_url: '',
                                        video_ref_url: '',
                                        actor_dessigned: '',
                                        assigned_profile_id: '',
                                        actor_avatar_url: ''
                                    });
                                    setEditingCharIndex(null);
                                    setShowModalPersonaje(true);
                                }}
                            >
                                <Ionicons name="add-circle" size={32} color="#16a34a" />
                                <Text style={[styles.addMemberText, { color: dynamicText }]}>Añadir Personaje / Casting</Text>
                            </TouchableOpacity>
                        </View>
                    )}

                    {/* SECCIÓN 4: CRONOGRAMA Y EQUIPO */}
                    <RenderHeader titulo="4. CRONOGRAMA Y EQUIPO" index={3} icono="calendar-clear-outline" />
                    {seccionAbierta === 3 && (
                        <View style={styles.accordionContent}>
                            <View style={{ flexDirection: 'row', gap: 15 }}>
                                <TouchableOpacity style={{ flex: 1 }} onPress={() => setShowPicker({ show: true, mode: 'start' })}>
                                    <Text style={[styles.sectionLabel, { color: secondaryText }]}>Estreno</Text>
                                    <View style={[styles.dateInputContainer, { backgroundColor: cardBg, borderColor: borderCol, height: 50, justifyContent: 'center', paddingHorizontal: 15 }]}>
                                        <Text style={{ color: formData.start_date ? dynamicText : secondaryText }}>
                                            {formData.start_date || "Seleccionar"}
                                        </Text>
                                    </View>
                                </TouchableOpacity>

                                <TouchableOpacity style={{ flex: 1 }} onPress={() => setShowPicker({ show: true, mode: 'end' })}>
                                    <Text style={[styles.sectionLabel, { color: secondaryText }]}>Clausura</Text>
                                    <View style={[styles.dateInputContainer, { backgroundColor: cardBg, borderColor: borderCol, height: 50, justifyContent: 'center', paddingHorizontal: 15 }]}>
                                        <Text style={{ color: formData.end_date ? dynamicText : secondaryText }}>
                                            {formData.end_date || "Seleccionar"}
                                        </Text>
                                    </View>
                                </TouchableOpacity>
                            </View>
                            
                            <Text style={{ color: '#9e0000', fontSize: 12, marginTop: 5 }}>
                                Estado del proyecto: {formData.status}
                            </Text>

                            {showPicker.show && (
                                <DateTimePicker
                                    value={new Date()}
                                    mode="date"
                                    display="spinner"
                                    onChange={onDateChange}
                                    textColor={dynamicText}
                                />
                            )}

                            <Text style={[styles.sectionLabel, { color: secondaryText, marginTop: 10 }]}>Días de función</Text>
                            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                                {['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map((dia) => {
                                    const activo = formData.dias_funcion.includes(dia);
                                    return (
                                        <TouchableOpacity 
                                            key={dia}
                                            onPress={() => toggleDia(dia)}
                                            style={{
                                                paddingHorizontal: 12,
                                                paddingVertical: 8,
                                                borderRadius: 8,
                                                backgroundColor: activo ? '#dc2626' : cardBg,
                                                borderWidth: 1,
                                                borderColor: activo ? '#dc2626' : borderCol
                                            }}
                                        >
                                            <Text style={{ color: activo ? '#fff' : secondaryText, fontSize: 12, fontWeight: 'bold' }}>{dia}</Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>

                            <View style={{ flexDirection: 'row', gap: 12, marginTop: 16 }}>
                                {/* Campo: Hora Tentativa */}
                                <View style={{ flex: 1 }}>
                                    <Text style={[styles.label, { color: secondaryText }]}>HORA TENTATIVA</Text>
                                    <TouchableOpacity
                                        style={[styles.dateInput, { backgroundColor: cardBg, borderColor: borderCol, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }]}
                                        onPress={() => setShowPicker({ show: true, mode: 'time' })}
                                    >
                                        <Text style={{ color: formData.tentative_time ? dynamicText : secondaryText }}>
                                            {formData.tentative_time || "Seleccionar hora"}
                                        </Text>
                                        <Ionicons name="time-outline" size={18} color={secondaryText} />
                                    </TouchableOpacity>
                                </View>

                                {/* Campo: Lugar de Función */}
                                <View style={{ flex: 1 }}>
                                    <Text style={[styles.label, { color: secondaryText }]}>LUGAR DE FUNCIÓN</Text>
                                    <View style={[styles.inputContainer, { backgroundColor: cardBg, borderColor: borderCol, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10 }]}>
                                        <TextInput
                                            style={{ flex: 1, color: dynamicText, paddingVertical: 8, fontSize: 14 }}
                                            placeholder="Ej. Teatro de la Ciudad"
                                            placeholderTextColor={secondaryText}
                                            value={formData.location}
                                            onChangeText={(text) => setFormData({ ...formData, location: text })}
                                        />
                                        <Ionicons name="location-outline" size={18} color={secondaryText} />
                                    </View>
                                </View>
                            </View>

                            {showPicker.show && (
                                <DateTimePicker
                                    value={new Date()}
                                    mode={showPicker.mode === 'time' ? 'time' : 'date'}
                                    is24Hour={true}
                                    display="default"
                                    onChange={onDateChange}
                                />
                            )}

                            <Text style={[styles.sectionLabel, { color: secondaryText, marginTop: 15 }]}>Equipo de Producción</Text>
                            {formData.equipo_produccion.map((m, i) => (
                            <TouchableOpacity 
                                key={i} 
                                style={[styles.charCard, { backgroundColor: cardBg, borderColor: borderCol, paddingVertical: 8 }]}
                                onPress={() => {
                                    setNuevoMiembro({
                                        username: m.username,
                                        role: m.role,
                                        assigned_profile_id: m.assigned_profile_id ?? null
                                    });
                                    setEditingMemberIndex(i);
                                    setShowModalProduccion(true);
                                }}
                            >
                                <View style={{ flex: 1 }}>
                                    <Text style={{ color: dynamicText, fontWeight: 'bold' }}>
                                        @{m.username} <Text style={{ fontWeight: 'normal', color: secondaryText }}>- {m.role}</Text>
                                    </Text>
                                </View>
                                <TouchableOpacity 
                                    onPress={(e) => {
                                        e.stopPropagation();
                                        eliminarMiembroEquipo(i);
                                    }}
                                    style={{ padding: 5 }}
                                >
                                    <Ionicons name="trash-outline" size={20} color="#dc2626" />
                                </TouchableOpacity>
                            </TouchableOpacity>
                            ))}
                            
                            <TouchableOpacity 
                                style={[styles.addMemberRow, { marginTop: 5 }]} 
                                onPress={() => {
                                    setNuevoMiembro({ username: '', role: '', assigned_profile_id: null });
                                    setEditingMemberIndex(null);
                                    setShowModalProduccion(true);
                                }}
                            >
                                <Ionicons name="person-add-outline" size={24} color="#16a34a" />
                                <Text style={[styles.addMemberText, { color: dynamicText }]}>Invitar producción</Text>
                            </TouchableOpacity>
                        </View>
                    )}
                    
                    {/* ACCIONES DE PRODUCCIÓN */}
                    <View style={styles.buttonContainer}>
                        <TouchableOpacity 
                            style={[styles.primaryBtn, { backgroundColor: formData.theme_color }]} 
                            onPress={async () => {
                                if (!formData.title.trim()) {
                                    return GlobalAlertRef.show({ title: 'Campos incompletos', message: 'El nombre es obligatorio.', type: 'error' });
                                }
                                if (!formData.start_date || !formData.end_date) {
                                    return GlobalAlertRef.show({ title: 'Fechas incompletas', message: "Define estreno y clausura.", type: 'error' });
                                }
                                if (formData.dias_funcion.length === 0) {
                                    return GlobalAlertRef.show({ title: 'Faltan funciones', message: 'Selecciona al menos un día.', type: 'error' });
                                }

                                setIsSaving(true); 
                                
                                // Ejecuta el guardado (el payload ya procesará internamente tentative_time, location y el status correcto)
                                const resultado = await guardarProyectoEnBaseDeDatos();
                                setIsSaving(false); 
                                
                                if (resultado.success) {
                                    setIsSuccess(true); 
                                    const mensajeAlert = resultado.estadoReal === 'Inactivo' 
                                        ? "El proyecto se guardó como INACTIVO debido a la fecha de clausura." 
                                        : formData.id ? "Los cambios se guardaron correctamente." : "¡Proyecto creado exitosamente!";
                                        
                                    GlobalAlertRef.show({
                                        title: formData.id ? "¡Producción Actualizada!" : "¡Arriba el telón!",
                                        message: mensajeAlert,
                                        type: 'success',
                                        buttons: [{ text: "OK", onPress: () => { resetForm(); router.replace('/(app)'); } }]
                                    });
                                }
                            }}
                        >
                            <Text style={{ color: '#fff', fontWeight: 'bold', textAlign: 'center' }}>
                                {formData.id ? "GUARDAR CAMBIOS" : "LANZAR PROYECTO"}
                            </Text>
                        </TouchableOpacity>

                        <TouchableOpacity 
                            style={[styles.secondaryBtn, { backgroundColor: 'transparent', borderWidth: 1, borderColor: borderCol, flexDirection: 'row', gap: 10 }]} 
                            activeOpacity={0.7}
                            onPress={cancelarProduccion}
                        >
                            <Ionicons name="trash-bin-outline" size={18} color="#dc2626" />
                            <Text style={[styles.secondaryBtnText, { color: '#dc2626', fontWeight: 'bold' }]}>
                                REINICIAR PRODUCCIÓN
                            </Text>
                        </TouchableOpacity>
                    </View>
                </ScrollView>
            </KeyboardAvoidingView>
            
            <CharacterModal 
                visible={showModalPersonaje}
                onClose={() => { setShowModalPersonaje(false); setEditingCharIndex(null); }}
                onSave={handleSaveCharacter}
                nuevoChar={nuevoChar}
                setNuevoChar={setNuevoChar}
                busquedaActores={busquedaActores}
                buscando={buscando}
                onBuscarActor={buscarActorEnBaseDeDatos}
                setBusquedaActores={setBusquedaActores}
                theme={{ cardBg, dynamicText, secondaryText, borderCol }}
            />

            <ProductionModal 
                visible={showModalProduccion}
                onClose={() => { setShowModalProduccion(false); setEditingMemberIndex(null); }}
                onSave={handleSaveProductionMember}
                nuevoMiembro={nuevoMiembro}
                setNuevoMiembro={setNuevoMiembro}
                busquedaActores={busquedaActores}
                buscando={buscando}
                onBuscarActor={buscarActorEnBaseDeDatos}
                setBusquedaActores={setBusquedaActores}
                theme={{ cardBg, dynamicText, secondaryText, borderCol }}
            />
            <LoadingOverlay visible={isSaving} message="MONTANDO EL ESCENARIO..." />
        </View>
    );
}