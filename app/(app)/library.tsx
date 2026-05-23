import { GlobalAlertRef } from '@/src/components/GlobalAlert';
import Typewriter from '@/src/components/Typewriter';
import { supabase } from '@/src/lib/supabase';
import { Ionicons } from '@expo/vector-icons';
import { File, Paths } from 'expo-file-system';
import * as FileSystemLegacy from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import * as Sharing from 'expo-sharing';
import * as WebBrowser from 'expo-web-browser';
import React, { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    FlatList,
    Image,
    Linking,
    Modal,
    Platform,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    useColorScheme,
    View
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function LibraryScreen() {
    const insets = useSafeAreaInsets();
    const [scripts, setScripts] = useState<any[]>([]);
    const [filteredScripts, setFilteredScripts] = useState<any[]>([]);
    const [searchQuery, setSearchQuery] = useState('');
    const [loading, setLoading] = useState(true);
    const isDark = useColorScheme() === 'dark';

    // Estados para el modal de detalles de la obra
    const [selectedProject, setSelectedProject] = useState<any | null>(null);
    const [currentUserId, setCurrentUserId] = useState<string | null>(null);

 const fetchScripts = async () => {
    setLoading(true);
    try {
        const { data: { user } } = await supabase.auth.getUser();
        const uid = user?.id || null;
        if (uid) setCurrentUserId(uid);

        if (!uid) {
            setScripts([]);
            setFilteredScripts([]);
            return;
        }

        // 1. Ejecutamos ambas búsquedas en paralelo para optimizar tiempo
        const [charactersResponse, ownerResponse] = await Promise.all([
            supabase
                .from('project_characters')
                .select('project_id')
                .eq('assigned_profile_id', uid),
            supabase
                .from('projects')
                .select('id')
                .eq('founder_id', uid) // <--- Cambia 'owner_id' por tu columna de creador/fundador
        ]);

        if (charactersResponse.error) throw charactersResponse.error;
        if (ownerResponse.error) throw ownerResponse.error;

        // 2. Extraemos los IDs de ambas consultas
        const characterProjectIds = charactersResponse.data?.map(p => p.project_id) || [];
        const ownerProjectIds = ownerResponse.data?.map(p => p.id) || [];

        // 3. Unimos los arreglos y eliminamos duplicados usando un Set
        const combinedIds = Array.from(new Set([...characterProjectIds, ...ownerProjectIds]));

        if (combinedIds.length === 0) {
            setScripts([]);
            setFilteredScripts([]);
            return;
        }

        // 4. Traemos esos proyectos con el ELENCO COMPLETO utilizando la lista combinada
        const { data, error } = await supabase
            .from('projects')
            .select(`
                id, 
                title, 
                script_url, 
                theme_color, 
                project_characters (
                    id,
                    character_name, 
                    description,
                    assigned_profile_id,
                    image_ref_url,
                    video_ref_url,
                    profiles (
                        username,
                        avatar_url
                    )
                )
            `)
            .eq('status', 'Activo')
            .not('script_url', 'is', null)
            .in('id', combinedIds); // <--- Ahora filtra por ambos criterios

        if (error) throw error;

        const scriptsFormateados = (data || []).map(project => {
            let listaPersonajes = (project.project_characters || []).map((char: any) => ({
                character_name: char.character_name,
                description: char.description,
                assigned_profile_id: char.assigned_profile_id,
                image_ref_url: char.image_ref_url,
                video_ref_url: char.video_ref_url,
                username: char.profiles?.username || 'Sin asignar',
                avatar_url: char.profiles?.avatar_url || null
            }));

            // Ordenar: Tus papeles primero, luego los demás miembros del reparto
            if (uid) {
                listaPersonajes.sort((a, b) => {
                    const esUsuarioA = String(a.assigned_profile_id) === String(uid);
                    const esUsuarioB = String(b.assigned_profile_id) === String(uid);

                    if (esUsuarioA && !esUsuarioB) return -1;
                    if (!esUsuarioA && esUsuarioB) return 1;
                    return 0;
                });
            }

            return {
                ...project,
                personajes: listaPersonajes
            };
        });

        setScripts(scriptsFormateados);
        setFilteredScripts(scriptsFormateados);
    } catch (error) {
        console.error("Error en Biblioteca:", error);
    } finally {
        setLoading(false);
    }
};


    useEffect(() => { fetchScripts(); }, []);

    useEffect(() => {
        const filtered = scripts.filter(item => 
            item.title.toLowerCase().includes(searchQuery.toLowerCase())
        );
        setFilteredScripts(filtered);
    }, [searchQuery, scripts]);

    // Manejador de enlaces externos con Advertencia de Salida
    const manejarEnlaceExterno = (url: string) => {
        if (!url) return;

        let urlValida = url.trim();

        // Validamos y formateamos el protocolo
        if (!urlValida.startsWith('http://') && !urlValida.startsWith('https://') && !urlValida.includes('.')) {
            const { data } = supabase.storage.from('project_scripts').getPublicUrl(urlValida);
            urlValida = data.publicUrl;
        } else if (!urlValida.startsWith('http://') && !urlValida.startsWith('https://')) {
            urlValida = `https://${urlValida}`;
        }

        GlobalAlertRef.show({
            title: 'Saldrás de la aplicación',
            message: '¿Estás seguro de que quieres abrir este enlace fuera de StageBook?',
            type: 'warning',
            buttons: [
                { 
                    text: 'Cancelar', 
                    style: 'cancel' 
                },
                { 
                    text: 'Abrir enlace', 
                    style: 'destructive', 
                    onPress: async () => {
                        try {
                            await Linking.openURL(urlValida);
                        } catch (linkingError) {
                            console.warn("Linking falló, usando WebBrowser como respaldo:", linkingError);
                            try {
                                await WebBrowser.openBrowserAsync(urlValida);
                            } catch (browserError) {
                                console.error("Ambos métodos fallaron de manera absoluta:", browserError);
                                GlobalAlertRef.show({
                                    title: 'Error de apertura',
                                    message: 'No se pudo abrir el enlace de manera externa.',
                                    type: 'error'
                                });
                            }
                        }
                    } 
                }
            ]
        });
    };

    const descargarLibreto = async (scriptPath: string) => {
        const { data } = supabase.storage.from('project_scripts').getPublicUrl(scriptPath);
        manejarEnlaceExterno(data.publicUrl);
    };

const abrirVisorExterno = async (scriptPath: string, title: string) => {
    try {
        setLoading(true);
        setSelectedProject(null);

        const { data } = supabase.storage
            .from('project_scripts')
            .getPublicUrl(scriptPath);

        const urlOriginal = data.publicUrl;

        const extension = scriptPath.split('.').pop() || 'pdf';
        const nombreLimpio = title.replace(/[^a-zA-Z0-9]/g, '_');

        const archivoLocal = new File(
            Paths.cache,
            `${nombreLimpio}.${extension}`
        );

        // Descargar si no existe
        if (!archivoLocal.exists) {
            await File.downloadFileAsync(urlOriginal, archivoLocal);
        }

        // MIME TYPE
      let mimeType = 'application/pdf';

if (extension === 'docx') {
    mimeType =
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
}

if (extension === 'doc') {
    mimeType = 'application/msword';
}

if (Platform.OS === 'android') {

    const contentUri = await FileSystemLegacy.getContentUriAsync(
        archivoLocal.uri
    );

    await IntentLauncher.startActivityAsync(
        'android.intent.action.VIEW',
        {
            data: contentUri,
            flags: 268435457,
            type: mimeType,
        }
    );

} else {

    // iPhone / otros
    await Sharing.shareAsync(archivoLocal.uri, {
        mimeType,
        dialogTitle: `Abrir libreto: ${title}`,
    });

}

    } catch (error) {
        console.error("Error:", error);

        GlobalAlertRef.show({
            title: 'Error',
            message: 'No se pudo abrir el documento.',
            type: 'error'
        });

    } finally {
        setLoading(false);
    }
};
    
    const dynamicBg = isDark ? '#121212' : '#dedede';
    const cardBg = isDark ? '#1e1e1e' : '#fff'; 
    const dynamicText = isDark ? '#fff' : '#000';
    const secondaryText = isDark ? '#a1a1aa' : '#52525b';
    const borderCol = isDark ? '#27272a' : '#e4e4e7';
    const titles = isDark ? '#cc00ff' : '#9c0000';
    const typewriter = isDark ? '#ded1b8' : '#776837';

    const renderItem = ({ item }: { item: any }) => (
        <TouchableOpacity 
            onPress={() => setSelectedProject(item)} 
            style={[styles.card, { backgroundColor: cardBg }]}
        >
            <View style={[styles.iconContainer, { backgroundColor: (item.theme_color || '#dc2626') + '20' }]}>
                <Ionicons name="document-text" size={24} color={item.theme_color || '#dc2626'} />
            </View>
            
            <View style={styles.cardInfo}>
                <Text style={[styles.title, { color: dynamicText }]}>{item.title}</Text>
                <Text style={styles.subtitle} numberOfLines={1}>{item.script_url}</Text>
            </View>

            <TouchableOpacity 
                onPress={() => descargarLibreto(item.script_url)}
                style={styles.downloadBtn}
            >
                <Ionicons name="download-outline" size={22} color="#dc2626" />
            </TouchableOpacity>
        </TouchableOpacity>
    );

    return (
        <View style={[styles.container, { backgroundColor: dynamicBg }]}>
            <View style={[styles.headerWrapper, { paddingTop: insets.top + 10 }]}>
                <Typewriter text="BIBLIOTECA" speed={80} style={[styles.headerTitle, { color: typewriter }]} />
            </View>

            <View style={styles.header}>
                <Text style={[styles.headerTitle, { color: titles }]}>Tus libretos</Text>
                <View style={[styles.searchContainer, { backgroundColor: isDark ? '#1e1e1e' : '#eee' }]}>
                    <Ionicons name="search" size={20} color="#888" />
                    <TextInput
                        style={[styles.searchInput, { color: dynamicText }]}
                        placeholder="Buscar por título..."
                        placeholderTextColor="#888"
                        value={searchQuery}
                        onChangeText={setSearchQuery}
                    />
                </View>
            </View>

            {loading && (
                <View style={styles.loaderContainer}>
                    <ActivityIndicator size="large" color="#dc2626" />
                </View>
            )}

            <FlatList
                data={filteredScripts}
                keyExtractor={(item) => item.id}
                renderItem={renderItem}
                contentContainerStyle={{ padding: 20 }}
                refreshControl={<RefreshControl refreshing={loading} onRefresh={fetchScripts} tintColor="#dc2626" />}
                ListEmptyComponent={<Text style={styles.emptyText}>No hay libretos activos.</Text>}
            />

            {/* MODAL DETALLES DEL PROYECTO Y PERSONAJES */}
                <Modal visible={!!selectedProject} animationType="fade" transparent={true}>
                    <View style={styles.modalOverlay}>
                        <View style={[styles.infoModalContainer, { backgroundColor: cardBg, borderColor: borderCol }]}>
                            
                            <View style={styles.infoModalHeader}>
                                <Text style={[styles.infoModalTitle, { color: dynamicText }]}>
                                    {selectedProject?.title}
                                </Text>
                                <TouchableOpacity onPress={() => setSelectedProject(null)} style={styles.infoCloseBtn}>
                                    <Ionicons name="close-circle" size={26} color={secondaryText} />
                                </TouchableOpacity>
                            </View>

                            {selectedProject?.personajes && currentUserId && !selectedProject.personajes.some((char: any) => String(char.assigned_profile_id) === String(currentUserId)) && (
                                <View style={[styles.warningBanner, { backgroundColor: '#dc262620', borderColor: '#dc2626' }]}>
                                    <Ionicons name="alert-circle-outline" size={18} color="#dc2626" />
                                    <Text style={[styles.warningBannerText, { color: isDark ? '#ff6b6b' : '#9c0000' }]}>
                                        No apareces en el elenco de esta producción o tu invitación está pendiente.
                                    </Text>
                                </View>
                            )}

                        <Text style={[styles.infoSectionLabel, { color: selectedProject?.theme_color || '#dc2626', marginTop: 5 }]}>
                            ELENCO Y REPARTO
                        </Text>

                        <ScrollView style={styles.charactersScroll} contentContainerStyle={{ paddingBottom: 15 }}>
                            {selectedProject?.personajes && selectedProject.personajes.length > 0 ? (
                                selectedProject.personajes.map((char: any, index: number) => {
                                    const esMiPapel = char.assigned_profile_id === currentUserId;

                                    return (
                                        <View 
                                            key={index} 
                                            style={[
                                                styles.infoCharCard, 
                                                { borderColor: borderCol },
                                                esMiPapel && { backgroundColor: (selectedProject?.theme_color || '#7C3AED') + '15', borderRadius: 12 }
                                            ]}
                                        >
                                            <View style={styles.avatarContainer}>
                                                {char.avatar_url ? (
                                                    <Image source={{ uri: char.avatar_url }} style={styles.avatarImage} />
                                                ) : (
                                                    <View style={[styles.avatarPlaceholder, { backgroundColor: isDark ? '#27272a' : '#e4e4e7' }]}>
                                                        <Ionicons name="person" size={16} color={secondaryText} />
                                                    </View>
                                                )}
                                            </View>

                                            <View style={styles.charDetails}>
                                                <View style={styles.charMetaRow}>
                                                    <Text style={[styles.charUsername, { color: dynamicText }]}>
                                                        @{char.username}
                                                    </Text>
                                                    {esMiPapel && (
                                                        <Text style={[styles.myRoleTag, { color: selectedProject?.theme_color || '#7C3AED' }]}>
                                                            (Tu papel) ✨
                                                        </Text>
                                                    )}
                                                </View>
                                                
                                                <Text style={[styles.charRoleName, { color: secondaryText }]}>
                                                    Interpreta a: <Text style={{ fontWeight: 'bold', color: dynamicText }}>{char.character_name}</Text>
                                                </Text>

                                                {esMiPapel && char.description ? (
                                                    <Text style={[styles.charDescriptionText, { color: secondaryText }]}>
                                                        {char.description}
                                                    </Text>
                                                ) : null}

                                                {esMiPapel && (char.image_ref_url || char.video_ref_url) ? (
                                                    <View style={styles.referencesRow}>
                                                        {char.image_ref_url ? (
                                                            <TouchableOpacity 
                                                                style={[styles.refChip, { backgroundColor: isDark ? '#27272a' : '#f4f4f5' }]}
                                                                onPress={() => manejarEnlaceExterno(char.image_ref_url)}
                                                            >
                                                                <Ionicons name="image-outline" size={14} color="#7C3AED" />
                                                                <Text style={[styles.refChipText, { color: dynamicText }]}>Imagen ref.</Text>
                                                            </TouchableOpacity>
                                                        ) : null}

                                                        {char.video_ref_url ? (
                                                            <TouchableOpacity 
                                                                style={[styles.refChip, { backgroundColor: isDark ? '#27272a' : '#f4f4f5' }]}
                                                                onPress={() => manejarEnlaceExterno(char.video_ref_url)}
                                                            >
                                                                <Ionicons name="videocam-outline" size={14} color="#dc2626" />
                                                                <Text style={[styles.refChipText, { color: dynamicText }]}>Video ref.</Text>
                                                            </TouchableOpacity>
                                                        ) : null}
                                                    </View>
                                                ) : null}
                                            </View>
                                        </View>
                                    );
                                })
                            ) : (
                                <Text style={[styles.emptyText, { marginTop: 20 }]}>No hay personajes registrados.</Text>
                            )}
                        </ScrollView>

                        {/* MODAL ACCIONES / MENSAJE DE ESPERA */}
                        {selectedProject?.script_url ? (
                            <View style={styles.infoActionContainer}>
                                <TouchableOpacity 
                                    style={[styles.actionBtn, { backgroundColor: selectedProject?.theme_color || '#7C3AED' }]}
                                    onPress={() => abrirVisorExterno(selectedProject.script_url, selectedProject.title)}
                                >
                                    <Ionicons name="book-outline" size={18} color="#fff" />
                                    <Text style={styles.actionBtnText}>VER TEXTO</Text>
                                </TouchableOpacity>

                                <TouchableOpacity 
                                    style={[styles.actionBtn, styles.actionBtnOutline, { borderColor: borderCol }]}
                                    onPress={() => descargarLibreto(selectedProject.script_url)}
                                >
                                    <Ionicons name="download-outline" size={18} color="#dc2626" />
                                    <Text style={[styles.actionBtnText, { color: '#dc2626' }]}>DESCARGAR</Text>
                                </TouchableOpacity>
                            </View>
                        ) : (
                            <View style={[styles.noScriptBanner, { backgroundColor: isDark ? '#1e1e1e' : '#f4f4f5', borderColor: borderCol }]}>
                                <Ionicons 
                                    name="document-lock-outline" 
                                    size={25} 
                                    color="red" 
                                    style={{ marginLeft: 25}} 
                                />
                                <Text style={[styles.noScriptText, { color: secondaryText }]}>
                                    El director no ha subido un guion todavía.
                                </Text>
                            </View>
                        )}

                    </View>
                </View>
            </Modal>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1 },
    header: { padding: 20, paddingTop: 10 },
    headerTitle: { fontSize: 28, fontWeight: 'bold', marginBottom: 15 },
    searchContainer: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 15, height: 45, borderRadius: 12 },
    searchInput: { flex: 1, marginLeft: 10, fontSize: 16 },
    card: { flexDirection: 'row', alignItems: 'center', marginBottom: 12, borderRadius: 16, padding: 16, elevation: 2 },
    iconContainer: { padding: 10, borderRadius: 12, marginRight: 15 },
    cardInfo: { flex: 1 },
    title: { fontSize: 17, fontWeight: 'bold' },
    subtitle: { fontSize: 13, color: '#888', marginTop: 2 },
    downloadBtn: { padding: 8 },
    
    loaderContainer: { 
        justifyContent: 'center', 
        alignItems: 'center', 
        paddingVertical: 20 
    },
    emptyText: { textAlign: 'center', marginTop: 50, color: '#888' },
    headerWrapper: { alignItems: 'center', justifyContent: 'center', width: '100%' },

    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.6)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 20
    },
    infoModalContainer: {
        width: '100%',
        maxHeight: '75%',
        borderRadius: 24,
        padding: 24,
        borderWidth: 1,
        elevation: 10,
    },
    infoModalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        marginBottom: 15
    },
    infoModalTitle: {
        fontSize: 22,
        fontWeight: 'bold',
        flex: 1,
        marginRight: 10
    },
    infoCloseBtn: { padding: 2 },
    infoSectionLabel: {
        fontSize: 12,
        fontWeight: 'bold',
        letterSpacing: 1,
        marginBottom: 10
    },
    charactersScroll: { marginVertical: 10 },
    infoCharCard: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        borderBottomWidth: 1,
        paddingVertical: 12,
        paddingHorizontal: 6,
    },
    avatarContainer: { marginRight: 14, marginTop: 2 },
    avatarImage: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#ccc' },
    avatarPlaceholder: { width: 44, height: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'center' },
    charDetails: { flex: 1 },
    charMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    charUsername: { fontSize: 14, fontWeight: '700' },
    myRoleTag: { fontSize: 11, fontWeight: 'bold' },
    charRoleName: { fontSize: 13, marginTop: 2 },
    charDescriptionText: { fontSize: 11, marginTop: 5, fontStyle: 'italic' },
    infoActionContainer: { flexDirection: 'row', gap: 12, marginTop: 15 },
    actionBtn: {
        flex: 1,
        flexDirection: 'row',
        height: 48,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8
    },
    actionBtnOutline: { backgroundColor: 'transparent', borderWidth: 1 },
    actionBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 14 },
    warningBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 10,
        borderRadius: 10,
        borderWidth: 1,
        marginBottom: 10,
        gap: 8,
    },
    warningBannerText: { fontSize: 13, fontWeight: '600', flex: 1 },
    
    referencesRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        marginTop: 8
    },
    refChip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 8,
    },
    refChipText: {
        fontSize: 11,
        fontWeight: '500'
    },
    noScriptBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        padding: 16,
        borderRadius: 14,
        borderWidth: 1,
        marginTop: 20,
    },
    noScriptText: {
        fontSize: 14,
        fontWeight: '500',
        justifyContent: 'flex-start'
        
    },
});
