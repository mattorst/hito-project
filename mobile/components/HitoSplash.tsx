
import { useCallback, useRef, useState } from "react";
import {
  Animated,
  Image,
  StyleSheet,
  Text,
  View,
} from "react-native";
import * as SplashScreen from "expo-splash-screen";

export default function HitoSplash() {
  const [visible, setVisible] = useState(true);

  const started = useRef(false);
  const opacity = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(0.88)).current;
  const overlayOpacity = useRef(new Animated.Value(1)).current;

  const startAnimation = useCallback(() => {
    if (started.current) return;
    started.current = true;

    // Se oculta el splash nativo cuando la vista
    // animada ya está montada.
    void SplashScreen.hideAsync()
      .catch((error) => {
        console.warn(
          "[Hito] No se pudo ocultar el splash nativo:",
          error
        );
      })
      .finally(() => {
        Animated.sequence([
          Animated.parallel([
            Animated.timing(opacity, {
              toValue: 1,
              duration: 500,
              useNativeDriver: true,
            }),
            Animated.spring(scale, {
              toValue: 1,
              friction: 7,
              tension: 45,
              useNativeDriver: true,
            }),
          ]),

          Animated.delay(450),

          Animated.timing(overlayOpacity, {
            toValue: 0,
            duration: 400,
            useNativeDriver: true,
          }),
        ]).start(({ finished }) => {
          if (finished) {
            setVisible(false);
          }
        });
      });
  }, [opacity, scale, overlayOpacity]);

  if (!visible) return null;

  return (
    <Animated.View
      onLayout={startAnimation}
      style={[
        styles.overlay,
        { opacity: overlayOpacity },
      ]}
    >
      <Animated.View
        style={[
          styles.content,
          {
            opacity,
            transform: [{ scale }],
          },
        ]}
      >
        <Image
          source={require("../assets/hito_logo.png")}
          style={styles.logo}
          resizeMode="contain"
        />

        <View style={styles.brandRow}>
          <Text style={styles.brand}>hito</Text>
          <Text style={styles.brandDot}>.</Text>
        </View>

        <Text style={styles.tagline}>
          EXPLORA CON SEGURIDAD
        </Text>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "#000000",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 999,
    elevation: 999,
  },

  content: {
    alignItems: "center",
    justifyContent: "center",
  },

  logo: {
    width: 105,
    height: 105,
    marginBottom: 12,
  },

  brandRow: {
    flexDirection: "row",
    alignItems: "baseline",
  },

  brand: {
    color: "#FFFFFF",
    fontSize: 38,
    fontWeight: "800",
    letterSpacing: -1.2,
  },

  brandDot: {
    color: "#C6FF4D",
    fontSize: 38,
    fontWeight: "800",
  },

  tagline: {
    color: "#8F9398",
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 2.4,
    marginTop: 8,
  },
});
