
import React, {
  useCallback,
  useState,
} from "react";

import {
  Alert,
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
} from "expo-router";

import { Ionicons } from "@expo/vector-icons";
import { PrivacyPolicy, PRIVACY_POLICY_VERSION } from "@/features/auth/components/PrivacyPolicy";
import { acceptPrivacy, getPrivacyStatus } from "@/features/auth/services/authService";

import {
  useAuth,
} from "@/features/auth/context/AuthContext";

import {
  getUserIdFromToken,
} from "@/features/auth/utils/tokenIdentity";

import {
  getDatabase,
} from "@/features/trekking/storage/database";

import {
  getCachedUserProfile,
  getUserProfile,
  type UserProfile,
} from "@/features/auth/services/profileService";

// ---------------------------------------------------------
// HITO — PERFIL
// Diseño monocromático estilo iOS
// ---------------------------------------------------------

const C = {
  bg: "#0B0C0D",
  surface: "#18191B",
  surfaceRaised: "#222326",
  white: "#FFFFFF",
  primary: "#F2F2F3",
  secondary: "#A0A0A5",
  tertiary: "#727278",
  border: "rgba(255,255,255,0.10)",
  divider: "rgba(255,255,255,0.08)",
  red: "#F07777",
};

type IconName = keyof typeof Ionicons.glyphMap;

// ---------------------------------------------------------
// COMPONENTE: FILA DE MENÚ
// ---------------------------------------------------------

function MenuItem({
  icon,
  title,
  subtitle,
  onPress,
  destructive = false,
  last = false,
}: {
  icon: IconName;
  title: string;
  subtitle?: string;
  onPress: () => void;
  destructive?: boolean;
  last?: boolean;
}) {
  const color = destructive ? C.red : C.primary;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      style={({ pressed }) => [
        styles.menuItem,
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.menuIcon}>
        <Ionicons
          name={icon}
          size={21}
          color={color}
        />
      </View>

      <View
        style={[
          styles.menuContent,
          !last && styles.menuDivider,
        ]}
      >
        <View style={styles.menuCopy}>
          <Text
            style={[
              styles.menuTitle,
              destructive && styles.destructiveText,
            ]}
          >
            {title}
          </Text>

          {subtitle ? (
            <Text style={styles.menuSubtitle}>
              {subtitle}
            </Text>
          ) : null}
        </View>

        <Ionicons
          name="chevron-forward"
          size={17}
          color={C.tertiary}
        />
      </View>
    </Pressable>
  );
}

// ---------------------------------------------------------
// COMPONENTE: ESTADÍSTICA
// ---------------------------------------------------------

function StatItem({
  value,
  label,
}: {
  value: string;
  label: string;
}) {
  return (
    <View style={styles.statItem}>
      <Text style={styles.statValue}>
        {value}
      </Text>

      <Text style={styles.statLabel}>
        {label}
      </Text>
    </View>
  );
}

// ---------------------------------------------------------
// COMPONENTE: DATO DE CUENTA
// ---------------------------------------------------------

function AccountField({
  label,
  value,
  last = false,
}: {
  label: string;
  value: string;
  last?: boolean;
}) {
  return (
    <View
      style={[
        styles.accountField,
        !last && styles.fieldDivider,
      ]}
    >
      <Text style={styles.fieldLabel}>
        {label}
      </Text>

      <Text
        selectable
        style={styles.fieldValue}
      >
        {value}
      </Text>
    </View>
  );
}

// ---------------------------------------------------------
// INICIALES DEL USUARIO
// ---------------------------------------------------------

function getInitials(value: string): string {
  const words = value
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (words.length === 0) {
    return "H";
  }

  if (words.length === 1) {
    return words[0]
      .slice(0, 2)
      .toUpperCase();
  }

  return (
    words[0].charAt(0) +
    words[words.length - 1].charAt(0)
  ).toUpperCase();
}

// ---------------------------------------------------------
// PANTALLA MI PERFIL
// ---------------------------------------------------------

export default function ProfileScreen() {
  const {
    accessToken,
    logout,
  } = useAuth();

  const insets = useSafeAreaInsets();
  const [privacyVisible, setPrivacyVisible] = useState(false);
  const confirmPrivacy = async () => {
    try {
      const status = await getPrivacyStatus();
      if (status.current_version !== PRIVACY_POLICY_VERSION) {
        Alert.alert("Privacidad", "Actualiza Hito para consultar la versión vigente.");
        return;
      }
      if (status.accepted_version === status.current_version && status.accepted_at) {
        Alert.alert("Privacidad", "Ya confirmaste la lectura de esta versión.");
        return;
      }
      Alert.alert("Confirmar lectura", "¿Has leído la política de privacidad de esta versión?", [
        { text: "Cancelar", style: "cancel" },
        { text: "Confirmar", onPress: () => { void acceptPrivacy(PRIVACY_POLICY_VERSION).then(() => Alert.alert("Privacidad", "Confirmación registrada.")).catch(() => Alert.alert("Privacidad", "No se pudo registrar la confirmación. Inténtalo con conexión.")); } },
      ]);
    } catch {
      Alert.alert("Privacidad", "No se pudo consultar el estado. Inténtalo con conexión.");
    }
  };

  // -------------------------------------------------------
  // ESTADOS
  // -------------------------------------------------------

  const [profile, setProfile] =
    useState<UserProfile | null>(null);

  const [profileLoading, setProfileLoading] =
    useState(true);

  const [profileOffline, setProfileOffline] =
    useState(false);

  const [completed, setCompleted] =
    useState<number | null>(null);

  const [started, setStarted] =
    useState<number | null>(null);

  const [statsLoading, setStatsLoading] =
    useState(true);

  const [statsError, setStatsError] =
    useState(false);

  // -------------------------------------------------------
  // USUARIO AUTENTICADO
  // -------------------------------------------------------

  const userId = (() => {
    try {
      return accessToken
        ? getUserIdFromToken(accessToken)
        : null;
    } catch {
      return null;
    }
  })();

  const fullName = [
    profile?.first_name,
    profile?.last_name,
  ]
    .filter(
      (part) =>
        typeof part === "string" &&
        part.trim().length > 0,
    )
    .join(" ")
    .trim();

  const displayName =
    fullName ||
    profile?.username ||
    (profileLoading
      ? "Cargando..."
      : "Mi cuenta");

  const displayEmail =
    profile?.email?.trim() ||
    (profileLoading
      ? "Consultando correo..."
      : "Correo no disponible");

  const initials = getInitials(
    fullName ||
      profile?.username ||
      "Hito",
  );

  // -------------------------------------------------------
  // PERFIL: CACHÉ LOCAL + DJANGO
  // -------------------------------------------------------

  useFocusEffect(
    useCallback(() => {
      let active = true;

      setProfile(null);
      setProfileLoading(true);
      setProfileOffline(false);

      if (!userId) {
        setProfileLoading(false);

        return () => {
          active = false;
        };
      }

      const currentId = String(userId);

      const loadProfile = async () => {
        try {
          const cached =
            await getCachedUserProfile(
              currentId,
            );

          if (active && cached) {
            setProfile(cached);
          }
        } catch (error) {
          console.warn(
            "[Hito Perfil] Error leyendo caché:",
            error,
          );
        }

        try {
          const latest =
            await getUserProfile(
              currentId,
            );

          if (active) {
            setProfile(latest);
            setProfileOffline(false);
          }
        } catch (error) {
          console.warn(
            "[Hito Perfil] Sin actualización del servidor:",
            error,
          );

          if (active) {
            setProfileOffline(true);
          }
        } finally {
          if (active) {
            setProfileLoading(false);
          }
        }
      };

      void loadProfile();

      return () => {
        active = false;
      };
    }, [userId]),
  );

  // -------------------------------------------------------
  // ESTADÍSTICAS DESDE SQLITE
  // -------------------------------------------------------

  useFocusEffect(
    useCallback(() => {
      let active = true;

      const loadStats = async () => {
        setStatsLoading(true);
        setStatsError(false);

        if (
          userId === null ||
          userId === undefined
        ) {
          if (active) {
            setCompleted(null);
            setStarted(null);
            setStatsError(true);
            setStatsLoading(false);
          }

          return;
        }

        try {
          const db = await getDatabase();

          const result =
            await db.getFirstAsync<{
              total: number;
              completed: number;
            }>(
              `
              SELECT
                COUNT(*) AS total,
                COALESCE(
                  SUM(
                    CASE
                      WHEN status = 'COMPLETED'
                      THEN 1
                      ELSE 0
                    END
                  ),
                  0
                ) AS completed
              FROM local_trekkings
              WHERE owner_user_id = ?
              `,
              [String(userId)],
            );

          if (active) {
            setStarted(
              Number(result?.total ?? 0),
            );

            setCompleted(
              Number(result?.completed ?? 0),
            );
          }
        } catch (error) {
          console.error(
            "[Hito Perfil] Error leyendo estadísticas:",
            error,
          );

          if (active) {
            setStarted(null);
            setCompleted(null);
            setStatsError(true);
          }
        } finally {
          if (active) {
            setStatsLoading(false);
          }
        }
      };

      void loadStats();

      return () => {
        active = false;
      };
    }, [userId]),
  );

  // -------------------------------------------------------
  // NAVEGACIÓN
  // -------------------------------------------------------

  const openHistory = () => {
    router.push("/trekking/history");
  };

  const openReportedIncidents = () => {
    router.push({ pathname: "/trekking/report-statuses", params: { mode: "incident", from: "profile" } });
  };

  const openSosRequests = () => {
    router.push({ pathname: "/trekking/report-statuses", params: { mode: "rescue", from: "profile" } });
  };

  const confirmLogout = () => {
    Alert.alert(
      "Cerrar sesión",
      "¿Quieres cerrar tu sesión en Hito?",
      [
        {
          text: "Cancelar",
          style: "cancel",
        },
        {
          text: "Cerrar sesión",
          style: "destructive",
          onPress: () => {
            void logout();
          },
        },
      ],
    );
  };

  // -------------------------------------------------------
  // INTERFAZ
  // -------------------------------------------------------

  return (
    <SafeAreaView
      style={styles.container}
      edges={["top", "left", "right"]}
    >
      <PrivacyPolicy visible={privacyVisible} onClose={() => setPrivacyVisible(false)} />
      <StatusBar
        barStyle="light-content"
        backgroundColor={C.bg}
      />

      {/* CABECERA */}

      <View style={styles.navigation}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Volver"
          onPress={() => router.back()}
          style={({ pressed }) => [
            styles.backButton,
            pressed && styles.pressed,
          ]}
          hitSlop={10}
        >
          <Ionicons
            name="chevron-back"
            size={26}
            color={C.white}
          />
        </Pressable>

        <Text style={styles.navigationTitle}>
          Mi perfil
        </Text>

        {/* Espacio para centrar el título.
            Sin logotipo HITO arriba. */}
        <View style={styles.navSpacer} />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingBottom: Math.max(
              insets.bottom + 35,
              50,
            ),
          },
        ]}
      >
        {/* PERFIL PRINCIPAL */}

        <View style={styles.profileHeader}>
          <View style={styles.avatarOuter}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>
                {initials}
              </Text>
            </View>
          </View>

          <View style={styles.profileContent}>
            <Text
              style={styles.profileName}
              numberOfLines={2}
            >
              {displayName}
            </Text>

            <Text
              style={styles.profileEmail}
              numberOfLines={2}
            >
              {displayEmail}
            </Text>

            {/* Sin botón "Ver mis datos" */}
          </View>
        </View>

        {/* ESTADO OFFLINE */}

        {profileOffline && (
          <View style={styles.offlineRow}>
            <Ionicons
              name="cloud-offline-outline"
              size={15}
              color={C.secondary}
            />

            <Text style={styles.offlineText}>
              {profile
                ? "Datos de cuenta guardados en este dispositivo"
                : "Sin conexión para consultar la cuenta"}
            </Text>
          </View>
        )}

        {/* ACTIVIDAD */}

        <View style={styles.activityHeader}>
          <Text style={styles.sectionTitle}>
            Mi actividad
          </Text>

          <Text style={styles.sectionDetail}>
            En este dispositivo
          </Text>
        </View>

        <View style={styles.statsCard}>
          <StatItem
            value={
              statsLoading
                ? "…"
                : completed === null
                  ? "—"
                  : String(completed)
            }
            label="Completadas"
          />

          <View style={styles.statsDivider} />

          <StatItem
            value={
              statsLoading
                ? "…"
                : started === null
                  ? "—"
                  : String(started)
            }
            label="Registradas"
          />
        </View>

        {statsError && (
          <Text style={styles.statsError}>
            No se pudieron consultar las estadísticas.
          </Text>
        )}

        {/* OPCIONES DE EXCURSIONES Y SEGURIDAD */}

        <Text style={styles.groupLabel}>
          ACTIVIDAD Y SEGURIDAD
        </Text>

        <View style={styles.menuGroup}>
          <MenuItem
            icon="footsteps-outline"
            title="Mis excursiones"
            subtitle="Historial de recorridos"
            onPress={openHistory}
          />

          <MenuItem
            icon="warning-outline"
            title="Mis incidentes reportados"
            subtitle="Reportes y estado de atención"
            onPress={openReportedIncidents}
          />

          <MenuItem
            icon="alert-circle-outline"
            title="Solicitudes SOS"
            subtitle="Solicitudes de asistencia registradas"
            onPress={openSosRequests}
            last
          />
        </View>

        <Text style={styles.groupLabel}>AYUDA Y SEGURIDAD</Text>
        <View style={styles.menuGroup}>
          <MenuItem
            icon="book-outline"
            title="Manual de usuario"
            subtitle="Guía del explorador · Disponible sin conexión"
            onPress={() => router.push("/(protected)/guide")}
            last
          />
        </View>

        {/* INFORMACIÓN PERSONAL */}

        <Text style={styles.groupLabel}>
          INFORMACIÓN DE LA CUENTA
        </Text>

        <View style={styles.accountCard}>
          <AccountField
            label="Nombre"
            value={
              profile?.first_name?.trim() ||
              profile?.username ||
              (profileLoading
                ? "Cargando..."
                : "No registrado")
            }
          />

          <AccountField
            label="Apellido"
            value={
              profile?.last_name?.trim() ||
              (profileLoading
                ? "Cargando..."
                : "No registrado")
            }
          />

          <AccountField
            label="Nombre de usuario"
            value={
              profile?.username ||
              (profileLoading
                ? "Cargando..."
                : "No disponible")
            }
          />

          <AccountField
            label="Correo electrónico"
            value={displayEmail}
            last
          />
        </View>

        <Text style={styles.groupLabel}>PRIVACIDAD</Text>
        <View style={styles.menuGroup}>
          <MenuItem icon="shield-checkmark-outline" title="Política de privacidad" subtitle="Disponible sin conexión" onPress={() => setPrivacyVisible(true)} />
          <MenuItem icon="checkmark-circle-outline" title="Confirmar lectura" subtitle="Consultar o registrar la confirmación" onPress={() => { void confirmPrivacy(); }} last />
        </View>

        {/* CERRAR SESIÓN */}

        <Text style={styles.groupLabel}>
          SESIÓN
        </Text>

        <View style={styles.menuGroup}>
          <MenuItem
            icon="log-out-outline"
            title="Cerrar sesión"
            onPress={confirmLogout}
            destructive
            last
          />
        </View>

        {/* PIE */}

        <View style={styles.footer}>
          <Text style={styles.footerBrand}>
            HITO
          </Text>

          <Text style={styles.footerVersion}>
            Versión 1.0.0
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

// ---------------------------------------------------------
// ESTILOS — iOS / NEGRO Y BLANCO
// ---------------------------------------------------------

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: C.bg,
  },

  pressed: {
    opacity: 0.66,
  },

  // NAVEGACIÓN

  navigation: {
    height: 58,
    paddingHorizontal: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: C.divider,
  },

  backButton: {
    width: 44,
    height: 44,
    justifyContent: "center",
    alignItems: "flex-start",
  },

  navigationTitle: {
    position: "absolute",
    left: 70,
    right: 70,
    textAlign: "center",
    color: C.white,
    fontSize: 17,
    fontWeight: "700",
    letterSpacing: -0.3,
  },

  navSpacer: {
    width: 44,
  },

  scrollContent: {
    paddingHorizontal: 22,
    paddingTop: 30,
  },

  // PERFIL

  profileHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 19,
    paddingBottom: 30,
  },

  avatarOuter: {
    width: 104,
    height: 104,
    flexShrink: 0,
  },

  avatar: {
    width: 104,
    height: 104,
    borderRadius: 52,
    backgroundColor: "#292A2D",
    borderWidth: 1,
    borderColor: "#48484D",
    alignItems: "center",
    justifyContent: "center",
  },

  avatarText: {
    color: C.white,
    fontSize: 32,
    fontWeight: "600",
    letterSpacing: -1,
  },

  profileContent: {
    flex: 1,
    minWidth: 0,
  },

  profileName: {
    color: C.white,
    fontSize: 22,
    fontWeight: "700",
    letterSpacing: -0.7,
    lineHeight: 27,
  },

  profileEmail: {
    color: C.secondary,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 8,
  },

  // OFFLINE

  offlineRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    paddingVertical: 12,
    marginBottom: 14,
    borderTopWidth: 1,
    borderTopColor: C.divider,
  },

  offlineText: {
    color: C.secondary,
    fontSize: 11,
    flex: 1,
  },

  // ACTIVIDAD

  activityHeader: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    marginBottom: 14,
    gap: 10,
  },

  sectionTitle: {
    color: C.white,
    fontSize: 18,
    fontWeight: "700",
    letterSpacing: -0.4,
  },

  sectionDetail: {
    color: C.tertiary,
    fontSize: 11,
  },

  statsCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: C.surface,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: C.border,
    paddingVertical: 20,
    marginBottom: 8,
  },

  statItem: {
    flex: 1,
    alignItems: "center",
    gap: 5,
  },

  statValue: {
    color: C.white,
    fontSize: 29,
    fontWeight: "700",
    letterSpacing: -0.7,
  },

  statLabel: {
    color: C.secondary,
    fontSize: 12,
  },

  statsDivider: {
    width: 1,
    height: 43,
    backgroundColor: C.divider,
  },

  statsError: {
    color: C.tertiary,
    fontSize: 11,
    marginTop: 4,
  },

  // GRUPOS

  groupLabel: {
    color: C.tertiary,
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1.1,
    marginTop: 26,
    marginBottom: 11,
    marginLeft: 5,
  },

  menuGroup: {
    backgroundColor: C.surface,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: C.border,
    overflow: "hidden",
  },

  menuItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: 17,
    minHeight: 64,
    gap: 13,
  },

  menuIcon: {
    width: 26,
    alignItems: "center",
  },

  menuContent: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingRight: 16,
    paddingVertical: 13,
    minHeight: 64,
  },

  menuDivider: {
    borderBottomWidth: 1,
    borderBottomColor: C.divider,
  },

  menuCopy: {
    flex: 1,
    gap: 4,
  },

  menuTitle: {
    color: C.primary,
    fontSize: 14,
    fontWeight: "600",
  },

  menuSubtitle: {
    color: C.tertiary,
    fontSize: 11,
    lineHeight: 16,
  },

  destructiveText: {
    color: C.red,
  },

  // INFORMACIÓN PERSONAL

  accountCard: {
    backgroundColor: C.surface,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: C.border,
    paddingHorizontal: 16,
  },

  accountField: {
    minHeight: 68,
    justifyContent: "center",
    paddingVertical: 13,
    gap: 7,
  },

  fieldDivider: {
    borderBottomWidth: 1,
    borderBottomColor: C.divider,
  },

  fieldLabel: {
    color: C.tertiary,
    fontSize: 11,
  },

  fieldValue: {
    color: C.primary,
    fontSize: 14,
    fontWeight: "500",
    lineHeight: 19,
  },

  // PIE

  footer: {
    alignItems: "center",
    marginTop: 36,
    gap: 5,
  },

  footerBrand: {
    color: C.secondary,
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 3,
  },

  footerVersion: {
    color: C.tertiary,
    fontSize: 10,
  },
});
