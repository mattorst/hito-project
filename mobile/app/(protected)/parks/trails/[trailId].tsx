import React, {
  useCallback,
  useEffect,
  useState,
} from "react";

import {
  router,
  useLocalSearchParams,
} from "expo-router";

import {
  ActivityIndicator,
  Dimensions,
  Image,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";

import { useCheckpoints } from "@/features/parks/hooks/useCheckpoints";

import {
  getTrails,
  getParkById,
} from "@/features/parks/services/parksService";

import type {
  Park,
  Trail,
} from "@/features/parks/types";

import TrailMap from "@/features/parks/components/TrailMap";
import ParkScheduleCard from "@/features/parks/components/ParkScheduleCard";

// ---------------------------------------------------------
// HITO — COLORES
// ---------------------------------------------------------

const COLORS = {
  background: "#0B0C0D",
  surface: "#17181B",
  surfaceBorder: "rgba(255,255,255,0.10)",
  lime: "#C8FF00",
  limeBg: "rgba(200,255,0,0.12)",
  inkPrimary: "#FFFFFF",
  inkSecondary: "#9BA1A6",
  inkTertiary: "#6E7378",
  danger: "#FF453A",
  dangerBg: "rgba(255,69,58,0.15)",
};

const SCREEN_WIDTH = Dimensions.get("window").width;
const SHEET_RADIUS = 28;

// ---------------------------------------------------------
// FORMATO DE DIFICULTAD Y ESTADO
// ---------------------------------------------------------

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
      return "En mantenimiento";
    default:
      return status;
  }
};

// ---------------------------------------------------------
// FOTOGRAFÍAS
// ---------------------------------------------------------

const ENLADRILLADO_PHOTOS = [
  require("@/assets/images/enladrillado/e1.jpg"),
  require("@/assets/images/enladrillado/e2.jpg"),
  require("@/assets/images/enladrillado/e3.jpg"),
];

const LAGUNA_ALTO_PHOTOS = [
  require("@/assets/images/laguna-alto/l1.jpg"),
  require("@/assets/images/laguna-alto/l2.jpg"),
  require("@/assets/images/laguna-alto/l3.jpg"),
];

const EL_BOLSON_PHOTOS = [
  require("@/assets/images/el-bolson/b1.png"),
  require("@/assets/images/el-bolson/b2.jpg"),
  require("@/assets/images/el-bolson/b3.jpg"),
  require("@/assets/images/el-bolson/b4.jpg"),
];

const INACAP_PHOTOS = [
  require("../../../../assets/demo/inacap/inacap-1.jpg"),
  require("../../../../assets/demo/inacap/inacap-2.jpg"),
  require("../../../../assets/demo/inacap/inacap-3.jpg"),
];

const isInacapDemoTrail = (trailName?: string) =>
  (trailName ?? "").trim().toLowerCase().normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") === "circuito academico - demo";

const getTrailPhotos = (trailName?: string) => {
  if (isInacapDemoTrail(trailName)) return INACAP_PHOTOS;

  const name = (trailName ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  if (name.includes("bolson")) {
    return EL_BOLSON_PHOTOS;
  }
  if (name.includes("laguna") && name.includes("alto")) {
    return LAGUNA_ALTO_PHOTOS;
  }
  return ENLADRILLADO_PHOTOS;
};

// ---------------------------------------------------------
// EQUIPAMIENTO
// ---------------------------------------------------------

interface EquipmentItem {
  id: string;
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  detail: string;
}

const EQUIPMENT_GRID: EquipmentItem[] = [
  {
    id: "water",
    icon: "water-sharp",
    label: "Agua",
    detail: "1.5 Litros mínimo",
  },
  {
    id: "footwear",
    icon: "footsteps-sharp",
    label: "Calzado",
    detail: "Botas o zapatillas Grip",
  },
  {
    id: "sun",
    icon: "sunny-sharp",
    label: "Protección Solar",
    detail: "Bloqueador y gorra",
  },
  {
    id: "powerbank",
    icon: "flash-sharp",
    label: "Batería Extra",
    detail: "Para GPS offline",
  },
];

// ---------------------------------------------------------
// CONSEJOS
// ---------------------------------------------------------

const TRAIL_TIPS = [
  {
    id: "1",
    number: "01",
    icon: "footsteps",
    title: "Calzado adecuado",
    description:
      "Usa botas o zapatillas de trekking con buen agarre para terreno irregular.",
  },
  {
    id: "2",
    number: "02",
    icon: "water",
    title: "Hidratación",
    description:
      "Lleva al menos 1.5L de agua por persona. No hay puntos de agua potable en ruta.",
  },
  {
    id: "3",
    number: "03",
    icon: "partly-sunny",
    title: "Protección solar",
    description:
      "Aplica bloqueador y lleva gorra; hay tramos descubiertos expuestos al sol.",
  },
  {
    id: "4",
    number: "04",
    icon: "medkit",
    title: "Seguridad Offline",
    description:
      "Asegúrate de llevar batería suficiente. El registro GPS funciona sin señal.",
  },
];

// ---------------------------------------------------------
// GALERÍA — estado local, aislado del padre
//
// activePhotoIndex vive aquí, no en la pantalla principal:
// así el scroll horizontal nunca se reconstruye ni pierde
// su posición mientras el usuario desliza.
// ---------------------------------------------------------

function TrailGallery({
  photos,
  onPhotoPress,
}: {
  photos: any[];
  onPhotoPress: (photo: any) => void;
}) {
  const [activeIndex, setActiveIndex] = useState(0);

  return (
    <View style={styles.hero}>
      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={(event) => {
          const x = event.nativeEvent.contentOffset.x;
          const index = Math.round(x / SCREEN_WIDTH);
          setActiveIndex(index);
        }}
        scrollEventThrottle={16}
      >
        {photos.map((photoSource, index) => (
          <TouchableOpacity
            key={index}
            activeOpacity={0.92}
            onPress={() => onPhotoPress(photoSource)}
            style={styles.heroPhotoWrap}
          >
            <Image
              source={photoSource}
              style={styles.heroPhoto}
              resizeMode="cover"
            />
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Desvanecido real en varias capas — sin corte duro */}
      <View style={styles.heroFadeBand1} pointerEvents="none" />
      <View style={styles.heroFadeBand2} pointerEvents="none" />
      <View style={styles.heroFadeBand3} pointerEvents="none" />
      <View style={styles.heroFadeBand4} pointerEvents="none" />

      <View style={styles.heroBottomRow} pointerEvents="none">
        <View style={styles.paginationDotsRow}>
          {photos.map((_, index) => (
            <View
              key={index}
              style={[
                styles.dot,
                activeIndex === index && styles.dotActive,
              ]}
            />
          ))}
        </View>

        <View style={styles.heroHintPill}>
          <Ionicons
            name="scan-outline"
            size={12}
            color={COLORS.inkPrimary}
            style={{ marginRight: 5 }}
          />
          <Text style={styles.heroHintText}>Ampliar</Text>
        </View>
      </View>
    </View>
  );
}

// ---------------------------------------------------------
// TARJETA "PREPÁRATE" — equipamiento y tips con segmented control
// ---------------------------------------------------------

function PreparationCard() {
  const [tab, setTab] = useState<"equipo" | "tips">("equipo");

  return (
    <View style={styles.sectionBlock}>
      <View style={styles.prepHeaderRow}>
        <Text style={styles.sectionHeader}>Prepárate</Text>

        <View style={styles.segmented}>
          <TouchableOpacity
            onPress={() => setTab("equipo")}
            style={[
              styles.segmentedItem,
              tab === "equipo" && styles.segmentedItemActive,
            ]}
            activeOpacity={0.8}
          >
            <Text
              style={[
                styles.segmentedText,
                tab === "equipo" && styles.segmentedTextActive,
              ]}
            >
              Equipo
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setTab("tips")}
            style={[
              styles.segmentedItem,
              tab === "tips" && styles.segmentedItemActive,
            ]}
            activeOpacity={0.8}
          >
            <Text
              style={[
                styles.segmentedText,
                tab === "tips" && styles.segmentedTextActive,
              ]}
            >
              Tips
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {tab === "equipo" ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.equipRow}
        >
          {EQUIPMENT_GRID.map((item) => (
            <View key={item.id} style={styles.equipChip}>
              <Ionicons
                name={item.icon}
                size={16}
                color={COLORS.lime}
                style={{ marginRight: 10 }}
              />

              <View>
                <Text style={styles.equipChipLabel}>
                  {item.label}
                </Text>
                <Text style={styles.equipChipDetail}>
                  {item.detail}
                </Text>
              </View>
            </View>
          ))}
        </ScrollView>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tipsRow}
        >
          {TRAIL_TIPS.map((tip) => (
            <View key={tip.id} style={styles.tipCard}>
              <Text style={styles.tipNumber}>{tip.number}</Text>

              <Ionicons
                name={tip.icon as keyof typeof Ionicons.glyphMap}
                size={16}
                color={COLORS.lime}
                style={styles.tipIcon}
              />

              <Text style={styles.tipTitle}>{tip.title}</Text>

              <Text style={styles.tipDescription}>
                {tip.description}
              </Text>
            </View>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

// ---------------------------------------------------------
// PANTALLA
// ---------------------------------------------------------

export default function TrailDetailScreen() {
  const { trailId } = useLocalSearchParams<{
    trailId: string;
  }>();

  const numericTrailId = trailId
    ? parseInt(trailId, 10)
    : 0;

  const insets = useSafeAreaInsets();

  const [trail, setTrail] = useState<Trail | null>(null);
  const [park, setPark] = useState<Park | null>(null);

  const [isTrailLoading, setIsTrailLoading] =
    useState(true);

  const [isParkLoading, setIsParkLoading] =
    useState(false);

  const [isMapModalVisible, setIsMapModalVisible] =
    useState(false);

  const [selectedPhoto, setSelectedPhoto] =
    useState<any | null>(null);

  const {
    checkpoints,
    isLoading: isCheckpointsLoading,
    error: checkpointsError,
    reload: reloadCheckpoints,
  } = useCheckpoints(numericTrailId);

  // -------------------------------------------------------
  // CARGAR SENDERO
  // -------------------------------------------------------

  const loadTrail = useCallback(async () => {
    if (!numericTrailId) {
      setIsTrailLoading(false);
      return;
    }

    setIsTrailLoading(true);

    try {
      const trails = await getTrails();

      const found = trails.find(
        (item) => item.id === numericTrailId,
      );

      setTrail(found ?? null);
    } catch (error) {
      console.error(
        "Error al cargar detalle del sendero:",
        error,
      );
    } finally {
      setIsTrailLoading(false);
    }
  }, [numericTrailId]);

  useEffect(() => {
    void loadTrail();
  }, [loadTrail]);

  // -------------------------------------------------------
  // CARGAR PARQUE Y HORARIOS
  // -------------------------------------------------------

  useEffect(() => {
    if (!trail?.park) {
      setPark(null);
      setIsParkLoading(false);
      return;
    }

    let mounted = true;

    setPark(null);
    setIsParkLoading(true);

    const loadPark = async () => {
      try {
        const found = await getParkById(trail.park);

        if (mounted) {
          setPark(found);
        }
      } catch (error) {
        console.error(
          "Error al cargar los horarios del parque:",
          error,
        );

        if (mounted) {
          setPark(null);
        }
      } finally {
        if (mounted) {
          setIsParkLoading(false);
        }
      }
    };

    void loadPark();

    return () => {
      mounted = false;
    };
  }, [trail?.park]);

  const isDemo = isInacapDemoTrail(trail?.name);

  const isLoading =
    isTrailLoading || isCheckpointsLoading;

  const handleRefresh = useCallback(() => {
    void loadTrail();
    void reloadCheckpoints();
  }, [loadTrail, reloadCheckpoints]);

  // -------------------------------------------------------
  // CARGANDO
  // -------------------------------------------------------

  if (isLoading && !trail) {
    return (
      <SafeAreaView
        style={[styles.container, styles.center]}
        edges={["top", "left", "right"]}
      >
        <ActivityIndicator
          size="small"
          color={COLORS.lime}
        />

        <Text style={styles.loadingText}>
          Cargando experiencia de sendero...
        </Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView
      style={styles.container}
      edges={["left", "right"]}
    >
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: 120 + insets.bottom },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isLoading}
            onRefresh={handleRefresh}
            tintColor={COLORS.lime}
          />
        }
      >
        {/* HERO — GALERÍA, con su propio estado */}

        <TrailGallery
          key={trail?.id ?? "default"}
          photos={getTrailPhotos(trail?.name)}
          onPhotoPress={setSelectedPhoto}
        />

        {/* Botón de volver flotante — respeta notch/status bar */}

        <TouchableOpacity
          onPress={() => router.back()}
          style={[
            styles.heroBackButton,
            { top: insets.top + 10 },
          ]}
          activeOpacity={0.8}
        >
          <Ionicons
            name="chevron-back"
            size={22}
            color={COLORS.inkPrimary}
          />
        </TouchableOpacity>

        {/* HOJA DE CONTENIDO — se monta sobre la foto */}

        <View style={styles.sheet}>
          <View style={styles.sheetGrabber} />

          {/* TÍTULO + BADGES */}

          <View style={styles.titleContainer}>
            <Text
              style={styles.mainTitle}
              numberOfLines={2}
            >
              {trail?.name ?? "Detalle del Sendero"}
            </Text>

            <View style={styles.badgeRow}>
              {trail?.difficulty && (
                <View style={styles.badge}>
                  <Ionicons
                    name="fitness-outline"
                    size={13}
                    color={COLORS.inkSecondary}
                    style={{ marginRight: 4 }}
                  />

                  <Text style={styles.badgeText}>
                    {formatDifficulty(trail.difficulty)}
                  </Text>
                </View>
              )}

              {trail?.status && (
                <View
                  style={[
                    styles.badge,
                    styles.badgeActive,
                  ]}
                >
                  <View style={styles.activeDot} />

                  <Text
                    style={[
                      styles.badgeText,
                      styles.badgeActiveText,
                    ]}
                  >
                    {formatStatus(trail.status)}
                  </Text>
                </View>
              )}
            </View>
          </View>

          {/* ESTADÍSTICAS */}

          {trail && (
            <View style={styles.statsBar}>
              <View style={styles.statItem}>
                <Ionicons
                  name="map-outline"
                  size={18}
                  color={COLORS.lime}
                />

                <Text style={styles.statValue}>
                  {trail.distance_km} km
                </Text>

                <Text style={styles.statLabel}>
                  {isDemo ? "Ida y vuelta" : "Distancia"}
                </Text>
              </View>

              <View style={styles.statDivider} />

              <View style={styles.statItem}>
                <Ionicons
                  name="time-outline"
                  size={18}
                  color={COLORS.lime}
                />

                <Text style={styles.statValue}>
                  {trail.estimated_duration}
                </Text>

                <Text style={styles.statLabel}>
                  Duración
                </Text>
              </View>

              <View style={styles.statDivider} />

              <View style={styles.statItem}>
                <Ionicons
                  name="trending-up-outline"
                  size={18}
                  color={COLORS.lime}
                />

                <Text style={styles.statValue}>
                  {isDemo ? checkpoints.length : `${trail.max_altitude} m`}
                </Text>

                <Text style={styles.statLabel}>
                  {isDemo ? "Checkpoints" : "Altitud Máx"}
                </Text>
              </View>
            </View>
          )}

          {/* DESCRIPCIÓN */}

          {trail?.description && (
            <View style={styles.sectionBlock}>
              <Text style={styles.sectionHeader}>
                Acerca de la ruta
              </Text>

              <Text style={styles.description}>
                {trail.description}
              </Text>
            </View>
          )}

          {/* MAPA */}

          <View style={styles.sectionBlock}>
            <Text style={styles.sectionHeader}>
              Mapa de la ruta
            </Text>

            <View style={styles.mapCard}>
              <View style={styles.mapContainer}>
                <TrailMap
                  routeGeoJSON={
                    trail?.route_geojson ?? null
                  }
                  checkpoints={checkpoints}
                />

                <TouchableOpacity
                  style={styles.expandButton}
                  onPress={() =>
                    setIsMapModalVisible(true)
                  }
                  activeOpacity={0.8}
                >
                  <Ionicons
                    name="expand"
                    size={14}
                    color={COLORS.inkPrimary}
                    style={{ marginRight: 6 }}
                  />

                  <Text
                    style={styles.expandButtonText}
                  >
                    Pantalla completa
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* CHECKPOINTS — tira compacta de referencia rápida,
                sin duplicar el peso visual del mapa */}

            <View style={styles.checkpointStripHeader}>
              <Text style={styles.checkpointStripTitle}>
                Checkpoints en esta ruta
              </Text>

              {checkpoints.length > 0 && (
                <Text style={styles.checkpointStripCount}>
                  {checkpoints.length}
                </Text>
              )}
            </View>

            {checkpointsError && (
              <View style={styles.statusContainer}>
                <Ionicons
                  name="alert-circle"
                  size={18}
                  color={COLORS.danger}
                />

                <Text style={styles.error}>
                  {checkpointsError}
                </Text>
              </View>
            )}

            {!checkpointsError &&
              checkpoints.length === 0 && (
                <View style={styles.emptyContainer}>
                  <Ionicons
                    name="flag-outline"
                    size={28}
                    color={COLORS.inkTertiary}
                    style={{ marginBottom: 6 }}
                  />

                  <Text style={styles.emptyText}>
                    Sin checkpoints configurados
                    en este tramo.
                  </Text>
                </View>
              )}

            {!checkpointsError && checkpoints.length > 0 && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.checkpointStrip}
              >
                {checkpoints.map((item, index) => (
                  <View key={item.id} style={styles.checkpointChip}>
                    <View style={styles.checkpointChipTop}>
                      <View style={styles.checkpointChipIndex}>
                        <Text style={styles.checkpointChipIndexText}>
                          {index + 1}
                        </Text>
                      </View>

                      <Text
                        style={styles.checkpointChipName}
                        numberOfLines={1}
                      >
                        {item.name}
                      </Text>
                    </View>

                    <View style={styles.checkpointChipTags}>
                      <View style={styles.miniTag}>
                        <Ionicons
                          name="radio-outline"
                          size={11}
                          color={COLORS.lime}
                          style={{ marginRight: 4 }}
                        />

                        <Text style={styles.miniTagText}>
                          {item.radius_meters} m
                        </Text>
                      </View>

                      <View style={styles.miniTag}>
                        <Ionicons
                          name="qr-code-outline"
                          size={11}
                          color={COLORS.inkSecondary}
                          style={{ marginRight: 4 }}
                        />

                        <Text
                          style={styles.miniTagText}
                          numberOfLines={1}
                        >
                          {item.qr_identifier}
                        </Text>
                      </View>
                    </View>
                  </View>
                ))}
              </ScrollView>
            )}
          </View>

          {/* HORARIOS DEL PARQUE */}

          {isDemo ? (
            <View style={styles.sectionBlock}>
              <Text style={styles.sectionHeader}>Demostración académica</Text>
              <View style={styles.checkpointChipDemo}>
                <Text style={styles.description}>
                  Circuito de prueba para la comisión evaluadora. No es un sendero de montaña ni un servicio real de rescate.
                </Text>
                <Text style={styles.sectionHeader}>Cómo realizar la prueba</Text>
                <Text style={styles.description}>
                  {"1. Ten a mano los cuatro códigos QR de la demostración.\n2. Escanea los QR 01, 02, 03 y 04 en orden.\n3. Para regresar, escanea 04, 03, 02 y 01.\n4. Los incidentes y SOS son exclusivamente de prueba. Si no tienes Internet, quedan pendientes hasta sincronizarse."}
                </Text>
              </View>
            </View>
          ) : (
            <>
              <ParkScheduleCard
                schedule={park}
                isLoading={isParkLoading}
              />

              {/* EQUIPAMIENTO + TIPS — tarjeta única con segmented control */}
              <PreparationCard />
            </>
          )}

          {/* SEGURIDAD */}

          <View style={styles.securityBanner}>
            <View style={styles.securityIconWrap}>
              <Ionicons
                name="shield-checkmark"
                size={22}
                color={COLORS.lime}
              />
            </View>

            <View style={styles.securityTextWrap}>
              <Text style={styles.securityTitle}>
                {isDemo ? "Monitoreo de prueba" : "Sendero Monitoreado"}
              </Text>

              <Text style={styles.securitySubtitle}>
                Tu posición se registra en SQLite
                sin necesidad de Internet. Los datos
                pendientes se sincronizarán cuando
                exista conexión.
              </Text>
            </View>
          </View>
        </View>
      </ScrollView>

      {/* MODAL FOTO */}

      <Modal
        visible={selectedPhoto !== null}
        transparent
        animationType="fade"
        onRequestClose={() =>
          setSelectedPhoto(null)
        }
      >
        <View style={styles.fullImageModalBg}>
          <TouchableOpacity
            style={styles.fullImageCloseBtn}
            onPress={() =>
              setSelectedPhoto(null)
            }
          >
            <Ionicons
              name="close"
              size={26}
              color="#FFFFFF"
            />
          </TouchableOpacity>

          {selectedPhoto && (
            <Image
              source={selectedPhoto}
              style={styles.fullImage}
              resizeMode="contain"
            />
          )}
        </View>
      </Modal>

      {/* MODAL MAPA */}

      <Modal
        visible={isMapModalVisible}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() =>
          setIsMapModalVisible(false)
        }
      >
        <SafeAreaView
          style={styles.modalContainer}
          edges={[
            "top",
            "left",
            "right",
            "bottom",
          ]}
        >
          <View style={styles.modalHeader}>
            <Text
              style={styles.modalTitle}
              numberOfLines={1}
            >
              {trail?.name ?? "Mapa del Sendero"}
            </Text>

            <TouchableOpacity
              onPress={() =>
                setIsMapModalVisible(false)
              }
              style={styles.closeButton}
            >
              <Text style={styles.closeText}>
                Listo
              </Text>
            </TouchableOpacity>
          </View>

          <View style={styles.modalMapWrapper}>
            <TrailMap
              routeGeoJSON={
                trail?.route_geojson ?? null
              }
              checkpoints={checkpoints}
            />
          </View>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

// ---------------------------------------------------------
// ESTILOS — HITO
// ---------------------------------------------------------

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  center: {
    justifyContent: "center",
    alignItems: "center",
  },
  scrollContent: {
    // El espacio inferior se calcula con insets.bottom en el ScrollView.
  },

  // --- HERO ---
  hero: {
    width: "100%",
    height: 360,
    backgroundColor: COLORS.surface,
  },
  heroPhotoWrap: {
    width: SCREEN_WIDTH,
    height: 360,
  },
  heroPhoto: {
    width: "100%",
    height: "100%",
  },

  // Desvanecido construido en bandas superpuestas: cada una más
  // opaca y más baja que la anterior, simulando un degradado real
  // sin depender de una librería de gradientes.
  heroFadeBand1: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: "55%",
    backgroundColor: "rgba(11,12,13,0.10)",
  },
  heroFadeBand2: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: "40%",
    backgroundColor: "rgba(11,12,13,0.18)",
  },
  heroFadeBand3: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: "26%",
    backgroundColor: "rgba(11,12,13,0.30)",
  },
  heroFadeBand4: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: "14%",
    backgroundColor: "rgba(11,12,13,0.46)",
  },

  heroBackButton: {
    position: "absolute",
    left: 16,
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "rgba(11,12,13,0.55)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
    justifyContent: "center",
    alignItems: "center",
    zIndex: 5,
  },
  heroBottomRow: {
    position: "absolute",
    left: 16,
    right: 16,
    bottom: SHEET_RADIUS + 14,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  paginationDotsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "rgba(255,255,255,0.4)",
  },
  dotActive: {
    width: 18,
    backgroundColor: COLORS.lime,
  },
  heroHintPill: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(11,12,13,0.55)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.15)",
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 12,
  },
  heroHintText: {
    fontSize: 11,
    fontWeight: "600",
    color: COLORS.inkPrimary,
  },

  // --- HOJA DE CONTENIDO (se monta sobre la foto) ---
  sheet: {
    marginTop: -SHEET_RADIUS,
    backgroundColor: COLORS.background,
    borderTopLeftRadius: SHEET_RADIUS,
    borderTopRightRadius: SHEET_RADIUS,
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  sheetGrabber: {
    alignSelf: "center",
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.14)",
    marginBottom: 16,
  },

  titleContainer: {
    marginBottom: 16,
  },
  mainTitle: {
    fontSize: 26,
    fontWeight: "800",
    color: COLORS.inkPrimary,
    letterSpacing: -0.6,
    marginBottom: 10,
  },
  badgeRow: {
    flexDirection: "row",
    gap: 8,
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: "600",
    color: COLORS.inkSecondary,
  },
  badgeActive: {
    backgroundColor: COLORS.limeBg,
    borderColor: "rgba(200,255,0,0.3)",
  },
  badgeActiveText: {
    color: COLORS.lime,
  },
  activeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.lime,
    marginRight: 6,
  },
  loadingText: {
    marginTop: 10,
    fontSize: 14,
    color: COLORS.inkSecondary,
    fontWeight: "500",
  },

  // --- STATS ---
  statsBar: {
    flexDirection: "row",
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 16,
    marginBottom: 22,
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
    justifyContent: "space-around",
    alignItems: "center",
  },
  statItem: {
    alignItems: "center",
    flex: 1,
  },
  statValue: {
    fontSize: 16,
    fontWeight: "700",
    color: COLORS.inkPrimary,
    marginTop: 6,
  },
  statLabel: {
    fontSize: 11,
    color: COLORS.inkSecondary,
    fontWeight: "500",
    marginTop: 2,
  },
  statDivider: {
    width: 1,
    height: 28,
    backgroundColor: COLORS.surfaceBorder,
  },

  // --- MAPA ---
  mapCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
    overflow: "hidden",
    marginBottom: 14,
  },
  mapContainer: {
    height: 220,
    width: "100%",
    position: "relative",
  },
  expandButton: {
    position: "absolute",
    bottom: 12,
    right: 12,
    flexDirection: "row",
    backgroundColor: "rgba(11,12,13,0.85)",
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    alignItems: "center",
  },
  expandButtonText: {
    color: COLORS.inkPrimary,
    fontSize: 12,
    fontWeight: "600",
  },

  sectionBlock: {
    marginBottom: 22,
  },
  sectionHeader: {
    fontSize: 17,
    fontWeight: "700",
    color: COLORS.inkPrimary,
    letterSpacing: -0.3,
    marginBottom: 10,
  },
  description: {
    fontSize: 14,
    color: COLORS.inkSecondary,
    lineHeight: 22,
    fontWeight: "400",
  },

  // --- CHECKPOINTS: tira compacta bajo el mapa ---
  checkpointStripHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 10,
  },
  checkpointStripTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: COLORS.inkSecondary,
  },
  checkpointStripCount: {
    fontSize: 11,
    fontWeight: "700",
    color: COLORS.lime,
    backgroundColor: COLORS.limeBg,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
    overflow: "hidden",
  },
  checkpointStrip: {
    gap: 10,
    paddingRight: 16,
  },
  checkpointChipDemo: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
    borderRadius: 16,
    padding: 16,
    gap: 10,
  },
  checkpointChip: {
    width: 176,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
    borderRadius: 14,
    padding: 12,
  },
  checkpointChipTop: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 9,
  },
  checkpointChipIndex: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: COLORS.limeBg,
    borderWidth: 1,
    borderColor: "rgba(200,255,0,0.3)",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 8,
  },
  checkpointChipIndexText: {
    fontSize: 10,
    fontWeight: "800",
    color: COLORS.lime,
  },
  checkpointChipName: {
    fontSize: 13,
    fontWeight: "700",
    color: COLORS.inkPrimary,
    flex: 1,
  },
  checkpointChipTags: {
    gap: 6,
  },
  miniTag: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.05)",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    alignSelf: "flex-start",
  },
  miniTagText: {
    fontSize: 11,
    color: COLORS.inkSecondary,
    fontWeight: "500",
  },

  // --- PREPÁRATE (segmented control) ---
  prepHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  segmented: {
    flexDirection: "row",
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
    borderRadius: 10,
    padding: 3,
  },
  segmentedItem: {
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: 7,
  },
  segmentedItemActive: {
    backgroundColor: COLORS.lime,
  },
  segmentedText: {
    fontSize: 12,
    fontWeight: "700",
    color: COLORS.inkSecondary,
  },
  segmentedTextActive: {
    color: "#0B0C0D",
  },

  // --- Equipo: chips horizontales ---
  equipRow: {
    gap: 10,
    paddingRight: 16,
  },
  equipChip: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
    borderRadius: 14,
    paddingVertical: 11,
    paddingHorizontal: 13,
    minWidth: 168,
  },
  equipChipLabel: {
    fontSize: 13,
    fontWeight: "700",
    color: COLORS.inkPrimary,
  },
  equipChipDetail: {
    fontSize: 11,
    color: COLORS.inkSecondary,
    marginTop: 1,
  },

  // --- Tips: tarjetas con número fantasma ---
  tipsRow: {
    gap: 10,
    paddingRight: 16,
  },
  tipCard: {
    width: 168,
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
    overflow: "hidden",
  },
  tipNumber: {
    position: "absolute",
    top: -10,
    right: 2,
    fontSize: 46,
    fontWeight: "800",
    color: "rgba(255,255,255,0.045)",
  },
  tipIcon: {
    marginBottom: 10,
  },
  tipTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: COLORS.inkPrimary,
    marginBottom: 4,
  },
  tipDescription: {
    fontSize: 12,
    color: COLORS.inkSecondary,
    lineHeight: 16,
  },

  // --- SEGURIDAD ---
  securityBanner: {
    flexDirection: "row",
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: "rgba(200,255,0,0.25)",
    borderRadius: 16,
    padding: 14,
    alignItems: "center",
  },
  securityIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: COLORS.limeBg,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  securityTextWrap: {
    flex: 1,
  },
  securityTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: COLORS.inkPrimary,
    marginBottom: 2,
  },
  securitySubtitle: {
    fontSize: 12,
    color: COLORS.inkSecondary,
    lineHeight: 17,
  },

  statusContainer: {
    flexDirection: "row",
    alignItems: "center",
    padding: 12,
    backgroundColor: COLORS.dangerBg,
    borderRadius: 12,
  },
  error: {
    color: COLORS.danger,
    fontSize: 13,
    marginLeft: 8,
    fontWeight: "500",
    flex: 1,
  },
  emptyContainer: {
    padding: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
  },
  emptyText: {
    fontSize: 13,
    color: COLORS.inkSecondary,
    textAlign: "center",
    fontWeight: "500",
  },

  // --- MODALES ---
  modalContainer: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.surfaceBorder,
    backgroundColor: COLORS.surface,
  },
  closeButton: {
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  closeText: {
    color: COLORS.lime,
    fontSize: 16,
    fontWeight: "600",
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: COLORS.inkPrimary,
    flex: 1,
    textAlign: "center",
  },
  modalMapWrapper: {
    flex: 1,
  },
  fullImageModalBg: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.95)",
    justifyContent: "center",
    alignItems: "center",
  },
  fullImageCloseBtn: {
    position: "absolute",
    top: 50,
    right: 20,
    zIndex: 10,
    backgroundColor: "rgba(255,255,255,0.2)",
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: "center",
    alignItems: "center",
  },
  fullImage: {
    width: "100%",
    height: "80%",
  },
});