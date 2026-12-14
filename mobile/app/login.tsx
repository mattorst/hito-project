import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Image,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Redirect } from "expo-router";
import * as SecureStore from "expo-secure-store";
import { getUserIdFromToken } from "@/features/auth/utils/tokenIdentity";
import { useAuth } from "@/features/auth/context/AuthContext";
import { register } from "@/features/auth/services/authService";
import { PrivacyPolicy, PRIVACY_POLICY_VERSION } from "@/features/auth/components/PrivacyPolicy";

const COLORS = {
  paper: "#000000",
  ink: "#FFFFFF",
  charcoal: "#A1A1AA",
  slate: "#71717A",
  mist: "#27272A",
  cloud: "#18181B",
  pine: "#34C759",
  pineLight: "transparent",
  pineGlow: "#34C759",
  danger: "#F07777",
};

type RegistrationField = "username" | "email" | "password" | "password_confirm";
type RegistrationErrors = Partial<Record<RegistrationField, string>>;

function getRegistrationErrors(error: unknown): { fields: RegistrationErrors; message: string } {
  const response = (error as { response?: { status?: number; data?: unknown } } | null)?.response;
  const data = response?.data;
  const fields: RegistrationErrors = {};
  if (response?.status === 400 && data && typeof data === "object") {
    const values = data as Record<string, unknown>;
    for (const field of ["username", "email", "password", "password_confirm"] as const) {
      const value = values[field];
      const messages = (Array.isArray(value) ? value : [value]).filter((item): item is string => typeof item === "string");
      if (messages.length) {
        fields[field] = messages.map(message => {
          if (field === "username" && /already exists|unique/i.test(message)) return "Este nombre de usuario ya está registrado.";
          if (field === "email" && /valid email/i.test(message)) return "Ingresa un correo electrónico válido.";
          if (/too common/i.test(message)) return "La contraseña es demasiado común.";
          if (/too similar/i.test(message)) return "La contraseña es demasiado similar a tus datos personales.";
          if (/entirely numeric/i.test(message)) return "La contraseña no puede contener únicamente números.";
          if (/too short|at least 8/i.test(message)) return "La contraseña debe tener al menos 8 caracteres.";
          return message;
        }).join("\n");
      }
    }
    if (Object.keys(fields).length) return { fields, message: "Revisa los campos indicados." };
    const general = values.non_field_errors ?? values.detail;
    const message = Array.isArray(general) ? general.filter(item => typeof item === "string").join("\n") : typeof general === "string" ? general : "";
    return { fields, message: message || "No se pudo validar el registro." };
  }
  if (response?.status === 429) return { fields, message: "Demasiados intentos. Inténtalo más tarde." };
  if (!response) return { fields, message: "No se pudo conectar al servidor. Revisa tu conexión." };
  return { fields, message: "No se pudo crear la cuenta. Inténtalo nuevamente." };
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <Text accessibilityLiveRegion="polite" style={styles.fieldError}>{message}</Text>;
}

function Requirement({ met, label }: { met: boolean; label: string }) {
  return (
    <View style={styles.requirementRow}>
      <Ionicons name={met ? "checkmark-circle" : "ellipse-outline"} size={16} color={met ? COLORS.pine : COLORS.charcoal} />
      <Text style={[styles.requirementText, met && styles.requirementMet]}>{label}</Text>
    </View>
  );
}

export default function LoginScreen() {
  const { login, isLoading, isAuthenticated, accessToken, activeTrekking, activeLocalTrekking } = useAuth();

  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [repeatPassword, setRepeatPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<RegistrationErrors>({});
  const [registrationError, setRegistrationError] = useState("");
  const [attempted, setAttempted] = useState(false);
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [privacyVisible, setPrivacyVisible] = useState(false);

  const normalizedUsername = username.trim().toLowerCase();
  const normalizedEmail = email.trim().toLowerCase();
  const usernameValid = normalizedUsername.length > 0 && Array.from(normalizedUsername).length <= 150 && /^[\p{L}\p{N}_@.+-]+$/u.test(normalizedUsername);
  const emailValid = /^[^\s@]+@[^\s@]+$/.test(normalizedEmail);
  const lengthValid = Array.from(password).length >= 8;
  const numericValid = password.length > 0 && !/^\p{Nd}+$/u.test(password);
  const passwordsMatch = repeatPassword.length > 0 && password === repeatPassword;
  const localErrors: RegistrationErrors = {
    username: !usernameValid ? "Ingresa un usuario válido (sin espacios, máximo 150 caracteres)." : undefined,
    email: !emailValid ? "Ingresa un correo electrónico válido." : undefined,
    password: !lengthValid ? "La contraseña debe tener al menos 8 caracteres." : !numericValid ? "La contraseña no puede ser únicamente numérica." : undefined,
    password_confirm: !passwordsMatch ? "Las contraseñas deben coincidir." : undefined,
  };
  const visibleError = (field: RegistrationField) => isSignIn ? undefined : fieldErrors[field] || (attempted ? localErrors[field] : undefined);
  const clearFieldError = (field: RegistrationField) => {
    setFieldErrors(previous => ({ ...previous, [field]: undefined, ...(field === "password" ? { password_confirm: undefined } : {}) }));
    setRegistrationError("");
  };
  const switchMode = (signIn: boolean) => {
    setIsSignIn(signIn);
    setFieldErrors({});
    setRegistrationError("");
    setAttempted(false);
    setPrivacyAccepted(false);
  };

  const [guideDestination, setGuideDestination] = useState<"/(protected)/guide" | "/(protected)" | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSignIn, setIsSignIn] = useState(true);
  const [focusedField, setFocusedField] = useState<string | null>(null);

  // NUEVO: visibilidad independiente de las contraseñas.
  const [showPassword, setShowPassword] = useState(false);
  const [showRepeatPassword, setShowRepeatPassword] = useState(false);

  // NUEVO: referencia al formulario desplazable.
  const scrollRef = useRef<ScrollView>(null);

  // NUEVO: desplazar el campo enfocado por encima del teclado.
  const handleInputFocus = (field: string, target: number) => {
    setFocusedField(field);

    scrollRef.current?.scrollResponderScrollNativeHandleToKeyboard(
      target,
      28,
      true
    );
  };

  useEffect(() => {
    let cancelled = false;
    if (!isAuthenticated || !accessToken || isLoading) {
      setGuideDestination(null);
      return;
    }
    async function selectDestination() {
      try {
        // Never interrupt a trekking already in progress.
        if (activeTrekking || activeLocalTrekking) {
          if (!cancelled) setGuideDestination("/(protected)");
          return;
        }
        const key = "hito_guide_seen_user_" + getUserIdFromToken(accessToken!);
        const seen = await SecureStore.getItemAsync(key);
        if (cancelled) return;
        if (seen !== "1") {
          await SecureStore.setItemAsync(key, "1");
          if (!cancelled) setGuideDestination("/(protected)/guide");
        } else {
          setGuideDestination("/(protected)");
        }
      } catch {
        if (!cancelled) setGuideDestination("/(protected)");
      }
    }
    void selectDestination();
    return () => { cancelled = true; };
  }, [isAuthenticated, accessToken, isLoading, activeTrekking, activeLocalTrekking]);

  if (isAuthenticated) {
    return guideDestination && !isLoading ? <Redirect href={guideDestination} /> : null;
  }

  async function handleLogin() {
    if (isSubmitting || isLoading) return;
    if (isSignIn && (!username.trim() || !password)) {
      Alert.alert("Atención", "Por favor ingresa usuario y contraseña.");
      return;
    }
    if (!isSignIn) {
      setAttempted(true);
      setFieldErrors({});
      setRegistrationError("");
      if (Object.values(localErrors).some(Boolean) || !privacyAccepted) return;
    }

    try {
      setIsSubmitting(true);

      if (isSignIn) {
        await login({
          username: username.trim().toLowerCase(),
          password,
        });
      } else {
        await register({
          username: username.trim().toLowerCase(),
          email: email.trim().toLowerCase(),
          password,
          password_confirm: repeatPassword,
          privacy_accepted: privacyAccepted,
          privacy_policy_version: PRIVACY_POLICY_VERSION,
        });

        switchMode(true);
        setPassword("");
        setRepeatPassword("");

        // Volver a ocultar las contraseñas.
        setShowPassword(false);
        setShowRepeatPassword(false);

        Alert.alert(
          "Cuenta creada",
          "Tu cuenta se creó correctamente. Inicia sesión para conocer la guía de Hito."
        );
      }
    } catch (error) {
      if (isSignIn) {
        const response = (error as { response?: { status?: number } } | null)?.response;
        Alert.alert("Error", response?.status === 401 || response?.status === 400 ? "Usuario o contraseña incorrectos." : !response ? "No se pudo conectar al servidor." : "No se pudo iniciar sesión. Inténtalo nuevamente.");
      } else {
        const result = getRegistrationErrors(error);
        setFieldErrors(result.fields);
        setRegistrationError(result.message);
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <SafeAreaView style={styles.container}>
      <PrivacyPolicy visible={privacyVisible} onClose={() => setPrivacyVisible(false)} />
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={styles.keyboardAvoiding}
        keyboardVerticalOffset={0}
      >
        {/* Fondo: crestas de montaña con puntos verdes */}
        <View
          style={styles.mountainBackground}
          pointerEvents="none"
        >
          <View style={styles.ridgeBack} />
          <View style={styles.ridgeMid} />
          <View style={styles.ridgeFront} />
          <View style={styles.horizonLine} />
          <View
            style={[
              styles.waypointDot,
              styles.waypointDot1,
            ]}
          />
          <View
            style={[
              styles.waypointDot,
              styles.waypointDot2,
            ]}
          />
        </View>

        <ScrollView
          ref={scrollRef}
          contentContainerStyle={styles.scrollContainer}
          bounces={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          automaticallyAdjustKeyboardInsets={Platform.OS === "ios"}
          showsVerticalScrollIndicator={false}
        >
          {/* Cabecera */}
          <View style={styles.headerContainer}>
            <View style={styles.logoBadge}>
              <Image
                source={require("../assets/hito_logo.png")}
                style={styles.logoImage}
                resizeMode="contain"
              />
            </View>

            <View style={styles.titleRow}>
              <Text style={styles.title}>hito</Text>

              <Ionicons
                name="location-sharp"
                size={16}
                color={COLORS.pine}
                style={styles.titlePin}
              />
            </View>

            <Text style={styles.subtitle}>
              {isSignIn
                ? "Inicia sesión para continuar tu ruta."
                : "Crea tu cuenta de aventurero."}
            </Text>
          </View>

          {/* Tarjeta */}
          <View style={styles.cardContainer}>
            {/* Tabs */}
            <View style={styles.tabContainer}>
              <TouchableOpacity
                style={styles.tabButton}
                onPress={() => switchMode(true)}
                disabled={isSubmitting || isLoading}
                activeOpacity={0.85}
              >
                <Text
                  style={[
                    styles.tabText,
                    isSignIn && styles.tabTextActive,
                  ]}
                >
                  Iniciar sesión
                </Text>

                {isSignIn && (
                  <View style={styles.tabIndicator} />
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.tabButton}
                onPress={() => switchMode(false)}
                disabled={isSubmitting || isLoading}
                activeOpacity={0.85}
              >
                <Text
                  style={[
                    styles.tabText,
                    !isSignIn && styles.tabTextActive,
                  ]}
                >
                  Registrarse
                </Text>

                {!isSignIn && (
                  <View style={styles.tabIndicator} />
                )}
              </TouchableOpacity>
            </View>

            {/* Campos */}
            <View style={styles.fieldsWrapper}>
              {/* Usuario */}
              <View
                style={[
                  styles.inputContainer,
                  focusedField === "username" &&
                    styles.inputContainerFocused,
                    visibleError("username") && styles.inputContainerError,
                ]}
              >
                <Ionicons
                  name="person-circle-outline"
                  size={20}
                  color={
                    focusedField === "username"
                      ? COLORS.ink
                      : COLORS.slate
                  }
                  style={styles.inputIcon}
                />

                <TextInput
                  placeholder={isSignIn ? "Usuario" : "Ej. explorador_01"}
                  placeholderTextColor={COLORS.slate}
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="username"
                  textContentType="username"
                  value={username}
                  onChangeText={(value) => { setUsername(value); clearFieldError("username"); }}
                  onFocus={(event) =>
                    handleInputFocus(
                      "username",
                      event.nativeEvent.target
                    )
                  }
                  onBlur={() => setFocusedField(null)}
                  style={styles.input}
                  returnKeyType="next"
                />
              </View>

              {!isSignIn && <View style={styles.fieldFeedback}>
                <Text style={styles.requirementText}>Letras, números y @ . + - _; sin espacios.</Text>
                <FieldError message={visibleError("username")} />
              </View>}

              {/* Correo electrónico */}
              {!isSignIn && (
                <View
                  style={[
                    styles.inputContainer,
                    focusedField === "email" &&
                      styles.inputContainerFocused,
                    visibleError("email") && styles.inputContainerError,
                  ]}
                >
                  <Ionicons
                    name="mail-outline"
                    size={20}
                    color={
                      focusedField === "email"
                        ? COLORS.ink
                        : COLORS.slate
                    }
                    style={styles.inputIcon}
                  />

                  <TextInput
                    placeholder="Ej. usuario@correo.cl"
                    placeholderTextColor={COLORS.slate}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="email"
                    textContentType="emailAddress"
                    value={email}
                    onChangeText={(value) => { setEmail(value); clearFieldError("email"); }}
                    onFocus={(event) =>
                      handleInputFocus(
                        "email",
                        event.nativeEvent.target
                      )
                    }
                    onBlur={() => setFocusedField(null)}
                    style={styles.input}
                    returnKeyType="next"
                  />
                </View>
              )}

              {!isSignIn && <View style={styles.fieldFeedback}>
                <FieldError message={visibleError("email")} />
              </View>}

              {/* Contraseña */}
              <View
                style={[
                  styles.inputContainer,
                  focusedField === "password" &&
                    styles.inputContainerFocused,
                    visibleError("password") && styles.inputContainerError,
                ]}
              >
                <Ionicons
                  name="key-outline"
                  size={20}
                  color={
                    focusedField === "password"
                      ? COLORS.ink
                      : COLORS.slate
                  }
                  style={styles.inputIcon}
                />

                <TextInput
                  placeholder={isSignIn ? "Contraseña" : "Mínimo 8 caracteres"}
                  placeholderTextColor={COLORS.slate}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete={
                    isSignIn
                      ? "current-password"
                      : "new-password"
                  }
                  textContentType={
                    isSignIn
                      ? "password"
                      : "newPassword"
                  }
                  value={password}
                  onChangeText={(value) => { setPassword(value); clearFieldError("password"); }}
                  onFocus={(event) =>
                    handleInputFocus(
                      "password",
                      event.nativeEvent.target
                    )
                  }
                  onBlur={() => setFocusedField(null)}
                  style={styles.input}
                  returnKeyType={isSignIn ? "done" : "next"}
                />

                {/* NUEVO: mostrar/ocultar contraseña */}
                <TouchableOpacity
                  onPress={() =>
                    setShowPassword((current) => !current)
                  }
                  style={styles.eyeButton}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityLabel={
                    showPassword
                      ? "Ocultar contraseña"
                      : "Mostrar contraseña"
                  }
                >
                  <Ionicons
                    name={
                      showPassword
                        ? "eye-off-outline"
                        : "eye-outline"
                    }
                    size={21}
                    color={COLORS.charcoal}
                  />
                </TouchableOpacity>
              </View>

              {!isSignIn && <View style={styles.fieldFeedback}>
                <Requirement met={lengthValid} label="Mínimo 8 caracteres" />
                <Requirement met={numericValid} label="No contiene únicamente números" />
                <Text style={styles.requirementText}>Evita contraseñas comunes o similares a tus datos.</Text>
                <FieldError message={visibleError("password")} />
              </View>}

              {/* Repetir contraseña */}
              {!isSignIn && (
                <View
                  style={[
                    styles.inputContainer,
                    focusedField === "repeat" &&
                      styles.inputContainerFocused,
                    visibleError("password_confirm") && styles.inputContainerError,
                  ]}
                >
                  <Ionicons
                    name="shield-checkmark-outline"
                    size={20}
                    color={
                      focusedField === "repeat"
                        ? COLORS.ink
                        : COLORS.slate
                    }
                    style={styles.inputIcon}
                  />

                  <TextInput
                    placeholder="Repetir contraseña"
                    placeholderTextColor={COLORS.slate}
                    secureTextEntry={!showRepeatPassword}
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="new-password"
                    textContentType="newPassword"
                    value={repeatPassword}
                    onChangeText={(value) => { setRepeatPassword(value); clearFieldError("password_confirm"); }}
                    onFocus={(event) =>
                      handleInputFocus(
                        "repeat",
                        event.nativeEvent.target
                      )
                    }
                    onBlur={() => setFocusedField(null)}
                    style={styles.input}
                    returnKeyType="done"
                  />

                  {/* NUEVO: mostrar/ocultar repetición */}
                  <TouchableOpacity
                    onPress={() =>
                      setShowRepeatPassword(
                        (current) => !current
                      )
                    }
                    style={styles.eyeButton}
                    activeOpacity={0.7}
                    accessibilityRole="button"
                    accessibilityLabel={
                      showRepeatPassword
                        ? "Ocultar contraseña repetida"
                        : "Mostrar contraseña repetida"
                    }
                  >
                    <Ionicons
                      name={
                        showRepeatPassword
                          ? "eye-off-outline"
                          : "eye-outline"
                      }
                      size={21}
                      color={COLORS.charcoal}
                    />
                  </TouchableOpacity>
                </View>
              )}
              {!isSignIn && <View style={styles.fieldFeedback}>
              <Requirement met={passwordsMatch} label="Las contraseñas coinciden" />
              <FieldError message={visibleError("password_confirm")} />
              {registrationError ? <Text accessibilityLiveRegion="polite" style={styles.fieldError}>{registrationError}</Text> : null}
              </View>}
            </View>

            {!isSignIn && <View style={styles.privacyBox}>
              <TouchableOpacity accessibilityRole="button" onPress={() => setPrivacyVisible(true)}>
                <Text style={styles.privacyLink}>Leer política de privacidad (borrador de prueba)</Text>
              </TouchableOpacity>
              <TouchableOpacity accessibilityRole="checkbox" accessibilityState={{ checked: privacyAccepted }} onPress={() => setPrivacyAccepted(value => !value)} style={styles.privacyRow}>
                <Ionicons name={privacyAccepted ? "checkbox" : "square-outline"} size={23} color={privacyAccepted ? COLORS.pine : COLORS.charcoal} />
                <Text style={styles.privacyText}>Confirmo que he leído la política de privacidad.</Text>
              </TouchableOpacity>
              {attempted && !privacyAccepted && <FieldError message="Debes confirmar la lectura de la política de privacidad." />}
            </View>}
            {/* Botón / Indicador de carga */}
            {isLoading || isSubmitting ? (
              <View style={styles.loaderContainer}>
                <ActivityIndicator
                  size="small"
                  color={COLORS.ink}
                />
              </View>
            ) : (
              <TouchableOpacity
                style={styles.submitButton}
                onPress={handleLogin}
                activeOpacity={0.88}
              >
                <Text style={styles.submitButtonText}>
                  {isSignIn
                    ? "Iniciar sesión"
                    : "Crear cuenta"}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  privacyBox: { gap: 10, marginTop: 14, marginBottom: 8 },
  privacyLink: { color: COLORS.ink, textDecorationLine: "underline", fontSize: 13 },
  privacyRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  privacyText: { flex: 1, color: COLORS.charcoal, fontSize: 13, lineHeight: 19 },
  container: {
    flex: 1,
    backgroundColor: COLORS.paper,
  },

  keyboardAvoiding: {
    flex: 1,
  },

  // ---- Fondo de montañas modo oscuro ----
  mountainBackground: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: "flex-end",
    overflow: "hidden",
    zIndex: 0,
  },

  ridgeBack: {
    position: "absolute",
    bottom: 60,
    left: -60,
    right: -60,
    height: 200,
    backgroundColor: "#121214",
    transform: [{ rotate: "-5deg" }],
    borderRadius: 60,
  },

  ridgeMid: {
    position: "absolute",
    bottom: 20,
    left: -40,
    right: -40,
    height: 180,
    backgroundColor: "#18181B",
    transform: [{ rotate: "4deg" }],
    borderRadius: 60,
  },

  ridgeFront: {
    position: "absolute",
    bottom: -40,
    left: -20,
    right: -20,
    height: 150,
    backgroundColor: "#202024",
    transform: [{ rotate: "-3deg" }],
    borderRadius: 50,
  },

  horizonLine: {
    position: "absolute",
    bottom: 208,
    left: 40,
    right: 60,
    height: 2,
    backgroundColor: COLORS.pineGlow,
    opacity: 0.25,
    borderRadius: 2,
    transform: [{ rotate: "-5deg" }],
  },

  waypointDot: {
    position: "absolute",
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.pine,
    opacity: 0.45,
  },

  waypointDot1: {
    top: 130,
    right: 64,
  },

  waypointDot2: {
    top: 182,
    right: 118,
  },

  // ---- Layout general ----
  scrollContainer: {
    flexGrow: 1,
    justifyContent: "center",
    padding: 24,
    paddingBottom: 48,
    zIndex: 1,
  },

  headerContainer: {
    alignItems: "center",
    marginBottom: 32,
  },

  logoBadge: {
    width: 84,
    height: 84,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 10,
    backgroundColor: "transparent",
    borderWidth: 0,
    borderColor: "transparent",
  },

  logoImage: {
    width: 64,
    height: 64,
  },

  titleRow: {
    flexDirection: "row",
    alignItems: "flex-start",
  },

  title: {
    fontSize: 30,
    fontWeight: "700",
    color: COLORS.ink,
    letterSpacing: -0.5,
  },

  titlePin: {
    marginLeft: 3,
    marginTop: -2,
  },

  subtitle: {
    fontSize: 14,
    color: COLORS.charcoal,
    marginTop: 4,
    fontWeight: "500",
    textAlign: "center",
  },

  // ---- Tarjeta ----
  cardContainer: {
    backgroundColor: "#121212",
    borderRadius: 26,
    padding: 24,
    borderWidth: 1,
    borderColor: "#27272A",
    shadowColor: "#000",
    shadowOffset: {
      width: 0,
      height: 12,
    },
    shadowOpacity: 0.3,
    shadowRadius: 24,
    elevation: 4,
  },

  // ---- Tabs ----
  tabContainer: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: "#27272A",
    marginBottom: 28,
  },

  tabButton: {
    flex: 1,
    paddingVertical: 12,
    alignItems: "center",
    position: "relative",
  },

  tabText: {
    fontSize: 14,
    fontWeight: "600",
    color: COLORS.slate,
  },

  tabTextActive: {
    color: "#FFFFFF",
  },

  tabIndicator: {
    position: "absolute",
    bottom: -1,
    width: "40%",
    height: 2,
    backgroundColor: COLORS.pine,
    borderRadius: 2,
  },

  // ---- Campos de Texto ----
  fieldsWrapper: {
    gap: 16,
    marginBottom: 10,
  },

  inputContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.cloud,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 52,
    borderWidth: 1.5,
    borderColor: "transparent",
  },

  inputContainerFocused: {
    backgroundColor: "#18181B",
    borderColor: "#52525B",
  },

  inputIcon: {
    marginRight: 10,
  },

  input: {
    flex: 1,
    fontSize: 15,
    color: COLORS.ink,
    minWidth: 0,
  },

  // NUEVO: botón para mostrar u ocultar contraseña.
  eyeButton: {
    width: 36,
    height: 42,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 4,
  },

  inputContainerError: { borderColor: COLORS.danger },
  fieldFeedback: { gap: 5, marginTop: -8, paddingHorizontal: 2 },
  fieldError: { color: COLORS.danger, fontSize: 12, lineHeight: 18 },
  requirementRow: { flexDirection: "row", alignItems: "center", gap: 7 },
  requirementText: { color: COLORS.charcoal, fontSize: 12, lineHeight: 17, flexShrink: 1 },
  requirementMet: { color: COLORS.pine },

  // ---- Botón / loader ----
  submitButton: {
    backgroundColor: COLORS.ink,
    height: 54,
    borderRadius: 14,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 10,
    shadowColor: "#000",
    shadowOffset: {
      width: 0,
      height: 6,
    },
    shadowOpacity: 0.25,
    shadowRadius: 14,
    elevation: 3,
  },

  submitButtonText: {
    color: "#000000",
    fontSize: 16,
    fontWeight: "600",
    letterSpacing: 0.2,
  },

  loaderContainer: {
    height: 54,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 10,
  },
});
