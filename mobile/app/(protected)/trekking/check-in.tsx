
import { ENABLE_QR_PROXIMITY_VALIDATION, validateQrProximity } from "@/features/checkpoints/services/qrProximity";
import React, {
  useCallback,
  useRef,
  useState,
} from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  CameraView,
  useCameraPermissions,
  type BarcodeScanningResult,
} from "expo-camera";
import {
  router,
  useFocusEffect,
} from "expo-router";
import {
  SafeAreaView,
} from "react-native-safe-area-context";
import {
  Ionicons,
} from "@expo/vector-icons";
import {
  useAuth,
} from "@/features/auth/context/AuthContext";
import {
  getUserIdFromToken,
} from "@/features/auth/utils/tokenIdentity";
import {
  getLocalTrekkingDrafts,
  getLocalTrekkingGroup,
  deleteLocalTrekkingDraft,
} from "@/features/trekking/storage/trekkingGroupStorage";
import {
  startTrekkingByQr,
} from "@/features/trekking/services/localCheckInService";
import {
  downloadOfflineCatalog,
} from "@/features/parks/services/parksService";
import {
  getCachedTrails,
  hasOfflineTrailSnapshot,
} from "@/features/parks/storage/catalogStorage";
import type {
  LocalTrekking,
} from "@/features/trekking/types";
import type {
  Trail,
} from "@/features/parks/types";

// ---------------------------------------------------------
// ESTILOS DE HITO
// ---------------------------------------------------------

const C = {
  bg: "#0B0C0D",
  surface: "#17181B",
  border: "rgba(255,255,255,0.10)",
  white: "#FFFFFF",
  secondary: "#9BA1A6",
  lime: "#C6FF4D",
  limeDim: "rgba(198,255,77,0.10)",
  danger: "#FF625C",
};

// ---------------------------------------------------------
// PANTALLA CHECK-IN
// ---------------------------------------------------------

export default function TrekkingCheckInScreen() {
  const {
    accessToken,
    setActiveLocalTrekking,
    activeLocalTrekking,
    activeTrekking,
  } = useAuth();

  const ownerUserId = accessToken
    ? String(getUserIdFromToken(accessToken) ?? "")
    : "";

  const hasActiveTrekking = activeLocalTrekking?.trekking.status === "IN_PROGRESS" || activeTrekking?.status === "IN_PROGRESS";
  const [participantCounts, setParticipantCounts] = useState<Record<string, number>>({});

  const [permission, requestPermission] =
    useCameraPermissions();

  const [drafts, setDrafts] = useState<
    LocalTrekking[]
  >([]);

  const [trails, setTrails] = useState<
    Trail[]
  >([]);

  const [selectedDraftId, setSelectedDraftId] =
    useState<string | null>(null);

  const [isLoading, setIsLoading] =
    useState(true);

  const [isDownloading, setIsDownloading] =
    useState(false);

  const [isCameraVisible, setIsCameraVisible] =
    useState(false);

  const [isProcessing, setIsProcessing] =
    useState(false);

  const [completed, setCompleted] =
    useState(false);

  const scanningLock = useRef(false);
  const preparingLock = useRef(false);
  const deletingLock = useRef(false);
  const [isDeleting, setIsDeleting] = useState(false);

  // -------------------------------------------------------
  // CARGAR PREPARACIONES Y DATOS OFFLINE
  // -------------------------------------------------------

  const loadData = useCallback(async () => {
    if (!/^[1-9]\d*$/.test(ownerUserId)) {
      setIsLoading(false);
      return;
    }

    setIsLoading(true);

    try {
      const [
        localDrafts,
        localTrails,
      ] = await Promise.all([
        getLocalTrekkingDrafts(ownerUserId),
        getCachedTrails(),
      ]);

      const groups = await Promise.all(localDrafts.map(async (draft) => {
        try {
          return await getLocalTrekkingGroup(draft.local_id, ownerUserId);
        } catch (error) {
          console.warn("[Hito] No se pudo consultar el grupo", error);
          return null;
        }
      }));
      const counts: Record<string, number> = {};
      for (const group of groups) {
        if (group) counts[group.trekking.local_id] = group.participantCount;
      }
      setParticipantCounts(counts);
      setDrafts(localDrafts);
      setTrails(localTrails);

      setSelectedDraftId((current) => {
        if (
          current &&
          localDrafts.some(
            (item) => item.local_id === current,
          )
        ) {
          return current;
        }

        return localDrafts.length === 1
          ? localDrafts[0].local_id
          : null;
      });
    } catch (error) {
      console.error(
        "Error al cargar preparaciones:",
        error,
      );

      Alert.alert(
        "No se pudieron cargar los datos",
        "Revisa el almacenamiento local de Hito.",
      );
    } finally {
      setIsLoading(false);
    }
  }, [ownerUserId]);

  // Recargar las preparaciones cada vez que
  // esta pantalla vuelva a recibir el foco.
  useFocusEffect(
    useCallback(() => {
      setCompleted(false);
      void loadData();
    }, [loadData]),
  );

  // -------------------------------------------------------
  // ABRIR CÁMARA
  // -------------------------------------------------------

  const handleOpenCamera = async () => {
    if (preparingLock.current || deletingLock.current || isLoading) return;
    if (hasActiveTrekking) {
      Alert.alert("Trekking en curso", "Debes finalizar tu recorrido activo antes de iniciar otra excursión.");
      return;
    }

    if (!selectedDraftId) {
      Alert.alert(
        "Selecciona una excursión",
        "Primero elige la excursión que preparaste.",
      );
      return;
    }

    const selectedDraft = drafts.find(
      (draft) => draft.local_id === selectedDraftId,
    );

    if (!selectedDraft) {
      Alert.alert(
        "Excursión no disponible",
        "Vuelve a seleccionar tu excursión preparada.",
      );
      return;
    }

    preparingLock.current = true;
    setIsDownloading(true);

    try {
      const trailId = selectedDraft.trail_id;

      // Comprobar una descarga completa y verificable del sendero.
      let isReady = await hasOfflineTrailSnapshot(trailId);

      if (!isReady) {
        try {
          await downloadOfflineCatalog();

          // Comprobar nuevamente la integridad después de guardar.
          isReady = await hasOfflineTrailSnapshot(trailId);

          if (isReady) await loadData();
        } catch (error) {
          // No se borran los datos existentes ante un fallo de red.
          console.warn(
            "[Hito] Descarga offline no disponible:",
            error,
          );

          isReady = await hasOfflineTrailSnapshot(trailId);
        }
      }

      if (!isReady) {
        Alert.alert(
          "Datos del sendero no disponibles",
          "Para iniciar este trekking necesitas descargar el catálogo completo de checkpoints. Conéctate a internet y vuelve a intentarlo antes de salir al sendero.",
        );
        return;
      }

      if (!permission?.granted) {
        const result = await requestPermission();

        if (!result.granted) {
          Alert.alert(
            "Permiso de cámara",
            "Hito necesita la cámara para leer el QR.",
          );
          return;
        }
      }

      scanningLock.current = false;
      setIsCameraVisible(true);
    } catch (error) {
      console.error(
        "[Hito] No se pudo preparar el Check-In:",
        error,
      );

      Alert.alert(
        "No se pudo preparar el Check-In",
        "Comprueba los datos guardados en el dispositivo y vuelve a intentarlo.",
      );
    } finally {
      preparingLock.current = false;
      setIsDownloading(false);
    }
  };

  // -------------------------------------------------------
  // ESCANEAR Y REALIZAR CHECK-IN
  // -------------------------------------------------------

  const handleQrScanned = async (
    result: BarcodeScanningResult,
  ) => {
    if (
      scanningLock.current ||
      !selectedDraftId ||
      !ownerUserId
    ) {
      return;
    }

    scanningLock.current = true;
    setIsProcessing(true);

    try {
      if (ENABLE_QR_PROXIMITY_VALIDATION) {
        const draft = drafts.find(item => item.local_id === selectedDraftId);
        if (!draft) throw new Error("Excursión no disponible.");
        await validateQrProximity(result.data, draft.trail_id);
      }
      const response = await startTrekkingByQr({
        trekkingLocalId: selectedDraftId,
        ownerUserId,
        qrIdentifier: result.data,
      });

      setActiveLocalTrekking(response.group);
      setIsCameraVisible(false);
      setCompleted(true);

      await loadData();
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "No fue posible registrar el Check-In.";

      setIsCameraVisible(false);

      Alert.alert(
        "Check-In no realizado",
        message,
      );
    } finally {
      scanningLock.current = false;
      setIsProcessing(false);
    }
  };

  // -------------------------------------------------------
  // NOMBRE DEL SENDERO
  // -------------------------------------------------------

  const getTrailName = (trailId: number) => {
    const trail = trails.find(
      (item) => item.id === trailId,
    );

    return trail?.name ??
      `Sendero #${trailId}`;
  };

  const confirmDeleteDraft = (draft: LocalTrekking) => {
    if (deletingLock.current || preparingLock.current || isLoading || !ownerUserId) return;
    deletingLock.current = true;
    setIsDeleting(true);

    const release = () => {
      deletingLock.current = false;
      setIsDeleting(false);
    };

    const removeDraft = async () => {
      try {
        const deleted = await deleteLocalTrekkingDraft(draft.local_id, ownerUserId);
        if (!deleted) {
          Alert.alert("No se pudo eliminar", "La excursión ya no está disponible como preparación.");
        } else {
          setDrafts(current => current.filter(item => item.local_id !== draft.local_id));
          setSelectedDraftId(current => current === draft.local_id ? null : current);
        }
        await loadData();
      } catch (error) {
        console.warn("[Hito] No se pudo eliminar la preparación", error);
        Alert.alert("No se pudo eliminar", "Vuelve a intentarlo.");
      } finally {
        release();
      }
    };

    Alert.alert(
      "¿Eliminar excursión?",
      `Se eliminará la preparación de ${getTrailName(draft.trail_id)} y sus acompañantes registrados. Esta acción no se puede deshacer.`,
      [
        { text: "Cancelar", style: "cancel", onPress: release },
        { text: "Eliminar", style: "destructive", onPress: () => { void removeDraft(); } },
      ],
      { cancelable: false },
    );
  };

  const openDraftOptions = (draft: LocalTrekking) => {
    if (deletingLock.current || preparingLock.current || isLoading) return;
    Alert.alert(getTrailName(draft.trail_id), "Opciones de excursión", [
      { text: "Cancelar", style: "cancel" },
      { text: "Eliminar excursión", style: "destructive", onPress: () => confirmDeleteDraft(draft) },
    ], { cancelable: true });
  };

  // -------------------------------------------------------
  // CHECK-IN COMPLETADO
  // -------------------------------------------------------

  if (completed) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.completedContainer}>
          <View style={styles.successIcon}>
            <Ionicons
              name="checkmark-circle"
              size={74}
              color={C.lime}
            />
          </View>

          <Text style={styles.completedTitle}>
            Check-In registrado
          </Text>

          <Text style={styles.completedDescription}>
            Tu excursión está en curso.
            El QR de entrada y la hora de inicio
            quedaron guardados en el dispositivo.
          </Text>

          <View style={styles.notice}>
            <Ionicons
              name="information-circle-outline"
              size={20}
              color={C.lime}
            />

            <Text style={styles.noticeText}>
              Puedes consultar tu recorrido y registrar los checkpoints desde Trekking en curso.
            </Text>
          </View>

          <Pressable
            style={styles.primaryButton}
            onPress={() =>
              router.replace("/(protected)")
            }
          >
            <Text style={styles.primaryButtonText}>
              Volver al inicio
            </Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  // -------------------------------------------------------
  // CÁMARA DE CHECK-IN
  // -------------------------------------------------------

  if (isCameraVisible) {
    return (
      <SafeAreaView style={styles.cameraScreen}>
        <CameraView
          style={styles.camera}
          facing="back"
          barcodeScannerSettings={{
            barcodeTypes: ["qr"],
          }}
          onBarcodeScanned={
            !isProcessing
              ? handleQrScanned
              : undefined
          }
        />

        <View style={styles.cameraHeader}>
          <Text style={styles.cameraTitle}>
            Escanea el QR de entrada
          </Text>

          <Text style={styles.cameraSubtitle}>
            Apunta al código físico de la portería.
          </Text>
        </View>

        <View style={styles.cameraFooter}>
          {isProcessing ? (
            <ActivityIndicator
              color={C.lime}
              size="large"
            />
          ) : (
            <Pressable
              style={styles.cancelButton}
              onPress={() =>
                setIsCameraVisible(false)
              }
            >
              <Ionicons
                name="close"
                size={18}
                color={C.white}
              />

              <Text style={styles.cancelText}>
                Cancelar
              </Text>
            </Pressable>
          )}
        </View>
      </SafeAreaView>
    );
  }

  // -------------------------------------------------------
  // SELECCIÓN DE EXCURSIÓN
  // -------------------------------------------------------

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <Pressable
          style={styles.backButton}
          onPress={() => router.back()}
        >
          <Ionicons
            name="chevron-back"
            size={24}
            color={C.white}
          />

          <Text style={styles.backText}>
            Volver
          </Text>
        </Pressable>

        <Text style={styles.title}>
          Mis excursiones preparadas
        </Text>

        <Text style={styles.description}>
          Selecciona tu excursión preparada
          y escanea el QR de entrada al
          llegar a la portería.
        </Text>


        {isLoading ? (
          <ActivityIndicator color={C.lime} />
        ) : drafts.length === 0 ? (
          <View style={styles.emptyCard}>
            <Ionicons
              name="clipboard"
              size={29}
              color={C.secondary}
            />

            <Text style={styles.emptyTitle}>
              No tienes excursiones preparadas
            </Text>

            <Text style={styles.emptyDescription}>
              Primero selecciona un sendero y
              guarda su preparación.
            </Text>
          </View>
        ) : (
          drafts.map((draft) => {
            const selected =
              selectedDraftId === draft.local_id;

            const count = participantCounts[draft.local_id];
            const modality = count == null ? "Modalidad no disponible" : count > 1 ? `En grupo · ${count} personas` : "Individual · 1 persona";
            return (
              <View
                key={draft.local_id}
                style={[styles.draftCard, selected && styles.selectedCard]}
              >
                <Pressable
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected, disabled: isDownloading || isDeleting }}
                  disabled={isDownloading || isDeleting}
                  onPress={() => setSelectedDraftId(draft.local_id)}
                  style={styles.draftSelection}
                >
                  <View style={styles.draftIcon}>
                    <Ionicons
                      name={count == null ? "trail-sign" : count > 1 ? "people" : "person"}
                      size={27}
                      color={C.white}
                    />
                  </View>

                  <View style={styles.draftText}>
                    <Text style={styles.draftName}>
                      {getTrailName(draft.trail_id)}
                    </Text>

                    <Text style={styles.draftStatus}>
                      {modality}
                    </Text>
                  </View>

                  <Ionicons
                    name={
                      selected
                        ? "checkmark-circle"
                        : "radio-button-off"
                    }
                    size={23}
                    color={
                      selected ? C.white : C.secondary
                    }
                  />
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Opciones de ${getTrailName(draft.trail_id)}`}
                  disabled={isDownloading || isDeleting}
                  onPress={() => openDraftOptions(draft)}
                  style={({ pressed }) => [styles.draftOptions, pressed && { opacity: 0.6 }]}
                >
                  <Ionicons name="ellipsis-horizontal" size={23} color={C.white} />
                </Pressable>
              </View>
            );
          })
        )}

        {/* INICIAR ESCANEO */}

        <Pressable
          style={[
            styles.primaryButton,
            (!selectedDraftId || isDownloading || isDeleting || isLoading || hasActiveTrekking) &&
              styles.disabledButton,
          ]}
          disabled={
            !selectedDraftId || isDownloading || isDeleting || isLoading || hasActiveTrekking
          }
          onPress={handleOpenCamera}
        >
          {isDownloading ? (
            <ActivityIndicator color={C.bg} />
          ) : (
            <Ionicons
              name="qr-code"
              size={21}
              color={C.bg}
            />
          )}

          <Text style={styles.primaryButtonText}>
            {isDownloading
              ? "Preparando datos..."
              : "Realizar Check-In"}
          </Text>
        </Pressable>

        <Text style={styles.bottomNote}>
          La preparación no inicia el trekking.
          La sesión comenzará únicamente después
          de validar el QR de portería.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

// ---------------------------------------------------------
// ESTILOS
// ---------------------------------------------------------

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: C.bg,
  },

  content: {
    paddingHorizontal: 20,
    paddingBottom: 140,
  },

  backButton: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    marginTop: 10,
    marginBottom: 28,
  },

  backText: {
    color: C.white,
    fontSize: 15,
    fontWeight: "600",
  },

  eyebrow: {
    color: C.lime,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1.5,
    marginBottom: 9,
  },

  title: {
    color: C.white,
    fontSize: 29,
    fontWeight: "800",
    marginBottom: 10,
  },

  description: {
    color: C.secondary,
    fontSize: 14,
    lineHeight: 22,
    marginBottom: 26,
  },

  sectionTitle: {
    color: C.white,
    fontSize: 19,
    fontWeight: "700",
    marginBottom: 14,
  },

  emptyCard: {
    alignItems: "center",
    backgroundColor: C.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: C.border,
    padding: 24,
    marginBottom: 22,
    gap: 10,
  },

  emptyTitle: {
    color: C.white,
    fontSize: 14,
    fontWeight: "700",
    textAlign: "center",
  },

  emptyDescription: {
    color: C.secondary,
    fontSize: 12,
    lineHeight: 18,
    textAlign: "center",
  },

  draftCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: C.surface,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: C.border,
    padding: 14,
    gap: 12,
    marginBottom: 10,
  },

  draftSelection: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },

  draftOptions: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },

  selectedCard: {
    borderColor: C.white,
    backgroundColor: "#292B2F",
  },

  draftIcon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: C.bg,
    alignItems: "center",
    justifyContent: "center",
  },

  draftText: {
    flex: 1,
  },

  draftName: {
    color: C.white,
    fontSize: 14,
    fontWeight: "700",
    marginBottom: 5,
  },

  draftStatus: {
    color: C.secondary,
    fontSize: 12,
  },

  primaryButton: {
    minHeight: 56,
    backgroundColor: C.white,
    borderRadius: 15,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    marginTop: 18,
    paddingHorizontal: 15,
  },

  primaryButtonText: {
    color: C.bg,
    fontSize: 15,
    fontWeight: "800",
  },

  disabledButton: {
    opacity: 0.4,
  },

  bottomNote: {
    textAlign: "center",
    color: C.secondary,
    fontSize: 12,
    lineHeight: 19,
    marginTop: 16,
  },

  cameraScreen: {
    flex: 1,
    backgroundColor: C.bg,
  },

  camera: {
    ...StyleSheet.absoluteFillObject,
  },

  cameraHeader: {
    backgroundColor: "rgba(11,12,13,0.85)",
    paddingHorizontal: 20,
    paddingVertical: 24,
  },

  cameraTitle: {
    color: C.white,
    fontSize: 22,
    fontWeight: "800",
    textAlign: "center",
  },

  cameraSubtitle: {
    color: C.secondary,
    fontSize: 13,
    textAlign: "center",
    marginTop: 8,
  },

  cameraFooter: {
    marginTop: "auto",
    backgroundColor: "rgba(11,12,13,0.85)",
    padding: 25,
    minHeight: 115,
    justifyContent: "center",
  },

  cancelButton: {
    minHeight: 49,
    backgroundColor: C.surface,
    borderRadius: 13,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
  },

  cancelText: {
    color: C.white,
    fontSize: 14,
    fontWeight: "700",
  },

  completedContainer: {
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: 24,
    alignItems: "center",
  },

  successIcon: {
    marginBottom: 22,
  },

  completedTitle: {
    color: C.white,
    fontSize: 27,
    fontWeight: "800",
    marginBottom: 12,
    textAlign: "center",
  },

  completedDescription: {
    color: C.secondary,
    fontSize: 14,
    lineHeight: 22,
    textAlign: "center",
  },

  notice: {
    backgroundColor: C.limeDim,
    borderRadius: 14,
    padding: 15,
    flexDirection: "row",
    gap: 12,
    marginTop: 25,
  },

  noticeText: {
    color: C.white,
    fontSize: 12,
    lineHeight: 19,
    flex: 1,
  },
});
