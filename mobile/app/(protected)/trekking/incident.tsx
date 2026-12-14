
import { useEffect } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";

import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

import { useAuth } from "@/features/auth/context/AuthContext";
import { useIncidents } from "@/features/incidents/hooks/useIncidents";

import type { IncidentType } from "@/features/incidents/types";

// ---------------------------------------------------------
// PALETA VISUAL
// ---------------------------------------------------------

const COLORS = {
  bg: "#0B0C0D",
  surface: "#1C1C1E",
  elevated: "#29292C",
  ink: "#F5F5F7",
  inkSecondary: "#A1A1A6",
  inkTertiary: "#85858B",
  divider: "#343436",
  success: "#A4C78B",
  blue: "#9DBDE4",
  danger: "#F2A5A5",
  black: "#0B0C0D",
};

// ---------------------------------------------------------
// TIPOS DE INCIDENTES
// ---------------------------------------------------------

const incidentTypes: {
  value: IncidentType;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  {
    value: "PERSON_INJURED",
    label: "Persona lesionada",
    icon: "medkit-outline",
  },
  {
    value: "DANGEROUS_ANIMAL",
    label: "Animal peligroso",
    icon: "paw-outline",
  },
  {
    value: "LANDSLIDE",
    label: "Derrumbe",
    icon: "trending-down-outline",
  },
  {
    value: "FALLEN_TREE",
    label: "Árbol caído",
    icon: "leaf-outline",
  },
  {
    value: "BLOCKED_TRAIL",
    label: "Sendero bloqueado",
    icon: "ban-outline",
  },
  {
    value: "LOST_PERSON",
    label: "Persona extraviada",
    icon: "search-outline",
  },
  {
    value: "WEATHER",
    label: "Condiciones climáticas",
    icon: "cloud-outline",
  },
  {
    value: "OTHER",
    label: "Otro",
    icon: "alert-circle-outline",
  },
];

// ---------------------------------------------------------
// COMPONENTE: VOLVER
// ---------------------------------------------------------


 // ---------------------------------------------------------
 // COMPONENTE: VOLVER AL TREKKING EN CURSO
 // ---------------------------------------------------------

function BackButton() {
  return (
    <Pressable
      style={({ pressed }) => [
        styles.backButton,
        pressed && styles.pressed,
      ]}
      onPress={() => router.replace("/trekking")}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel="Volver al trekking en curso"
    >
      <Ionicons
        name="chevron-back"
        size={20}
        color={COLORS.ink}
      />
    </Pressable>
  );
}


// ---------------------------------------------------------
// PANTALLA PRINCIPAL
// ---------------------------------------------------------

export default function IncidentScreen() {
  const {
    activeTrekking,
    activeLocalTrekking,
  } = useAuth();

  const localTrekking =
    activeLocalTrekking?.trekking.status === "IN_PROGRESS"
      ? activeLocalTrekking.trekking
      : null;

  const isLocalTrekking = Boolean(localTrekking);

  const insets = useSafeAreaInsets();

  const {
    form,
    loading,
    locationLoading,
    error,
    setField,
    getCurrentLocation,
    takePhoto,
    pickPhoto,
    removePhoto,
    submitIncident,
    submitLocalIncident,
  } = useIncidents();

  // -------------------------------------------------------
  // ASOCIAR EXCURSIÓN Y OBTENER UBICACIÓN
  // -------------------------------------------------------

  useEffect(() => {
    if (isLocalTrekking) {
      // El trekking local usa UUID de SQLite.
      // No enviamos ese UUID a la API antigua de Django.

      void getCurrentLocation();
      return;
    }

    if (activeTrekking) {
      setField("trekking", activeTrekking.id);
      void getCurrentLocation();
    }
  }, [
    isLocalTrekking,
    activeTrekking?.id,
  ]);

  // -------------------------------------------------------
  // ENVIAR INCIDENTE
  // -------------------------------------------------------

  const handleSubmit = async () => {
    if (loading || locationLoading) {
      return;
    }

    // TREKKING INICIADO MEDIANTE QR:
    // guardar primero en SQLite.

    if (isLocalTrekking) {
      const saved = await submitLocalIncident();

      if (!saved) {
        return;
      }

      Alert.alert(
        "Incidente guardado",
        "El incidente quedó registrado en este dispositivo.\n\nEstá pendiente de sincronización y todavía no ha sido recibido por los guardaparques.",
        [
          {
            text: "Aceptar",
            onPress: () => router.back(),
          },
        ],
        {
          cancelable: false,
        },
      );

      return;
    }

    // SISTEMA ANTERIOR:
    // mantener integración con Django y su cola offline.

    const createdIncident = await submitIncident();

    if (!createdIncident) {
      return;
    }

    Alert.alert(
      "Incidente registrado",
      "El servidor confirmó el registro del incidente.",
      [
        {
          text: "Aceptar",
          onPress: () => router.back(),
        },
      ],
    );
  };

  // -------------------------------------------------------
  // SIN TREKKING ACTIVO
  // -------------------------------------------------------

  if (!isLocalTrekking && !activeTrekking) {
    return (
      <SafeAreaView
        style={styles.center}
        edges={["top", "left", "right", "bottom"]}
      >
        <View style={styles.emptyIconContainer}>
          <Ionicons
            name="alert-circle-outline"
            size={34}
            color={COLORS.inkTertiary}
          />
        </View>

        <Text style={styles.emptyTitle}>
          Sin trekking activo
        </Text>

        <Text style={styles.emptyText}>
          No existe un trekking activo.
        </Text>

        <Pressable
          style={styles.primaryButton}
          onPress={() => router.back()}
        >
          <Text style={styles.primaryButtonText}>
            Volver
          </Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  // -------------------------------------------------------
  // VALIDACIÓN DE UBICACIÓN
  // -------------------------------------------------------

  const lat = Number(form.latitude);
  const lon = Number(form.longitude);

  const hasValidLocation =
    typeof form.latitude === "string" &&
    typeof form.longitude === "string" &&
    form.latitude.trim().length > 0 &&
    form.longitude.trim().length > 0 &&
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= -90 &&
    lat <= 90 &&
    lon >= -180 &&
    lon <= 180;

  // -------------------------------------------------------
  // INTERFAZ
  // -------------------------------------------------------

  return (
    <SafeAreaView style={styles.safeContainer} edges={["top", "left", "right"]}>
      <ScrollView
        contentContainerStyle={[styles.container, { paddingBottom: 140 + insets.bottom }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.topRow}>
          <BackButton />
          <Text style={styles.navTitle}>Nuevo reporte</Text>
          <View style={styles.navSpacer} />
        </View>

        <View style={styles.headerContainer}>
          <Text accessibilityRole="header" style={styles.title}>Reportar incidente</Text>
          <Text style={styles.subtitle}>Informa lo ocurrido durante tu recorrido.</Text>
        </View>

        <View style={styles.locationContainer}>
          <View style={styles.locationHeader}>
            <View style={styles.locationIcon}>
              <Ionicons name="location-outline" size={23} color={COLORS.blue} />
            </View>
            <View style={styles.locationContent}>
              <Text style={styles.labelInline}>Ubicación actual</Text>
              <Text style={styles.locationInfo}>
                {locationLoading ? "Obteniendo ubicación…" : hasValidLocation ? `${lat.toFixed(4)}, ${lon.toFixed(4)}` : "Ubicación no disponible"}
              </Text>
            </View>
            {locationLoading ? (
              <ActivityIndicator size="small" color={COLORS.inkSecondary} />
            ) : hasValidLocation ? (
              <Ionicons name="checkmark-circle" size={23} color={COLORS.success} accessibilityLabel="Ubicación obtenida" />
            ) : (
              <Ionicons name="alert-circle-outline" size={23} color={COLORS.inkSecondary} />
            )}
          </View>
          {!locationLoading && !hasValidLocation && (
            <Pressable accessibilityRole="button" onPress={() => { void getCurrentLocation(); }} style={({ pressed }) => [styles.retryLocationButton, pressed && styles.pressed]}>
              <Ionicons name="refresh-outline" size={17} color={COLORS.ink} />
              <Text style={styles.retryLocationText}>Reintentar ubicación</Text>
            </Pressable>
          )}
        </View>

        <View style={styles.sectionHeader}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>¿Qué ocurrió?</Text>
          <Text style={styles.sectionCaption}>Selecciona una categoría</Text>
        </View>
        <View style={styles.gridContainer}>
          {incidentTypes.map((type) => {
            const isSelected = form.incident_type === type.value;
            return (
              <Pressable
                key={type.value}
                onPress={() => setField("incident_type", type.value)}
                accessibilityRole="radio"
                accessibilityState={{ selected: isSelected }}
                accessibilityLabel={type.label}
                style={({ pressed }) => [styles.optionCard, isSelected && styles.optionSelected, pressed && styles.pressed]}
              >
                <View style={styles.optionTopRow}>
                  <View style={[styles.optionIcon, isSelected && styles.optionIconSelected]}>
                    <Ionicons name={type.icon} size={22} color={isSelected ? COLORS.ink : COLORS.inkSecondary} />
                  </View>
                  <Ionicons name={isSelected ? "checkmark-circle" : "ellipse-outline"} size={20} color={isSelected ? COLORS.black : COLORS.inkTertiary} />
                </View>
                <Text style={[styles.optionText, isSelected && styles.optionTextSelected]}>{type.label}</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.sectionHeader}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>Descripción</Text>
        </View>
        <TextInput
          style={styles.textArea}
          value={form.description}
          onChangeText={(value) => setField("description", value)}
          placeholder="Describe qué sucedió y dónde ocurrió…"
          placeholderTextColor={COLORS.inkTertiary}
          multiline
          textAlignVertical="top"
          selectionColor={COLORS.blue}
          accessibilityLabel="Descripción del incidente"
        />

        <View style={styles.sectionHeader}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>Fotografía</Text>
        </View>
        {form.photo ? (
          <View style={styles.photoPreviewContainer}>
            <Image source={{ uri: form.photo }} style={styles.preview} resizeMode="cover" />
            <Pressable accessibilityRole="button" onPress={removePhoto} style={({ pressed }) => [styles.removePhotoButton, pressed && styles.pressed]}>
              <Ionicons name="trash-outline" size={18} color={COLORS.danger} />
              <Text style={styles.removePhotoButtonText}>Eliminar fotografía</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.photoActions}>
            <Pressable accessibilityRole="button" onPress={() => { void takePhoto(); }} style={({ pressed }) => [styles.photoActionButton, pressed && styles.pressed]}>
              <Ionicons name="camera-outline" size={23} color={COLORS.ink} />
              <Text style={styles.photoActionText}>Cámara</Text>
              <Ionicons name="chevron-forward" size={16} color={COLORS.inkTertiary} />
            </Pressable>
            <View style={styles.photoDivider} />
            <Pressable accessibilityRole="button" onPress={() => { void pickPhoto(); }} style={({ pressed }) => [styles.photoActionButton, pressed && styles.pressed]}>
              <Ionicons name="images-outline" size={23} color={COLORS.ink} />
              <Text style={styles.photoActionText}>Galería</Text>
              <Ionicons name="chevron-forward" size={16} color={COLORS.inkTertiary} />
            </Pressable>
          </View>
        )}

        {error && (
          <View style={styles.errorContainer} accessibilityLiveRegion="polite">
            <Ionicons name="information-circle-outline" size={20} color={COLORS.danger} />
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}
        {isLocalTrekking && (
          <View style={styles.offlineNotice}>
            <Ionicons name="cloud-offline-outline" size={21} color={COLORS.inkSecondary} />
            <View style={styles.noticeContent}>
              <Text style={styles.noticeTitle}>Disponible sin conexión</Text>
              <Text style={styles.offlineNoticeText}>El reporte se guardará en el dispositivo. Los guardaparques lo recibirán una vez que se complete la sincronización.</Text>
            </View>
          </View>
        )}
        <View style={styles.footerActions}>
          <Pressable
            style={({ pressed }) => [styles.primaryButton, (loading || locationLoading) && styles.buttonDisabled, pressed && !loading && !locationLoading && styles.pressed]}
            onPress={() => { void handleSubmit(); }}
            disabled={loading || locationLoading}
            accessibilityRole="button"
            accessibilityLabel="Reportar incidente"
            accessibilityState={{ disabled: loading || locationLoading, busy: loading }}
          >
            {loading ? <ActivityIndicator size="small" color={COLORS.black} /> : <Ionicons name={isLocalTrekking ? "document-text-outline" : "send-outline"} size={20} color={COLORS.black} />}
            <Text style={styles.primaryButtonText}>{loading ? "Registrando…" : locationLoading ? "Obteniendo ubicación…" : isLocalTrekking ? "Guardar incidente" : "Reportar incidente"}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" style={({ pressed }) => [styles.cancelButton, pressed && styles.pressed]} onPress={() => router.back()} disabled={loading}>
            <Text style={styles.cancelButtonText}>Cancelar</Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeContainer: { flex: 1, backgroundColor: COLORS.bg },
  container: { paddingHorizontal: 20, paddingTop: 8 },
  pressed: { opacity: 0.72 },
  topRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 24 },
  backButton: { width: 44, height: 44, borderRadius: 22, backgroundColor: COLORS.surface, alignItems: "center", justifyContent: "center" },
  navSpacer: { width: 44 },
  navTitle: { color: COLORS.inkSecondary, fontSize: 14, fontWeight: "600", textAlign: "center", flex: 1 },
  headerContainer: { marginBottom: 22 },
  title: { color: COLORS.ink, fontSize: 32, fontWeight: "700", letterSpacing: -1.2, lineHeight: 39 },
  subtitle: { color: COLORS.inkSecondary, fontSize: 14, lineHeight: 21, marginTop: 7 },
  locationContainer: { backgroundColor: COLORS.surface, borderRadius: 22, padding: 15, marginBottom: 28 },
  locationHeader: { flexDirection: "row", alignItems: "center", gap: 12 },
  locationIcon: { width: 46, height: 46, borderRadius: 16, backgroundColor: "#28313B", alignItems: "center", justifyContent: "center" },
  locationContent: { flex: 1, minWidth: 0, gap: 5 },
  labelInline: { color: COLORS.ink, fontSize: 15, fontWeight: "600" },
  locationInfo: { color: COLORS.inkSecondary, fontSize: 12, lineHeight: 17, fontVariant: ["tabular-nums"] },
  retryLocationButton: { minHeight: 44, marginTop: 13, backgroundColor: COLORS.elevated, borderRadius: 14, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 10 },
  retryLocationText: { color: COLORS.ink, fontSize: 13, fontWeight: "600" },
  sectionHeader: { marginBottom: 12 },
  sectionTitle: { color: COLORS.ink, fontSize: 19, fontWeight: "700", letterSpacing: -0.4 },
  sectionCaption: { color: COLORS.inkSecondary, fontSize: 13, marginTop: 4 },
  gridContainer: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 10, marginBottom: 28 },
  optionCard: { width: "48.5%", minHeight: 105, backgroundColor: COLORS.surface, borderRadius: 20, padding: 13, justifyContent: "space-between", gap: 10 },
  optionSelected: { backgroundColor: COLORS.ink },
  optionTopRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 6 },
  optionIcon: { width: 40, height: 40, borderRadius: 14, backgroundColor: COLORS.elevated, alignItems: "center", justifyContent: "center" },
  optionIconSelected: { backgroundColor: COLORS.black },
  optionText: { color: COLORS.ink, fontSize: 14, fontWeight: "500", lineHeight: 19 },
  optionTextSelected: { color: COLORS.black, fontWeight: "700" },
  textArea: { backgroundColor: COLORS.surface, borderRadius: 20, minHeight: 120, padding: 17, color: COLORS.ink, fontSize: 15, lineHeight: 23, marginBottom: 28 },
  photoActions: { backgroundColor: COLORS.surface, borderRadius: 20, marginBottom: 22, overflow: "hidden" },
  photoActionButton: { minHeight: 60, flexDirection: "row", alignItems: "center", paddingHorizontal: 17, paddingVertical: 14, gap: 13 },
  photoActionText: { flex: 1, color: COLORS.ink, fontSize: 15, fontWeight: "500" },
  photoDivider: { height: StyleSheet.hairlineWidth, backgroundColor: COLORS.divider, marginLeft: 53, marginRight: 17 },
  photoPreviewContainer: { marginBottom: 22, backgroundColor: COLORS.surface, borderRadius: 20, overflow: "hidden" },
  preview: { width: "100%", height: 205, backgroundColor: COLORS.elevated },
  removePhotoButton: { minHeight: 48, flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 8, padding: 12 },
  removePhotoButtonText: { color: COLORS.danger, fontSize: 14, fontWeight: "600" },
  errorContainer: { flexDirection: "row", alignItems: "flex-start", gap: 10, padding: 15, borderRadius: 16, backgroundColor: "#2B2023", marginBottom: 16 },
  errorText: { flex: 1, color: COLORS.danger, fontSize: 13, lineHeight: 20 },
  offlineNotice: { flexDirection: "row", alignItems: "flex-start", gap: 12, paddingVertical: 8, paddingHorizontal: 3, marginBottom: 16 },
  noticeContent: { flex: 1, gap: 5 },
  noticeTitle: { color: COLORS.ink, fontSize: 13, fontWeight: "600" },
  offlineNoticeText: { color: COLORS.inkSecondary, fontSize: 12, lineHeight: 18 },
  footerActions: { gap: 8 },
  primaryButton: { minHeight: 56, borderRadius: 28, backgroundColor: COLORS.ink, flexDirection: "row", alignItems: "center", justifyContent: "center", paddingHorizontal: 18, paddingVertical: 12, gap: 10 },
  primaryButtonText: { color: COLORS.black, fontSize: 16, fontWeight: "700", flexShrink: 1, textAlign: "center" },
  buttonDisabled: { opacity: 0.5 },
  cancelButton: { minHeight: 46, alignItems: "center", justifyContent: "center" },
  cancelButtonText: { color: COLORS.inkSecondary, fontSize: 15, fontWeight: "500" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, backgroundColor: COLORS.bg },
  emptyIconContainer: { width: 70, height: 70, borderRadius: 24, backgroundColor: COLORS.surface, alignItems: "center", justifyContent: "center", marginBottom: 18 },
  emptyTitle: { color: COLORS.ink, fontSize: 21, fontWeight: "700", textAlign: "center", marginBottom: 8 },
  emptyText: { color: COLORS.inkSecondary, fontSize: 14, textAlign: "center", marginBottom: 24 },
});
