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
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";

import { useTrails } from "@/features/parks/hooks/useTrails";
import { useAuth } from "@/features/auth/context/AuthContext";

// -----------------------------------------------------------------------------
// Paleta de colores — Hito
// -----------------------------------------------------------------------------

const COLORS = {
  bg: "#0B0C0D",
  surface: "#17181B",
  surfaceBorder: "rgba(255,255,255,0.08)",
  divider: "rgba(255,255,255,0.08)",
  glass: "rgba(255,255,255,0.06)",
  glassBorder: "rgba(255,255,255,0.10)",
  ink: "#FFFFFF",
  inkSecondary: "#9BA1A6",
  inkTertiary: "#6E7378",
  lime: "#C6FF4D",
  limeDim: "rgba(198,255,77,0.14)",
  limeBorder: "rgba(198,255,77,0.35)",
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
  shadowOpacity: 0.2,
  shadowRadius: 12,
  elevation: 6,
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
    item.distance_km ? `${item.distance_km} km` : null,
    item.estimated_duration ?? null,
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
              <MaterialCommunityIcons
                name="terrain"
                size={18}
                color={COLORS.lime}
              />
            </View>

            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.name} numberOfLines={1}>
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
                <View style={[styles.statusDot, statusStyle.dot]} />
                <Text style={[styles.badgeText, statusStyle.text]}>
                  {statusLabel}
                </Text>
              </View>
            </View>
          )}

          <View style={styles.metaContainer}>
            <View style={styles.metaItem}>
              <Ionicons
                name="map-outline"
                size={14}
                color={COLORS.lime}
              />
              <Text style={styles.info}>{item.distance_km} km</Text>
            </View>

            <View style={styles.metaDivider} />

            <View style={styles.metaItem}>
              <Ionicons
                name="time-outline"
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
          <Ionicons
            name={available ? "navigate-outline" : "lock-closed-outline"}
            size={16}
            color={available ? COLORS.black : COLORS.inkSecondary}
            style={{ marginRight: 8 }}
          />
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
        <Text style={styles.loadingText}>Cargando rutas...</Text>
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
          <View style={{ flex: 1 }}>
            <Text style={styles.mainTitle}>Senderos</Text>
            <Text style={styles.subtitle}>
              Elige una ruta y comienza tu recorrido
            </Text>
          </View>

          {relativeTime && (
            <View style={styles.updatedPill}>
              <Ionicons
                name="sync-outline"
                size={11}
                color={COLORS.inkTertiary}
                style={{ marginRight: 5 }}
              />
              <Text style={styles.updatedText}>{relativeTime}</Text>
            </View>
          )}
        </View>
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
              name="trail-sign-outline"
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
  header: {
    marginBottom: 22,
    paddingHorizontal: 4,
  },

  backButton: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    marginLeft: -6,
    marginBottom: 16,
  },

  roundButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.glass,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    marginRight: 8,
  },

  backText: {
    color: COLORS.inkSecondary,
    fontSize: 15,
    fontWeight: "500",
  },

  titleRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },

  mainTitle: {
    fontSize: 30,
    fontWeight: "800",
    color: COLORS.ink,
    letterSpacing: -0.7,
  },

  subtitle: {
    fontSize: 13,
    color: COLORS.inkSecondary,
    marginTop: 4,
  },

  updatedPill: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.glass,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 999,
    marginTop: 4,
  },

  updatedText: {
    fontSize: 10.5,
    color: COLORS.inkTertiary,
    fontWeight: "600",
  },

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
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 22,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
    overflow: "hidden",
  },

  cardUnavailable: {
    opacity: 0.72,
  },

  cardTouch: {
    padding: 18,
    paddingBottom: 14,
  },

  cardHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 10,
  },

  trailIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.limeDim,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 11,
  },

  name: {
    fontSize: 17,
    fontWeight: "700",
    color: COLORS.ink,
    letterSpacing: -0.3,
  },

  summaryLine: {
    fontSize: 12,
    color: COLORS.inkTertiary,
    fontWeight: "500",
    marginTop: 2,
  },

  chevronWrap: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: "rgba(255,255,255,0.04)",
    alignItems: "center",
    justifyContent: "center",
  },

  description: {
    fontSize: 13,
    color: COLORS.inkSecondary,
    marginBottom: 12,
    lineHeight: 18,
    marginLeft: 43,
  },

  badgeRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 14,
    marginLeft: 43,
  },

  badge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.05)",
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
  },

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

  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: 6,
  },

  metaContainer: {
    flexDirection: "row",
    alignItems: "center",
    borderTopWidth: 1,
    borderTopColor: COLORS.divider,
    paddingTop: 12,
    marginTop: 2,
  },

  metaItem: {
    flexDirection: "row",
    alignItems: "center",
  },

  metaDivider: {
    width: 1,
    height: 12,
    backgroundColor: COLORS.divider,
    marginHorizontal: 12,
  },

  info: {
    color: COLORS.inkSecondary,
    fontSize: 13,
    fontWeight: "600",
    marginLeft: 5,
  },

  // --- BOTÓN PRINCIPAL ---
  actionButton: {
    flexDirection: "row",
    backgroundColor: COLORS.lime,
    margin: 16,
    marginTop: 4,
    height: 50,
    borderRadius: 15,
    justifyContent: "center",
    alignItems: "center",
  },

  actionButtonDisabled: {
    backgroundColor: "rgba(255,255,255,0.06)",
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
  },

  actionButtonPressed: {
    opacity: 0.85,
  },

  actionButtonText: {
    color: COLORS.black,
    fontSize: 15,
    fontWeight: "800",
  },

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