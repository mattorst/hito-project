import React, { useCallback, useRef, useState } from "react";
import {
  FlatList,
  Image,
  ImageSourcePropType,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";

// Una sola nota de color (lima) sobre negro y grises: se ve más limpio y
// premium que un acento distinto por pantalla.
const C = {
  bg: "#07090B",
  surface: "#111317",
  surface2: "#171A1F",
  line: "rgba(255,255,255,0.08)",
  lineStrong: "rgba(255,255,255,0.12)",
  white: "#FFFFFF",
  muted: "#B0B7C3",
  soft: "#8C94A1",
  lime: "#C6FF4D",
  limeSoft: "rgba(198,255,77,0.12)",
  limeLine: "rgba(198,255,77,0.28)",
  ink: "#0B0D10",
};

type IconName = keyof typeof Ionicons.glyphMap;

type GuideSlide = {
  id: string;
  step: string;
  title: string;
  description: string;
  icon: IconName;
  // Si se define, se muestra esta imagen en lugar del ícono.
  image?: ImageSourcePropType;
  bullets: string[];
  note?: string;
};

const SLIDES: GuideSlide[] = [
  {
    id: "intro",
    step: "01",
    title: "Qué hace Hito",
    description:
      "Hito es una aplicación para registrar y monitorear trekkings. Permite elegir un sendero, iniciar el recorrido con QR, seguir el avance en tiempo real y reportar incidentes o SOS durante la actividad.",
    icon: "apps-outline",
    image: require("../../../assets/hito_logo.png"),
    bullets: [
      "Selección de parques y senderos",
      "Inicio del trekking con código QR",
      "Seguimiento de avance, GPS y acciones de seguridad",
    ],
    note: "Esta guía explica cómo usar la app como excursionista.",
  },
  {
    id: "parks",
    step: "02",
    title: "Parques y senderos",
    description:
      "Desde el inicio puedes explorar los parques disponibles. Al entrar a un parque, se muestran sus senderos activos y la información general de cada recorrido.",
    icon: "map-outline",
    bullets: [
      "Ver parques disponibles",
      "Entrar a la ficha de un sendero",
      "Revisar información antes de comenzar",
    ],
    note: "En el demo académico también verás el circuito de INACAP.",
  },
  {
    id: "trail-detail",
    step: "03",
    title: "Ficha del sendero",
    description:
      "La vista del sendero muestra su descripción, datos generales, recorrido y fotos asociadas. Desde aquí se inicia formalmente el trekking.",
    icon: "trail-sign-outline",
    bullets: [
      "Descripción del sendero",
      "Imágenes del lugar",
      "Botón para iniciar trekking",
    ],
    note: "Esta vista sirve tanto para senderos reales como para el circuito demo.",
  },
  {
    id: "start",
    step: "04",
    title: "Cómo iniciar un trekking",
    description:
      "Para comenzar debes pulsar “Iniciar trekking”. Luego defines si vas solo o acompañado y finalmente escaneas el QR de entrada o portería.",
    icon: "scan-outline",
    bullets: [
      "Inicio desde la ficha del sendero",
      "Registro del trekking",
      "Escaneo del primer QR",
    ],
    note: "Sin el QR inicial, el trekking no queda correctamente abierto.",
  },
  {
    id: "active",
    step: "05",
    title: "Trekking en curso",
    description:
      "Cuando el trekking está activo, la app muestra el mapa del recorrido, el progreso de checkpoints, el último QR leído y las acciones disponibles para el usuario.",
    icon: "navigate-outline",
    bullets: [
      "Mapa y ruta del sendero",
      "Progreso de checkpoints",
      "Botones de acción durante el recorrido",
    ],
    note: "Esta es una de las vistas más importantes en la demostración.",
  },
  {
    id: "checkpoints",
    step: "06",
    title: "Checkpoints QR",
    description:
      "Los checkpoints permiten validar el avance del excursionista. Cada vez que escaneas uno, el sistema registra el progreso dentro del sendero.",
    icon: "checkmark-circle-outline",
    bullets: [
      "Punto de inicio",
      "Puntos intermedios",
      "Punto final o cierre",
    ],
    note: "En el sendero demo de INACAP los QR se usan para mostrar el flujo completo.",
  },
  {
    id: "coverage",
    step: "07",
    title: "Cobertura móvil",
    description:
      "En senderos compatibles puedes consultar cobertura móvil estimada por compañía. Esta información es referencial y se muestra separada del estado de conectividad real del dispositivo.",
    icon: "cellular-outline",
    bullets: [
      "Selección de operador",
      "Cobertura histórica / referencial",
      "Apoyo visual durante el recorrido",
    ],
    note: "La cobertura no garantiza señal, Internet ni envío inmediato de SOS.",
  },
  {
    id: "incidents",
    step: "08",
    title: "Incidentes y SOS",
    description:
      "Durante un trekking activo puedes reportar incidentes o enviar una alerta SOS. Un incidente registra una situación; el SOS se usa cuando se necesita ayuda urgente.",
    icon: "alert-circle-outline",
    bullets: [
      "Incidente = reporte de situación",
      "SOS = solicitud de rescate",
      "Ambos quedan vinculados al trekking",
    ],
    note: "En el panel del guardaparques estas alertas también generan notificaciones.",
  },
  {
    id: "profile",
    step: "09",
    title: "Perfil y secciones personales",
    description:
      "Desde tu perfil puedes acceder a herramientas personales de la aplicación, incluyendo el manual, historial y otros accesos relacionados con tu cuenta.",
    icon: "person-circle-outline",
    bullets: [
      "Mi perfil",
      "Manual del explorador",
      "Accesos a registros personales",
    ],
    note: "El perfil concentra la información del usuario excursionista.",
  },
  {
    id: "history",
    step: "10",
    title: "Mis incidentes y mis SOS",
    description:
      "La app permite revisar los incidentes y solicitudes SOS creados por el usuario, para consultar su estado y mantener trazabilidad del historial.",
    icon: "document-text-outline",
    bullets: [
      "Historial de incidentes",
      "Historial de SOS",
      "Seguimiento del estado registrado",
    ],
    note: "Esto ayuda a entender qué acciones fueron enviadas y cómo quedaron registradas.",
  },
  {
    id: "offline",
    step: "11",
    title: "Modo offline y sincronización",
    description:
      "Si no hay Internet, Hito puede guardar ciertos registros localmente y sincronizarlos después cuando vuelva la conectividad.",
    icon: "cloud-offline-outline",
    bullets: [
      "Persistencia local",
      "Sincronización posterior",
      "Uso pensado para zonas remotas",
    ],
    note: "Esto es especialmente importante en senderos con baja cobertura.",
  },
  {
    id: "finish",
    step: "12",
    title: "Cierre del trekking",
    description:
      "Al finalizar el recorrido debes escanear el QR final o de cierre. Así el sistema marca el trekking como completado y registra correctamente el final de la actividad.",
    icon: "flag-outline",
    bullets: [
      "Escaneo de cierre",
      "Fin correcto del recorrido",
      "Registro completo en el sistema",
    ],
    note: "Cerrar bien el trekking mejora la trazabilidad y la demostración del sistema.",
  },
];

// Lista agrupada estilo iOS: filas con separador fino.
function BulletList({ items }: { items: string[] }) {
  return (
    <View style={styles.list}>
      {items.map((text, index) => (
        <View
          key={text}
          style={[styles.listRow, index > 0 && styles.listRowDivider]}
        >
          <Ionicons name="checkmark-circle" size={18} color={C.lime} />
          <Text style={styles.listText} maxFontSizeMultiplier={1.2}>
            {text}
          </Text>
        </View>
      ))}
    </View>
  );
}

function SlideCard({
  item,
  index,
  total,
}: {
  item: GuideSlide;
  index: number;
  total: number;
}) {
  return (
    <View style={styles.card}>
      <View style={styles.cardTop}>
        <View style={styles.iconTile}>
          {item.image ? (
            <Image
              source={item.image}
              style={styles.iconImage}
              resizeMode="contain"
            />
          ) : (
            <Ionicons name={item.icon} size={24} color={C.lime} />
          )}
        </View>

        <Text style={styles.counterText}>
          {index + 1} / {total}
        </Text>
      </View>

      <Text style={styles.stepLabel}>PASO {item.step}</Text>
      <Text style={styles.title} maxFontSizeMultiplier={1.2}>
        {item.title}
      </Text>
      <Text style={styles.description} maxFontSizeMultiplier={1.2}>
        {item.description}
      </Text>

      <BulletList items={item.bullets} />

      {item.note ? (
        <View style={styles.note}>
          <Ionicons
            name="information-circle-outline"
            size={16}
            color={C.soft}
            style={styles.noteIcon}
          />
          <Text style={styles.noteText} maxFontSizeMultiplier={1.2}>
            {item.note}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

export default function GuideScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const flatListRef = useRef<FlatList<GuideSlide>>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const total = SLIDES.length;
  const isFirst = activeIndex === 0;
  const isLast = activeIndex === total - 1;

  const horizontalPadding = 20;

  const goToIndex = useCallback(
    (nextIndex: number) => {
      const safeIndex = Math.max(0, Math.min(total - 1, nextIndex));
      flatListRef.current?.scrollToIndex({ index: safeIndex, animated: true });
      setActiveIndex(safeIndex);
    },
    [total]
  );

  const onMomentumEnd = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const x = event.nativeEvent.contentOffset.x;
      const index = Math.round(x / width);
      setActiveIndex(index);
    },
    [width]
  );

  const handleBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace("/(protected)");
  }, []);

  const handleNext = useCallback(() => {
    if (isLast) {
      router.replace("/(protected)");
      return;
    }
    goToIndex(activeIndex + 1);
  }, [activeIndex, goToIndex, isLast]);

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      <StatusBar barStyle="light-content" backgroundColor={C.bg} />

      {/* Resplandor sutil superior */}
      <LinearGradient
        colors={["rgba(198,255,77,0.08)", "rgba(198,255,77,0)"]}
        style={styles.glow}
        pointerEvents="none"
      />

      {/* Cabecera */}
      <View style={styles.header}>
        <View style={styles.headerSide}>
          <Pressable
            onPress={handleBack}
            accessibilityRole="button"
            accessibilityLabel="Volver"
            style={({ pressed }) => [
              styles.headerButton,
              pressed && styles.pressed,
            ]}
          >
            <Ionicons name="chevron-back" size={20} color={C.white} />
          </Pressable>
        </View>

        <View style={styles.headerCenter}>
          <Text style={styles.headerEyebrow}>HITO</Text>
          <Text style={styles.headerTitle}>Guía del explorador</Text>
        </View>

        <View style={[styles.headerSide, styles.headerSideEnd]}>
          <Pressable
            onPress={() => router.replace("/(protected)")}
            accessibilityRole="button"
            hitSlop={10}
            style={({ pressed }) => pressed && styles.pressed}
          >
            <Text style={styles.headerCloseText}>Cerrar</Text>
          </Pressable>
        </View>
      </View>

      {/* Progreso */}
      <View style={[styles.progressWrap, { marginHorizontal: horizontalPadding }]}>
        <View
          style={[
            styles.progressFill,
            { width: `${((activeIndex + 1) / total) * 100}%` },
          ]}
        />
      </View>

      {/* Diapositivas */}
      <View style={styles.sliderWrap}>
        <FlatList
          ref={flatListRef}
          data={SLIDES}
          keyExtractor={(item) => item.id}
          horizontal
          pagingEnabled
          bounces={false}
          decelerationRate="fast"
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={onMomentumEnd}
          getItemLayout={(_, index) => ({
            length: width,
            offset: width * index,
            index,
          })}
          renderItem={({ item, index }) => (
            <ScrollView
              style={{ width }}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{
                paddingHorizontal: horizontalPadding,
                paddingTop: 20,
                paddingBottom: 16,
              }}
            >
              <SlideCard item={item} index={index} total={total} />
            </ScrollView>
          )}
        />
      </View>

      {/* Pie */}
      <View
        style={[
          styles.footer,
          { paddingBottom: Math.max(insets.bottom, 14) },
        ]}
      >
        <View style={styles.dotsRow}>
          {SLIDES.map((slide, index) => {
            const active = index === activeIndex;
            return (
              <Pressable
                key={slide.id}
                onPress={() => goToIndex(index)}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={`Ir al paso ${index + 1}`}
                style={[styles.dot, active && styles.dotActive]}
              />
            );
          })}
        </View>

        <View style={styles.actionsRow}>
          <Pressable
            onPress={() => goToIndex(activeIndex - 1)}
            disabled={isFirst}
            accessibilityRole="button"
            accessibilityLabel="Paso anterior"
            style={({ pressed }) => [
              styles.secondaryButton,
              isFirst && styles.disabled,
              pressed && !isFirst && styles.pressed,
            ]}
          >
            <Ionicons
              name="arrow-back"
              size={20}
              color={isFirst ? C.soft : C.white}
            />
          </Pressable>

          <Pressable
            onPress={handleNext}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.primaryButton,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.primaryButtonText}>
              {isLast ? "Ir a explorar" : "Siguiente"}
            </Text>
            <Ionicons
              name={isLast ? "compass-outline" : "arrow-forward"}
              size={18}
              color={C.ink}
            />
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: C.bg,
  },

  glow: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 300,
  },

  pressed: {
    opacity: 0.8,
  },

  // Cabecera

  header: {
    height: 56,
    paddingHorizontal: 20,
    flexDirection: "row",
    alignItems: "center",
  },

  headerSide: {
    width: 64,
    alignItems: "flex-start",
  },

  headerSideEnd: {
    alignItems: "flex-end",
  },

  headerButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.06)",
    borderWidth: 1,
    borderColor: C.line,
  },

  headerCenter: {
    flex: 1,
    alignItems: "center",
  },

  headerEyebrow: {
    color: C.lime,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 2.2,
  },

  headerTitle: {
    marginTop: 2,
    color: C.white,
    fontSize: 16,
    fontWeight: "700",
    letterSpacing: -0.2,
  },

  headerCloseText: {
    color: C.muted,
    fontSize: 15,
    fontWeight: "600",
  },

  // Progreso

  progressWrap: {
    height: 3,
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.08)",
    marginTop: 6,
    overflow: "hidden",
  },

  progressFill: {
    height: "100%",
    borderRadius: 2,
    backgroundColor: C.lime,
  },

  sliderWrap: {
    flex: 1,
  },

  // Tarjeta

  card: {
    borderRadius: 24,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.lineStrong,
    padding: 20,
  },

  cardTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 18,
  },

  iconTile: {
    width: 48,
    height: 48,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: C.limeSoft,
    borderWidth: 1,
    borderColor: C.limeLine,
  },

  iconImage: {
    width: 32,
    height: 32,
  },

  counterText: {
    color: C.soft,
    fontSize: 12,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },

  stepLabel: {
    color: C.lime,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1.4,
  },

  title: {
    marginTop: 6,
    color: C.white,
    fontSize: 24,
    lineHeight: 29,
    fontWeight: "700",
    letterSpacing: -0.5,
  },

  description: {
    marginTop: 10,
    color: C.muted,
    fontSize: 15,
    lineHeight: 22,
    fontWeight: "400",
  },

  // Lista agrupada

  list: {
    marginTop: 20,
    borderRadius: 16,
    backgroundColor: C.surface2,
    borderWidth: 1,
    borderColor: C.line,
    overflow: "hidden",
  },

  listRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },

  listRowDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: C.lineStrong,
  },

  listText: {
    flex: 1,
    color: C.white,
    fontSize: 15,
    lineHeight: 20,
    fontWeight: "500",
  },

  // Nota

  note: {
    marginTop: 16,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    paddingHorizontal: 2,
  },

  noteIcon: {
    marginTop: 2,
  },

  noteText: {
    flex: 1,
    color: C.soft,
    fontSize: 13,
    lineHeight: 19,
    fontWeight: "500",
  },

  // Pie

  footer: {
    paddingHorizontal: 20,
    paddingTop: 8,
  },

  dotsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginBottom: 14,
  },

  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "rgba(255,255,255,0.18)",
  },

  dotActive: {
    width: 20,
    backgroundColor: C.lime,
  },

  actionsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },

  secondaryButton: {
    width: 52,
    height: 52,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.06)",
    borderWidth: 1,
    borderColor: C.line,
  },

  disabled: {
    opacity: 0.4,
  },

  primaryButton: {
    flex: 1,
    height: 52,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 8,
    backgroundColor: C.lime,
  },

  primaryButtonText: {
    color: C.ink,
    fontSize: 16,
    fontWeight: "700",
    letterSpacing: -0.2,
  },
});
