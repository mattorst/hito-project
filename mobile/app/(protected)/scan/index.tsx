
import { useCallback, useRef, useState } from "react";

import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";

import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";

import {
  router,
  useFocusEffect,
} from "expo-router";

import { Ionicons } from "@expo/vector-icons";

import {
  CameraView,
  type BarcodeScanningResult,
  useCameraPermissions,
} from "expo-camera";

import { useScan } from "@/features/checkpoints/context/ScanContext";
import { useAuth } from "@/features/auth/context/AuthContext";

// --------------------------------------------------
// HITO — IDENTIDAD VISUAL
// --------------------------------------------------

const COLORS = {
  bg: "#0B0C0D",
  surface: "#17181B",
  white: "#FFFFFF",
  secondary: "#9BA1A6",
  muted: "#6E7378",
  lime: "#C6FF4D",
  limeDim: "rgba(198,255,77,0.12)",
  border: "rgba(255,255,255,0.10)",
  overlay: "rgba(11,12,13,0.82)",
};

// --------------------------------------------------
// BOTÓN VOLVER
// --------------------------------------------------

function BackButton() {
  return (
    <Pressable
      onPress={() => router.back()}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel="Volver"
      style={({ pressed }) => [
        styles.backButton,
        pressed && styles.pressed,
      ]}
    >
      <Ionicons
        name="chevron-back"
        size={22}
        color={COLORS.white}
      />
    </Pressable>
  );
}

// --------------------------------------------------
// MARCO VISUAL DEL ESCÁNER
// --------------------------------------------------

function ScannerFrame({
  size,
}: {
  size: number;
}) {
  return (
    <View
      style={[
        styles.scannerFrame,
        {
          width: size,
          height: size,
        },
      ]}
      pointerEvents="none"
    >
      <View
        style={[
          styles.corner,
          styles.topLeft,
        ]}
      />

      <View
        style={[
          styles.corner,
          styles.topRight,
        ]}
      />

      <View
        style={[
          styles.corner,
          styles.bottomLeft,
        ]}
      />

      <View
        style={[
          styles.corner,
          styles.bottomRight,
        ]}
      />

    </View>
  );
}

// --------------------------------------------------
// PANTALLA PRINCIPAL
// --------------------------------------------------

export default function ScanScreen() {
  const [permission, requestPermission] =
    useCameraPermissions();

  const [isScanning, setIsScanning] =
    useState(true);

  const [isFocused, setIsFocused] =
    useState(false);

  // Bloqueo síncrono para impedir que dos callbacks
  // registren el mismo código antes de que React
  // actualice el estado isScanning.

  const scanLockRef = useRef(false);
  const [torch, setTorch] = useState(false);

  const { setScannedQr } = useScan();
  const { activeLocalTrekking, activeTrekking } = useAuth();

  const { width, height } =
    useWindowDimensions();

  const insets = useSafeAreaInsets();
  const hasActiveTrekking = activeLocalTrekking?.trekking.status === "IN_PROGRESS" || activeTrekking?.status === "IN_PROGRESS";

  // --------------------------------------------------
  // REACTIVAR ESCÁNER AL REGRESAR A LA PANTALLA
  // --------------------------------------------------

  useFocusEffect(
    useCallback(() => {
      // Cada vez que Expo Router enfoca esta pantalla,
      // habilitamos una nueva lectura QR.

      scanLockRef.current = false;

      setIsScanning(true);
      setIsFocused(true);

      console.log(
        "[Hito Scanner] Escáner activado.",
      );

      // Al salir hacia Trekking en curso, Check-In
      // o cualquier otra pantalla, pausamos la cámara.

      return () => {
        scanLockRef.current = true;

        setIsScanning(false);
        setIsFocused(false);
        setTorch(false);

        console.log(
          "[Hito Scanner] Escáner desactivado.",
        );
      };
    }, []),
  );

  // --------------------------------------------------
  // RESPONSIVIDAD
  // --------------------------------------------------

  const availableHeight =
    height - insets.top - insets.bottom;



  const frameSize = Math.max(
    96,
    Math.min(
      width - 64,
      availableHeight * 0.40,
      300,
    ),
  );

  // --------------------------------------------------
  // PROCESAR LECTURA QR
  // --------------------------------------------------

  const handleBarcodeScanned = useCallback(
    (result: BarcodeScanningResult) => {
      // No aceptamos una segunda lectura mientras
      // la primera se está procesando.

      if (scanLockRef.current) {
        return;
      }

      const qrData =
        result.data?.trim() ?? "";

      if (!qrData) {
        console.warn(
          "[Hito Scanner] Se ignoró un QR vacío.",
        );
        return;
      }

      // Bloquear inmediatamente, antes de navegar.

      scanLockRef.current = true;
      setIsScanning(false);

      // Entregar el QR al ScanContext.
      // El controlador del trekking se encarga
      // de validar y guardar el evento en SQLite.

      setScannedQr(qrData);

      console.log(
        "[Hito Scanner] QR leído:",
        qrData,
      );

      // Regresar a la pantalla anterior.
      // Allí se ejecutará useLocalCheckpointQr.

      router.back();
    },
    [setScannedQr],
  );

  // --------------------------------------------------
  // ABRIR CHECK-IN DE TREKKING
  // --------------------------------------------------

  const handleOpenCheckIn = () => {
    if (scanLockRef.current) return;

    // Pausar también durante la advertencia para evitar lecturas accidentales.
    scanLockRef.current = true;
    setIsScanning(false);

    if (
      activeLocalTrekking?.trekking.status === "IN_PROGRESS" ||
      activeTrekking?.status === "IN_PROGRESS"
    ) {
      Alert.alert(
        "Trekking en curso",
        "Ya tienes un recorrido activo. Debes finalizarlo antes de iniciar uno nuevo.",
        [{
          text: "Entendido",
          onPress: () => {
            scanLockRef.current = false;
            setIsScanning(true);
          },
        }],
        { cancelable: false },
      );
      return;
    }

    router.push(
      "/(protected)/trekking/check-in",
    );
  };

  if (!permission || !permission.granted) {
    return (
      <SafeAreaView style={styles.permissionScreen}>
        <View style={styles.header}>
          <BackButton />
          <Text style={styles.title}>Escanear QR</Text>
          <View style={styles.spacer} />
        </View>
        <View style={styles.permissionContent}>
          {permission ? <Ionicons name="camera-outline" size={42} color={COLORS.lime} /> : <ActivityIndicator color={COLORS.lime} />}
          <Text style={styles.permissionTitle}>{permission ? "Acceso a la cámara" : "Preparando cámara…"}</Text>
          {permission && <Text style={styles.subtitle}>Permite el acceso para escanear los códigos QR del recorrido.</Text>}
        </View>
        {permission && <Pressable accessibilityRole="button" onPress={requestPermission} style={styles.primaryButton}>
          <Text style={styles.primaryText}>Conceder permiso</Text>
        </Pressable>}
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.cancelButton}><Text style={styles.cancelText}>Cancelar</Text></Pressable>
      </SafeAreaView>
    );
  }

  return (
    <View style={styles.container}>
      {isFocused && <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        active={isFocused}
        enableTorch={torch && isScanning}
        barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
        onBarcodeScanned={isFocused && isScanning ? handleBarcodeScanned : undefined}
      />}
      <View style={[styles.overlay, { paddingTop: insets.top + 8, paddingBottom: Math.max(insets.bottom, 12) }]} pointerEvents="box-none">
        <View style={styles.header}>
          <BackButton />
          <Text style={styles.title}>Escanear QR</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={torch ? "Apagar linterna" : "Encender linterna"} accessibilityState={{ selected: torch }} onPress={() => setTorch(value => !value)} style={[styles.backButton, torch && styles.torchOn]}>
            <Ionicons name="flashlight-outline" size={21} color={torch ? COLORS.bg : COLORS.white} />
          </Pressable>
        </View>
        <View style={styles.scannerArea} pointerEvents="none">
          <ScannerFrame size={frameSize} />
          <View style={styles.instruction}><Text style={styles.instructionText}>Centra el QR dentro del marco</Text></View>
        </View>
        <View style={styles.bottomPanel}>
          <View style={styles.statusRow}>
            <Ionicons name={hasActiveTrekking ? "trail-sign-outline" : "shield-checkmark-outline"} size={16} color={COLORS.lime} />
            <Text style={styles.statusText}>{hasActiveTrekking ? "Trekking en curso · Escanea un checkpoint" : "Escaneo disponible sin conexión"}</Text>
          </View>
          <Pressable accessibilityRole="button" onPress={handleOpenCheckIn} style={({pressed}) => [styles.primaryButton, pressed && styles.pressed]}>
            <Text style={styles.primaryText}>Iniciar trekking con QR</Text>
            <Ionicons name="arrow-forward" size={18} color={COLORS.bg} />
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.cancelButton}>
            <Text style={styles.cancelText}>Cancelar</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  overlay: { ...StyleSheet.absoluteFillObject, justifyContent: "space-between" },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20, minHeight: 48, gap: 12 },
  backButton: { width: 44, height: 44, borderRadius: 22, backgroundColor: "rgba(11,12,13,0.78)", alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: COLORS.border },
  torchOn: { backgroundColor: COLORS.lime, borderColor: COLORS.lime },
  spacer: { width: 44 },
  title: { color: COLORS.white, fontSize: 18, fontWeight: "600", textShadowColor: "#000", textShadowRadius: 5, textShadowOffset: { width: 0, height: 1 }, flexShrink: 1, textAlign: "center" },
  pressed: { opacity: 0.75 },
  scannerArea: { flex: 1, minHeight: 0, justifyContent: "center", alignItems: "center", gap: 18 },
  scannerFrame: { position: "relative", borderRadius: 24 },
  corner: { position: "absolute", width: 38, height: 38, borderColor: COLORS.lime, borderWidth: 3 },
  topLeft: { top: 0, left: 0, borderRightWidth: 0, borderBottomWidth: 0, borderTopLeftRadius: 24 },
  topRight: { top: 0, right: 0, borderLeftWidth: 0, borderBottomWidth: 0, borderTopRightRadius: 24 },
  bottomLeft: { bottom: 0, left: 0, borderRightWidth: 0, borderTopWidth: 0, borderBottomLeftRadius: 24 },
  bottomRight: { bottom: 0, right: 0, borderLeftWidth: 0, borderTopWidth: 0, borderBottomRightRadius: 24 },
  instruction: { backgroundColor: "rgba(11,12,13,0.78)", borderRadius: 20, paddingHorizontal: 16, paddingVertical: 9 },
  instructionText: { color: COLORS.white, fontSize: 13, fontWeight: "500", textAlign: "center" },
  bottomPanel: { marginHorizontal: 16, padding: 14, borderRadius: 24, backgroundColor: "rgba(11,12,13,0.92)", borderWidth: 1, borderColor: COLORS.border, gap: 10 },
  statusRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7 },
  statusText: { color: COLORS.secondary, fontSize: 12, flexShrink: 1, textAlign: "center" },
  primaryButton: { minHeight: 52, backgroundColor: COLORS.lime, borderRadius: 16, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, paddingHorizontal: 14 },
  primaryText: { color: COLORS.bg, fontSize: 15, fontWeight: "700", flexShrink: 1, textAlign: "center" },
  cancelButton: { minHeight: 44, alignItems: "center", justifyContent: "center" },
  cancelText: { color: COLORS.secondary, fontSize: 15, fontWeight: "500" },
  permissionScreen: { flex: 1, backgroundColor: COLORS.bg, padding: 20, gap: 12 },
  permissionContent: { flex: 1, justifyContent: "center", alignItems: "center", gap: 16 },
  permissionTitle: { color: COLORS.white, fontSize: 24, fontWeight: "700", textAlign: "center" },
  subtitle: { color: COLORS.secondary, fontSize: 15, lineHeight: 22, textAlign: "center", maxWidth: 300 },
});
