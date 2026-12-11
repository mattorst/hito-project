
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  Share,
  StyleSheet,
  Text,
  View,
  ScrollView,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import {
  router,
  useLocalSearchParams,
} from "expo-router";
import { Ionicons } from "@expo/vector-icons";

import {
  getTrekkingById,
} from "@/features/trekking/services/trekkingService";

import type {
  Trekking,
} from "@/features/trekking/types";

import {
  getDatabase,
} from "@/features/trekking/storage/database";

import {
  useAuth,
} from "@/features/auth/context/AuthContext";

import {
  getUserIdFromToken,
} from "@/features/auth/utils/tokenIdentity";

import { getTrails } from "@/features/parks/services/parksService";
import { getCachedTrails } from "@/features/parks/storage/catalogStorage";

const C = {
  bg: "#0B0C0D", card: "#1C1C1E", control: "#262628",
  text: "#F5F5F7", secondary: "#A1A1A6", muted: "#85858B",
  separator: "#343436", green: "#A4C78B", blue: "#9DBDE4",
};

type IconName = keyof typeof Ionicons.glyphMap;
interface LocalCompletedTrekkingRow { local_id: string; trail_id: number; started_at: string; }
interface LocalCheckOutRow { occurred_at: string; }

function timestamp(value?: string | null) {
  const t = value ? Date.parse(value) : NaN;
  return Number.isFinite(t) ? t : null;
}
function formatDate(value?: string | null) {
  const t = timestamp(value);
  return t === null ? "Sin fecha" : new Date(t).toLocaleDateString("es-CL", { day: "numeric", month: "long", year: "numeric" });
}
function formatTime(value?: string | null) {
  const t = timestamp(value);
  return t === null ? "—" : new Date(t).toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit", hour12: false });
}
function elapsed(start?: string | null, end?: string | null) {
  const a = timestamp(start), b = timestamp(end);
  if (a === null || b === null || b < a) return "—";
  const m = Math.floor((b - a) / 60000);
  if (!m) return "< 1 min";
  const h = Math.floor(m / 60);
  return h ? `${h} h ${m % 60} min` : `${m} min`;
}
function statusInfo(value: string) {
  const status = String(value ?? "").toUpperCase();
  if (status === "COMPLETED") return { label: "Completado", color: C.green, icon: "checkmark-circle-outline" as const };
  if (["ACTIVE", "IN_PROGRESS"].includes(status)) return { label: "En curso", color: C.blue, icon: "time-outline" as const };
  if (["CANCELLED", "CANCELED"].includes(status)) return { label: "Cancelado", color: C.secondary, icon: "close-circle-outline" as const };
  return { label: value || "Sin estado", color: C.secondary, icon: "ellipse-outline" as const };
}
function IconButton({ icon, label, onPress, disabled = false, loading = false }: { icon: IconName; label: string; onPress: () => void; disabled?: boolean; loading?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} hitSlop={6} style={({ pressed }) => [styles.roundButton, pressed && styles.pressed]}>
    {loading ? <ActivityIndicator color={C.text} /> : <Ionicons name={icon} size={22} color={C.text} />}
  </Pressable>;
}
function DetailRow({ icon, label, value, date, last = false }: { icon: IconName; label: string; value: string; date?: string; last?: boolean }) {
  return <View style={styles.detailRow}>
    <View style={styles.rowIcon}><Ionicons name={icon} size={20} color={C.secondary} /></View>
    <View style={[styles.rowContent, !last && styles.rowDivider]}>
      <View style={styles.rowLabelBlock}><Text style={styles.rowLabel}>{label}</Text>{date && <Text style={styles.rowDate}>{date}</Text>}</View>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  </View>;
}

export default function TrekkingDetailScreen() {
  const { trekkingId } =
    useLocalSearchParams<{
      trekkingId: string;
    }>();

  const insets = useSafeAreaInsets();

  const {
    accessToken,
    setLastCompletedTrekking,
  } = useAuth();

  const [trekking, setTrekking] =
    useState<Trekking | null>(null);

  const [isLoading, setIsLoading] =
    useState(true);

  const [error, setError] =
    useState<string | null>(null);

  const [isSharing, setIsSharing] =
    useState(false);

  const [trailNames, setTrailNames] = useState<Map<number, string>>(new Map());

  useEffect(() => {
    let active = true;
    async function loadNames() {
      try {
        const cached = await getCachedTrails();
        if (active) setTrailNames(new Map(cached.map(t => [Number(t.id), t.name])));
      } catch { /* El detalle sigue disponible sin catálogo local. */ }
      try {
        const current = await getTrails();
        if (active) setTrailNames(previous => new Map([...previous, ...current.map(t => [Number(t.id), t.name] as [number, string])]));
      } catch { /* Conservar los nombres locales. */ }
    }
    void loadNames();
    return () => { active = false; };
  }, []);

  // -------------------------------------------------------
  // CARGAR DETALLE DEL TREKKING
  // -------------------------------------------------------

  useEffect(() => {
    let active = true;

    async function fetchTrekkingDetail() {
      if (!trekkingId) {
        if (active) {
          setError("No se identificó la excursión.");
          setIsLoading(false);
        }
        return;
      }

      try {
        setIsLoading(true);
        setError(null);

        const data = await getTrekkingById(
          Number(trekkingId),
        );

        if (active) {
          setTrekking(data);
        }
      } catch (err) {
        console.error(
          "Error al cargar detalle del trekking:",
          err,
        );

        if (active) {
          setError(
            "No fue posible cargar el detalle del trekking.",
          );
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }

    void fetchTrekkingDetail();

    return () => {
      active = false;
    };
  }, [trekkingId]);

  // -------------------------------------------------------
  // COMPARTIR EXPEDICIÓN
  // -------------------------------------------------------
  // Para una excursión completada:
  //
  // 1. Buscar si existe el trekking local.
  // 2. Recuperar su Check-Out real.
  // 3. Abrir summary con los datos correspondientes.
  // 4. Reutilizar la tarjeta transparente de Hito.
  //
  // Para una excursión activa conservamos el
  // comportamiento original de compartir texto.
  //
  // No se modifica el GPS ni la base de datos.
  // -------------------------------------------------------

  const handleShare = async () => {
    if (!trekking || isSharing) {
      return;
    }

    const isCompletedShare =
      trekking.status?.toUpperCase() ===
      "COMPLETED";

    if (!isCompletedShare) {
      try {
        await Share.share({
          message:
            `Estoy en ruta: trekking #${trekking.id} ` +
            `en ${trailNames.get(Number(trekking.trail)) || `Sendero #${trekking.trail}`}. 🥾`,
        });
      } catch (err) {
        console.error(
          "Error al compartir el trekking:",
          err,
        );
      }

      return;
    }

    if (!trekking.finished_at) {
      Alert.alert(
        "Datos incompletos",
        "Esta excursión no tiene una fecha de finalización registrada.",
      );
      return;
    }

    setIsSharing(true);

    try {
      // Guardamos el trekking remoto para que la
      // pantalla summary pueda utilizar sus datos
      // si no existe una copia local disponible.

      setLastCompletedTrekking(trekking);

      // Identificar propietario sin mezclar datos
      // entre cuentas diferentes.

      const ownerUserId = accessToken
        ? getUserIdFromToken(accessToken)
        : null;

      let localTrekking:
        | LocalCompletedTrekkingRow
        | null = null;

      let localCheckOut:
        | LocalCheckOutRow
        | null = null;

      if (ownerUserId) {
        try {
          const db = await getDatabase();

          // Solo buscar un trekking local que
          // ya esté asociado a este registro
          // remoto y a la cuenta autenticada.

          localTrekking =
            await db.getFirstAsync<
              LocalCompletedTrekkingRow
            >(
              `
                SELECT
                  local_id,
                  trail_id,
                  started_at
                FROM local_trekkings
                WHERE server_id = ?
                  AND owner_user_id = ?
                  AND status = 'COMPLETED'
                  AND trail_id = ?
                LIMIT 1;
              `,
              [
                trekking.id,
                ownerUserId,
                trekking.trail,
              ],
            );

          if (localTrekking) {
            localCheckOut =
              await db.getFirstAsync<
                LocalCheckOutRow
              >(
                `
                  SELECT occurred_at
                  FROM local_checkpoint_events
                  WHERE trekking_local_id = ?
                    AND event_type = 'CHECK_OUT'
                  ORDER BY occurred_at DESC
                  LIMIT 1;
                `,
                [localTrekking.local_id],
              );
          }
        } catch (lookupError) {
          console.warn(
            "[Hito Compartir] No se pudo consultar el registro local:",
            lookupError,
          );

          localTrekking = null;
          localCheckOut = null;
        }
      }

         // ---------------------------------------------------
      // CASO 1: EXISTE UNA EXCURSIÓN LOCAL COMPLETADA
      // ---------------------------------------------------

      if (
        localTrekking &&
        localCheckOut &&
        Number.isFinite(
          Date.parse(localTrekking.started_at),
        ) &&
        Number.isFinite(
          Date.parse(localCheckOut.occurred_at),
        ) &&
        Date.parse(localCheckOut.occurred_at) >=
          Date.parse(localTrekking.started_at)
      ) {
        router.push({
          pathname: "/trekking/summary",
          params: {
            shareOnly: "1",
            localId: localTrekking.local_id,
            trailId: String(localTrekking.trail_id),
            startedAt: localTrekking.started_at,
            finishedAt: localCheckOut.occurred_at,
          },
        });

        return;
      }

      // ---------------------------------------------------
      // CASO 2: TREKKING REMOTO SIN REGISTRO LOCAL
      // ---------------------------------------------------

      router.push({
        pathname: "/trekking/summary",
        params: {
          shareOnly: "1",
        },
      });
    } catch (err) {
      console.error(
        "[Hito Compartir] Error abriendo el resumen:",
        err,
      );

      Alert.alert(
        "No se pudo compartir",
        "No fue posible preparar el resumen de esta excursión.",
      );
    } finally {
      setIsSharing(false);
    }
  };

  const topBar = (
    <View style={styles.topBar}>
      <IconButton icon="chevron-back" label="Volver" onPress={() => router.back()} />
      <Text style={styles.navTitle}>Detalle</Text>
      {trekking && !isLoading && !error ? <IconButton icon="share-outline" label="Compartir recorrido" onPress={() => void handleShare()} disabled={isSharing} loading={isSharing} /> : <View style={styles.navSpacer} />}
    </View>
  );

  if (isLoading || error || !trekking) {
    return <SafeAreaView style={styles.container} edges={["top", "left", "right", "bottom"]}>
      {topBar}
      <View style={styles.center}>
        {isLoading ? <ActivityIndicator color={C.secondary} size="large" /> : <Ionicons name="alert-circle-outline" size={42} color={C.secondary} />}
        <Text style={styles.emptyTitle}>{isLoading ? "Cargando recorrido…" : "Detalle no disponible"}</Text>
        {!isLoading && <Text style={styles.emptyMessage}>{error || "Trekking no encontrado."}</Text>}
      </View>
    </SafeAreaView>;
  }

  const status = statusInfo(trekking.status);
  const trailName = trailNames.get(Number(trekking.trail)) || `Sendero #${trekking.trail}`;
  const completed = String(trekking.status).toUpperCase() === "COMPLETED";

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      {topBar}
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[styles.scroll, { paddingBottom: 130 + insets.bottom }]}>
        <View style={styles.heading}>
          <Text style={styles.date}>{formatDate(trekking.started_at)}</Text>
          <Text accessibilityRole="header" style={styles.title}>{trailName}</Text>
          <View style={styles.statusLine}>
            <Ionicons name={status.icon} size={17} color={status.color} />
            <Text style={[styles.statusText, { color: status.color }]}>{status.label}</Text>
            <Text style={styles.recordId}>· Registro #{trekking.id}</Text>
          </View>
        </View>

        <View style={styles.summary}>
          <View style={styles.metric}>
            <Ionicons name="time-outline" size={24} color={C.secondary} />
            <Text style={styles.metricValue}>{elapsed(trekking.started_at, trekking.finished_at)}</Text>
            <Text style={styles.metricLabel}>Duración registrada</Text>
          </View>
          <View style={styles.metricDivider} />
          <View style={styles.metric}>
            <Ionicons name="location-outline" size={24} color={C.secondary} />
            <Text style={styles.metricValue}>{trekking.tracking_enabled ? "Habilitado" : "Inactivo"}</Text>
            <Text style={styles.metricLabel}>Rastreo GPS</Text>
          </View>
        </View>

        <Text accessibilityRole="header" style={styles.sectionTitle}>Cronología</Text>
        <View style={styles.group}>
          <DetailRow icon="log-in-outline" label="Inicio" value={formatTime(trekking.started_at)} date={formatDate(trekking.started_at)} />
          <DetailRow icon="flag-outline" label="Retorno estimado" value={formatTime(trekking.estimated_return_time)} date={formatDate(trekking.estimated_return_time)} last={!trekking.finished_at} />
          {trekking.finished_at && <DetailRow icon="checkmark-circle-outline" label="Finalización" value={formatTime(trekking.finished_at)} date={formatDate(trekking.finished_at)} last />}
        </View>

        <Pressable accessibilityRole="button" accessibilityLabel="Compartir recorrido" accessibilityState={{ disabled: isSharing }} disabled={isSharing} onPress={() => void handleShare()} style={({ pressed }) => [styles.shareButton, pressed && styles.pressed]}>
          {isSharing ? <ActivityIndicator color={C.bg} /> : <Ionicons name="share-outline" size={21} color={C.bg} />}
          <Text style={styles.shareText}>{isSharing ? "Preparando…" : completed ? "Compartir resumen" : "Compartir recorrido"}</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  topBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20, paddingVertical: 8, gap: 12 },
  roundButton: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.card, alignItems: "center", justifyContent: "center" },
  navSpacer: { width: 44 },
  navTitle: { color: C.secondary, fontSize: 15, fontWeight: "600" },
  pressed: { opacity: 0.65 },
  scroll: { paddingHorizontal: 20, paddingTop: 16 },
  heading: { gap: 8, marginBottom: 26 },
  date: { color: C.secondary, fontSize: 13, fontWeight: "500" },
  title: { color: C.text, fontSize: 32, fontWeight: "700", letterSpacing: -1.1 },
  statusLine: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 6, marginTop: 3 },
  statusText: { fontSize: 13, fontWeight: "600" },
  recordId: { color: C.muted, fontSize: 12 },
  summary: { flexDirection: "row", alignItems: "stretch", backgroundColor: C.card, borderRadius: 20, paddingVertical: 20, marginBottom: 28 },
  metric: { flex: 1, minWidth: 0, alignItems: "center", justifyContent: "center", paddingHorizontal: 8, gap: 8 },
  metricDivider: { width: StyleSheet.hairlineWidth, backgroundColor: C.separator, marginVertical: 4 },
  metricValue: { color: C.text, fontSize: 23, fontWeight: "700", letterSpacing: -0.7, textAlign: "center", fontVariant: ["tabular-nums"] },
  metricLabel: { color: C.secondary, fontSize: 12, textAlign: "center" },
  sectionTitle: { color: C.text, fontSize: 20, fontWeight: "700", letterSpacing: -0.4, marginBottom: 12 },
  group: { backgroundColor: C.card, borderRadius: 18, paddingLeft: 15, paddingRight: 16, marginBottom: 26 },
  detailRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  rowIcon: { width: 34, height: 34, borderRadius: 10, backgroundColor: C.control, alignItems: "center", justifyContent: "center" },
  rowContent: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 16 },
  rowDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.separator },
  rowLabelBlock: { flex: 1, minWidth: 0, gap: 4 },
  rowLabel: { color: C.text, fontSize: 15, fontWeight: "500" },
  rowDate: { color: C.secondary, fontSize: 12 },
  rowValue: { color: C.text, fontSize: 17, fontWeight: "600", fontVariant: ["tabular-nums"] },
  shareButton: { minHeight: 54, borderRadius: 28, backgroundColor: C.text, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, paddingHorizontal: 16, paddingVertical: 14 },
  shareText: { color: C.bg, fontSize: 15, fontWeight: "600", textAlign: "center", flexShrink: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 28, gap: 12 },
  emptyTitle: { color: C.text, fontSize: 17, fontWeight: "600", textAlign: "center" },
  emptyMessage: { color: C.secondary, fontSize: 14, textAlign: "center", lineHeight: 21 },
});
