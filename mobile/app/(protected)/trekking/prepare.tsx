import React, { useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as Crypto from "expo-crypto";

import { useAuth } from "@/features/auth/context/AuthContext";
import { getUserIdFromToken } from "@/features/auth/utils/tokenIdentity";
import { createLocalTrekkingDraft } from "@/features/trekking/storage/trekkingGroupStorage";
import type { TrekkingCompanion } from "@/features/trekking/types";

const C = {
  bg: "#0B0C0D",
  surface: "#151517",
  surfaceSoft: "#1D1D20",
  surfaceElevated: "#232326",
  border: "rgba(255,255,255,0.10)",
  borderStrong: "rgba(255,255,255,0.18)",
  white: "#FFFFFF",
  textPrimary: "#F5F5F7",
  textSecondary: "#B8B8BE",
  textMuted: "#8E8E93",
  black: "#0B0C0D",
  danger: "#FF6B5E",
};

type Mode = "solo" | "group";

function newCompanion(): TrekkingCompanion {
  return {
    local_id: Crypto.randomUUID(),
    first_name: "",
    last_name: "",
    sex: "",
    emergency_contact_name: "",
    emergency_contact_phone: "",
  };
}

export default function PrepareTrekkingScreen() {
  const { trailId, trailName } = useLocalSearchParams<{
    trailId: string;
    trailName?: string;
  }>();

  const { activeTrekking, accessToken } = useAuth();

  const [mode, setMode] = useState<Mode>("solo");
  const [companions, setCompanions] = useState<TrekkingCompanion[]>([]);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  const participantCount =
    1 + (mode === "group" ? companions.length : 0);

  const numericTrailId = Number(trailId);

  const updateCompanion = (
    id: string,
    field: keyof TrekkingCompanion,
    value: string,
  ) => {
    setCompanions((current) =>
      current.map((item) =>
        item.local_id === id
          ? { ...item, [field]: value }
          : item,
      ),
    );
  };

  const addCompanion = () => {
    setCompanions((current) => [
      ...current,
      newCompanion(),
    ]);
  };

  const removeCompanion = (id: string) => {
    setCompanions((current) =>
      current.filter((item) => item.local_id !== id),
    );
  };

  const selectMode = (nextMode: Mode) => {
    setMode(nextMode);

    if (nextMode === "group" && companions.length === 0) {
      setCompanions([newCompanion()]);
    }
  };

  const validateForm = (): boolean => {
    if (
      !Number.isInteger(numericTrailId) ||
      numericTrailId <= 0
    ) {
      Alert.alert("Error", "El sendero no es válido.");
      return false;
    }

    if (activeTrekking) {
      Alert.alert(
        "Trekking en curso",
        "Debes finalizar tu recorrido actual antes de iniciar otro.",
      );
      return false;
    }

    if (mode === "solo") {
      return true;
    }

    if (companions.length === 0) {
      Alert.alert(
        "Acompañantes",
        "Agrega al menos un acompañante.",
      );
      return false;
    }

    for (const companion of companions) {
      if (
        !companion.first_name.trim() ||
        !companion.last_name.trim() ||
        !companion.emergency_contact_name.trim() ||
        !companion.emergency_contact_phone.trim()
      ) {
        Alert.alert(
          "Datos incompletos",
          "Completa el nombre, apellido y contacto de emergencia de cada acompañante.",
        );
        return false;
      }
    }

    return true;
  };

  const handleSave = async () => {
    if (savingRef.current || !validateForm()) return;

    savingRef.current = true;
    setSaving(true);

    try {
      if (!accessToken) {
        throw new Error(
          "Debes iniciar sesión para preparar una excursión.",
        );
      }

      const ownerUserId = getUserIdFromToken(accessToken);
      const localId = Crypto.randomUUID();

      const saved = await createLocalTrekkingDraft({
        localId,
        ownerUserId,
        trailId: numericTrailId,
        companions: mode === "group" ? companions : [],
      });

      Alert.alert(
        "Preparación guardada",
        `Se guardó localmente la excursión con ${saved.participantCount} participante(s). Todavía no se ha iniciado el trekking.`,
        [
          {
            text: "Entendido",
            onPress: () => router.back(),
          },
        ],
      );
    } catch (error) {
      console.error(
        "Error al guardar preparación:",
        error,
      );

      Alert.alert(
        "Error",
        "No fue posible guardar la preparación en el dispositivo.",
      );
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  return (
    <SafeAreaView
      style={styles.container}
      edges={["top", "left", "right", "bottom"]}
    >
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Pressable
            onPress={() => router.back()}
            style={styles.back}
          >
            <View style={styles.backIconWrap}>
              <Ionicons
                name="chevron-back"
                size={18}
                color={C.white}
              />
            </View>
            <Text style={styles.backText}>Volver</Text>
          </Pressable>

          <Text style={styles.eyebrow}>
            Excursión preparada
          </Text>

          <Text style={styles.title}>
            Define tu salida
          </Text>

          <View style={styles.trailPill}>
            <Ionicons
              name="navigate"
              size={14}
              color={C.white}
            />
            <Text style={styles.trailPillText}>
              {trailName || "Sendero seleccionado"}
            </Text>
          </View>

          <Text style={styles.description}>
            Selecciona si harás la ruta solo o en grupo.
            Si agregas acompañantes, sus datos quedarán listos
            antes del check-in.
          </Text>

          <View style={styles.modeRow}>
            <Pressable
              style={[
                styles.modeCard,
                mode === "solo" && styles.modeSelected,
              ]}
              onPress={() => selectMode("solo")}
            >
              <View style={styles.modeIconWrap}>
                <Ionicons
                  name={mode === "solo" ? "person" : "person-outline"}
                  size={22}
                  color={C.white}
                />
              </View>

              <Text style={styles.modeTitle}>Voy solo</Text>
              <Text style={styles.modeSubtitle}>
                1 persona
              </Text>

              {mode === "solo" && (
                <Ionicons
                  name="checkmark-circle"
                  size={20}
                  color={C.white}
                  style={styles.modeCheck}
                />
              )}
            </Pressable>

            <Pressable
              style={[
                styles.modeCard,
                mode === "group" && styles.modeSelected,
              ]}
              onPress={() => selectMode("group")}
            >
              <View style={styles.modeIconWrap}>
                <Ionicons
                  name={mode === "group" ? "people" : "people-outline"}
                  size={22}
                  color={C.white}
                />
              </View>

              <Text style={styles.modeTitle}>Voy en grupo</Text>
              <Text style={styles.modeSubtitle}>
                2 o más personas
              </Text>

              {mode === "group" && (
                <Ionicons
                  name="checkmark-circle"
                  size={20}
                  color={C.white}
                  style={styles.modeCheck}
                />
              )}
            </Pressable>
          </View>

          {mode === "group" && (
            <View style={styles.groupSection}>
              <View style={styles.sectionHeader}>
                <View style={styles.sectionHeaderIcon}>
                  <Ionicons
                    name="people"
                    size={18}
                    color={C.white}
                  />
                </View>

                <View style={styles.flex}>
                  <Text style={styles.sectionTitle}>
                    Acompañantes
                  </Text>
                  <Text style={styles.sectionSubtitle}>
                    Tu cuenta será la líder del grupo.
                  </Text>
                </View>
              </View>

              {companions.map((companion, index) => (
                <View
                  key={companion.local_id}
                  style={styles.companionCard}
                >
                  <View style={styles.companionHeader}>
                    <View>
                      <Text style={styles.companionTitle}>
                        Acompañante {index + 1}
                      </Text>
                      <Text style={styles.companionCaption}>
                        Información básica y contacto de emergencia
                      </Text>
                    </View>

                    <Pressable
                      onPress={() =>
                        removeCompanion(companion.local_id)
                      }
                      hitSlop={12}
                      style={styles.deleteButton}
                    >
                      <Ionicons
                        name="trash-outline"
                        size={18}
                        color={C.danger}
                      />
                    </Pressable>
                  </View>

                  <TextInput
                    style={styles.input}
                    placeholder="Nombre"
                    placeholderTextColor={C.textMuted}
                    value={companion.first_name}
                    onChangeText={(value) =>
                      updateCompanion(
                        companion.local_id,
                        "first_name",
                        value,
                      )
                    }
                    autoCapitalize="words"
                  />

                  <TextInput
                    style={styles.input}
                    placeholder="Apellido"
                    placeholderTextColor={C.textMuted}
                    value={companion.last_name}
                    onChangeText={(value) =>
                      updateCompanion(
                        companion.local_id,
                        "last_name",
                        value,
                      )
                    }
                    autoCapitalize="words"
                  />

                  <Text style={styles.fieldLabel}>
                    Sexo (opcional)
                  </Text>

                  <View style={styles.sexRow}>
                    {(
                      [
                        ["M", "M"],
                        ["F", "F"],
                        ["O", "Otro"],
                        ["N", "No informar"],
                      ] as const
                    ).map(([value, label]) => (
                      <Pressable
                        key={value}
                        onPress={() =>
                          updateCompanion(
                            companion.local_id,
                            "sex",
                            companion.sex === value
                              ? ""
                              : value,
                          )
                        }
                        style={[
                          styles.sexChip,
                          companion.sex === value &&
                            styles.sexChipSelected,
                        ]}
                      >
                        <Text
                          style={[
                            styles.sexText,
                            companion.sex === value &&
                              styles.sexTextSelected,
                          ]}
                        >
                          {label}
                        </Text>
                      </Pressable>
                    ))}
                  </View>

                  <Text style={styles.fieldLabel}>
                    Contacto de emergencia
                  </Text>

                  <TextInput
                    style={styles.input}
                    placeholder="Nombre del contacto"
                    placeholderTextColor={C.textMuted}
                    value={
                      companion.emergency_contact_name
                    }
                    onChangeText={(value) =>
                      updateCompanion(
                        companion.local_id,
                        "emergency_contact_name",
                        value,
                      )
                    }
                    autoCapitalize="words"
                  />

                  <TextInput
                    style={styles.input}
                    placeholder="Teléfono de emergencia"
                    placeholderTextColor={C.textMuted}
                    keyboardType="phone-pad"
                    value={
                      companion.emergency_contact_phone
                    }
                    onChangeText={(value) =>
                      updateCompanion(
                        companion.local_id,
                        "emergency_contact_phone",
                        value,
                      )
                    }
                  />
                </View>
              ))}

              <Pressable
                style={styles.addButton}
                onPress={addCompanion}
              >
                <View style={styles.addButtonIcon}>
                  <Ionicons
                    name="add"
                    size={18}
                    color={C.white}
                  />
                </View>
                <Text style={styles.addText}>
                  Agregar acompañante
                </Text>
              </Pressable>
            </View>
          )}

          <View style={styles.summary}>
            <View style={styles.summaryIconWrap}>
              <Ionicons
                name="people"
                size={18}
                color={C.white}
              />
            </View>

            <View style={styles.summaryInfo}>
              <Text style={styles.summaryLabel}>
                Personas registradas
              </Text>
              <Text style={styles.summaryHint}>
                Incluye al líder del recorrido
              </Text>
            </View>

            <Text style={styles.summaryCount}>
              {participantCount}
            </Text>
          </View>

          <Pressable
            style={[
              styles.saveButton,
              saving && styles.disabled,
            ]}
            onPress={handleSave}
            disabled={saving}
          >
            {saving ? (
              <ActivityIndicator color={C.black} />
            ) : (
              <>
                <Ionicons
                  name="checkmark-circle"
                  size={18}
                  color={C.black}
                />
                <Text style={styles.saveText}>
                  Guardar preparación
                </Text>
              </>
            )}
          </Pressable>

          <Text style={styles.footerNote}>
            La información se guardará en este dispositivo.
            El trekking todavía no comenzará.
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },

  container: {
    flex: 1,
    backgroundColor: C.bg,
  },

  content: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 52,
  },

  back: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 10,
    marginBottom: 26,
  },

  backIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: "center",
    justifyContent: "center",
  },

  backText: {
    color: C.textPrimary,
    fontSize: 14,
    fontWeight: "600",
  },

  eyebrow: {
    color: C.textMuted,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 1.2,
    textTransform: "uppercase",
    marginBottom: 10,
  },

  title: {
    color: C.textPrimary,
    fontSize: 30,
    fontWeight: "800",
    letterSpacing: -0.8,
  },

  trailPill: {
    marginTop: 12,
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: C.surfaceSoft,
    borderWidth: 1,
    borderColor: C.border,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
  },

  trailPillText: {
    color: C.white,
    fontSize: 13,
    fontWeight: "600",
  },

  description: {
    color: C.textSecondary,
    fontSize: 14,
    lineHeight: 22,
    marginTop: 16,
    marginBottom: 24,
  },

  modeRow: {
    flexDirection: "row",
    gap: 12,
  },

  modeCard: {
    flex: 1,
    minHeight: 136,
    padding: 16,
    justifyContent: "space-between",
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 22,
  },

  modeSelected: {
    borderColor: C.borderStrong,
    backgroundColor: C.surfaceElevated,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 16,
    elevation: 6,
  },

  modeIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "rgba(255,255,255,0.08)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 6,
  },

  modeTitle: {
    color: C.textPrimary,
    fontSize: 15,
    fontWeight: "700",
  },

  modeSubtitle: {
    color: C.textMuted,
    fontSize: 12,
    marginTop: 4,
  },

  modeCheck: {
    position: "absolute",
    right: 12,
    top: 12,
  },

  groupSection: {
    marginTop: 28,
  },

  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 14,
  },

  sectionHeaderIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: C.surfaceSoft,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: "center",
    justifyContent: "center",
  },

  sectionTitle: {
    color: C.textPrimary,
    fontSize: 18,
    fontWeight: "700",
  },

  sectionSubtitle: {
    color: C.textMuted,
    fontSize: 13,
    marginTop: 3,
  },

  companionCard: {
    backgroundColor: C.surface,
    padding: 16,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: C.border,
    marginBottom: 14,
    gap: 10,
  },

  companionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 6,
  },

  companionTitle: {
    color: C.textPrimary,
    fontSize: 15,
    fontWeight: "700",
  },

  companionCaption: {
    color: C.textMuted,
    fontSize: 12,
    marginTop: 3,
  },

  deleteButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,107,94,0.08)",
    borderWidth: 1,
    borderColor: "rgba(255,107,94,0.16)",
  },

  input: {
    backgroundColor: C.bg,
    color: C.textPrimary,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 14,
    fontSize: 14,
  },

  fieldLabel: {
    color: C.textSecondary,
    fontSize: 12,
    fontWeight: "600",
    marginTop: 8,
  },

  sexRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },

  sexChip: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: C.bg,
    borderWidth: 1,
    borderColor: C.border,
  },

  sexChipSelected: {
    backgroundColor: C.white,
    borderColor: C.white,
  },

  sexText: {
    color: C.textSecondary,
    fontSize: 12,
    fontWeight: "600",
  },

  sexTextSelected: {
    color: C.black,
  },

  addButton: {
    marginTop: 4,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingVertical: 15,
    paddingHorizontal: 16,
    borderRadius: 16,
    backgroundColor: "transparent",
    borderWidth: 1,
    borderColor: C.borderStrong,
  },

  addButtonIcon: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.08)",
    alignItems: "center",
    justifyContent: "center",
  },

  addText: {
    color: C.textPrimary,
    fontSize: 14,
    fontWeight: "700",
  },

  summary: {
    backgroundColor: C.surface,
    padding: 16,
    borderRadius: 20,
    marginTop: 28,
    marginBottom: 18,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 1,
    borderColor: C.border,
  },

  summaryIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: C.surfaceSoft,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: "center",
    justifyContent: "center",
  },

  summaryInfo: {
    flex: 1,
  },

  summaryLabel: {
    color: C.textPrimary,
    fontSize: 14,
    fontWeight: "700",
  },

  summaryHint: {
    color: C.textMuted,
    fontSize: 12,
    marginTop: 4,
  },

  summaryCount: {
    color: C.white,
    fontSize: 28,
    fontWeight: "800",
    letterSpacing: -0.6,
  },

  saveButton: {
    backgroundColor: C.white,
    height: 56,
    borderRadius: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },

  disabled: {
    opacity: 0.6,
  },

  saveText: {
    color: C.black,
    fontSize: 15,
    fontWeight: "800",
  },

  footerNote: {
    color: C.textMuted,
    fontSize: 12,
    textAlign: "center",
    lineHeight: 18,
    marginTop: 15,
  },
});