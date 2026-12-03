
import { useEffect } from "react";
import { View, StyleSheet } from "react-native";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";

import { AuthProvider } from "@/features/auth/context/AuthContext";
import { ScanProvider } from "@/features/checkpoints/context/ScanContext";
import { setupInterceptors } from "@/api/interceptors";

import HitoSplash from "../components/HitoSplash";

// Mantener la pantalla nativa visible hasta que
// el componente animado esté preparado.
void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  useEffect(() => {
    setupInterceptors();
  }, []);

  return (
    <View style={styles.container}>
      <AuthProvider>
        <ScanProvider>
          <Stack screenOptions={{ headerShown: false }} />
        </ScanProvider>
      </AuthProvider>

      <HitoSplash />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#000000",
  },
});
