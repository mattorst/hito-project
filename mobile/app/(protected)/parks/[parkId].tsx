import React, { useEffect, useMemo, useRef, useState } from "react";
import { useLocalSearchParams, router } from "expo-router";
import {
  ActivityIndicator,
  Alert,
  Animated,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import Svg, { Path } from "react-native-svg";

import { useTrails } from "@/features/parks/hooks/useTrails";
import { useAuth } from "@/features/auth/context/AuthContext";

// -----------------------------------------------------------------------------
// Paleta de colores — Hito
// -----------------------------------------------------------------------------

const COLORS = {
  bg: "#0B0C0D",
  surface: "#1C1C1E",
  surfaceBorder: "rgba(255,255,255,0.08)",
  divider: "rgba(255,255,255,0.08)",
  glass: "rgba(255,255,255,0.06)",
  glassBorder: "rgba(255,255,255,0.10)",
  ink: "#FFFFFF",
  inkSecondary: "#9BA1A6",
  inkTertiary: "#929298",
  lime: "#F5F5F7",
  limeDim: "#29292B",
  limeBorder: "rgba(255,255,255,0.10)",
  danger: "#FF6B5E",
  dangerDim: "rgba(255,107,94,0.12)",
  dangerBorder: "rgba(255,107,94,0.35)",
  warning: "#F3C16E",
  warningDim: "rgba(243,193,110,0.14)",
  warningBorder: "rgba(243,193,110,0.35)",
  black: "#0B0C0D",
};

const softShadow = {
  shadowColor: "#000000",
  shadowOffset: { width: 0, height: 6 },
  shadowOpacity: 0.10,
  shadowRadius: 12,
  elevation: 2,
};

// -----------------------------------------------------------------------------
// Formato de dificultad y estado
// -----------------------------------------------------------------------------

const formatDifficulty = (diff?: string) => {
  if (!diff) return null;
  switch (diff.toUpperCase()) {
    case "EASY":
      return "Fácil";
    case "MEDIUM":
    case "MODERATE":
      return "Moderada";
    case "HARD":
      return "Exigente";
    case "EXPERT":
      return "Experto";
    default:
      return diff;
  }
};

const formatStatus = (status?: string) => {
  if (!status) return null;
  switch (status.toUpperCase()) {
    case "OPEN":
      return "Abierto";
    case "CLOSED":
      return "Cerrado";
    case "MAINTENANCE":
      return "En mantención";
    default:
      return status;
  }
};

// Devuelve true si, según el status del sendero, se puede iniciar un trekking.
// Si el backend no envía status, se asume disponible (comportamiento anterior).
const isTrailAvailable = (status?: string) => {
  const key = (status ?? "").toUpperCase();
  return key === "" || key === "OPEN";
};

// -----------------------------------------------------------------------------
// "Actualizado hace..." — tiempo relativo simple, sin dependencias externas
// -----------------------------------------------------------------------------

function formatRelativeTime(date: Date | null) {
  if (!date) return null;

  const seconds = Math.floor((Date.now() - date.getTime()) / 1000);

  if (seconds < 10) return "Actualizado ahora";
  if (seconds < 60) return `Actualizado hace ${seconds}s`;

  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `Actualizado hace ${minutes} min`;

  const hours = Math.floor(minutes / 60);
  return `Actualizado hace ${hours} h`;
}

// -----------------------------------------------------------------------------
// Animación de entrada — fade + slide-up escalonado
// -----------------------------------------------------------------------------

function useEntranceAnimation(delay: number) {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(14)).current;

  useEffect(() => {
    const animation = Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 380,
        delay,
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: 380,
        delay,
        useNativeDriver: true,
      }),
    ]);

    animation.start();
    return () => animation.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { opacity, transform: [{ translateY }] };
}

// -----------------------------------------------------------------------------
// Tarjeta de sendero
// -----------------------------------------------------------------------------

function TrailCard({
  item,
  index,
  onPress,
  onStart,
}: {
  item: any;
  index: number;
  onPress: () => void;
  onStart: () => void;
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const entrance = useEntranceAnimation(index * 70);

  const pressIn = () =>
    Animated.spring(scale, {
      toValue: 0.98,
      useNativeDriver: true,
      speed: 40,
      bounciness: 4,
    }).start();

  const pressOut = () =>
    Animated.spring(scale, {
      toValue: 1,
      useNativeDriver: true,
      speed: 40,
      bounciness: 4,
    }).start();

  const difficultyLabel = formatDifficulty(item.difficulty);
  const statusLabel = formatStatus(item.status);
  const statusKey = (item.status ?? "").toUpperCase();
  const available = isTrailAvailable(item.status);

  const statusStyle =
    statusKey === "OPEN"
      ? {
          badge: styles.badgeOpen,
          text: styles.badgeOpenText,
          dot: styles.statusDotOpen,
        }
      : statusKey === "CLOSED"
      ? {
          badge: styles.badgeClosed,
          text: styles.badgeClosedText,
          dot: styles.statusDotClosed,
        }
      : statusKey === "MAINTENANCE"
      ? {
          badge: styles.badgeMaintenance,
          text: styles.badgeMaintenanceText,
          dot: styles.statusDotMaintenance,
        }
      : { badge: null, text: null, dot: null };

  const handleStartPress = () => {
    if (!available) {
      Alert.alert(
        "Sendero no disponible",
        statusKey === "MAINTENANCE"
          ? "Este sendero está en mantención y no se puede iniciar por ahora."
          : "Este sendero está cerrado y no se puede iniciar por ahora.",
        [{ text: "Entendido", style: "cancel" }],
      );
      return;
    }
    onStart();
  };

  // Línea resumen: "Exigente · 12.4 km · ~3h" — ayuda a decidir
  // de un vistazo, antes de abrir el detalle.
  const summaryParts = [
    difficultyLabel,
  ].filter(Boolean);

  return (
    <Animated.View
      style={{
        opacity: entrance.opacity,
        transform: [...entrance.transform, { scale }],
      }}
    >
      <View
        style={[
          styles.card,
          softShadow,
          !available && styles.cardUnavailable,
        ]}
      >
        <Pressable
          onPress={onPress}
          onPressIn={pressIn}
          onPressOut={pressOut}
          style={styles.cardTouch}
        >
          <View style={styles.cardHeaderRow}>
            <View style={styles.trailIconWrap}>
              <Svg width={23} height={23} viewBox="0 0 24 24">
                <Path d="M2.5 19 9 7l4 7 2.5-4L22 19Z" fill="#F5F5F7" stroke="#F5F5F7" strokeWidth={1.5} strokeLinejoin="round" />
                <Path d="m7 11 2 1.5 2-1.5" fill="none" stroke="#29292B" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
              </Svg>
            </View>

            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.name} numberOfLines={2}>
                {item.name}
              </Text>

              {summaryParts.length > 0 && (
                <Text style={styles.summaryLine} numberOfLines={1}>
                  {summaryParts.join(" · ")}
                </Text>
              )}
            </View>

            <View style={styles.chevronWrap}>
              <Ionicons
                name="chevron-forward"
                size={15}
                color={COLORS.inkTertiary}
              />
            </View>
          </View>

          {!!item.description && (
            <Text style={styles.description} numberOfLines={2}>
              {item.description}
            </Text>
          )}

          {statusLabel && (
            <View style={styles.badgeRow}>
              <View style={[styles.badge, statusStyle.badge]}>
                {statusKey === "OPEN" ? (
                  <Ionicons name="checkmark-circle" size={15} color={COLORS.ink} style={styles.statusIcon} />
                ) : statusKey === "CLOSED" ? (
                  <Ionicons name="lock-closed" size={13} color={COLORS.danger} style={styles.statusIcon} />
                ) : statusKey === "MAINTENANCE" ? (
                  <Ionicons name="construct" size={13} color={COLORS.warning} style={styles.statusIcon} />
                ) : (
                  <View style={[styles.statusDot, statusStyle.dot]} />
                )}
                <Text style={[styles.badgeText, statusStyle.text]}>
                  {statusLabel}
                </Text>
              </View>
            </View>
          )}

          <View style={styles.metaContainer}>
            <View style={styles.metaItem}>
              <Ionicons
                name="map"
                size={14}
                color={COLORS.lime}
              />
              <Text style={styles.info}>{item.distance_km} km</Text>
            </View>

            <View style={styles.metaDivider} />

            <View style={styles.metaItem}>
              <Ionicons
                name="time"
                size={14}
                color={COLORS.lime}
              />
              <Text style={styles.info}>
                {item.estimated_duration}
              </Text>
            </View>
          </View>
        </Pressable>

        {/* Botón principal — deshabilitado si el sendero no está abierto */}
        <Pressable
          style={({ pressed }) => [
            styles.actionButton,
            !available && styles.actionButtonDisabled,
            pressed && available && styles.actionButtonPressed,
          ]}
          onPress={handleStartPress}
        >
          {available ? (
            <View style={{ marginRight: 8 }}>
              <Svg width={20} height={20} viewBox="0 0 24 24">
                <Path d="M20.6 3.4 3.8 10.1 Q2.8 10.5 3.9 11.1 L10.1 13.9 12.9 20.1 Q13.5 21.2 13.9 20.2 Z" fill="#101010" stroke="#101010" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
              </Svg>
            </View>
          ) : (
            <Ionicons name="lock-closed" size={16} color={COLORS.inkSecondary} style={{ marginRight: 8 }} />
          )}
          <Text
            style={[
              styles.actionButtonText,
              !available && styles.actionButtonTextDisabled,
            ]}
          >
            {available ? "Iniciar Trekking" : "No disponible"}
          </Text>
        </Pressable>
      </View>
    </Animated.View>
  );
}

// -----------------------------------------------------------------------------
// Pantalla principal
// -----------------------------------------------------------------------------

export default function ParkDetailScreen() {
  const { parkId } = useLocalSearchParams<{
    parkId: string;
  }>();

  const numericParkId = parkId ? parseInt(parkId, 10) : 0;

  const { trails, isLoading, error, reload } =
    useTrails(numericParkId);

  const { activeTrekking } = useAuth();
  const insets = useSafeAreaInsets();

  // -------------------------------------------------------------------------
  // "Actualizado hace..." — se refresca cada vez que termina una carga exitosa
  // -------------------------------------------------------------------------

  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [, forceTick] = useState(0);

  useEffect(() => {
    if (!isLoading && !error) {
      setLastUpdated(new Date());
    }
  }, [isLoading, error]);

  // Refresca el texto relativo cada 30s sin tocar la carga de datos
  useEffect(() => {
    const id = setInterval(() => forceTick((v) => v + 1), 30000);
    return () => clearInterval(id);
  }, []);

  // -------------------------------------------------------------------------
  // Orden: senderos abiertos primero, cerrados/mantención al final
  // -------------------------------------------------------------------------

  const sortedTrails = useMemo(() => {
    const weight = (status?: string) => {
      const key = (status ?? "").toUpperCase();
      if (key === "" || key === "OPEN") return 0;
      if (key === "MAINTENANCE") return 1;
      return 2; // CLOSED u otro
    };

    return [...trails].sort((a, b) => weight(a.status) - weight(b.status));
  }, [trails]);

  // -------------------------------------------------------------------------
  // Preparar trekking individual o grupal
  // -------------------------------------------------------------------------

  const handleStartTrekking = (
    trailId: number,
    trailName: string,
  ) => {
    if (activeTrekking) {
      Alert.alert(
        "Trekking en curso",
        "Ya tienes un recorrido activo. Debes finalizarlo antes de iniciar uno nuevo.",
        [
          {
            text: "Entendido",
            style: "cancel",
          },
        ],
      );

      return;
    }

    router.push({
      pathname: "/(protected)/trekking/prepare",
      params: {
        trailId: String(trailId),
        trailName,
      },
    });
  };

  // -------------------------------------------------------------------------
  // Estado de carga
  // -------------------------------------------------------------------------

  if (isLoading && trails.length === 0) {
    return (
      <SafeAreaView
        style={[styles.container, styles.center]}
        edges={["top", "left", "right"]}
      >
        <ActivityIndicator size="large" color={COLORS.lime} />
        <Text style={styles.loadingText}>Cargando senderos...</Text>
      </SafeAreaView>
    );
  }

  // -------------------------------------------------------------------------
  // Pantalla principal
  // -------------------------------------------------------------------------

  const relativeTime = formatRelativeTime(lastUpdated);

  return (
    <SafeAreaView
      style={styles.container}
      edges={["left", "right"]}
    >
      {/* Cabecera */}

      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <Pressable
          onPress={() => router.back()}
          style={({ pressed }) => [
            styles.backButton,
            pressed && styles.pressedOpacity,
          ]}
        >
          <View style={[styles.roundButton, softShadow]}>
            <Ionicons
              name="chevron-back"
              size={20}
              color={COLORS.ink}
            />
          </View>
          <Text style={styles.backText}>Parques</Text>
        </Pressable>

        <View style={styles.titleRow}>
          <Text style={styles.mainTitle}>Senderos</Text>
          {relativeTime && (
            <View style={styles.updatedPill}>
              <Ionicons name="refresh" size={12} color={COLORS.inkSecondary} style={{ marginRight: 5 }} />
              <Text style={styles.updatedText}>{relativeTime}</Text>
            </View>
          )}
        </View>
        <Text style={styles.subtitle}>Selecciona un sendero</Text>
      </View>

      {/* Error de carga */}
      {error && (
        <View style={styles.statusContainer}>
          <Ionicons
            name="alert-circle"
            size={22}
            color={COLORS.danger}
          />
          <Text style={styles.error}>{error}</Text>
          <Pressable onPress={reload} style={styles.retryButton}>
            <Text style={styles.retryText}>Reintentar</Text>
          </Pressable>
        </View>
      )}

      {/* Sin senderos */}
      {!error && trails.length === 0 && (
        <View style={styles.center}>
          <View style={[styles.emptyIconContainer, softShadow]}>
            <Ionicons
              name="trail-sign"
              size={30}
              color={COLORS.inkTertiary}
            />
          </View>
          <Text style={styles.emptyText}>
            Este parque aún no posee senderos registrados.
          </Text>
        </View>
      )}

      {/* Lista de senderos */}
      {!error && trails.length > 0 && (
        <FlatList
          data={sortedTrails}
          keyExtractor={(item) => item.id.toString()}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshing={isLoading}
          onRefresh={reload}
          renderItem={({ item, index }) => (
            <TrailCard
              item={item}
              index={index}
              onPress={() =>
                router.push(
                  `/(protected)/parks/trails/${item.id}`,
                )
              }
              onStart={() =>
                handleStartTrekking(item.id, item.name)
              }
            />
          )}
        />
      )}
    </SafeAreaView>
  );
}

// -----------------------------------------------------------------------------
// Estilos
// -----------------------------------------------------------------------------

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bg,
    paddingHorizontal: 20,
  },

  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },

  pressedOpacity: {
    opacity: 0.7,
  },

  // --- CABECERA ---
  header: { marginBottom: 18, paddingHorizontal: 2 },

  backButton: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", marginBottom: 16, minHeight: 44 },

  roundButton: { width: 36, height: 36, borderRadius: 18, backgroundColor: "#252527", justifyContent: "center", alignItems: "center", marginRight: 8 },

  backText: { color: COLORS.ink, fontSize: 15, fontWeight: "500" },

  titleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 },

  mainTitle: { fontSize: 32, fontWeight: "700", color: COLORS.ink, letterSpacing: -1 },

  subtitle: {
    fontSize: 13,
    color: COLORS.inkSecondary,
    marginTop: 4,
  },

  updatedPill: { flexDirection: "row", alignItems: "center", flexShrink: 1, paddingVertical: 4 },

  updatedText: { fontSize: 11, color: COLORS.inkSecondary, fontWeight: "500" },

  loadingText: {
    marginTop: 12,
    fontSize: 15,
    color: COLORS.inkSecondary,
    fontWeight: "500",
  },

  listContent: {
    paddingBottom: 36,
  },

  // --- TARJETA ---
  card: { backgroundColor: COLORS.surface, borderRadius: 22, marginBottom: 12, borderWidth: 1, borderColor: COLORS.surfaceBorder, overflow: "hidden" },

  cardUnavailable: {
    opacity: 0.72,
  },

  cardTouch: { padding: 14, paddingBottom: 10 },

  cardHeaderRow: { flexDirection: "row", alignItems: "center", marginBottom: 10 },

  trailIconWrap: { width: 42, height: 42, borderRadius: 14, backgroundColor: "#29292B", justifyContent: "center", alignItems: "center", marginRight: 12 },

  name: { fontSize: 17, fontWeight: "600", color: COLORS.ink, letterSpacing: -0.3 },

  summaryLine: { fontSize: 12, color: COLORS.inkSecondary, marginTop: 3 },

  chevronWrap: { width: 26, height: 26, alignItems: "center", justifyContent: "center" },

  description: { fontSize: 13, color: COLORS.inkSecondary, marginBottom: 10, lineHeight: 18 },

  badgeRow: { flexDirection: "row", marginBottom: 10 },

  badge: { flexDirection: "row", alignItems: "center", backgroundColor: "#29292B", paddingHorizontal: 9, paddingVertical: 5, borderRadius: 20 },

  badgeText: {
    fontSize: 11,
    fontWeight: "600",
    color: COLORS.inkSecondary,
  },

  badgeOpen: {
    backgroundColor: COLORS.limeDim,
    borderColor: COLORS.limeBorder,
  },
  badgeOpenText: {
    color: COLORS.lime,
  },
  statusDotOpen: {
    backgroundColor: COLORS.lime,
  },

  badgeClosed: {
    backgroundColor: COLORS.dangerDim,
    borderColor: COLORS.dangerBorder,
  },
  badgeClosedText: {
    color: COLORS.danger,
  },
  statusDotClosed: {
    backgroundColor: COLORS.danger,
  },

  badgeMaintenance: {
    backgroundColor: COLORS.warningDim,
    borderColor: COLORS.warningBorder,
  },
  badgeMaintenanceText: {
    color: COLORS.warning,
  },
  statusDotMaintenance: {
    backgroundColor: COLORS.warning,
  },

  statusIcon: { marginRight: 6 },

  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: 6,
  },

  metaContainer: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: COLORS.divider, paddingTop: 10, marginTop: 2 },

  metaItem: { flexDirection: "row", alignItems: "center", flexShrink: 1 },

  metaDivider: {
    width: 1,
    height: 12,
    backgroundColor: COLORS.divider,
    marginHorizontal: 12,
  },

  info: { color: COLORS.inkSecondary, fontSize: 13, fontWeight: "500", marginLeft: 5, flexShrink: 1 },

  // --- BOTÓN PRINCIPAL ---
  actionButton: { flexDirection: "row", backgroundColor: "#F5F5F7", margin: 14, marginTop: 2, minHeight: 44, borderRadius: 22, justifyContent: "center", alignItems: "center", paddingHorizontal: 12 },

  actionButtonDisabled: {
    backgroundColor: "rgba(255,255,255,0.06)",
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
  },

  actionButtonPressed: {
    opacity: 0.85,
  },

  actionButtonText: { color: COLORS.black, fontSize: 14, fontWeight: "700" },

  actionButtonTextDisabled: {
    color: COLORS.inkSecondary,
  },

  // --- ERROR ---
  statusContainer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
    backgroundColor: COLORS.dangerDim,
    marginVertical: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(255,107,94,0.25)",
  },

  error: {
    color: COLORS.danger,
    fontSize: 14,
    marginHorizontal: 8,
    flex: 1,
    fontWeight: "500",
  },

  retryButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: COLORS.glass,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
  },

  retryText: {
    color: COLORS.ink,
    fontSize: 13,
    fontWeight: "600",
  },

  // --- EMPTY STATE ---
  emptyIconContainer: {
    width: 64,
    height: 64,
    borderRadius: 22,
    backgroundColor: COLORS.surface,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 14,
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
  },

  emptyText: {
    fontSize: 15,
    color: COLORS.inkSecondary,
    textAlign: "center",
    fontWeight: "500",
  },
});