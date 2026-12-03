
import { useEffect, useRef, useState } from "react";
import {
  Pressable,
  ScrollView,
  Alert,
  ActivityIndicator,
  Modal,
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
  useLocalSearchParams,
} from "expo-router";
import {
  Ionicons,
  MaterialCommunityIcons,
} from "@expo/vector-icons";
import Svg from "react-native-svg";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";

import {
  removeBlackBackground,
} from "@/features/trekking/services/transparentSharePng";

import {
  useAuth,
} from "@/features/auth/context/AuthContext";

import {
  getUserIdFromToken,
} from "@/features/auth/utils/tokenIdentity";

import {
  getTrekkingShareData,
  type TrekkingShareData,
} from "@/features/trekking/services/trekkingShareData";

import {
  TrekkingShareCard,
  SHARE_CARD_HEIGHT,
  SHARE_CARD_WIDTH,
} from "@/features/trekking/components/TrekkingShareCard";

const COLORS = {
  bg: "#0B0C0D",
  surface: "#17181B",
  surfaceAlt: "#202226",
  white: "#FFFFFF",
  secondary: "#9BA1A6",
  tertiary: "#6E7378",
  lime: "#C6FF4D",
  limeDim: "rgba(198,255,77,0.11)",
  limeBorder: "rgba(198,255,77,0.25)",
  border: "rgba(255,255,255,0.09)",
  divider: "rgba(255,255,255,0.11)",
};

// --------------------------------------------------
// FUNCIONES DE FORMATO
// --------------------------------------------------

function getDuration(
  startedAt: string,
  finishedAt: string,
): string | null {
  const start = Date.parse(startedAt);
  const end = Date.parse(finishedAt);

  if (
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    end < start
  ) {
    return null;
  }

  const totalMinutes = Math.round(
    (end - start) / 60000,
  );

  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (hours === 0) {
    return `${minutes}m`;
  }

  return `${hours}h ${minutes}m`;
}

function formatShortDate(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleDateString("es-CL", {
    weekday: "long",
    day: "numeric",
    month: "short",
  });
}

function formatTime(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  return date.toLocaleTimeString("es-CL", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

// --------------------------------------------------
// COMPONENTES VISUALES ORIGINALES
// --------------------------------------------------

function SuccessEmblem() {
  return (
    <View style={styles.emblemOuter}>
      <View style={styles.emblemInner}>
        <Ionicons
          name="checkmark"
          size={31}
          color={COLORS.bg}
        />
      </View>
    </View>
  );
}

function MountainIllustration() {
  return (
    <View
      style={styles.mountainScene}
      pointerEvents="none"
    >
      <View style={styles.sun} />

      <MaterialCommunityIcons
        name="image-filter-hdr"
        size={170}
        color="#39423A"
        style={styles.mountainBack}
      />

      <MaterialCommunityIcons
        name="image-filter-hdr"
        size={190}
        color="#58664C"
        style={styles.mountainFront}
      />

      <View style={styles.mountainFade} />
    </View>
  );
}

function InfoCell({
  icon,
  label,
  value,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
}) {
  return (
    <View style={styles.infoCell}>
      <View style={styles.infoIcon}>
        <Ionicons
          name={icon}
          size={17}
          color={COLORS.lime}
        />
      </View>

      <Text style={styles.infoLabel}>
        {label}
      </Text>

      <Text
        style={styles.infoValue}
        numberOfLines={2}
        adjustsFontSizeToFit
        minimumFontScale={0.8}
      >
        {value}
      </Text>
    </View>
  );
}

// --------------------------------------------------
// PANTALLA PRINCIPAL
// --------------------------------------------------

export default function TrekkingSummaryScreen() {
  const {
    lastCompletedTrekking,
    setLastCompletedTrekking,
    accessToken,
  } = useAuth();

  const params = useLocalSearchParams<{
    localId?: string;
    trailId?: string;
    startedAt?: string;
    finishedAt?: string;
    shareOnly?: string;
  }>();

  const shareOnly = params.shareOnly === "1";

  // --------------------------------------------------
  // VALIDACIÓN DEL TREKKING LOCAL
  // --------------------------------------------------

  const localSummaryValid =
    typeof params.localId === "string" &&
    params.localId.length > 0 &&
    typeof params.trailId === "string" &&
    /^[1-9]\d*$/.test(params.trailId) &&
    typeof params.startedAt === "string" &&
    Number.isFinite(Date.parse(params.startedAt)) &&
    typeof params.finishedAt === "string" &&
    Number.isFinite(Date.parse(params.finishedAt)) &&
    Date.parse(params.finishedAt) >=
      Date.parse(params.startedAt);

  const completedTrekking = localSummaryValid
    ? {
        id: params.localId!,
        trail: Number(params.trailId),
        started_at: params.startedAt!,
        finished_at: params.finishedAt!,
      }
    : lastCompletedTrekking;

  const insets = useSafeAreaInsets();

  const { width, height } = useWindowDimensions();

  // --------------------------------------------------
  // ESTADOS DE COMPARTIR
  // --------------------------------------------------

  const [shareData, setShareData] =
    useState<TrekkingShareData | null>(null);

  const [shareVisible, setShareVisible] =
    useState(shareOnly);

  const [sharing, setSharing] =
    useState(false);

  const [shareLoading, setShareLoading] =
    useState(false);

  const shareCardRef = useRef<Svg>(null);

  const previewScale = Math.max(
    0.1,
    Math.min(
      1,
      (width - 28) / SHARE_CARD_WIDTH,
      (height - 185) / SHARE_CARD_HEIGHT,
    ),
  );

  // --------------------------------------------------
  // IDENTIFICAR PROPIETARIO
  // --------------------------------------------------

  const ownerUserId = (() => {
    if (!accessToken) {
      return undefined;
    }

    try {
      return getUserIdFromToken(accessToken);
    } catch {
      return undefined;
    }
  })();

  const shareLocalId = localSummaryValid
    ? params.localId
    : undefined;

  const shareTrailId = completedTrekking?.trail;
  const shareStartedAt = completedTrekking?.started_at;
  const shareFinishedAt = completedTrekking?.finished_at;

  // --------------------------------------------------
  // CARGAR DATOS DE LA EXCURSIÓN
  // --------------------------------------------------

  useEffect(() => {
    if (
      !shareTrailId ||
      !shareStartedAt ||
      !shareFinishedAt
    ) {
      setShareData(null);
      setShareLoading(false);
      return;
    }

    let alive = true;

    setShareLoading(true);

    void getTrekkingShareData({
      localId: shareLocalId,
      ownerUserId,
      trailId: shareTrailId,
      startedAt: shareStartedAt,
      finishedAt: shareFinishedAt,
    })
      .then((data) => {
        if (alive) {
          setShareData(data);
        }
      })
      .catch((error) => {
        console.error(
          "[Hito Compartir] Error leyendo recorrido:",
          error,
        );

        if (alive) {
          setShareData(null);
        }
      })
      .finally(() => {
        if (alive) {
          setShareLoading(false);
        }
      });

    return () => {
      alive = false;
    };
  }, [
    shareLocalId,
    ownerUserId,
    shareTrailId,
    shareStartedAt,
    shareFinishedAt,
  ]);

  // --------------------------------------------------
  // ABRIR DIRECTAMENTE DESDE HISTORIAL
  // --------------------------------------------------

  useEffect(() => {
    if (shareOnly && completedTrekking) {
      setShareVisible(true);
    }
  }, [shareOnly, completedTrekking?.id]);

  useEffect(() => {
    if (!completedTrekking) {
      router.replace("/");
    }
  }, [completedTrekking]);

  // --------------------------------------------------
  // NAVEGACIÓN
  // --------------------------------------------------

  const closeSharePreview = () => {
    setShareVisible(false);

    if (shareOnly) {
      router.back();
    }
  };

  const handleFinish = () => {
    setLastCompletedTrekking(null);
    router.replace("/");
  };

  // --------------------------------------------------
  // GENERAR Y COMPARTIR PNG
  // --------------------------------------------------
  // Se exporta desde el SVG.
  // Después se eliminan los píxeles negros
  // antes de guardar el archivo.
  // --------------------------------------------------

  const handleShare = async () => {
    if (
      !shareCardRef.current ||
      !shareData ||
      sharing ||
      shareLoading
    ) {
      return;
    }

    setSharing(true);

    try {
      const available =
        await Sharing.isAvailableAsync();

      if (!available) {
        Alert.alert(
          "Compartir",
          "No hay aplicaciones disponibles para compartir esta imagen.",
        );
        return;
      }

      // 1. Exportar SVG como PNG Base64.

      const base64 = await new Promise<string>(
        (resolve, reject) => {
          const svg = shareCardRef.current;

          if (!svg) {
            reject(
              new Error(
                "La tarjeta SVG no está disponible.",
              ),
            );
            return;
          }

          try {
            svg.toDataURL(
              (data: string) => {
                if (!data) {
                  reject(
                    new Error(
                      "El SVG no produjo una imagen.",
                    ),
                  );
                  return;
                }

                resolve(data);
              },
              {
                width: 1080,
                height: 1920,
              },
            );
          } catch (error) {
            reject(error);
          }
        },
      );

      // 2. Verificar directorio de caché.

      const cacheDirectory =
        FileSystem.cacheDirectory;

      if (!cacheDirectory) {
        throw new Error(
          "No está disponible el directorio temporal.",
        );
      }

      // 3. Crear archivo PNG temporal.

      const uri =
        `${cacheDirectory}hito-compartir-${Date.now()}.png`;

      // 4. CORRECCIÓN NUEVA:
      // Procesar el PNG antes de compartir.
      //
      // La función elimina píxeles negros
      // o casi negros, conservando los
      // elementos blancos y verde lima.
      //
      // Esto solo debe usarse en esta tarjeta
      // minimalista, no en fotografías.

      const transparentBase64 =
        removeBlackBackground(base64);

      // 5. Guardar el PNG corregido.

      await FileSystem.writeAsStringAsync(
        uri,
        transparentBase64,
        {
          encoding:
            FileSystem.EncodingType.Base64,
        },
      );

      // 6. Abrir menú nativo de compartir.

      await Sharing.shareAsync(uri, {
        mimeType: "image/png",
        dialogTitle: "Compartir recorrido Hito",
        UTI: "public.png",
      });
    } catch (error) {
      console.error(
        "[Hito Compartir] Error al exportar PNG:",
        error,
      );

      Alert.alert(
        "No se pudo compartir",
        "No fue posible generar la imagen. Intenta nuevamente.",
      );
    } finally {
      setSharing(false);
    }
  };

  // --------------------------------------------------
  // PROTECCIÓN
  // --------------------------------------------------

  if (!completedTrekking) {
    return null;
  }

  const isCompact = height < 740;
  const isNarrow = width < 360;

  const bottomSpace = Math.max(
    insets.bottom + 32,
    110,
  );

  const duration = completedTrekking.finished_at
    ? getDuration(
        completedTrekking.started_at,
        completedTrekking.finished_at,
      )
    : null;

  const startTime = formatTime(
    completedTrekking.started_at,
  );

  const finishTime = completedTrekking.finished_at
    ? formatTime(
        completedTrekking.finished_at,
      )
    : null;

  // --------------------------------------------------
  // INTERFAZ
  // --------------------------------------------------

  return (
    <SafeAreaView
      style={styles.container}
      edges={["top", "left", "right"]}
    >
      {shareOnly ? (
        <View style={styles.shareOnlyBackground} />
      ) : (
        <ScrollView
          style={styles.scroll}
          showsVerticalScrollIndicator={false}
          bounces
          contentContainerStyle={[
            styles.scrollContent,
            {
              paddingHorizontal: isNarrow ? 16 : 20,
              paddingTop: isCompact ? 14 : 25,
              paddingBottom: bottomSpace,
            },
          ]}
        >
          {/* ENCABEZADO */}

          <View style={styles.header}>
            <Text style={styles.eyebrow}>
              HITO / EXPEDICIÓN FINALIZADA
            </Text>

            <SuccessEmblem />

            <Text
              style={[
                styles.title,
                {
                  fontSize: isNarrow ? 27 : 32,
                },
              ]}
            >
              ¡Lo conseguiste!
            </Text>
          </View>

          {/* TARJETA PRINCIPAL */}

          <View style={styles.expeditionCard}>
            {/* CABECERA */}

            <View style={styles.cardHeader}>
              <View style={styles.cardBrand}>
                <Ionicons
                  name="trail-sign-outline"
                  size={17}
                  color={COLORS.lime}
                />

                <Text style={styles.cardBrandText}>
                  HITO
                </Text>
              </View>

              <View style={styles.completedBadge}>
                <View style={styles.badgeDot} />

                <Text style={styles.completedBadgeText}>
                  COMPLETADO
                </Text>
              </View>
            </View>

            {/* SENDERO */}

            <View style={styles.cardIntro}>
              <Text style={styles.cardEyebrow}>
                RECORRIDO COMPLETADO
              </Text>

              <Text
                style={[
                  styles.trailTitle,
                  {
                    fontSize: isNarrow ? 27 : 32,
                  },
                ]}
              >
                {shareData?.trailName ?? "Sendero"}
              </Text>

              <View style={styles.activityLabel}>
                <Ionicons
                  name="walk-outline"
                  size={15}
                  color={COLORS.secondary}
                />

                <Text style={styles.activityLabelText}>
                  Senderismo · Recorrido registrado
                </Text>
              </View>
            </View>

            <MountainIllustration />

            {/* DURACIÓN */}

            <View style={styles.durationSection}>
              <Text style={styles.durationLabel}>
                TIEMPO EN RUTA
              </Text>

              <Text
                style={[
                  styles.durationValue,
                  {
                    fontSize: isNarrow ? 43 : 52,
                  },
                ]}
                adjustsFontSizeToFit
                numberOfLines={1}
              >
                {duration ?? "—"}
              </Text>
            </View>

            {/* SEPARADOR */}

            <View style={styles.cardDivider}>
              <View style={styles.dividerNotchLeft} />
              <View style={styles.dividerLine} />
              <View style={styles.dividerNotchRight} />
            </View>

            {/* DETALLES */}

            <View style={styles.detailsSection}>
              <Text style={styles.detailsHeading}>
                DETALLES DEL RECORRIDO
              </Text>

              <View style={styles.detailsGrid}>
                <InfoCell
                  icon="calendar-outline"
                  label="Fecha"
                  value={formatShortDate(
                    completedTrekking.started_at,
                  )}
                />

                <InfoCell
                  icon="time-outline"
                  label="Inicio"
                  value={startTime}
                />

                {finishTime && (
                  <InfoCell
                    icon="flag-outline"
                    label="Término"
                    value={finishTime}
                  />
                )}
              </View>
            </View>

            {/* PIE DE TARJETA */}

            <View style={styles.cardFooter}>
              <View>
                <Text style={styles.footerSmall}>
                  FINALIZADO
                </Text>

                <Text style={styles.footerId}>
                  {formatShortDate(
                    completedTrekking.finished_at ??
                      completedTrekking.started_at,
                  )}
                </Text>
              </View>
            </View>
          </View>

          {/* COMPARTIR */}

          <View style={styles.shareSection}>
            <Text style={styles.sectionTitle}>
              Comparte este logro con quien quieras.
            </Text>

            <Pressable
              onPress={() => setShareVisible(true)}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.shareButton,
                pressed && styles.pressed,
              ]}
            >
              <Ionicons
                name="share-social-outline"
                size={20}
                color={COLORS.white}
              />

              <Text style={styles.shareButtonText}>
                Compartir aventura
              </Text>

              <Ionicons
                name="arrow-forward"
                size={19}
                color={COLORS.white}
              />
            </Pressable>
          </View>

          {/* ESTADO DE GUARDADO */}

          <View style={styles.messageCard}>
            <View style={styles.messageIcon}>
              <Ionicons
                name="shield-checkmark-outline"
                size={21}
                color={COLORS.lime}
              />
            </View>

            <View style={styles.messageContent}>
              <Text style={styles.messageTitle}>
                Recorrido registrado
              </Text>

              <Text style={styles.messageText}>
                {localSummaryValid
                  ? "Tu recorrido quedó guardado en el dispositivo. " +
                    "Los datos pendientes se sincronizarán cuando haya conexión."
                  : "Tus datos de checkpoints sincronizados " +
                    "han quedado registrados en el sistema."}
              </Text>
            </View>
          </View>

          {/* VOLVER */}

          <Pressable
            onPress={handleFinish}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.finishButton,
              pressed && styles.pressed,
            ]}
          >
            <Ionicons
              name="compass-outline"
              size={20}
              color={COLORS.bg}
            />

            <Text style={styles.finishButtonText}>
              Volver a explorar
            </Text>

            <Ionicons
              name="arrow-forward"
              size={19}
              color={COLORS.bg}
            />
          </Pressable>

          <Text style={styles.bottomBrand}>
            HITO · EXPLORA CON SEGURIDAD
          </Text>
        </ScrollView>
      )}

      {/* VISTA PREVIA */}

      <Modal
        visible={shareVisible}
        animationType="slide"
        transparent
        statusBarTranslucent
        onRequestClose={closeSharePreview}
      >
        <View style={styles.shareOverlay}>
          {/* CABECERA */}

          <View style={styles.shareModalHeader}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cerrar vista previa"
              onPress={closeSharePreview}
              hitSlop={10}
            >
              <Ionicons
                name="close"
                size={27}
                color={COLORS.white}
              />
            </Pressable>

            <Text style={styles.shareModalTitle}>
              Vista previa
            </Text>

            <View style={{ width: 27 }} />
          </View>

          {/* TARJETA SVG */}

          {shareLoading ? (
            <ActivityIndicator
              color={COLORS.lime}
              size="large"
            />
          ) : shareData ? (
            <View
              style={{
                width: SHARE_CARD_WIDTH * previewScale,
                height: SHARE_CARD_HEIGHT * previewScale,
              }}
            >
              <View
                style={{
                  position: "absolute",
                  left:
                    (
                      SHARE_CARD_WIDTH * previewScale -
                      SHARE_CARD_WIDTH
                    ) / 2,
                  top:
                    (
                      SHARE_CARD_HEIGHT * previewScale -
                      SHARE_CARD_HEIGHT
                    ) / 2,
                  transform: [
                    { scale: previewScale },
                  ],
                }}
              >
                <TrekkingShareCard
                  ref={shareCardRef}
                  data={shareData}
                />
              </View>
            </View>
          ) : (
            <Text style={styles.shareModalError}>
              No fue posible cargar los datos de esta excursión.
            </Text>
          )}

          {/* BOTÓN COMPARTIR */}

          <Pressable
            accessibilityRole="button"
            disabled={
              !shareData ||
              sharing ||
              shareLoading
            }
            onPress={() => void handleShare()}
            style={[
              styles.shareModalButton,
              (
                !shareData ||
                sharing ||
                shareLoading
              ) && {
                opacity: 0.5,
              },
            ]}
          >
            {sharing ? (
              <ActivityIndicator
                color={COLORS.bg}
              />
            ) : (
              <Ionicons
                name="share-outline"
                size={20}
                color={COLORS.bg}
              />
            )}

            <Text style={styles.shareModalButtonText}>
              {sharing
                ? "Preparando imagen..."
                : "Compartir imagen"}
            </Text>
          </Pressable>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

// --------------------------------------------------
// ESTILOS
// --------------------------------------------------

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },

  scroll: {
    flex: 1,
  },

  scrollContent: {
    flexGrow: 1,
  },

  pressed: {
    opacity: 0.78,
  },

  shareOnlyBackground: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },

  shareOverlay: {
    flex: 1,
    backgroundColor: "#080D0B",
    alignItems: "center",
    justifyContent: "space-evenly",
    paddingVertical: 18,
  },

  shareModalHeader: {
    width: "100%",
    paddingHorizontal: 23,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  shareModalTitle: {
    color: COLORS.white,
    fontSize: 16,
    fontWeight: "700",
  },

  shareModalError: {
    color: COLORS.secondary,
    padding: 25,
    textAlign: "center",
  },

  shareModalButton: {
    backgroundColor: COLORS.lime,
    borderRadius: 17,
    paddingHorizontal: 30,
    minHeight: 54,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },

  shareModalButtonText: {
    color: COLORS.bg,
    fontSize: 15,
    fontWeight: "800",
  },

  header: {
    alignItems: "center",
    marginBottom: 27,
  },

  eyebrow: {
    color: COLORS.lime,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.7,
    textAlign: "center",
    marginBottom: 20,
  },

  emblemOuter: {
    width: 82,
    height: 82,
    borderRadius: 41,
    backgroundColor: COLORS.limeDim,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 18,
    borderWidth: 1,
    borderColor: COLORS.limeBorder,
  },

  emblemInner: {
    width: 57,
    height: 57,
    borderRadius: 29,
    backgroundColor: COLORS.lime,
    alignItems: "center",
    justifyContent: "center",
  },

  title: {
    color: COLORS.white,
    fontWeight: "800",
    letterSpacing: -1,
    textAlign: "center",
  },

  expeditionCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 25,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: "hidden",
  },

  cardHeader: {
    paddingHorizontal: 19,
    paddingTop: 20,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },

  cardBrand: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },

  cardBrandText: {
    color: COLORS.white,
    fontSize: 13,
    fontWeight: "800",
    letterSpacing: 2.2,
  },

  completedBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: COLORS.limeDim,
    borderWidth: 1,
    borderColor: COLORS.limeBorder,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 30,
    flexShrink: 1,
  },

  badgeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.lime,
  },

  completedBadgeText: {
    color: COLORS.lime,
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 0.8,
  },

  cardIntro: {
    paddingHorizontal: 19,
    paddingTop: 27,
  },

  cardEyebrow: {
    color: COLORS.tertiary,
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1.2,
    marginBottom: 9,
  },

  trailTitle: {
    color: COLORS.white,
    fontWeight: "800",
    letterSpacing: -0.8,
  },

  activityLabel: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    marginTop: 10,
  },

  activityLabelText: {
    color: COLORS.secondary,
    fontSize: 12,
    flexShrink: 1,
  },

  mountainScene: {
    height: 145,
    position: "relative",
    overflow: "hidden",
    marginTop: 8,
  },

  sun: {
    position: "absolute",
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.lime,
    opacity: 0.82,
    top: 12,
    right: 64,
  },

  mountainBack: {
    position: "absolute",
    bottom: -51,
    left: -10,
    opacity: 0.9,
  },

  mountainFront: {
    position: "absolute",
    bottom: -58,
    right: -7,
    opacity: 0.95,
  },

  mountainFade: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: 24,
    backgroundColor: COLORS.surface,
    opacity: 0.15,
  },

  durationSection: {
    alignItems: "center",
    paddingHorizontal: 15,
    paddingTop: 10,
    paddingBottom: 25,
  },

  durationLabel: {
    color: COLORS.secondary,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.8,
    marginBottom: 7,
  },

  durationValue: {
    color: COLORS.lime,
    fontWeight: "800",
    letterSpacing: -1.8,
    textAlign: "center",
  },

  cardDivider: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 22,
  },

  dividerNotchLeft: {
    width: 15,
    height: 24,
    backgroundColor: COLORS.bg,
    borderTopRightRadius: 12,
    borderBottomRightRadius: 12,
  },

  dividerLine: {
    flex: 1,
    height: 1,
    borderTopWidth: 1,
    borderTopColor: COLORS.divider,
    borderStyle: "dashed",
    marginHorizontal: 7,
  },

  dividerNotchRight: {
    width: 15,
    height: 24,
    backgroundColor: COLORS.bg,
    borderTopLeftRadius: 12,
    borderBottomLeftRadius: 12,
  },

  detailsSection: {
    paddingHorizontal: 18,
    paddingBottom: 22,
  },

  detailsHeading: {
    color: COLORS.tertiary,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.4,
    marginBottom: 17,
  },

  detailsGrid: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 7,
  },

  infoCell: {
    flex: 1,
    alignItems: "center",
    minWidth: 0,
  },

  infoIcon: {
    width: 35,
    height: 35,
    borderRadius: 12,
    backgroundColor: COLORS.limeDim,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 9,
  },

  infoLabel: {
    color: COLORS.tertiary,
    fontSize: 11,
    marginBottom: 6,
  },

  infoValue: {
    color: COLORS.white,
    fontSize: 12,
    fontWeight: "700",
    textAlign: "center",
  },

  cardFooter: {
    marginHorizontal: 19,
    borderTopWidth: 1,
    borderTopColor: COLORS.divider,
    paddingVertical: 17,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },

  footerSmall: {
    color: COLORS.tertiary,
    fontSize: 9,
    fontWeight: "700",
    letterSpacing: 1.2,
  },

  footerId: {
    color: COLORS.white,
    fontSize: 15,
    fontWeight: "800",
    marginTop: 4,
  },

  shareSection: {
    marginTop: 28,
  },

  sectionTitle: {
    color: COLORS.white,
    fontSize: 17,
    fontWeight: "700",
    letterSpacing: -0.3,
    marginBottom: 16,
  },

  shareButton: {
    minHeight: 54,
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 17,
    gap: 12,
  },

  shareButtonText: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: "700",
    flex: 1,
  },

  messageCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    marginTop: 19,
    padding: 16,
    backgroundColor: COLORS.limeDim,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.limeBorder,
  },

  messageIcon: {
    width: 39,
    height: 39,
    borderRadius: 12,
    backgroundColor: "rgba(198,255,77,0.10)",
    alignItems: "center",
    justifyContent: "center",
  },

  messageContent: {
    flex: 1,
  },

  messageTitle: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: "800",
    marginBottom: 5,
  },

  messageText: {
    color: COLORS.secondary,
    fontSize: 12,
    lineHeight: 19,
  },

  finishButton: {
    minHeight: 56,
    borderRadius: 16,
    backgroundColor: COLORS.lime,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 17,
    gap: 12,
    marginTop: 23,
  },

  finishButtonText: {
    color: COLORS.bg,
    fontSize: 14,
    fontWeight: "800",
    flex: 1,
  },

  bottomBrand: {
    color: COLORS.tertiary,
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1.4,
    textAlign: "center",
    marginTop: 24,
  },
});
