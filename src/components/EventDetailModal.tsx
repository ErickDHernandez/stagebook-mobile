import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    KeyboardAvoidingView,
    Modal,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

interface EventDetailModalProps {
    isVisible: boolean;
    event: any;
    onClose: () => void;
    onUpdate: (updatedFields: { title: string; location: string; description: string }) => Promise<void>;
    onDelete: () => void;
    modalColors: {
        cardBg: string;
        text: string;
        subText: string;
        inputBg: string;
        border: string;
    };
}

export default function EventDetailModal({
    isVisible,
    event,
    onClose,
    onUpdate,
    onDelete,
    modalColors
}: EventDetailModalProps) {
    const [isEditing, setIsEditing] = useState(false);
    const [loading, setLoading] = useState(false);

    const [editTitle, setEditTitle] = useState('');
    const [editLocation, setEditLocation] = useState('');
    const [editDescription, setEditDescription] = useState('');

    useEffect(() => {
        if (event) {
            setEditTitle(event.title || '');
            setEditLocation(event.location || '');
            setEditDescription(event.description || '');
            setIsEditing(false);
        }
    }, [event, isVisible]);

    const handleSave = async () => {
        setLoading(true);
        try {
            await onUpdate({
                title: editTitle,
                location: editLocation,
                description: editDescription
            });
            setIsEditing(false);
        } catch (error) {
            // Manejado en el padre
        } finally {
            setLoading(false);
        }
    };

    if (!event) return null;

    // Forzamos a que si no es editable, no muestre el formulario de edición bajo ninguna circunstancia
    const showEditingForm = isEditing && event.isEditable;

    return (
        <Modal
            visible={isVisible}
            transparent
            animationType="slide"
            onRequestClose={onClose}
            statusBarTranslucent={true}
        >
            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                style={styles.modalOverlay}
            >
                <SafeAreaView 
                    edges={['bottom']} 
                    style={[styles.modalContent, { backgroundColor: modalColors.cardBg }]}
                >
                    <View style={styles.modalHeader}>
                        <View style={[styles.modalTypeBadge, { backgroundColor: event.badgeColor || '#3b82f6' }]}>
                            <Text style={styles.modalTypeBadgeText}>{event.type}</Text>
                        </View>
                        <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
                            <Ionicons name="close" size={24} color={modalColors.text} />
                        </TouchableOpacity>
                    </View>

                    <ScrollView 
                        showsVerticalScrollIndicator={false} 
                        contentContainerStyle={{ paddingBottom: 20 }}
                        keyboardShouldPersistTaps="handled"
                    >
                        {loading ? (
                            <ActivityIndicator color="#dc2626" size="large" style={{ marginVertical: 30 }} />
                        ) : showEditingForm ? (
                            <View style={styles.editForm}>
                                <Text style={[styles.inputLabel, { color: modalColors.subText }]}>Título o Nombre</Text>
                                <TextInput 
                                    style={[styles.inputField, { color: modalColors.text, borderColor: modalColors.border, backgroundColor: modalColors.inputBg }]}
                                    value={editTitle}
                                    onChangeText={setEditTitle}
                                />

                                <Text style={[styles.inputLabel, { color: modalColors.subText }]}>Ubicación / Lugar</Text>
                                <TextInput 
                                    style={[styles.inputField, { color: modalColors.text, borderColor: modalColors.border, backgroundColor: modalColors.inputBg }]}
                                    value={editLocation}
                                    onChangeText={setEditLocation}
                                />

                                <Text style={[styles.inputLabel, { color: modalColors.subText }]}>Descripción / Notas adicionales</Text>
                                <TextInput 
                                    style={[styles.inputField, styles.textAreaField, { color: modalColors.text, borderColor: modalColors.border, backgroundColor: modalColors.inputBg }]}
                                    value={editDescription}
                                    onChangeText={setEditDescription}
                                    multiline
                                    numberOfLines={4}
                                />
                            </View>
                        ) : (
                            <View style={styles.detailBody}>
                                <Text style={[styles.detailTitle, { color: modalColors.text }]}>{event.title}</Text>
                                
                                <View style={styles.detailRow}>
                                    <Ionicons name="calendar-outline" size={18} color="#dc2626" />
                                    <Text style={[styles.detailText, { color: modalColors.text, textTransform: 'capitalize' }]}>{event.dateDisplay}</Text>
                                </View>

                                <View style={styles.detailRow}>
                                    <Ionicons name="time-outline" size={18} color="#2563eb" />
                                    <Text style={[styles.detailText, { color: modalColors.text }]}>{event.timeDisplay}</Text>
                                </View>

                                <View style={styles.detailRow}>
                                    <Ionicons name="location-outline" size={18} color="#16a34a" />
                                    <Text style={[styles.detailText, { color: modalColors.text }]}>{event.location}</Text>
                                </View>

                                <View style={[styles.detailRow, { alignItems: 'flex-start' }]}>
                                    <Ionicons name="document-text-outline" size={18} color="#f59e0b" style={{ marginTop: 2 }} />
                                    <Text style={[styles.detailText, { color: modalColors.subText, fontSize: 14, lineHeight: 20, flex: 1 }]}>
                                        {event.description || 'Sin descripción adicional para este día.'}
                                    </Text>
                                </View>
                            </View>
                        )}
                    </ScrollView>

                    {/* Si event.isEditable es falso (no es el dueño), el footer entero desaparece de forma estricta */}
                    {!!event.isEditable && (
                        <View style={[styles.modalFooter, { borderTopColor: modalColors.border }]}>
                            {showEditingForm ? (
                                <View style={styles.actionButtonsRow}>
                                    <TouchableOpacity style={styles.cancelBtn} onPress={() => setIsEditing(false)}>
                                        <Text style={[styles.cancelBtnText, { color: modalColors.text }]}>Cancelar</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity style={styles.saveBtn} onPress={handleSave}>
                                        <Text style={styles.saveBtnText}>Guardar</Text>
                                    </TouchableOpacity>
                                </View>
                            ) : (
                                <View style={styles.actionButtonsRow}>
                                    <TouchableOpacity style={styles.deleteBtn} onPress={onDelete}>
                                        <Ionicons name="trash-outline" size={16} color="#fff" style={{ marginRight: 5 }} />
                                        <Text style={styles.deleteBtnText}>Eliminar</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity style={styles.editBtn} onPress={() => setIsEditing(true)}>
                                        <Ionicons name="create-outline" size={16} color="#fff" style={{ marginRight: 5 }} />
                                        <Text style={styles.editBtnText}>Editar Datos</Text>
                                    </TouchableOpacity>
                                </View>
                            )}
                        </View>
                    )}
                </SafeAreaView>
            </KeyboardAvoidingView>
        </Modal>
    );
}

const styles = StyleSheet.create({
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.6)',
        justifyContent: 'flex-end'
    },
    modalContent: {
        borderTopLeftRadius: 20,
        borderTopRightRadius: 20,
        paddingHorizontal: 24,
        paddingTop: 16,
        paddingBottom: 16, 
        maxHeight: '80%',
        width: '100%' 
    },
    modalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 16
    },
    modalTypeBadge: {
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 8
    },
    modalTypeBadgeText: {
        color: '#fff',
        fontSize: 11,
        fontWeight: 'bold'
    },
    closeBtn: {
        padding: 4
    },
    detailBody: {
        gap: 14
    },
    detailTitle: {
        fontSize: 22,
        fontWeight: 'bold',
        marginBottom: 6
    },
    detailRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10
    },
    detailText: {
        fontSize: 15,
        fontWeight: '500'
    },
    modalFooter: {
        borderTopWidth: 1,
        paddingTop: 16,
        marginTop: 10
    },
    actionButtonsRow: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        gap: 12
    },
    editBtn: {
        flexDirection: 'row',
        backgroundColor: '#2563eb',
        paddingVertical: 12,
        paddingHorizontal: 20,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
        flex: 1
    },
    editBtnText: {
        color: '#fff',
        fontWeight: '600',
        fontSize: 15
    },
    deleteBtn: {
        flexDirection: 'row',
        backgroundColor: '#ef4444',
        paddingVertical: 12,
        paddingHorizontal: 16,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center'
    },
    deleteBtnText: {
        color: '#fff',
        fontWeight: '600',
        fontSize: 15
    },
    cancelBtn: {
        paddingVertical: 12,
        paddingHorizontal: 20,
        justifyContent: 'center'
    },
    cancelBtnText: {
        fontSize: 15,
        fontWeight: '600'
    },
    saveBtn: {
        backgroundColor: '#dc2626',
        paddingVertical: 12,
        paddingHorizontal: 24,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
        flex: 1
    },
    saveBtnText: {
        color: '#fff',
        fontSize: 15,
        fontWeight: '600'
    },
    editForm: {
        gap: 10
    },
    inputLabel: {
        fontSize: 13,
        fontWeight: '600',
        marginTop: 4
    },
    inputField: {
        borderWidth: 1,
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: 10,
        fontSize: 15
    },
    textAreaField: {
        height: 90,
        textAlignVertical: 'top'
    }
});