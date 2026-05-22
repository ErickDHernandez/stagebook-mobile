import { GlobalAlertRef } from '@/src/components/GlobalAlert';
import { supabase } from '@/src/lib/supabase';
import * as DocumentPicker from 'expo-document-picker';
import { useState } from 'react';


interface UserProfile {
    id: string;
    username: string;
    full_name: string | null;
    avatar_url: string | null;
}
interface Personaje {
    character_name: string;
    description?: string;
    image_ref_url?: string;
    video_ref_url?: string;
    assigned_profile_id?: string | null;
    actor_dessigned?: string; 
}

interface MiembroEquipo {
    username: string;
    role: string;
    assigned_profile_id?: string | null;
}
// Función maestra para enviar las alertas en bloque a la API de Expo
async function enviarNotificacionInvitacionExpo(tokens: string[], tituloObra: string) {
  if (tokens.length === 0) return;
  try {
    const mensajes = tokens.map(token => ({
      to: token,
      title: '¡Nueva Invitación a Proyecto! 🎭',
      body: `Has sido seleccionado para formar parte del elenco de "${tituloObra}". Revisa tus invitaciones.`,
      sound: 'default',
      badge: 1,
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
    console.log(`🚀 Notificación de invitación enviada a ${tokens.length} actores.`);
  } catch (error) {
    console.error('Error de red al enviar invitación a Expo:', error);
  }
}

    
export const useProjectForm = (initialProjectId?: string) => {
    const [formData, setFormData] = useState({
        id: initialProjectId || null, 
        title: '',
        description: '',
        start_date: '',
        end_date: '',
        tentative_time:'',
        location:'',
        script_url: '',
        dias_funcion: [] as string[],
        status: 'Activo',
        theme_color: '#7C3AED',
        personajes: [] as Personaje[],
        equipo_produccion: [] as MiembroEquipo[],
    });

    const [archivoFisico, setArchivoFisico] = useState<DocumentPicker.DocumentPickerAsset | null>(null);

    // 1. Cargar datos para edición
    const cargarDatosParaEditar = async (id: string) => {
        const { data, error } = await supabase
            .from('projects')
            .select('*, project_characters(*, profiles:assigned_profile_id(username))')
            .eq('id', id)
            .single();

        if (data && !error) {
        const personajesFormateados = (data.project_characters || []).map((char: any) => {
            const fotoPerfil = char.profiles?.avatar_url || 'assets/images/Logo_adaptativo.jpg';

            return {
                ...char,
                actor_dessigned: char.profiles?.username || '',
                actor_avatar_url: char.profiles?.avatar_url || ''
                };
            });
                setFormData({
                    ...data,
                    personajes: personajesFormateados,
                    equipo_produccion: data.equipo_produccion || [],
                    tentative_time: data.tentative_time ?? '',
                    location: data.location ?? '',

                });
            }
        };

const guardarProyectoEnBaseDeDatos = async () => {
    try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) throw new Error("Debes estar logueado.");

        const esEdicion = !!formData.id;
        let projectId = formData.id;
        let scriptPathFinal = formData.script_url;

        // ==========================================
        // SUBIR SCRIPT PRIMERO (SI EXISTE ARCHIVO NUEVO)
        // ==========================================

        if (archivoFisico) {

            const filePath = projectId 
                ? `${projectId}/${archivoFisico.name}`
                : `${user.id}/${Date.now()}_${archivoFisico.name}`;

            const response = await fetch(archivoFisico.uri);
            const arrayBuffer = await response.arrayBuffer();

            const { error: uploadError } = await supabase.storage
                .from('project_scripts')
                .upload(filePath, arrayBuffer, {
                    contentType: archivoFisico.mimeType || 'application/pdf',
                    upsert: true
                });

            if (uploadError) throw uploadError;
            scriptPathFinal = filePath; 
        }

        // ==========================================
        // CÁLCULO EN TIEMPO REAL DEL ESTADO (Evita asincronía)
        // ==========================================
        const hoy = new Date();
        hoy.setHours(0, 0, 0, 0);
        
        // Evitamos desfases de zona horaria forzando formato ISO local
        const fechaClausura = formData.end_date ? new Date(formData.end_date + 'T00:00:00') : null;
        const estadoReal = (fechaClausura && fechaClausura < hoy) ? 'Inactivo' : 'Activo';

        // ==========================================
        // PAYLOAD UNIFICADO (Sin valores nulos accidentales)
        // ==========================================
        const payload = {
            title: formData.title,
            description: formData.description,
            start_date: formData.start_date,
            end_date: formData.end_date,
            dias_funcion: formData.dias_funcion,
            theme_color: formData.theme_color,
            status: estadoReal, 
            founder_id: user.id,
            tentative_time: formData.tentative_time?.trim() || null, 
            location: formData.location?.trim() || null,  
            script_url: scriptPathFinal,
        };

        if (esEdicion) {
            const { error } = await supabase
                .from('projects')
                .update(payload)
                .eq('id', projectId);
            if (error) throw error;
        } else {
            const { data, error } = await supabase
                .from('projects')
                .insert([payload])
                .select()
                .single();
            if (error) throw error;
            projectId = data.id;
        }

        // 4. Sincronizar Personajes
        if (projectId) {

            // 1. Obtener invitaciones existentes para saber a quién YA invitamos antes
            const { data: invitacionesPrevias } = await supabase
                .from('project_invitations')
                .select('receiver_id')
                .eq('project_id', projectId);

            const idsInvitadosPreviamente = new Set(invitacionesPrevias?.map(inv => inv.receiver_id) || []);

            // Eliminamos los registros anteriores para evitar duplicados en la edición
            await supabase.from('project_characters').delete().eq('project_id', projectId);
            
            if (formData.personajes.length > 0) {
                const personajesParaInsertar = formData.personajes.map((p: any) => {

                    // Extraer la descripción limpiando espacios o asegurar un string vacío si viene undefined
                    const descripcionLimpia = typeof p.description === 'string' 
                        ? p.description.trim() 
                        : (p.description ?? '');

                    return {
                        project_id: projectId,
                        character_name: p.character_name?.trim(),
                        description: descripcionLimpia, 
                        image_ref_url: p.image_ref_url || '',
                        video_ref_url: p.video_ref_url || '',
                        assigned_profile_id: p.assigned_profile_id || null,
                        invitation_status: p.assigned_profile_id ? 'Pendiente' : null
                    };
                });
                
                const { error: charError } = await supabase.from('project_characters').insert(personajesParaInsertar);
                if (charError) throw charError;
            }
        }

        // 4.5 Crear Invitaciones en 'project_invitations'
       if (projectId && formData.personajes.length > 0) {
    // FILTRAR: Solo personajes que tengan un perfil asignado Y que NO sean el propio creador/director
    const personajesParaInvitar = formData.personajes.filter(
        (p: any) => p.assigned_profile_id && p.assigned_profile_id !== user.id
    );

    if (personajesParaInvitar.length > 0) {
        const invitacionesParaInsertar = personajesParaInvitar.map((p: any) => ({
            project_id: projectId,
            sender_id: user.id,
            receiver_id: p.assigned_profile_id,
            role: 'Actor',
            status: 'pending',
            character_data: { 
                character_name: p.character_name,
                description: p.description || '' 
            } 
        }));

        const { error: inviteError } = await supabase.from('project_invitations').insert(invitacionesParaInsertar);
        if (inviteError) throw inviteError;
        
        try {
            // Aquí ya vienen limpios de directores gracias al filtro superior
            const idsActoresInvitados = personajesParaInvitar.map((p: any) => p.assigned_profile_id);

            if (idsActoresInvitados.length > 0) {
                const { data: perfilesActores } = await supabase
                    .from('profiles')
                    .select('push_token')
                    .in('id', idsActoresInvitados);

                if (perfilesActores) {
                    const tokensValidos = perfilesActores
                        .map(p => p.push_token)
                        .filter(token => token !== null && token !== undefined && token !== '');

                    if (tokensValidos.length > 0) {
                        await enviarNotificacionInvitacionExpo(tokensValidos, formData.title);
                    }
                }
            }
        } catch (pushErr) {
            console.error('Error al procesar notificación de invitación:', pushErr);
        }
    }
}

        // Retornamos también el estado real por si la vista necesita procesarlo
        return { success: true, projectId, estadoReal };
    } catch (error: any) {
        console.error("Error al guardar en Supabase:", error);
        GlobalAlertRef.show({
            title: 'Error de Guardado',
            message: 'No se pudieron sincronizar los datos logísticos de la obra.',
            type: 'error'
        });
        return { success: false };
    }
};


    const pickDocument = async () => {
        try {
            const result = await DocumentPicker.getDocumentAsync({
                type: [
                    'application/pdf',
                    'application/msword',
                    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
                ],
                copyToCacheDirectory: true
            });
            if (!result.canceled) {
                setFormData(prev => ({
                    ...prev,
                    script_url: result.assets[0].name
                }));
                setArchivoFisico(result.assets[0]); 
                return result.assets[0];
            }
        } catch (err) {
            console.error("Error al seleccionar documento:", err);
        }
    };


const asignarDirectorComoActor = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
        // Obtenemos el perfil para el nombre de usuario
        const { data: perfil } = await supabase
            .from('profiles')
            .select('username')
            .eq('id', user.id)
            .single();

        setNuevoChar({
            ...nuevoChar,
            actor_dessigned: perfil?.username || 'Yo',
            assigned_profile_id: user.id
        });
    }
};

//busqueda de usuarios
    const [busquedaActores, setBusquedaActores] = useState<UserProfile[]>([]);
    const [buscando, setBuscando] = useState(false);

    const buscarActorEnBaseDeDatos = async (texto: string) => {
        if (texto.length < 2) {
            setBusquedaActores([]);
            return;
        }

        const { data: { user } } = await supabase.auth.getUser();
        setBuscando(true);
        // Buscar en la tabla de perfiles
        const { data, error } = await supabase
            .from('profiles')
            .select('id, username, full_name, avatar_url')
            .ilike('username', `%${texto}%`)
            .neq('id', user?.id)
            .limit(5);

        if (!error && data) {
            setBusquedaActores(data as UserProfile[]);
        }
        setBuscando(false);
    };
    
    // 1. Estados del Formulario

    const [nuevoChar, setNuevoChar] = useState({
        character_name: '',
        description: '',
        image_ref_url: '',
        video_ref_url: '',
        actor_dessigned: '',
        assigned_profile_id: null as string | null,
    });

    const [nuevoMiembro, setNuevoMiembro] = useState({
        username: '',
        role: '',
        assigned_profile_id: null as string | null,
    });

    // 2. Funciones de Lógica de Personajes
    const agregarPersonajeALista = (character_data?: any) => {
        if (nuevoChar.character_name.trim() === '') return false;
        setFormData(prev => ({
            ...prev,
            personajes: [...prev.personajes, { ...nuevoChar }]
        }));
        setNuevoChar({
            character_name: '',
            description: '',
            image_ref_url: '',
            video_ref_url: '',
            actor_dessigned: '',
            assigned_profile_id: null,
        });
        return true;
    };

    const editarPersonaje = (index: number, personajeActualizado: any) => {
        const nuevosPersonajes = [...formData.personajes];
        nuevosPersonajes[index] = personajeActualizado;
        setFormData({ ...formData, personajes: nuevosPersonajes });
    };

    const eliminarMiembroEquipo = (index: number) => {
        const nuevoEquipo = formData.equipo_produccion.filter((_, i) => i !== index);
        setFormData({ ...formData, equipo_produccion: nuevoEquipo });
    };

    const editarMiembroEquipo = (index: number, miembroActualizado: any) => {
        const nuevoEquipo = [...formData.equipo_produccion];
        nuevoEquipo[index] = miembroActualizado;
        setFormData({ ...formData, equipo_produccion: nuevoEquipo });
    };

    const eliminarPersonaje = (index: number) => {
        setFormData(prev => ({
            ...prev,
            personajes: prev.personajes.filter((_, i) => i !== index)
        }));
    };

    // 3. Funciones de Lógica de Equipo/Fechas
    const toggleDia = (dia: string) => {
        setFormData(prev => ({
            ...prev,
            dias_funcion: prev.dias_funcion.includes(dia)
                ? prev.dias_funcion.filter(d => d !== dia)
                : [...prev.dias_funcion, dia]
        }));
    };

    const agregarMiembroEquipo = (memberData?: any) => {
        if (nuevoMiembro.username.trim() === '') return false;
        setFormData(prev => ({
            ...prev,
            equipo_produccion: [...prev.equipo_produccion, { ...nuevoMiembro }]
        }));
        setNuevoMiembro({ username: '', role: '', assigned_profile_id: null });
        return true;
    };

    // 4. Función Reiniciar (Cancelar Producción)
    const resetForm = () => {
        setFormData({
            id: '',
            title: '',
            description: '',
            script_url: '',
            start_date: '',
            end_date: '',
            dias_funcion: [],
            equipo_produccion: [],
            status: 'Activo',
            personajes: [],
            theme_color: '#7C3AED',
            tentative_time:'',
            location:''
        });
    };

    return {
        formData,
        setFormData,
        nuevoChar,
        setNuevoChar,
        nuevoMiembro,
        setNuevoMiembro,
        agregarPersonajeALista,
        eliminarPersonaje,
        toggleDia,
        agregarMiembroEquipo,
        resetForm,
        pickDocument,
        busquedaActores,
        buscando,
        buscarActorEnBaseDeDatos,
        setBusquedaActores,
        guardarProyectoEnBaseDeDatos,
        cargarDatosParaEditar,
        editarMiembroEquipo,
        eliminarMiembroEquipo,
        editarPersonaje
        
    };
};

export default useProjectForm;