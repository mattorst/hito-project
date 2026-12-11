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
  bg: "#0A0B0D",
  surface: "#14161A",
  surfaceSoft: "#1B1E24",
  surfaceMuted: "#20242C",
  card: "rgba(255,255,255,0.04)",
  cardStrong: "rgba(255,255,255,0.07)",
  border: "rgba(255,255,255,0.08)",
  borderStrong: "rgba(255,255,255,0.12)",
  white: "#FFFFFF",
  primaryText: "#F5F7FA",
  secondaryText: "#A3ABB7",
  tertiaryText: "#7C8593",
  accent: "#C9FF66",
  accentSoft: "rgba(201,255,102,0.12)",
  blueSoft: "rgba(120, 165, 255, 0.13)",
  blue: "#8FB3FF",
  success: "#B7F36B",
  dangerSoft: "rgba(255,255,255,0.03)",
  modalBg: "rgba(4,5,7,0.94)",
};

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

  const totalMinutes = Math.round((end - start) / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (hours === 0) {
    return `${minutes} min`;
  }

  if (minutes === 0) {
    return `${hours} h`;
  }

  return `${hours} h ${minutes} min`;
}

function formatShortDate(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  const formatted = date.toLocaleDateString("es-CL", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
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

function SummaryStat({
  icon,
  label,
  value,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
}) {
  return (
    <View style={styles.statCard}>
      <View style={styles.statIconWrap}>
        <Ionicons
          name={icon}
          size={18}
          color={COLORS.white}
        />
      </View>

      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue}>{value}</Text>
    </View>
  );
}

function DetailRow({
  icon,
  label,
  value,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
}) {
  return (
    <View style={styles.detailRow}>
      <View style={styles.detailRowLeft}>
        <View style={styles.detailRowIcon}>
          <Ionicons
            name={icon}
            size={16}
            color={COLORS.blue}
          />
        </View>

        <Text style={styles.detailRowLabel}>{label}</Text>
      </View>

      <Text style={styles.detailRowValue}>{value}</Text>
    </View>
  );
}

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

  const localSummaryValid =
    typeof params.localId === "string" &&
    params.localId.length > 0 &&
    typeof params.trailId === "string" &&
    /^[1-9]\d*$/.test(params.trailId) &&
    typeof params.startedAt === "string" &&
    Number.isFinite(Date.parse(params.startedAt)) &&
    typeof params.finishedAt === "string" &&
    Number.isFinite(Date.parse(params.finishedAt)) &&
    Date.parse(params.finishedAt) >= Date.parse(params.startedAt);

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

  const [shareData, setShareData] = useState<TrekkingShareData | null>(null);
  const [shareVisible, setShareVisible] = useState(shareOnly);
  const [sharing, setSharing] = useState(false);
  const [shareLoading, setShareLoading] = useState(false);

  const shareCardRef = useRef<Svg>(null);

  const previewScale = Math.max(
    0.1,
    Math.min(
      1,
      (width - 28) / SHARE_CARD_WIDTH,
      (height - 190) / SHARE_CARD_HEIGHT,
    ),
  );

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
          "[Compartir] Error leyendo recorrido:",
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
      const available = await Sharing.isAvailableAsync();

      if (!available) {
        Alert.alert(
          "Compartir",
          "No hay aplicaciones disponibles para compartir esta imagen.",
        );
        return;
      }

      const base64 = await new Promise<string>((resolve, reject) => {
        const svg = shareCardRef.current;

        if (!svg) {
          reject(
            new Error("La tarjeta SVG no está disponible."),
          );
          return;
        }

        try {
          svg.toDataURL(
            (data: string) => {
              if (!data) {
                reject(
                  new Error("El SVG no produjo una imagen."),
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
      });

      const cacheDirectory = FileSystem.cacheDirectory;

      if (!cacheDirectory) {
        throw new Error(
          "No está disponible el directorio temporal.",
        );
      }

      const uri = `${cacheDirectory}trekking-share-${Date.now()}.png`;
      const transparentBase64 = removeBlackBackground(base64);

      await FileSystem.writeAsStringAsync(uri, transparentBase64, {
        encoding: FileSystem.EncodingType.Base64,
      });

      await Sharing.shareAsync(uri, {
        mimeType: "image/png",
        dialogTitle: "Compartir resumen del recorrido",
        UTI: "public.png",
      });
    } catch (error) {
      console.error(
        "[Compartir] Error al exportar PNG:",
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

  if (!completedTrekking) {
    return null;
  }

  const isCompact = height < 740;
  const isNarrow = width < 360;
  const bottomSpace = Math.max(insets.bottom + 30, 108);

  const duration = completedTrekking.finished_at
    ? getDuration(
        completedTrekking.started_at,
        completedTrekking.finished_at,
      )
    : null;

  const startTime = formatTime(completedTrekking.started_at);
  const finishTime = completedTrekking.finished_at
    ? formatTime(completedTrekking.finished_at)
    : null;

  const statusText = localSummaryValid
    ? "Guardado en el dispositivo"
    : "Sincronizado correctamente";

  const statusDescription = localSummaryValid
    ? "El recorrido quedó almacenado localmente y se sincronizará cuando exista conexión disponible."
    : "Los registros del recorrido y sus checkpoints ya forman parte del sistema.";

  const finishedDate = formatShortDate(
    completedTrekking.finished_at ?? completedTrekking.started_at,
  );

  const headingTitle = shareData?.trailName ?? "Recorrido finalizado";
  const headingDate = formatShortDate(completedTrekking.started_at);

  const compactDuration = duration ?? "—";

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
              paddingTop: isCompact ? 14 : 22,
              paddingBottom: bottomSpace,
            },
          ]}
        >
          <View style={styles.heroCard}>
            <View style={styles.heroTopRow}>
              <View style={styles.heroPill}>
                <Ionicons
                  name="checkmark-circle"
                  size={14}
                  color={COLORS.success}
                />
                <Text style={styles.heroPillText}>Completado</Text>
              </View>

              <View style={styles.heroMiniBadge}>
                <Ionicons
                  name="sparkles-outline"
                  size={13}
                  color={COLORS.secondaryText}
                />
                <Text style={styles.heroMiniBadgeText}>Resumen</Text>
              </View>
            </View>

            <Text
              style={[
                styles.heroTitle,
                { fontSize: isNarrow ? 28 : 32 },
              ]}
            >
              {headingTitle}
            </Text>

            <Text style={styles.heroSubtitle}>{headingDate}</Text>

            <View style={styles.heroDurationWrap}>
              <Text style={styles.heroDurationLabel}>Duración total</Text>
              <Text
                style={[
                  styles.heroDurationValue,
                  { fontSize: isNarrow ? 30 : 36 },
                ]}
                adjustsFontSizeToFit
                numberOfLines={1}
              >
                {compactDuration}
              </Text>
            </View>
          </View>

          <View style={styles.statsRow}>
            <SummaryStat
              icon="time-outline"
              label="Inicio"
              value={startTime}
            />

            <SummaryStat
              icon="flag-outline"
              label="Término"
              value={finishTime ?? "—"}
            />

            <SummaryStat
              icon="calendar-outline"
              label="Fecha"
              value={formatShortDate(completedTrekking.started_at)}
            />
          </View>

          <View style={styles.sectionCard}>
            <View style={styles.sectionHeader}>
              <View>
                <Text style={styles.sectionEyebrow}>Detalle</Text>
                <Text style={styles.sectionTitle}>Información del recorrido</Text>
              </View>

              <View style={styles.sectionHeaderIcon}>
                <MaterialCommunityIcons
                  name="map-marker-path"
                  size={18}
                  color={COLORS.white}
                />
              </View>
            </View>

            <View style={styles.sectionBody}>
              <DetailRow
                icon="trail-sign-outline"
                label="Sendero"
                value={shareData?.trailName ?? "No disponible"}
              />

              <DetailRow
                icon="walk-outline"
                label="Actividad"
                value="Senderismo"
              />

              <DetailRow
                icon="checkmark-done-outline"
                label="Estado"
                value="Completado"
              />

              <DetailRow
                icon="document-text-outline"
                label="Registro"
                value={statusText}
              />
            </View>
          </View>

          <View style={styles.sectionCard}>
            <View style={styles.sectionHeader}>
              <View>
                <Text style={styles.sectionEyebrow}>Compartir</Text>
                <Text style={styles.sectionTitle}>Resumen visual</Text>
              </View>

              <View style={styles.sectionHeaderIconMuted}>
                <Ionicons
                  name="share-social-outline"
                  size={18}
                  color={COLORS.blue}
                />
              </View>
            </View>

            <Text style={styles.sectionDescription}>
              Genera una imagen limpia del recorrido para compartirla desde la aplicación.
            </Text>

            <Pressable
              onPress={() => setShareVisible(true)}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.secondaryButton,
                pressed && styles.pressed,
              ]}
            >
              <Ionicons
                name="share-outline"
                size={19}
                color={COLORS.white}
              />

              <Text style={styles.secondaryButtonText}>Abrir vista previa</Text>

              <Ionicons
                name="chevron-forward"
                size={18}
                color={COLORS.tertiaryText}
              />
            </Pressable>
          </View>

          <View style={styles.noticeCard}>
            <View style={styles.noticeIcon}>
              <Ionicons
                name="cloud-done-outline"
                size={18}
                color={COLORS.blue}
              />
            </View>

            <View style={styles.noticeContent}>
              <Text style={styles.noticeTitle}>Estado del registro</Text>
              <Text style={styles.noticeText}>{statusDescription}</Text>
            </View>
          </View>

          <View style={styles.footerMetaCard}>
            <Text style={styles.footerMetaLabel}>Finalizado</Text>
            <Text style={styles.footerMetaValue}>{finishedDate}</Text>
          </View>

          <Pressable
            onPress={handleFinish}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.primaryButton,
              pressed && styles.pressed,
            ]}
          >
            <Ionicons
              name="compass-outline"
              size={20}
              color={COLORS.bg}
            />

            <Text style={styles.primaryButtonText}>Volver a explorar</Text>
          </Pressable>
        </ScrollView>
      )}

      <Modal
        visible={shareVisible}
        animationType="slide"
        transparent
        statusBarTranslucent
        onRequestClose={closeSharePreview}
      >
        <View style={styles.shareOverlay}>
          <View style={styles.shareModalHeader}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cerrar vista previa"
              onPress={closeSharePreview}
              hitSlop={10}
              style={styles.modalRoundButton}
            >
              <Ionicons
                name="close"
                size={22}
                color={COLORS.white}
              />
            </Pressable>

            <Text style={styles.shareModalTitle}>Vista previa</Text>

            <View style={styles.modalRoundButtonPlaceholder} />
          </View>

          {shareLoading ? (
            <ActivityIndicator
              color={COLORS.accent}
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
                    (SHARE_CARD_WIDTH * previewScale - SHARE_CARD_WIDTH) / 2,
                  top:
                    (SHARE_CARD_HEIGHT * previewScale - SHARE_CARD_HEIGHT) / 2,
                  transform: [{ scale: previewScale }],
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
              No fue posible cargar los datos de este recorrido.
            </Text>
          )}

          <Pressable
            accessibilityRole="button"
            disabled={!shareData || sharing || shareLoading}
            onPress={() => void handleShare()}
            style={[
              styles.shareModalButton,
              (!shareData || sharing || shareLoading) && { opacity: 0.5 },
            ]}
          >
            {sharing ? (
              <ActivityIndicator color={COLORS.bg} />
            ) : (
              <Ionicons
                name="share-outline"
                size={20}
                color={COLORS.bg}
              />
            )}

            <Text style={styles.shareModalButtonText}>
              {sharing ? "Preparando imagen..." : "Compartir imagen"}
            </Text>
          </Pressable>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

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
    gap: 16,
  },

  pressed: {
    opacity: 0.82,
  },

  shareOnlyBackground: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },

  heroCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 22,
  },

  heroTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 10,
    marginBottom: 18,
  },

  heroPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: COLORS.accentSoft,
    borderColor: "rgba(201,255,102,0.18)",
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },

  heroPillText: {
    color: COLORS.success,
    fontSize: 12,
    fontWeight: "700",
  },

  heroMiniBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: COLORS.card,
    borderColor: COLORS.border,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },

  heroMiniBadgeText: {
    color: COLORS.secondaryText,
    fontSize: 12,
    fontWeight: "600",
  },

  heroTitle: {
    color: COLORS.primaryText,
    fontWeight: "800",
    letterSpacing: -0.9,
    lineHeight: 38,
  },

  heroSubtitle: {
    color: COLORS.secondaryText,
    fontSize: 14,
    marginTop: 6,
  },

  heroDurationWrap: {
    marginTop: 20,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 22,
    paddingVertical: 16,
    paddingHorizontal: 16,
    alignItems: "center",
  },

  heroDurationLabel: {
    color: COLORS.tertiaryText,
    fontSize: 12,
    fontWeight: "600",
    marginBottom: 7,
  },

  heroDurationValue: {
    color: COLORS.white,
    fontWeight: "800",
    letterSpacing: -0.8,
  },

  statsRow: {
    flexDirection: "row",
    gap: 10,
  },

  statCard: {
    flex: 1,
    minWidth: 0,
    backgroundColor: COLORS.surfaceSoft,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 16,
    paddingHorizontal: 12,
    alignItems: "center",
  },

  statIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.cardStrong,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },

  statLabel: {
    color: COLORS.tertiaryText,
    fontSize: 11,
    fontWeight: "600",
    marginBottom: 6,
    textAlign: "center",
  },

  statValue: {
    color: COLORS.primaryText,
    fontSize: 13,
    fontWeight: "700",
    textAlign: "center",
  },

  sectionCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 18,
  },

  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },

  sectionEyebrow: {
    color: COLORS.tertiaryText,
    fontSize: 11,
    fontWeight: "700",
    marginBottom: 4,
  },

  sectionTitle: {
    color: COLORS.primaryText,
    fontSize: 18,
    fontWeight: "800",
    letterSpacing: -0.3,
  },

  sectionHeaderIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.cardStrong,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    alignItems: "center",
    justifyContent: "center",
  },

  sectionHeaderIconMuted: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.blueSoft,
    borderWidth: 1,
    borderColor: "rgba(143,179,255,0.14)",
    alignItems: "center",
    justifyContent: "center",
  },

  sectionBody: {
    marginTop: 16,
    gap: 12,
  },

  detailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
    backgroundColor: COLORS.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 14,
    paddingHorizontal: 14,
  },

  detailRowLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
    minWidth: 0,
  },

  detailRowIcon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: COLORS.blueSoft,
    alignItems: "center",
    justifyContent: "center",
  },

  detailRowLabel: {
    color: COLORS.secondaryText,
    fontSize: 14,
    flex: 1,
  },

  detailRowValue: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: "700",
    textAlign: "right",
    flexShrink: 1,
  },

  sectionDescription: {
    color: COLORS.secondaryText,
    fontSize: 14,
    lineHeight: 21,
    marginTop: 14,
    marginBottom: 16,
  },

  secondaryButton: {
    minHeight: 56,
    borderRadius: 18,
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.border,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    gap: 10,
  },

  secondaryButtonText: {
    color: COLORS.white,
    fontSize: 15,
    fontWeight: "700",
    flex: 1,
  },

  noticeCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    backgroundColor: COLORS.surface,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 16,
  },

  noticeIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.blueSoft,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },

  noticeContent: {
    flex: 1,
  },

  noticeTitle: {
    color: COLORS.primaryText,
    fontSize: 15,
    fontWeight: "800",
    marginBottom: 5,
  },

  noticeText: {
    color: COLORS.secondaryText,
    fontSize: 13,
    lineHeight: 20,
  },

  footerMetaCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 14,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  footerMetaLabel: {
    color: COLORS.tertiaryText,
    fontSize: 12,
    fontWeight: "700",
  },

  footerMetaValue: {
    color: COLORS.primaryText,
    fontSize: 14,
    fontWeight: "700",
  },

  primaryButton: {
    minHeight: 58,
    borderRadius: 18,
    backgroundColor: COLORS.white,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingHorizontal: 18,
  },

  primaryButtonText: {
    color: COLORS.bg,
    fontSize: 15,
    fontWeight: "800",
  },

  shareOverlay: {
    flex: 1,
    backgroundColor: COLORS.modalBg,
    alignItems: "center",
    justifyContent: "space-evenly",
    paddingVertical: 18,
  },

  shareModalHeader: {
    width: "100%",
    paddingHorizontal: 22,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  modalRoundButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.cardStrong,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: "center",
    justifyContent: "center",
  },

  modalRoundButtonPlaceholder: {
    width: 38,
    height: 38,
  },

  shareModalTitle: {
    color: COLORS.white,
    fontSize: 16,
    fontWeight: "800",
  },

  shareModalError: {
    color: COLORS.secondaryText,
    padding: 25,
    textAlign: "center",
  },

  shareModalButton: {
    backgroundColor: COLORS.accent,
    borderRadius: 18,
    paddingHorizontal: 28,
    minHeight: 56,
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
});
