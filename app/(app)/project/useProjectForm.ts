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
    id?: string;
    character_name: string;
    description?: string;
    image_ref_url?: string;
    video_ref_url?: string;
    assigned_profile_id?: string | null;
    actor_dessigned?: string; 
    invitation_status?: string | null;
    actor_avatar_url: string;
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
            .select('*, project_characters(*, profiles:assigned_profile_id(username, avatar_url))')
            .eq('id', id)
            .single();

        if (data && !error) {
            const personajesFormateados = (data.project_characters || []).map((char: any) => {
                return {
                    id: char.id,
                    character_name: char.character_name,
                    description: char.description,
                    image_ref_url: char.image_ref_url,
                    video_ref_url: char.video_ref_url,
                    assigned_profile_id: char.assigned_profile_id,
                    invitation_status: char.invitation_status,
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

            // Subir script si existe archivo nuevo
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

            const hoy = new Date();
            hoy.setHours(0, 0, 0, 0);
            
            const fechaClausura = formData.end_date ? new Date(formData.end_date + 'T00:00:00') : null;
            const estadoReal = (fechaClausura && fechaClausura < hoy) ? 'Inactivo' : 'Activo';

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

            // ==========================================
            // 4. Sincronizar Personajes Sin Duplicados
            // ==========================================
            if (projectId) {
                const { data: personajesExistentes } = await supabase
                    .from('project_characters')
                    .select('id, assigned_profile_id, invitation_status')
                    .eq('project_id', projectId);

                const mapaExistentes = new Map(personajesExistentes?.map(c => [c.id, c]) || []);

                // Limpieza de eliminados
                const idsFormulario = new Set(formData.personajes.map((p: any) => p.id).filter(Boolean));
                const idsParaEliminar = (personajesExistentes || [])
                    .map(c => c.id)
                    .filter(id => !idsFormulario.has(id));

                if (idsParaEliminar.length > 0) {
                    await supabase.from('project_characters').delete().in('id', idsParaEliminar);
                    
                    const usuariosBorrados = (personajesExistentes || [])
                        .filter(c => idsParaEliminar.includes(c.id))
                        .map(c => c.assigned_profile_id)
                        .filter(Boolean);

                    if (usuariosBorrados.length > 0) {
                        await supabase
                            .from('project_invitations')
                            .delete()
                            .eq('project_id', projectId)
                            .in('receiver_id', usuariosBorrados);
                    }
                }

                if (formData.personajes.length > 0) {
                    const personajesParaInsertar = formData.personajes.map((p: any) => {
                        const descripcionLimpia = typeof p.description === 'string' ? p.description.trim() : (p.description ?? '');
                        const previo = p.id ? mapaExistentes.get(p.id) : null;
                        
                        let nuevoEstadoInvitacion = p.assigned_profile_id ? 'Pendiente' : null;
                        if (previo && previo.assigned_profile_id === p.assigned_profile_id) {
                            nuevoEstadoInvitacion = previo.invitation_status;
                        }

                        const personajePayload: any = {
                            project_id: projectId,
                            character_name: p.character_name?.trim(),
                            description: descripcionLimpia, 
                            image_ref_url: p.image_ref_url || '',
                            video_ref_url: p.video_ref_url || '',
                            assigned_profile_id: p.assigned_profile_id || null,
                            invitation_status: nuevoEstadoInvitacion
                        };

                        // CONTROL DE DUPLICADOS: Solo inyectar ID si es un UUID válido de la base de datos
                        if (p.id && typeof p.id === 'string' && p.id.trim() !== '') {
                            personajePayload.id = p.id;
                        }

                        return personajePayload;
                    });

                    const { data: personajesGuardados, error: charError } = await supabase
                        .from('project_characters')
                        .upsert(personajesParaInsertar)
                        .select();
                        
                    if (charError) throw charError;

                    // IMPORTANTE: Actualizar el estado local con los IDs reales generados por Supabase
                    if (personajesGuardados) {
                        const personajesActualizadosConId = formData.personajes.map((pLocal: any) => {
                            if (pLocal.id) return pLocal; // Si ya tenía ID, dejar igual
                            
                            // Buscar el registro insertado correspondiente por nombre del personaje
                            const remoto = personajesGuardados.find(
                                (pRemoto: any) => pRemoto.character_name === pLocal.character_name?.trim()
                            );
                            return remoto ? { ...pLocal, id: remoto.id } : pLocal;
                        });
                        
                        // Mutar silenciosamente o preparar para actualizar el formulario al final
                        formData.personajes = personajesActualizadosConId;
                    }
                }
            }

            // ==========================================
            // 4.5 Sincronizar Invitaciones Coherentes
            // ==========================================
            if (projectId && formData.personajes.length > 0) {
                const personajesParaInvitar = formData.personajes.filter(
                    (p: any) => p.assigned_profile_id && p.assigned_profile_id !== user.id
                );

                if (personajesParaInvitar.length > 0) {
                    const { data: invitacionesExistentes } = await supabase
                        .from('project_invitations')
                        .select('receiver_id, status')
                        .eq('project_id', projectId);

                    const mapaInvitaciones = new Map(invitacionesExistentes?.map(i => [i.receiver_id, i.status]) || []);

                    const invitacionesParaUpsert = personajesParaInvitar.map((p: any) => {
                        const estadoActual = mapaInvitaciones.get(p.assigned_profile_id);
                        return {
                            project_id: projectId,
                            sender_id: user.id,
                            receiver_id: p.assigned_profile_id,
                            role: 'Actor',
                            status: estadoActual || 'pending', 
                            character_data: { 
                                character_name: p.character_name,
                                description: p.description || '' 
                            } 
                        };
                    });

                    const { error: inviteError } = await supabase
                        .from('project_invitations')
                        .upsert(invitacionesParaUpsert, { onConflict: 'project_id, receiver_id' }); 
                    
                    if (inviteError) {
                        // Respaldo manual limpio para mitigar el WARN si no hay índice único compuesto
                        for (const inv of invitacionesParaUpsert) {
                            if (!mapaInvitaciones.has(inv.receiver_id)) {
                                await supabase.from('project_invitations').insert([inv]);
                            }
                        }
                    }
                    
                    // Envío de Notificaciones Push
                    try {
                        const idsActoresNuevos = personajesParaInvitar
                            .filter((p: any) => !mapaInvitaciones.has(p.assigned_profile_id))
                            .map((p: any) => p.assigned_profile_id);

                        if (idsActoresNuevos.length > 0) {
                            const { data: perfilesActores } = await supabase
                                .from('profiles')
                                .select('push_token')
                                .in('id', idsActoresNuevos);

                            if (perfilesActores) {
                                const tokensValidos = perfilesActores
                                    .map(p => p.push_token)
                                    .filter(token => !!token);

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

            // ==========================================
            // 4.7 Sincronizar Equipo de Producción (production_team)
            // ==========================================
            if (projectId && formData.equipo_produccion.length > 0) {
                // 1. Obtener los miembros que ya están en la base de datos para este proyecto
                const { data: miembrosExistentes } = await supabase
                    .from('production_team')
                    .select('id, user_id, username')
                    .eq('project_id', projectId);

                const mapaMiembrosExistentes = new Map(miembrosExistentes?.map(m => [m.user_id, m.id]) || []);

                // 2. Filtrar los del formulario que sí tienen un perfil de usuario asignado (UUID válido)
                const miembrosConPerfil = formData.equipo_produccion.filter(
                    (m: any) => m.assigned_profile_id
                );

                if (miembrosConPerfil.length > 0) {
                    const equipoParaUpsert = miembrosConPerfil.map((m: any) => {
                        const payloadMiembro: any = {
                            project_id: projectId,
                            user_id: m.assigned_profile_id,
                            username: m.username,
                            role: m.role || 'Staff'
                        };

                        // Si ya existía este usuario en el equipo, le asignamos su ID para que haga un UPDATE en vez de duplicar
                        const idExistente = mapaMiembrosExistentes.get(m.assigned_profile_id);
                        if (idExistente) {
                            payloadMiembro.id = idExistente;
                        }

                        return payloadMiembro;
                    });

                    // Insertamos o actualizamos en bloque
                    const { error: teamSyncError } = await supabase
                        .from('production_team')
                        .upsert(equipoParaUpsert, { onConflict: 'id' });

                    if (teamSyncError) {
                        console.error("❌ Error al sincronizar production_team:", teamSyncError);
                    } else {
                        console.log(`🚀 Sincronizados ${equipoParaUpsert.length} miembros en production_team.`);
                    }
                }
            }

            // Sincronizar el estado del componente para reflejar los IDs nuevos creados
            setFormData(prev => ({ ...prev, id: projectId, personajes: formData.personajes }));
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

    const [busquedaActores, setBusquedaActores] = useState<UserProfile[]>([]);
    const [buscando, setBuscando] = useState(false);

    const buscarActorEnBaseDeDatos = async (texto: string) => {
        if (texto.length < 2) {
            setBusquedaActores([]);
            return;
        }

        const { data: { user } } = await supabase.auth.getUser();
        setBuscando(true);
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
    
    const [nuevoChar, setNuevoChar] = useState({
        character_name: '',
        description: '',
        image_ref_url: '',
        video_ref_url: '',
        actor_dessigned: '',
        assigned_profile_id: null as string | null,
        actor_avatar_url: ''
    });

    const [nuevoMiembro, setNuevoMiembro] = useState({
        username: '',
        role: '',
        assigned_profile_id: null as string | null,
    });

    const agregarPersonajeALista = (character_data?: any) => {
        if (nuevoChar.character_name.trim() === '') return false;
        
        // Agregar el personaje asegurándose de NO incluir la propiedad "id" vacía o corrupta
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
            actor_avatar_url: '',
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