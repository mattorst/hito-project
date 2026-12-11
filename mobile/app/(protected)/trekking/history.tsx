import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  SectionList,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { router, useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

import { useTrekkings } from "@/features/trekking/hooks/useTrekkings";
import type { Trekking } from "@/features/trekking/types";
import { getTrails } from "@/features/parks/services/parksService";
import { getCachedTrails } from "@/features/parks/storage/catalogStorage";
import type { Trail } from "@/features/parks/types";

const C = {
  bg: "#0B0C0D",
  card: "#1C1C1E",
  control: "#262628",
  selected: "#454547",
  text: "#F5F5F7",
  secondary: "#A1A1A6",
  muted: "#85858B",
  separator: "#343436",
  green: "#A4C78B",
  blue: "#9DBDE4",
};

type Filter = "all" | "completed" | "active";
type Sort = "recent" | "oldest";
const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "Todos" },
  { key: "completed", label: "Completados" },
  { key: "active", label: "En curso" },
];

const statusOf = (item: Trekking) => String(item.status ?? "").toUpperCase();
const isActive = (item: Trekking) => ["ACTIVE", "IN_PROGRESS"].includes(statusOf(item));
const isCompleted = (item: Trekking) => statusOf(item) === "COMPLETED";
function statusInfo(item: Trekking) {
  if (isCompleted(item)) return { label: "Completado", color: C.green, icon: "checkmark-circle-outline" as const };
  if (isActive(item)) return { label: "En curso", color: C.blue, icon: "time-outline" as const };
  if (["CANCELLED", "CANCELED"].includes(statusOf(item))) return { label: "Cancelado", color: C.secondary, icon: "close-circle-outline" as const };
  return { label: item.status || "Sin estado", color: C.secondary, icon: "ellipse-outline" as const };
}
function timestamp(value: string | null | undefined) {
  const t = value ? Date.parse(value) : NaN;
  return Number.isFinite(t) ? t : null;
}
function formatDate(value: string | null | undefined) {
  const t = timestamp(value);
  if (t === null) return "Fecha no disponible";
  const date = new Date(t);
  return `${date.toLocaleDateString("es-CL", { day: "numeric", month: "short" })} · ${date.toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit", hour12: false })}`;
}
function duration(item: Trekking) {
  const start = timestamp(item.started_at);
  const end = timestamp(item.finished_at);
  if (start === null || end === null || end < start) return null;
  const minutes = Math.floor((end - start) / 60000);
  if (minutes === 0) return "Menos de 1 min";
  const hours = Math.floor(minutes / 60);
  return hours ? `${hours} h ${minutes % 60} min` : `${minutes} min`;
}
function monthKey(item: Trekking) {
  const t = timestamp(item.started_at);
  if (t === null) return "unknown";
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
function monthTitle(item: Trekking) {
  const t = timestamp(item.started_at);
  if (t === null) return "Sin fecha";
  const label = new Date(t).toLocaleDateString("es-CL", { month: "long", year: "numeric" });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export default function TrekkingHistoryScreen() {
  const { trekkings, isLoading, error, refresh } = useTrekkings();
  const insets = useSafeAreaInsets();
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<Sort>("recent");
  const [trails, setTrails] = useState<Trail[]>([]);

  // Mostrar primero el catálogo local y actualizarlo con el servicio existente.
  // Un fallo de catálogo no impide consultar el historial.
  const loadNames = useCallback(async (canApply: () => boolean) => {
    try {
      const cached = await getCachedTrails();
      if (canApply() && cached.length) setTrails(cached);
    } catch { /* El catálogo puede no haberse descargado aún. */ }
    try {
      const current = await getTrails();
      if (canApply()) setTrails(current);
    } catch { /* Conservar los nombres ya disponibles. */ }
  }, []);

  useFocusEffect(useCallback(() => {
    let mounted = true;
    void loadNames(() => mounted);
    return () => { mounted = false; };
  }, [loadNames]));

  const trailNames = useMemo(() => new Map(trails.map(t => [Number(t.id), t.name])), [trails]);
  const completed = trekkings.filter(isCompleted).length;
  const active = trekkings.filter(isActive).length;
  const filtered = useMemo(() => {
    return trekkings.filter(item => filter === "all" || (filter === "completed" ? isCompleted(item) : isActive(item)))
      .sort((a, b) => {
        const ta = timestamp(a.started_at), tb = timestamp(b.started_at);
        if (ta === null) return tb === null ? 0 : 1;
        if (tb === null) return -1;
        return sort === "recent" ? tb - ta : ta - tb;
      });
  }, [trekkings, filter, sort]);
  const sections = useMemo(() => {
    const groups = new Map<string, { key: string; title: string; data: Trekking[] }>();
    for (const item of filtered) {
      const key = monthKey(item);
      let group = groups.get(key);
      if (!group) {
        group = { key, title: monthTitle(item), data: [] };
        groups.set(key, group);
      }
      group.data.push(item);
    }
    return Array.from(groups.values());
  }, [filtered]);

  const renderItem = ({ item }: { item: Trekking }) => {
    const status = statusInfo(item);
    const name = trailNames.get(Number(item.trail)) || `Sendero #${item.trail}`;
    const elapsed = duration(item);
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={`Ver ${name}, ${status.label}`} onPress={() => router.push(`/trekking/${item.id}`)} style={({ pressed }) => [styles.record, pressed && styles.pressed]}>
        <View style={styles.recordTop}>
          <View style={styles.recordIcon}><Ionicons name="walk-outline" size={23} color={C.text} /></View>
          <View style={styles.recordMain}>
            <Text style={styles.recordTitle}>{name}</Text>
            <Text style={styles.date}>{formatDate(item.started_at)}</Text>
          </View>
          <Ionicons name="chevron-forward" size={17} color={C.muted} />
        </View>
        <View style={styles.recordBottom}>
          <View style={styles.status}><Ionicons name={status.icon} size={15} color={status.color} /><Text style={[styles.statusText, { color: status.color }]}>{status.label}</Text></View>
          {elapsed !== null && <View style={styles.status}><Ionicons name="time-outline" size={14} color={C.secondary} /><Text style={styles.duration}>{elapsed}</Text></View>}
        </View>
        {item.finished_at ? <Text style={styles.endDate}>Término: {formatDate(item.finished_at)}</Text> : null}
      </Pressable>
    );
  };

  const header = (
    <View style={styles.header}>
      <View style={styles.nav}>
        <Pressable accessibilityRole="button" accessibilityLabel="Volver" onPress={() => router.back()} style={({ pressed }) => [styles.navButton, pressed && styles.pressed]}><Ionicons name="chevron-back" size={23} color={C.text} /></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Actualizar historial" onPress={() => { void refresh(); void loadNames(() => true); }} style={({ pressed }) => [styles.navButton, pressed && styles.pressed]}><Ionicons name="refresh-outline" size={21} color={C.text} /></Pressable>
      </View>
      <Text accessibilityRole="header" style={styles.title}>Historial</Text>
      <Text style={styles.subtitle}>{trekkings.length} {trekkings.length === 1 ? "recorrido registrado" : "recorridos registrados"}</Text>
      <View style={styles.summary}>
        <View style={styles.stat}><Ionicons name="checkmark-circle-outline" size={20} color={C.green} /><Text style={styles.statNumber}>{completed}</Text><Text style={styles.statLabel}>Completados</Text></View>
        <View style={styles.statDivider} />
        <View style={styles.stat}><Ionicons name="time-outline" size={20} color={C.blue} /><Text style={styles.statNumber}>{active}</Text><Text style={styles.statLabel}>En curso</Text></View>
      </View>
      <View style={styles.segment}>
        {FILTERS.map(option => <Pressable key={option.key} accessibilityRole="button" accessibilityState={{ selected: filter === option.key }} onPress={() => setFilter(option.key)} style={[styles.segmentItem, filter === option.key && styles.segmentSelected]}><Text style={[styles.segmentText, filter === option.key && styles.segmentTextSelected]}>{option.label}</Text></Pressable>)}
      </View>
      <View style={styles.results}>
        <Text style={styles.resultsCount}>{filtered.length} {filtered.length === 1 ? "resultado" : "resultados"}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={`Orden: ${sort === "recent" ? "más recientes" : "más antiguos"}. Cambiar orden`} onPress={() => setSort(value => value === "recent" ? "oldest" : "recent")} style={({ pressed }) => [styles.sort, pressed && styles.pressed]}><Ionicons name={sort === "recent" ? "arrow-down-outline" : "arrow-up-outline"} size={15} color={C.text} /><Text style={styles.sortText}>{sort === "recent" ? "Más recientes" : "Más antiguos"}</Text><Ionicons name="chevron-down" size={12} color={C.secondary} /></Pressable>
      </View>
      {error ? <View style={styles.error}><Ionicons name="alert-circle-outline" size={19} color={C.secondary} /><Text style={styles.errorText}>{error}</Text></View> : null}
    </View>
  );

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      <SectionList sections={sections} keyExtractor={item => String(item.id)} renderItem={renderItem} renderSectionHeader={({ section }) => <Text style={styles.month}>{section.title}</Text>} stickySectionHeadersEnabled={false} ListHeaderComponent={header} ListEmptyComponent={<View style={styles.empty}>{isLoading ? <ActivityIndicator color={C.secondary} /> : <Ionicons name="albums-outline" size={32} color={C.secondary} />}<Text style={styles.emptyTitle}>{isLoading ? "Cargando historial…" : error ? "No se pudo cargar el historial" : trekkings.length ? "Sin resultados" : "Sin recorridos todavía"}</Text>{!isLoading && <Text style={styles.emptyText}>{error ? "Desliza hacia abajo para reintentar." : trekkings.length ? "Selecciona otro filtro para ver tus recorridos." : "Tus recorridos aparecerán aquí cuando estén registrados."}</Text>}</View>} refreshControl={<RefreshControl refreshing={isLoading} onRefresh={() => { void refresh(); void loadNames(() => true); }} tintColor={C.secondary} colors={[C.secondary]} />} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 130 + insets.bottom }} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  header: { paddingTop: 8 },
  nav: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 22 },
  navButton: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.card, alignItems: "center", justifyContent: "center" },
  pressed: { opacity: 0.65 },
  title: { color: C.text, fontSize: 34, fontWeight: "700", letterSpacing: -1.2 },
  subtitle: { color: C.secondary, fontSize: 14, marginTop: 4, marginBottom: 20 },
  summary: { flexDirection: "row", alignItems: "stretch", backgroundColor: C.card, borderRadius: 20, paddingVertical: 18, marginBottom: 20 },
  stat: { flex: 1, minWidth: 0, paddingHorizontal: 16, gap: 5, alignItems: "center", justifyContent: "center" },
  statDivider: { width: StyleSheet.hairlineWidth, backgroundColor: C.separator, marginVertical: 5 },
  statNumber: { color: C.text, fontSize: 30, fontWeight: "600", letterSpacing: -0.8, fontVariant: ["tabular-nums"] },
  statLabel: { color: C.secondary, fontSize: 13, flexShrink: 1, textAlign: "center" },
  segment: { flexDirection: "row", backgroundColor: C.control, borderRadius: 12, padding: 3, gap: 3 },
  segmentItem: { flex: 1, minWidth: 0, minHeight: 38, paddingHorizontal: 4, paddingVertical: 8, alignItems: "center", justifyContent: "center", borderRadius: 9 },
  segmentSelected: { backgroundColor: C.selected },
  segmentText: { color: C.secondary, fontSize: 12, fontWeight: "500", textAlign: "center" },
  segmentTextSelected: { color: C.text, fontWeight: "600" },
  results: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, marginTop: 16, marginBottom: 8 },
  resultsCount: { color: C.secondary, fontSize: 13, flexShrink: 1 },
  sort: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44, paddingHorizontal: 8 },
  sortText: { color: C.text, fontSize: 13, fontWeight: "500" },
  month: { color: C.text, fontSize: 19, fontWeight: "600", letterSpacing: -0.35, marginTop: 16, marginBottom: 10 },
  record: { backgroundColor: C.card, borderRadius: 18, padding: 15, marginBottom: 9 },
  recordTop: { flexDirection: "row", alignItems: "center", gap: 12 },
  recordIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: C.control, justifyContent: "center", alignItems: "center" },
  recordMain: { flex: 1, minWidth: 0, gap: 5 },
  recordTitle: { color: C.text, fontSize: 16, fontWeight: "600", letterSpacing: -0.2, flexShrink: 1 },
  date: { color: C.secondary, fontSize: 12, lineHeight: 17 },
  recordBottom: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8, marginTop: 14, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.separator },
  status: { flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1 },
  statusText: { fontSize: 12, fontWeight: "500", flexShrink: 1 },
  duration: { color: C.secondary, fontSize: 12 },
  endDate: { color: C.muted, fontSize: 11, marginTop: 8 },
  error: { flexDirection: "row", alignItems: "center", gap: 10, padding: 14, borderRadius: 14, backgroundColor: C.card, marginTop: 8 },
  errorText: { flex: 1, color: C.secondary, fontSize: 13 },
  empty: { alignItems: "center", paddingVertical: 45, paddingHorizontal: 20, gap: 10 },
  emptyTitle: { color: C.text, fontSize: 17, fontWeight: "600", textAlign: "center" },
  emptyText: { color: C.secondary, fontSize: 13, lineHeight: 20, textAlign: "center" },
});
