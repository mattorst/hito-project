
import {
  useCallback,
  useMemo,
  useState,
} from "react";

import {
  ActivityIndicator,
  BackHandler,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from "react-native";

import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";

import {
  router,
  useFocusEffect,
  useLocalSearchParams,
} from "expo-router";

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
  getTrackedReports,
  type TrackedReport,
} from "@/features/sync/services/reportStatusReader";

import {
  pullReportStatuses,
} from "@/features/sync/services/reportStatusPull";

// ---------------------------------------------------------
// HITO — SEGUIMIENTO DE REPORTES
// Diseño oscuro / minimalista / iOS
// ---------------------------------------------------------

const C = {
  bg: "#0B0C0D",
  surface: "#17181A",
  elevated: "#222426",

  white: "#FFFFFF",
  primary: "#F4F4F5",
  secondary: "#A0A2A6",
  muted: "#777B80",

  lime: "#F4F4F5",
  limeDim: "rgba(255,255,255,0.07)",

  border: "rgba(255,255,255,0.09)",
  divider: "rgba(255,255,255,0.08)",

  amber: "#F0BA67",
  blue: "#83B9EF",
  green: "#9EDBA5",
  red: "#F18B8B",
  gray: "#ADB0B4",
};

type IconName = keyof typeof Ionicons.glyphMap;

type ReportFilter =
  | "all"
  | "incident"
  | "rescue";

interface ReportStatus {
  label: string;
  color: string;
  icon: IconName;
  description: string;
}

// ---------------------------------------------------------
// NOMBRES DE INCIDENTES
// ---------------------------------------------------------

const INCIDENT_LABELS: Record<string, string> = {
  PERSON_INJURED: "Persona lesionada",
  DANGEROUS_ANIMAL: "Animal peligroso",
  LANDSLIDE: "Derrumbe",
  FALLEN_TREE: "Árbol caído",
  BLOCKED_TRAIL: "Sendero bloqueado",
  LOST_PERSON: "Persona extraviada",
  WEATHER: "Condiciones climáticas",
  OTHER: "Otro incidente",
};

// ---------------------------------------------------------
// ESTADO REAL DEL REPORTE
// ---------------------------------------------------------

function getStatus(
  report: TrackedReport,
): ReportStatus {
  if (report.sync_status !== "synced") {
    if (
      report.kind === "rescue" &&
      report.local_status === "CANCELLED"
    ) {
      return {
        label: "Cancelación pendiente",
        color: C.amber,
        icon: "time-outline",
        description:
          "La cancelación está guardada en el dispositivo y aún no ha sido confirmada por el servidor.",
      };
    }

    return {
      label: "Pendiente de envío",
      color: C.amber,
      icon: "cloud-upload-outline",
      description:
        "El reporte está guardado en el dispositivo y pendiente de sincronización.",
    };
  }

  if (!report.remote_status) {
    return {
      label: "Enviado",
      color: C.blue,
      icon: "checkmark-circle-outline",
      description:
        "El servidor recibió el reporte. Aún no hay un estado de atención disponible.",
    };
  }

  if (report.kind === "incident") {
    switch (report.remote_status) {
      case "PENDING":
        return {
          label: "Pendiente de atención",
          color: C.amber,
          icon: "time-outline",
          description:
            "El incidente fue recibido y está pendiente de revisión.",
        };

      case "REVIEWING":
        return {
          label: "En revisión",
          color: C.blue,
          icon: "eye-outline",
          description:
            "El guardaparque está revisando el incidente.",
        };

      case "RESOLVED":
        return {
          label: "Atendido",
          color: C.green,
          icon: "checkmark-circle-outline",
          description:
            "El guardaparque marcó el incidente como atendido.",
        };

      default:
        return {
          label: "Estado no reconocido",
          color: C.gray,
          icon: "information-circle-outline",
          description:
            "El servidor devolvió un estado de atención no reconocido.",
        };
    }
  }

  switch (report.remote_status) {
    case "ACTIVE":
      return {
        label: "SOS activo",
        color: C.red,
        icon: "radio-outline",
        description:
          "La solicitud de rescate continúa activa según el último estado recibido.",
      };

    case "COMPLETED":
      return {
        label: "SOS completado",
        color: C.green,
        icon: "checkmark-circle-outline",
        description:
          "El personal registró la finalización del rescate.",
      };

    case "CANCELLED":
      return {
        label: "SOS cancelado",
        color: C.gray,
        icon: "close-circle-outline",
        description:
          "La cancelación de la solicitud fue confirmada por el servidor.",
      };

    default:
      return {
        label: "Estado SOS desconocido",
        color: C.gray,
        icon: "information-circle-outline",
        description:
          "El servidor devolvió un estado de rescate no reconocido.",
      };
  }
}

// ---------------------------------------------------------
// FECHAS
// ---------------------------------------------------------

function formatDate(
  value: string | null | undefined,
): string {
  if (!value) {
    return "Sin fecha";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleDateString("es-CL", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatDateTime(
  value: string | null | undefined,
): string {
  if (!value) {
    return "Sin fecha";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleString("es-CL", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

// ---------------------------------------------------------
// FILTROS
// ---------------------------------------------------------

function FilterButton({
  label,
  count,
  selected,
  onPress,
}: {
  label: string;
  count: number;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.filterButton,
        selected && styles.filterButtonActive,
        pressed && styles.pressed,
      ]}
    >
      <Text
        style={[
          styles.filterText,
          selected && styles.filterTextActive,
        ]}
      >
        {label}
      </Text>

      <Text
        style={[
          styles.filterCount,
          selected && styles.filterCountActive,
        ]}
      >
        {count}
      </Text>
    </Pressable>
  );
}

// ---------------------------------------------------------
// INDICADOR DE ESTADO
// ---------------------------------------------------------

function StatusBadge({
  status,
}: {
  status: ReportStatus;
}) {
  return (
    <View
      style={[
        styles.statusBadge,
        {
          borderColor: `${status.color}45`,
          backgroundColor: `${status.color}12`,
        },
      ]}
    >
      <Ionicons
        name={status.icon}
        size={14}
        color={status.color}
      />

      <Text
        style={[
          styles.statusBadgeText,
          { color: status.color },
        ]}
      >
        {status.label}
      </Text>
    </View>
  );
}

// ---------------------------------------------------------
// MENSAJES DEL GUARDAPARQUE
// ---------------------------------------------------------

function GuardMessages({
  report,
}: {
  report: TrackedReport;
}) {
  const messages = report.public_messages ?? [];

  if (messages.length === 0) {
    if (
      report.sync_status === "synced" &&
      report.remote_status
    ) {
      return (
        <View style={styles.noMessagesRow}>
          <Ionicons
            name="chatbubble-ellipses-outline"
            size={16}
            color={C.muted}
          />

          <Text style={styles.noMessagesText}>
            Sin mensajes del guardaparque
          </Text>
        </View>
      );
    }

    return null;
  }

  return (
    <View style={styles.messagesSection}>
      <View style={styles.messagesHeader}>
        <View style={styles.messagesHeaderLeft}>
          <View style={styles.messagesIcon}>
            <Ionicons
              name="chatbubbles-outline"
              size={17}
              color={C.lime}
            />
          </View>

          <Text style={styles.messagesTitle}>
            Mensajes del guardaparque
          </Text>
        </View>

        <View style={styles.messageCount}>
          <Text style={styles.messageCountText}>
            {messages.length}
          </Text>
        </View>
      </View>

      {messages.map((item, index) => (
        <View
          key={item.id}
          style={[
            styles.messageItem,
            index > 0 && styles.messageDivider,
          ]}
        >
          <Text style={styles.messageDate}>
            {formatDateTime(item.created_at)}
          </Text>

          <Text style={styles.messageBody}>
            {item.message}
          </Text>
        </View>
      ))}
    </View>
  );
}

// ---------------------------------------------------------
// TARJETA DE REPORTE
// ---------------------------------------------------------

function ReportCard({
  report,
}: {
  report: TrackedReport;
}) {
  const status = getStatus(report);

  const isRescue = report.kind === "rescue";

  const title = isRescue
    ? "Solicitud de rescate SOS"
    : INCIDENT_LABELS[report.title] ??
      report.title;

  const updatedAt =
    report.remote_updated_at &&
    report.sync_status === "synced"
      ? report.remote_updated_at
      : null;

  return (
    <View style={styles.reportCard}>
      {/* IDENTIFICACIÓN */}

      <View style={styles.cardHeading}>
        <View
          style={[
            styles.reportTypeIcon,
            isRescue
              ? styles.rescueIconBackground
              : styles.incidentIconBackground,
          ]}
        >
          <Ionicons
            name={
              isRescue
                ? "radio-outline"
                : "warning-outline"
            }
            size={22}
            color={
              isRescue
                ? C.red
                : C.white
            }
          />
        </View>

        <View style={styles.headingCopy}>
          <Text style={styles.reportCategory}>
            {isRescue
              ? "Solicitud SOS"
              : "Incidente"}
          </Text>

          <Text style={styles.reportTitle}>
            {title}
          </Text>
        </View>
      </View>

      {/* ESTADO */}

      <View style={styles.statusSection}>
        <StatusBadge status={status} />

        <View style={styles.dateInline}>
          <Ionicons
            name="calendar-outline"
            size={13}
            color={C.muted}
          />

          <Text style={styles.dateInlineText}>
            {formatDate(report.occurred_at)}
          </Text>
        </View>
      </View>

      {/* DESCRIPCIÓN ESCRITA POR EL EXCURSIONISTA */}

      {report.description ? (
        <View style={styles.reportDescriptionBox}>
          <Text style={styles.smallLabel}>
            Descripción
          </Text>

          <Text style={styles.reportDescription}>
            {report.description}
          </Text>
        </View>
      ) : null}

      {/* SEGUIMIENTO */}

      <View style={styles.statusDetail}>
        <View
          style={[
            styles.statusIndicator,
            { backgroundColor: status.color },
          ]}
        />

        <Text style={styles.statusDescription}>
          {status.description}
        </Text>
      </View>

      {/* RESPUESTAS DEL GUARDAPARQUE */}

      <GuardMessages report={report} />

      {/* METADATOS */}

      <View style={styles.cardFooter}>
        <View style={styles.footerRow}>
          <Ionicons
            name="time-outline"
            size={14}
            color={C.muted}
          />

          <Text style={styles.footerText}>
            Registrado el{" "}
            {formatDateTime(report.occurred_at)}
          </Text>
        </View>

        {updatedAt ? (
          <View style={styles.footerRow}>
            <Ionicons
              name="sync-outline"
              size={14}
              color={C.muted}
            />

            <Text style={styles.footerText}>
              Estado actualizado el{" "}
              {formatDateTime(updatedAt)}
            </Text>
          </View>
        ) : null}

        {report.fetched_at &&
        report.sync_status === "synced" ? (
          <View style={styles.footerRow}>
            <Ionicons
              name="cloud-done-outline"
              size={14}
              color={C.muted}
            />

            <Text style={styles.footerText}>
              Consultado el{" "}
              {formatDateTime(report.fetched_at)}
            </Text>
          </View>
        ) : null}

        {isRescue &&
        report.local_status === "CANCELLED" &&
        report.sync_status === "synced" ? (
          <View style={styles.footerRow}>
            <Ionicons
              name="information-circle-outline"
              size={14}
              color={C.muted}
            />

            <Text style={styles.footerText}>
              Cancelación local confirmada para envío
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

// ---------------------------------------------------------
// PANTALLA PRINCIPAL
// ---------------------------------------------------------

export default function ReportStatusesScreen() {
  const {
    accessToken,
  } = useAuth();

  const insets = useSafeAreaInsets();
  const { mode, from } = useLocalSearchParams<{ mode?: string; from?: string }>();
  const fixedMode = mode === "incident" || mode === "rescue" ? mode : null;
  const fromProfile = from === "profile";
  const goBack = useCallback(() => {
    if (fromProfile) {
      router.navigate("/(protected)/profile");
    } else if (router.canGoBack()) {
      router.back();
    } else {
      router.navigate("/(protected)");
    }
  }, [fromProfile]);

  useFocusEffect(useCallback(() => {
    if (!fromProfile) return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      goBack();
      return true;
    });
    return () => subscription.remove();
  }, [fromProfile, goBack]));

  const [reports, setReports] =
    useState<TrackedReport[]>([]);

  const [selectedFilter, setFilter] =
    useState<ReportFilter>("all");
  const filter = fixedMode ?? selectedFilter;

  const [loading, setLoading] =
    useState(true);

  const [refreshing, setRefreshing] =
    useState(false);

  const [error, setError] =
    useState<string | null>(null);

  const ownerUserId = (() => {
    try {
      return accessToken
        ? getUserIdFromToken(accessToken)
        : null;
    } catch {
      return null;
    }
  })();

  // -------------------------------------------------------
  // LEER REPORTES DESDE SQLITE
  // -------------------------------------------------------

  const loadReports = useCallback(
    async () => {
      if (!ownerUserId) {
        setReports([]);
        setError(
          "No fue posible identificar tu sesión.",
        );
        setLoading(false);
        return;
      }

      try {
        const rows =
          await getTrackedReports(
            ownerUserId,
          );

        setReports(rows);
        setError(null);
      } catch (err) {
        console.error(
          "[Hito Reportes] Error leyendo reportes:",
          err,
        );

        setError(
          err instanceof Error
            ? err.message
            : "No se pudieron cargar los reportes.",
        );
      } finally {
        setLoading(false);
      }
    },
    [ownerUserId],
  );

  // -------------------------------------------------------
  // RECARGAR AL ENTRAR A LA PANTALLA
  // -------------------------------------------------------

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      void loadReports();
    }, [loadReports]),
  );

  // -------------------------------------------------------
  // ACTUALIZAR ESTADOS DESDE DJANGO
  // -------------------------------------------------------

  const refresh = async () => {
    if (
      !ownerUserId ||
      refreshing ||
      loading
    ) {
      return;
    }

    setRefreshing(true);

    try {
      const result =
        await pullReportStatuses(
          ownerUserId,
        );

      await loadReports();

      if (result.failed > 0) {
        setError(
          "No se pudieron actualizar todos los estados. Se mantiene la última información guardada.",
        );
      }
    } catch (err) {
      console.warn(
        "[Hito Reportes] Sin actualización remota:",
        err,
      );

      await loadReports();

      setError(
        "No se pudo conectar con el servidor. Se muestran los reportes guardados.",
      );
    } finally {
      setRefreshing(false);
    }
  };

  // -------------------------------------------------------
  // CONTEOS REALES
  // -------------------------------------------------------

  const incidentCount = useMemo(
    () =>
      reports.filter(
        (item) =>
          item.kind === "incident",
      ).length,
    [reports],
  );

  const sosCount = useMemo(
    () =>
      reports.filter(
        (item) =>
          item.kind === "rescue",
      ).length,
    [reports],
  );

  const visibleReports = useMemo(
    () =>
      filter === "all"
        ? reports
        : reports.filter(
            (item) =>
              item.kind === filter,
          ),
    [reports, filter],
  );

  const emptyTitle =
    filter === "incident"
      ? "Sin incidentes registrados"
      : filter === "rescue"
        ? "Sin solicitudes SOS"
        : "Sin reportes registrados";

  const emptyDescription =
    filter === "incident"
      ? "Los incidentes que reportes durante una excursión aparecerán aquí."
      : filter === "rescue"
        ? "Las solicitudes de asistencia SOS registradas aparecerán aquí."
        : "Los incidentes y solicitudes SOS de tus excursiones aparecerán aquí.";

  // -------------------------------------------------------
  // INTERFAZ
  // -------------------------------------------------------

  return (
    <SafeAreaView
      style={styles.screen}
      edges={["top", "left", "right"]}
    >
      <StatusBar
        barStyle="light-content"
        backgroundColor={C.bg}
      />

      {/* CABECERA */}

      <View style={styles.navigation}>
        <Pressable
          onPress={goBack}
          accessibilityRole="button"
          accessibilityLabel="Volver"
          hitSlop={10}
          style={({ pressed }) => [
            styles.backButton,
            pressed && styles.pressed,
          ]}
        >
          <Ionicons
            name="chevron-back"
            size={25}
            color={C.white}
          />
        </Pressable>

        <Text style={styles.navigationTitle}>
          {fixedMode ? "Mi perfil" : "Mis reportes"}
        </Text>

        <View style={styles.navigationSpacer} />
      </View>

      {/* CONTENIDO DESPLAZABLE */}

      <ScrollView
        style={styles.scroll}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.content,
          {
            // Compensa la barra inferior del layout
            // y permite alcanzar el último reporte.
            paddingBottom:
              125 + insets.bottom,
          },
        ]}
      >
        {fixedMode ? (
          <View style={styles.intro}>
            <Text style={styles.pageTitle} accessibilityRole="header">
              {fixedMode === "incident" ? "Mis incidentes" : "Solicitudes SOS"}
            </Text>
            <Text style={styles.pageSubtitle}>
              {loading ? "Consultando registros…" : `${visibleReports.length} ${visibleReports.length === 1 ? "registro" : "registros"}`}
            </Text>
          </View>
        ) : (
          <>
        {/* PRESENTACIÓN */}

        <View style={styles.intro}>
          <View style={styles.introIcon}>
            <Ionicons
              name="shield-checkmark-outline"
              size={23}
              color={C.lime}
            />
          </View>

          <Text style={styles.pageTitle}>
            Seguimiento
          </Text>

          <Text style={styles.pageSubtitle}>
            Consulta el estado de tus incidentes
            y solicitudes de rescate.
          </Text>
        </View>

        {/* RESUMEN */}

        <View style={styles.summary}>
          <View style={styles.summaryItem}>
            <Text style={styles.summaryValue}>
              {loading
                ? "—"
                : String(reports.length)}
            </Text>

            <Text style={styles.summaryLabel}>
              Total
            </Text>
          </View>

          <View style={styles.summaryDivider} />

          <View style={styles.summaryItem}>
            <Text style={styles.summaryValue}>
              {loading
                ? "—"
                : String(incidentCount)}
            </Text>

            <Text style={styles.summaryLabel}>
              Incidentes
            </Text>
          </View>

          <View style={styles.summaryDivider} />

          <View style={styles.summaryItem}>
            <Text style={styles.summaryValue}>
              {loading
                ? "—"
                : String(sosCount)}
            </Text>

            <Text style={styles.summaryLabel}>
              SOS
            </Text>
          </View>
        </View>

        {/* FILTROS */}

        <View style={styles.filterSection}>
          <Text style={styles.sectionTitle}>
            Reportes
          </Text>

          <View style={styles.filterBar}>
            <FilterButton
              label="Todos"
              count={reports.length}
              selected={filter === "all"}
              onPress={() => setFilter("all")}
            />

            <FilterButton
              label="Incidentes"
              count={incidentCount}
              selected={filter === "incident"}
              onPress={() =>
                setFilter("incident")
              }
            />

            <FilterButton
              label="SOS"
              count={sosCount}
              selected={filter === "rescue"}
              onPress={() => setFilter("rescue")}
            />
          </View>
        </View>

          </>
        )}

        {/* ACTUALIZAR */}

        <View style={styles.updateRow}>
          <View style={styles.updateCopy}>
            <Ionicons
              name="cloud-outline"
              size={16}
              color={C.muted}
            />

            <Text style={styles.updateHint}>
              Última información disponible
            </Text>
          </View>

          <Pressable
            onPress={() => void refresh()}
            disabled={
              refreshing || loading
            }
            accessibilityRole="button"
            accessibilityLabel="Actualizar estados"
            style={({ pressed }) => [
              styles.refreshButton,
              (refreshing || loading) &&
                styles.disabled,
              pressed && styles.pressed,
            ]}
          >
            {refreshing ? (
              <ActivityIndicator
                size="small"
                color={C.white}
              />
            ) : (
              <Ionicons
                name="refresh-outline"
                size={17}
                color={C.white}
              />
            )}

            <Text style={styles.refreshText}>
              {refreshing
                ? "Actualizando"
                : "Actualizar"}
            </Text>
          </Pressable>
        </View>

        {/* ADVERTENCIA DE SINCRONIZACIÓN */}

        {error ? (
          <View style={styles.notice}>
            <Ionicons
              name="information-circle-outline"
              size={19}
              color={C.amber}
            />

            <Text style={styles.noticeText}>
              {error}
            </Text>
          </View>
        ) : null}

        {/* LISTADO */}

        {loading ? (
          <View style={styles.loadingState}>
            <ActivityIndicator
              size="large"
              color={C.lime}
            />

            <Text style={styles.loadingText}>
              Cargando reportes...
            </Text>
          </View>
        ) : visibleReports.length === 0 ? (
          <View style={styles.emptyState}>
            <View style={styles.emptyIcon}>
              <Ionicons
                name={
                  filter === "rescue"
                    ? "radio-outline"
                    : filter === "incident"
                      ? "warning-outline"
                      : "document-text-outline"
                }
                size={27}
                color={C.secondary}
              />
            </View>

            <Text style={styles.emptyTitle}>
              {emptyTitle}
            </Text>

            <Text style={styles.emptyDescription}>
              {emptyDescription}
            </Text>
          </View>
        ) : (
          <View style={styles.reportsList}>
            {visibleReports.map((report) => (
              <ReportCard
                key={
                  `${report.kind}-${report.local_id}`
                }
                report={report}
              />
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

// ---------------------------------------------------------
// ESTILOS
// ---------------------------------------------------------

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: C.bg,
  },

  pressed: {
    opacity: 0.7,
  },

  disabled: {
    opacity: 0.5,
  },

  // NAVEGACIÓN

  navigation: {
    height: 57,
    paddingHorizontal: 19,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: C.divider,
  },

  backButton: {
    width: 42,
    height: 42,
    alignItems: "flex-start",
    justifyContent: "center",
  },

  navigationTitle: {
    position: "absolute",
    left: 65,
    right: 65,
    textAlign: "center",
    color: C.white,
    fontSize: 17,
    fontWeight: "700",
    letterSpacing: -0.3,
  },

  navigationSpacer: {
    width: 42,
  },

  // SCROLL

  scroll: {
    flex: 1,
  },

  content: {
    paddingHorizontal: 20,
    paddingTop: 26,
  },

  // PRESENTACIÓN

  intro: {
    marginBottom: 26,
  },

  introIcon: {
    width: 47,
    height: 47,
    borderRadius: 15,
    backgroundColor: C.limeDim,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.10)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 18,
  },

  pageTitle: {
    color: C.white,
    fontSize: 31,
    fontWeight: "800",
    letterSpacing: -0.9,
    lineHeight: 38,
  },

  pageSubtitle: {
    color: C.secondary,
    fontSize: 13,
    lineHeight: 20,
    marginTop: 8,
    maxWidth: 330,
  },

  // RESUMEN

  summary: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: C.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: C.border,
    paddingVertical: 20,
    marginBottom: 29,
  },

  summaryItem: {
    flex: 1,
    alignItems: "center",
    gap: 5,
  },

  summaryValue: {
    color: C.white,
    fontSize: 27,
    fontWeight: "800",
    letterSpacing: -0.6,
  },

  summaryLabel: {
    color: C.secondary,
    fontSize: 11,
  },

  summaryDivider: {
    width: 1,
    height: 37,
    backgroundColor: C.divider,
  },

  // FILTROS

  filterSection: {
    marginBottom: 19,
  },

  sectionTitle: {
    color: C.white,
    fontSize: 19,
    fontWeight: "700",
    letterSpacing: -0.4,
    marginBottom: 14,
  },

  filterBar: {
    flexDirection: "row",
    gap: 7,
  },

  filterButton: {
    flex: 1,
    minHeight: 42,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: C.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.border,
    paddingHorizontal: 6,
  },

  filterButtonActive: {
    backgroundColor: C.white,
    borderColor: C.white,
  },

  filterText: {
    color: C.secondary,
    fontSize: 12,
    fontWeight: "600",
  },

  filterTextActive: {
    color: C.bg,
    fontWeight: "700",
  },

  filterCount: {
    color: C.muted,
    fontSize: 10,
    fontWeight: "700",
  },

  filterCountActive: {
    color: "#66686D",
  },

  // ACTUALIZACIÓN

  updateRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    marginBottom: 20,
  },

  updateCopy: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },

  updateHint: {
    flex: 1,
    color: C.muted,
    fontSize: 11,
    lineHeight: 16,
  },

  refreshButton: {
    minHeight: 37,
    backgroundColor: C.elevated,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: C.border,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },

  refreshText: {
    color: C.white,
    fontSize: 12,
    fontWeight: "600",
  },

  // ALERTA

  notice: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    padding: 13,
    backgroundColor: "rgba(240,186,103,0.08)",
    borderWidth: 1,
    borderColor: "rgba(240,186,103,0.18)",
    borderRadius: 13,
    marginBottom: 17,
  },

  noticeText: {
    flex: 1,
    color: "#E6CBA4",
    fontSize: 12,
    lineHeight: 19,
  },

  // TARJETAS

  reportsList: {
    gap: 14,
  },

  reportCard: {
    backgroundColor: C.surface,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: C.border,
    padding: 17,
    gap: 16,
  },

  cardHeading: {
    flexDirection: "row",
    alignItems: "center",
    gap: 13,
  },

  reportTypeIcon: {
    width: 45,
    height: 45,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },

  incidentIconBackground: {
    backgroundColor: "#292B2F",
  },

  rescueIconBackground: {
    backgroundColor: "rgba(241,139,139,0.10)",
  },

  headingCopy: {
    flex: 1,
    gap: 5,
  },

  reportCategory: {
    color: C.muted,
    fontSize: 11,
    fontWeight: "500",
    letterSpacing: 0,
  },

  reportTitle: {
    color: C.white,
    fontSize: 16,
    fontWeight: "700",
    letterSpacing: -0.3,
    lineHeight: 21,
  },

  statusSection: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 10,
  },

  statusBadge: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 9,
  },

  statusBadgeText: {
    fontSize: 11,
    fontWeight: "700",
  },

  dateInline: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },

  dateInlineText: {
    color: C.muted,
    fontSize: 11,
  },

  // DESCRIPCIÓN DEL INCIDENTE

  reportDescriptionBox: {
    backgroundColor: "#202123",
    borderRadius: 12,
    padding: 13,
    gap: 8,
  },

  smallLabel: {
    color: C.muted,
    fontSize: 11,
    fontWeight: "500",
    letterSpacing: 0,
  },

  reportDescription: {
    color: C.primary,
    fontSize: 13,
    lineHeight: 20,
  },

  // ESTADO DE ATENCIÓN

  statusDetail: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 11,
  },

  statusIndicator: {
    width: 7,
    height: 7,
    borderRadius: 4,
    marginTop: 6,
  },

  statusDescription: {
    flex: 1,
    color: C.secondary,
    fontSize: 12,
    lineHeight: 19,
  },

  // MENSAJES

  messagesSection: {
    backgroundColor: "#202123",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.09)",
    paddingHorizontal: 14,
    paddingVertical: 14,
    gap: 12,
  },

  messagesHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },

  messagesHeaderLeft: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },

  messagesIcon: {
    width: 31,
    height: 31,
    borderRadius: 10,
    backgroundColor: C.limeDim,
    alignItems: "center",
    justifyContent: "center",
  },

  messagesTitle: {
    flex: 1,
    color: C.white,
    fontSize: 12,
    fontWeight: "700",
  },

  messageCount: {
    minWidth: 24,
    height: 24,
    paddingHorizontal: 6,
    borderRadius: 8,
    backgroundColor: "rgba(255,255,255,0.08)",
    alignItems: "center",
    justifyContent: "center",
  },

  messageCountText: {
    color: C.lime,
    fontSize: 11,
    fontWeight: "700",
  },

  messageItem: {
    gap: 7,
  },

  messageDivider: {
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.08)",
    paddingTop: 12,
  },

  messageDate: {
    color: "#A0A2A6",
    fontSize: 10,
  },

  messageBody: {
    color: C.white,
    fontSize: 13,
    lineHeight: 20,
  },

  noMessagesRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },

  noMessagesText: {
    color: C.muted,
    fontSize: 11,
  },

  // PIE DE CADA REPORTE

  cardFooter: {
    gap: 10,
    paddingTop: 13,
    borderTopWidth: 1,
    borderTopColor: C.divider,
  },

  footerRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
  },

  footerText: {
    flex: 1,
    color: C.muted,
    fontSize: 11,
    lineHeight: 17,
  },

  // CARGA

  loadingState: {
    paddingVertical: 65,
    alignItems: "center",
    gap: 16,
  },

  loadingText: {
    color: C.secondary,
    fontSize: 12,
  },

  // VACÍO

  emptyState: {
    alignItems: "center",
    paddingHorizontal: 25,
    paddingVertical: 49,
    gap: 12,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 18,
  },

  emptyIcon: {
    width: 59,
    height: 59,
    borderRadius: 19,
    backgroundColor: C.elevated,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 5,
  },

  emptyTitle: {
    color: C.white,
    fontSize: 16,
    fontWeight: "700",
    textAlign: "center",
  },

  emptyDescription: {
    color: C.secondary,
    fontSize: 12,
    lineHeight: 19,
    textAlign: "center",
  },
});
