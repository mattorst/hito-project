import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  FlatList,
  Image,
  Keyboard,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { router, useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import * as Location from "expo-location";
import { useAuth } from "@/features/auth/context/AuthContext";
import { useParks } from "@/features/parks/hooks/useParks";
import { getUserIdFromToken } from "@/features/auth/utils/tokenIdentity";
import { getLocalTrekkingDrafts } from "@/features/trekking/storage/trekkingGroupStorage";
import Svg, { Path } from "react-native-svg";

const C = {
  bg: "#090A0B",
  surface: "#191A1D",
  raised: "#24262A",
  white: "#FFFFFF",
  text: "#F4F4F5",
  secondary: "#A0A2A8",
  muted: "#70747B",
  lime: "#C6FF4D",
  line: "rgba(255,255,255,0.09)",
  red: "#F38C87",
};

type Park = {
  id: number | string;
  name: string;
  description?: string | null;
  status?: string | null;
  trails_count?: number | null;
  latitude?: number | string | null;
  longitude?: number | string | null;
};

type Coordinates = { latitude: number; longitude: number };
type ParkDistance = { distanceKm: number; isApproximate: true };

const PARK_ASSETS: Record<string, { image: number; region: string }> = {
  "1": { image: require("../../assets/torres.jpg"), region: "Magallanes, Chile" },
  "2": { image: require("../../assets/parquelircay.webp"), region: "Región del Maule" },
};

// Portada del Parque Nacional Radal Siete Tazas (primera foto de El Bolsón).
const RADAL_ASSET = {
  image: require("../../src/assets/images/el-bolson/b1.png"),
  region: "Región del Maule",
};
const DEFAULT_ASSET = {
  image: require("../../assets/altoslircay.jpg"),
  region: "Chile",
};

function getParkAsset(park: Park) {
  const name = park.name.toLowerCase();
  if (name.includes("inacap")) {
    return {
      image: require("../../assets/demo/inacap/inacap-cover.jpg"),
      region: "Región del Maule",
    };
  }
  if (name.includes("lircay")) return PARK_ASSETS["2"];
  if (name.includes("radal") || name.includes("siete tazas")) return RADAL_ASSET;
  if (name.includes("paine")) return PARK_ASSETS["1"];
  return PARK_ASSETS[String(park.id)] ?? DEFAULT_ASSET;
}

function getStatus(status?: string | null) {
  switch (status?.toUpperCase()) {
    case "OPEN": return { label: "Abierto", color: C.lime };
    case "CLOSED": return { label: "Cerrado", color: C.red };
    case "MAINTENANCE": return { label: "En mantención", color: "#F3BD75" };
    default: return null;
  }
}

function toCoords(park: Park): Coordinates | null {
  const latitude = Number(park.latitude);
  const longitude = Number(park.longitude);
  if (park.latitude == null || park.longitude == null ||
      !Number.isFinite(latitude) || !Number.isFinite(longitude) ||
      Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  return { latitude, longitude };
}

function distanceKm(from: Coordinates, to: Coordinates): number {
  const rad = (value: number) => (value * Math.PI) / 180;
  const lat = rad(to.latitude - from.latitude);
  const lon = rad(to.longitude - from.longitude);
  const a = Math.sin(lat / 2) ** 2 +
    Math.cos(rad(from.latitude)) * Math.cos(rad(to.latitude)) * Math.sin(lon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function useAppear() {
  const value = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(value, {
      toValue: 1,
      duration: 470,
      useNativeDriver: true,
    }).start();
  }, [value]);
  return {
    opacity: value,
    transform: [{ translateY: value.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }],
  };
}

function PressScale({ children, style, onPress, label }: {
  children: React.ReactNode;
  style?: any;
  onPress: () => void;
  label: string;
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const animate = (toValue: number) => {
    Animated.spring(scale, { toValue, useNativeDriver: true, speed: 28, bounciness: 3 }).start();
  };
  return (
    <Animated.View style={[style, { transform: [{ scale }] }]}>
      <Pressable
        onPress={onPress}
        onPressIn={() => animate(0.975)}
        onPressOut={() => animate(1)}
        accessibilityRole="button"
        accessibilityLabel={label}
        style={{ flex: 1 }}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}

function FeaturedPark({ park, distance }: { park: Park; distance?: ParkDistance }) {
  const asset = getParkAsset(park);
  const status = getStatus(park.status);
  const appear = useAppear();
  return (
    <Animated.View style={appear}>
      <PressScale
        label={`Explorar ${park.name}`}
        onPress={() => router.push(`/(protected)/parks/${park.id}`)}
        style={s.featureShadow}
      >
        <View style={s.featureCard}>
          <Image source={asset.image} style={s.fullImage} resizeMode="cover" />
          <LinearGradient
            colors={["rgba(0,0,0,0.08)", "rgba(0,0,0,0.12)", "rgba(0,0,0,0.90)"]}
            locations={[0, 0.35, 1]}
            style={StyleSheet.absoluteFillObject}
          />
          <View style={s.featureTop}>
            <View style={s.featureFeaturedTag}>
              <Ionicons name="sparkles-outline" size={13} color={C.white} />
              <Text style={s.featureFeaturedText}>Para explorar</Text>
            </View>
            {status && (
              <View style={s.featureStatus}>
                <View style={[s.statusDot, { backgroundColor: status.color }]} />
                <Text style={s.featureStatusText}>{status.label}</Text>
              </View>
            )}
          </View>
          <View style={s.featureBottom}>
            <Text style={s.featureOverline}>PARQUE DESTACADO</Text>
            <Text numberOfLines={2} style={s.featureTitle}>{park.name}</Text>
            <View style={s.featureMeta}>
              <Ionicons name="location-outline" size={15} color={C.white} />
              <Text style={s.featureRegion}>{asset.region}</Text>
              {distance && (
                <Text style={s.featureDistance}>· {distance.distanceKm.toFixed(0)} km aprox.</Text>
              )}
            </View>
            <View style={s.featureFooter}>
              <Text style={s.featureExplore}>Explorar parque</Text>
              <View style={s.featureArrow}>
                <Ionicons name="arrow-forward" size={18} color={C.bg} />
              </View>
            </View>
          </View>
        </View>
      </PressScale>
    </Animated.View>
  );
}

function ParkCard({ park, distance }: { park: Park; distance?: ParkDistance }) {
  const asset = getParkAsset(park);
  const status = getStatus(park.status);
  return (
    <PressScale
      label={`Explorar ${park.name}`}
      style={s.parkOuter}
      onPress={() => router.push(`/(protected)/parks/${park.id}`)}
    >
      <View style={s.parkCard}>
        <View style={s.parkImageArea}>
          <Image source={asset.image} style={s.fullImage} resizeMode="cover" />
          <LinearGradient colors={["transparent", "rgba(0,0,0,0.23)"]} style={StyleSheet.absoluteFillObject} />
          {status && <View style={s.parkStatus}><View style={[s.statusDot, { backgroundColor: status.color }]} /></View>}
        </View>
        <View style={s.parkInformation}>
          <Text style={s.parkTitle} numberOfLines={2}>{park.name}</Text>
          <View style={s.parkRegionRow}>
            <Ionicons name="location-outline" size={12} color={C.secondary} />
            <Text style={s.parkRegion} numberOfLines={1}>{asset.region}</Text>
          </View>
          {distance ? (
            <Text style={s.parkDistance}>{distance.distanceKm.toFixed(0)} km aprox. en línea recta</Text>
          ) : typeof park.trails_count === "number" ? (
            <Text style={s.parkDistance}>{park.trails_count} {park.trails_count === 1 ? "sendero" : "senderos"}</Text>
          ) : null}
        </View>
      </View>
    </PressScale>
  );
}

function ActiveTrekkingCard() {
  return (
    <Pressable
      onPress={() => router.push("/(protected)/trekking")}
      accessibilityRole="button"
      accessibilityLabel="Continuar trekking en curso"
      style={({ pressed }) => [
        s.activeCard,
        pressed && s.pressed,
      ]}
    >
      <View style={s.actionIcon}>
        <Svg width={28} height={28} viewBox="0 0 24 24">
          <Path
            d="M19.5 3C20.5 2.6 21.4 3.5 21 4.5L14.5 20.3C14 21.5 12.3 21.3 12 20L10.1 13.9L4 12C2.7 11.7 2.5 10 3.7 9.5Z"
            fill="#FFFFFF"
            stroke="#FFFFFF"
            strokeWidth={1.8}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        </Svg>
      </View>

      <Text style={s.activeTitle}>
        Trekking en curso
      </Text>

      <Ionicons
        name="chevron-forward"
        size={21}
        color={C.white}
      />
    </Pressable>
  );
}

function PreparedExcursionsCard({ count, loading, failed, onPress }: {
  count: number | null;
  loading: boolean;
  failed: boolean;
  onPress: () => void;
}) {
  const subtitle = loading ? "Consultando preparaciones…" : failed
    ? "Consulta tus excursiones guardadas"
    : count === null ? "Consulta tus excursiones guardadas"
    : count === 0 ? "Aún no tienes excursiones preparadas"
    : count === 1 ? "1 lista para comenzar"
    : `${count} listas para comenzar`;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Excursiones preparadas. ${subtitle}`}
      style={({ pressed }) => [s.preparedCard, pressed && s.pressed]}
    >
      <View style={s.actionIcon}>
  <Svg width={27} height={27} viewBox="0 0 24 24">
    <Path
      d="M2 5.5L7.5 3V18.5L3.5 20.5Q1 21.5 1 19V7Q1 6 2 5.5Z M9 3L15 5.5V21L9 18.5Z M16.5 5.5L21 3.5Q23 2.5 23 5V17.5Q23 18.5 22 19L16.5 21Z"
      fill="#FFFFFF"
    />
  </Svg>
</View>
      <Text style={s.preparedTitle}>Excursiones preparadas</Text>
      {loading ? (
        <ActivityIndicator size="small" color={C.lime} />
      ) : count !== null && !failed ? (
        <View style={s.preparedBadge}>
          <Text style={s.preparedBadgeText}>{count}</Text>
        </View>
      ) : (
        <Ionicons name="alert-circle" size={19} color={C.secondary} />
      )}
      <Ionicons name="chevron-forward" size={21} color={C.white} />
    </Pressable>
  );
}

export default function ParksScreen() {
  const { accessToken, activeTrekking, activeLocalTrekking } = useAuth();
  const { parks, isLoading, error, reload } = useParks();
  const insets = useSafeAreaInsets();
  const parkList = (parks ?? []) as Park[];

  const [preparedCount, setPreparedCount] = useState<number | null>(null);
  const [preparedLoading, setPreparedLoading] = useState(true);
  const [preparedFailed, setPreparedFailed] = useState(false);

  // Consultar SQLite al regresar a Explorar, siempre para la cuenta actual.
  useFocusEffect(useCallback(() => {
    let cancelled = false;
    setPreparedCount(null);
    setPreparedFailed(false);
    setPreparedLoading(true);

    async function loadPreparedExcursions() {
      try {
        if (!accessToken) throw new Error("Sesión no disponible");
        const ownerUserId = getUserIdFromToken(accessToken);
        const drafts = await getLocalTrekkingDrafts(ownerUserId);
        if (!cancelled) setPreparedCount(drafts.length);
      } catch (error) {
        if (!cancelled) {
          setPreparedFailed(true);
          console.warn("[Hito] No se pudieron cargar las preparaciones", error);
        }
      } finally {
        if (!cancelled) setPreparedLoading(false);
      }
    }

    void loadPreparedExcursions();
    return () => { cancelled = true; };
  }, [accessToken]));

  const [search, setSearch] = useState("");
  const [nearby, setNearby] = useState(false);
  const [locating, setLocating] = useState(false);
  const [deviceCoords, setDeviceCoords] = useState<Coordinates | null>(null);
  const [parkCoords, setParkCoords] = useState<Record<string, Coordinates>>({});
  const [locationNote, setLocationNote] = useState<string | null>(null);
  // La geocodificación entrega una referencia aproximada del parque,
  // NO la ubicación de su portería ni una ruta de acceso.
  const locateParks = useCallback(async () => {
    if (locating) return;
    if (nearby) {
      setNearby(false);
      setLocationNote(null);
      return;
    }
    setLocating(true);
    setLocationNote(null);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== "granted") {
        Alert.alert("Ubicación desactivada", "Permite el acceso a tu ubicación para ordenar los parques por cercanía.");
        return;
      }
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const here = { latitude: position.coords.latitude, longitude: position.coords.longitude };
      const resolved: Record<string, Coordinates> = {};
      for (const park of parkList) {
        const id = String(park.id);
        const fromApi = toCoords(park);
        if (fromApi) {
          resolved[id] = fromApi;
          continue;
        }
        // Resuelve solamente los parques que la API realmente entrega.
        // Una geocodificación fallida no produce distancias inventadas.
        try {
          const places = await Location.geocodeAsync(`${park.name}, Chile`);
          if (places.length > 0) {
            const match = places[0];
            resolved[id] = { latitude: match.latitude, longitude: match.longitude };
          }
        } catch (err) {
          console.warn("[Hito] No se pudo ubicar un parque:", park.name, err);
        }
      }
      setDeviceCoords(here);
      setParkCoords(resolved);
      if (Object.keys(resolved).length === 0) {
        setLocationNote("No hay coordenadas suficientes para ordenar los parques por cercanía.");
        setNearby(false);
      } else {
        setNearby(true);
        setLocationNote("Distancias aproximadas en línea recta, no tiempos de viaje ni distancias a las porterías.");
      }
    } catch (err) {
      console.warn("[Hito] Error consultando ubicación:", err);
      Alert.alert("No se pudo obtener tu ubicación", "Revisa el GPS y la conexión e inténtalo nuevamente.");
    } finally {
      setLocating(false);
    }
  }, [locating, nearby, parkList]);

  const distanceById = useMemo(() => {
    const result: Record<string, ParkDistance> = {};
    if (!deviceCoords) return result;
    for (const park of parkList) {
      const coords = parkCoords[String(park.id)];
      if (coords) result[String(park.id)] = { distanceKm: distanceKm(deviceCoords, coords), isApproximate: true };
    }
    return result;
  }, [deviceCoords, parkCoords, parks]);

  const filteredParks = useMemo(() => {
    const q = search.trim().toLocaleLowerCase("es");
    const result = parkList.filter((park) =>
      !q || `${park.name} ${getParkAsset(park).region} ${park.description ?? ""}`.toLocaleLowerCase("es").includes(q)
    );
    if (nearby) {
      result.sort((a, b) => {
        const da = distanceById[String(a.id)]?.distanceKm ?? Infinity;
        const db = distanceById[String(b.id)]?.distanceKm ?? Infinity;
        return da - db;
      });
    }
    return result;
  }, [parks, search, nearby, distanceById]);

  const featured =
    filteredParks.find((park) => park.name.toLowerCase().includes("lircay")) ??
    filteredParks[0] ??
    null;
  const remaining = featured
    ? filteredParks.filter((park) => String(park.id) !== String(featured.id))
    : [];
  const hasActiveTrekking = activeTrekking?.status === "IN_PROGRESS" ||
    activeLocalTrekking?.trekking.status === "IN_PROGRESS";

  return (
    <SafeAreaView style={s.screen} edges={["top", "left", "right"]}>
      <StatusBar barStyle="light-content" backgroundColor={C.bg} />
      <FlatList
        data={remaining}
        keyExtractor={(item) => String(item.id)}
        numColumns={2}
        columnWrapperStyle={s.parkRow}
        renderItem={({ item }) => <ParkCard park={item} distance={nearby ? distanceById[String(item.id)] : undefined} />}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshing={isLoading}
        onRefresh={reload}
        contentContainerStyle={[s.list, { paddingBottom: 124 + insets.bottom }]}
        ListHeaderComponent={
          <View>
            <View style={s.header}>
              <View style={s.headerCopy}>
                <Text style={s.headerTitle}>Sal a explorar.</Text>
                <Text style={s.headerSubtitle}>Encuentra tu próximo recorrido.</Text>
              </View>
              <Pressable
                onPress={() => router.push("/(protected)/profile")}
                accessibilityRole="button"
                accessibilityLabel="Abrir mi perfil"
                style={({ pressed }) => [s.profileButton, pressed && s.pressed]}
              >
                <Ionicons name="person-circle" size={32} color={C.white} />
              </Pressable>
            </View>

            {hasActiveTrekking && <ActiveTrekkingCard />}

            <PreparedExcursionsCard
              count={preparedCount}
              loading={preparedLoading}
              failed={preparedFailed}
              onPress={() => {
                // Mantener la misma protección que el acceso desde Escanear.
                if (hasActiveTrekking) {
                  Alert.alert(
                    "Trekking en curso",
                    "Debes finalizar tu recorrido activo antes de iniciar otra excursión."
                  );
                  return;
                }
                router.push("/(protected)/trekking/check-in");
              }}
            />

            <View style={s.searchArea}>
              <View style={s.searchBox}>
                <Ionicons name="search" size={21} color={C.secondary} />
                <TextInput
                  value={search}
                  onChangeText={setSearch}
                  placeholder="Buscar parques o regiones"
                  placeholderTextColor={C.muted}
                  style={s.searchInput}
                  returnKeyType="search"
                  selectionColor={C.lime}
                  accessibilityLabel="Buscar parques o regiones"
                  autoCorrect={false}
                />
                {search.length > 0 && (
                  <Pressable onPress={() => { setSearch(""); Keyboard.dismiss(); }} accessibilityLabel="Limpiar búsqueda" hitSlop={8}>
                    <Ionicons name="close-circle" size={20} color={C.secondary} />
                  </Pressable>
                )}
              </View>
              <Pressable
                onPress={() => void locateParks()}
                disabled={locating}
                accessibilityRole="button"
                accessibilityLabel={nearby ? "Desactivar orden por cercanía" : "Buscar parques cerca de mí"}
                style={({ pressed }) => [s.locateButton, nearby && s.locateSelected, pressed && s.pressed]}
              >
                {locating ? (
                  <ActivityIndicator size="small" color={nearby ? C.bg : C.white} />
                ) : (
                  <Ionicons name={nearby ? "location" : "locate-outline"} size={22} color={nearby ? C.bg : C.white} />
                )}
              </Pressable>
            </View>
            <View style={s.searchCaptionRow}>
              <Text style={s.searchCaption}>
                {nearby ? "Ordenados por cercanía aproximada" : "Explora los parques disponibles"}
              </Text>
              <Pressable onPress={() => void locateParks()} disabled={locating} style={s.nearbyTextButton}>
                <Text style={s.nearbyText}>{nearby ? "Quitar filtro" : "Cerca de mí"}</Text>
                <Ionicons name={nearby ? "close" : "arrow-forward"} size={14} color={C.lime} />
              </Pressable>
            </View>
            {locationNote && <Text style={s.locationNote}>{locationNote}</Text>}

            <View style={s.sectionHeader}>
              <Text style={s.sectionTitle}>{search ? "Resultados" : nearby ? "Más cercanos" : "Descubre parques"}</Text>
              <Text style={s.sectionCount}>{filteredParks.length} {filteredParks.length === 1 ? "parque" : "parques"}</Text>
            </View>

            {featured && <FeaturedPark park={featured} distance={nearby ? distanceById[String(featured.id)] : undefined} />}

            {remaining.length > 0 && (
              <View style={s.moreHeader}>
                <Text style={s.moreTitle}>Más para explorar</Text>
                <Ionicons name="grid-outline" size={18} color={C.secondary} />
              </View>
            )}
          </View>
        }
        ListEmptyComponent={
          !isLoading && !featured ? (
            <View style={s.empty}>
              <View style={s.emptyIcon}><Ionicons name={error ? "cloud-offline-outline" : "search-outline"} size={28} color={C.secondary} /></View>
              <Text style={s.emptyTitle}>{error ? "No se pudieron cargar los parques" : search ? "Sin resultados" : "No hay parques disponibles"}</Text>
              <Text style={s.emptyBody}>{error ? String(error) : search ? "Prueba con otro parque o región." : "Vuelve a consultar el catálogo."}</Text>
              {error && (
                <Pressable onPress={() => void reload()} style={s.retry}>
                  <Text style={s.retryText}>Reintentar</Text>
                </Pressable>
              )}
            </View>
          ) : null
        }
      />
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  list: { paddingHorizontal: 20, paddingTop: 22, flexGrow: 1 },
  pressed: { opacity: 0.72 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 20 },
  headerCopy: { flex: 1 },
  headerTitle: { color: C.white, fontSize: 32, fontWeight: "800", letterSpacing: -1.2, lineHeight: 38 },
  headerSubtitle: { color: C.secondary, fontSize: 13, marginTop: 7 },
  profileButton: { width: 48, height: 48, backgroundColor: "#191A1D", borderRadius: 14, alignItems: "center", justifyContent: "center" },
  actionIcon: { width: 38, height: 38, borderRadius: 11, backgroundColor: "#090A0B", alignItems: "center", justifyContent: "center" },
  preparedCard: {
    flexDirection: "row", alignItems: "center", gap: 12,
    backgroundColor: "#191A1D", borderRadius: 16, paddingHorizontal: 14,
    paddingVertical: 10, minHeight: 58, marginBottom: 18,
  },
  preparedTitle: { flex: 1, color: C.white, fontSize: 14, fontWeight: "700" },
  preparedBadge: { minWidth: 26, height: 26, paddingHorizontal: 7, borderRadius: 13, backgroundColor: "#34363B", alignItems: "center", justifyContent: "center" },
  preparedBadgeText: { color: C.white, fontSize: 12, fontWeight: "800" },
  searchArea: { flexDirection: "row", gap: 10, marginBottom: 11 },
  searchBox: { flex: 1, height: 54, backgroundColor: C.surface, borderRadius: 17, borderWidth: 1, borderColor: C.line, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", gap: 11 },
  searchInput: { flex: 1, minWidth: 0, color: C.white, fontSize: 14, paddingVertical: 0 },
  locateButton: { width: 54, height: 54, borderRadius: 17, backgroundColor: C.raised, borderWidth: 1, borderColor: C.line, alignItems: "center", justifyContent: "center" },
  locateSelected: { backgroundColor: C.lime, borderColor: C.lime },
  searchCaptionRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 22 },
  searchCaption: { flex: 1, color: C.muted, fontSize: 11 },
  nearbyTextButton: { flexDirection: "row", alignItems: "center", gap: 5 },
  nearbyText: { color: C.lime, fontSize: 11, fontWeight: "700" },
  locationNote: { color: C.secondary, fontSize: 11, lineHeight: 16, marginTop: -10, marginBottom: 18 },
  activeCard: {
    flexDirection: "row", alignItems: "center", gap: 12,
    backgroundColor: "#292B2F", borderRadius: 16, paddingHorizontal: 14,
    paddingVertical: 10, minHeight: 58, marginBottom: 10,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25, shadowRadius: 6, elevation: 3,
  },
  activeTitle: { flex: 1, color: C.white, fontSize: 14, fontWeight: "700" },
  sectionHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 16 },
  sectionTitle: { color: C.white, fontSize: 21, fontWeight: "700", letterSpacing: -0.5 },
  sectionCount: { color: C.muted, fontSize: 11 },
  fullImage: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, width: "100%", height: "100%" },
  featureShadow: { marginBottom: 25, borderRadius: 25, shadowColor: "#000", shadowOffset: { width: 0, height: 14 }, shadowOpacity: 0.46, shadowRadius: 18, elevation: 9 },
  featureCard: { height: 335, borderRadius: 25, overflow: "hidden", backgroundColor: C.surface },
  featureTop: { position: "absolute", top: 16, left: 16, right: 16, flexDirection: "row", justifyContent: "space-between", gap: 7 },
  featureFeaturedTag: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "rgba(10,10,10,0.55)", borderColor: "rgba(255,255,255,0.22)", borderWidth: 1, borderRadius: 20, paddingHorizontal: 11, paddingVertical: 8 },
  featureFeaturedText: { color: C.white, fontSize: 11, fontWeight: "700" },
  featureStatus: { flexDirection: "row", alignItems: "center", backgroundColor: "rgba(10,10,10,0.55)", borderColor: "rgba(255,255,255,0.18)", borderWidth: 1, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 8 },
  statusDot: { width: 7, height: 7, borderRadius: 4, marginRight: 6 },
  featureStatusText: { color: C.white, fontSize: 11, fontWeight: "700" },
  featureBottom: { position: "absolute", left: 19, right: 19, bottom: 18 },
  featureOverline: { color: "rgba(255,255,255,0.76)", fontSize: 10, letterSpacing: 1.7, fontWeight: "700", marginBottom: 7 },
  featureTitle: { color: C.white, fontSize: 28, fontWeight: "800", lineHeight: 33, letterSpacing: -0.8 },
  featureMeta: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 10, flexWrap: "wrap" },
  featureRegion: { color: "rgba(255,255,255,0.86)", fontSize: 12, fontWeight: "500" },
  featureDistance: { color: "rgba(255,255,255,0.82)", fontSize: 11 },
  featureFooter: { marginTop: 18, flexDirection: "row", justifyContent: "space-between", alignItems: "center", borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.25)", paddingTop: 12 },
  featureExplore: { color: C.white, fontSize: 13, fontWeight: "700" },
  featureArrow: { width: 34, height: 34, borderRadius: 11, backgroundColor: C.white, alignItems: "center", justifyContent: "center" },
  moreHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 14 },
  moreTitle: { color: C.white, fontSize: 18, fontWeight: "700" },
  parkRow: { gap: 12 },
  parkOuter: { flex: 1, minWidth: 0, marginBottom: 14 },
  parkCard: { borderRadius: 18, overflow: "hidden", backgroundColor: C.surface, borderWidth: 1, borderColor: C.line, shadowColor: "#000", shadowOpacity: 0.22, shadowRadius: 10, shadowOffset: { width: 0, height: 6 }, elevation: 4 },
  parkImageArea: { aspectRatio: 1.24, overflow: "hidden" },
  parkStatus: { position: "absolute", right: 9, top: 9, width: 21, height: 21, borderRadius: 11, backgroundColor: "rgba(0,0,0,0.64)", alignItems: "center", justifyContent: "center" },
  parkInformation: { minHeight: 88, padding: 12 },
  parkTitle: { color: C.white, fontSize: 13, fontWeight: "700", lineHeight: 17, minHeight: 17 },
  parkRegionRow: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 6 },
  parkRegion: { color: C.secondary, fontSize: 10, flex: 1 },
  parkDistance: { color: C.muted, fontSize: 10, marginTop: 5 },
  empty: { paddingHorizontal: 20, paddingVertical: 34, alignItems: "center", gap: 11 },
  emptyIcon: { width: 60, height: 60, borderRadius: 20, backgroundColor: C.surface, alignItems: "center", justifyContent: "center" },
  emptyTitle: { color: C.white, fontSize: 16, fontWeight: "700", textAlign: "center" },
  emptyBody: { color: C.secondary, textAlign: "center", fontSize: 12, lineHeight: 18 },
  retry: { backgroundColor: C.white, paddingHorizontal: 20, paddingVertical: 12, borderRadius: 12, marginTop: 5 },
  retryText: { color: C.bg, fontSize: 12, fontWeight: "700" },
});
