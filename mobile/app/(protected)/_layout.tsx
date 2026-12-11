import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Redirect, Tabs } from "expo-router";
import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Path } from "react-native-svg";
import { useAuth } from "@/features/auth/context/AuthContext";
import AutoSyncRunner from "@/features/sync/components/AutoSyncRunner";

const C = {
  bg: "#0B0C0D",
  surface: "#232324",
  white: "#F5F5F7",
  muted: "#B0B0B5",
  icon: "#D1D1D6",
  selected: "#414143",
  border: "rgba(255,255,255,0.14)",
  black: "#151515",
};

const NAV_ITEMS = [
  { route: "index", label: "Explorar", icon: "explore" },
  { route: "scan/index", label: "Escanear", icon: "scan", center: true },
  { route: "trekking/history", label: "Historial", icon: "history" },
] as const;

type IconName = (typeof NAV_ITEMS)[number]["icon"];

function TabIcon({ name, focused = false }: { name: IconName; focused?: boolean }) {
  const color = focused ? C.white : C.icon;

  if (name === "scan") {
    return (
      <Svg width={22} height={22} viewBox="0 0 24 24">
        <Path
          d="M3 8V5Q3 3 5 3H8 M16 3H19Q21 3 21 5V8 M21 16V19Q21 21 19 21H16 M8 21H5Q3 21 3 19V16 M7 12H17"
          fill="none"
          stroke={C.black}
          strokeWidth={2.8}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    );
  }

  if (name === "explore") {
    return (
      <Svg width={21} height={21} viewBox="0 0 24 24">
        <Circle cx={12} cy={12} r={9.5} fill={focused ? color : "none"} stroke={color} strokeWidth={2.3} />
        <Path
          d="M16.8 7.2 14.1 14.1 7.2 16.8 9.9 9.9Z"
          fill={focused ? C.selected : color}
          stroke={focused ? C.selected : color}
          strokeWidth={1.1}
          strokeLinejoin="round"
        />
      </Svg>
    );
  }

  return (
    <Svg width={21} height={21} viewBox="0 0 24 24">
      <Circle cx={12} cy={12} r={9} fill={focused ? color : "none"} stroke={color} strokeWidth={2.5} />
      <Path d="M12 7V12L15.5 14" fill="none" stroke={focused ? C.selected : color} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

function FloatingTabBar({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const currentRoute = state.routes[state.index];

  if (
    currentRoute?.name === "guide/index" ||
    currentRoute?.name === "trekking/prepare" ||
    currentRoute?.name === "trekking/index"
  ) {
    return null;
  }

  return (
    <View pointerEvents="box-none" style={[styles.tabPosition, { bottom: Math.max(insets.bottom, 12) + 4 }]}>
      <View style={styles.tabBar}>
        {NAV_ITEMS.map((item) => {
          const route = state.routes.find((r) => r.name === item.route);
          if (!route) return null;
          const routeIndex = state.routes.indexOf(route);
          const focused = state.index === routeIndex;

          const onPress = () => {
            const event = navigation.emit({
              type: "tabPress",
              target: route.key,
              canPreventDefault: true,
            });
            if (!focused && !event.defaultPrevented) {
              navigation.navigate(route.name);
            }
          };

          if (item.icon === "scan") {
            return (
              <Pressable key={route.key} onPress={onPress} style={styles.navItem} accessibilityRole="tab" accessibilityState={{ selected: focused }} accessibilityLabel="Escanear checkpoint">
                <View style={styles.scanButton}>
                  <Svg width={44} height={44} viewBox="0 0 44 44" style={styles.circleBackground}>
                    <Circle cx={22} cy={22} r={22} fill={C.white} />
                  </Svg>
                  <TabIcon name="scan" focused={focused} />
                </View>
              </Pressable>
            );
          }

          return (
            <Pressable key={route.key} onPress={onPress} style={styles.navItem} accessibilityRole="tab" accessibilityState={{ selected: focused }} accessibilityLabel={item.label}>
              <View style={styles.iconWrap}>
                <Svg width={34} height={34} viewBox="0 0 34 34" style={styles.circleBackground}>
                  <Circle cx={17} cy={17} r={17} fill={focused ? C.selected : "transparent"} />
                </Svg>
                <TabIcon name={item.icon} focused={focused} />
              </View>
              <Text style={[styles.navLabel, focused && styles.navLabelActive]}>{item.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export default function ProtectedLayout() {
  const { isAuthenticated, isLoading } = useAuth();
  if (isLoading) return null;
  if (!isAuthenticated) return <Redirect href="/login" />;

  return (
    <View style={styles.root}>
      {/* Mantener una única instancia de sincronización automática. */}
      <AutoSyncRunner />
      <Tabs
        tabBar={(props) => <FloatingTabBar {...props} />}
        screenOptions={{
          headerShown: false,
          tabBarStyle: {
            position: "absolute",
            backgroundColor: "transparent",
            borderTopWidth: 0,
            elevation: 0,
          },
        }}
      >
        <Tabs.Screen name="index" options={{ title: "Explorar" }} />
        <Tabs.Screen name="scan/index" options={{ title: "Escanear" }} />
        <Tabs.Screen name="trekking/history" options={{ title: "Historial" }} />
        <Tabs.Screen name="trekking/prepare" options={{ href: null, headerShown: false }} />
        <Tabs.Screen name="guide/index" options={{ href: null, headerShown: false }} />
      </Tabs>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  tabPosition: {
    position: "absolute",
    left: 28,
    right: 28,
    alignItems: "center",
    zIndex: 20,
  },
  tabBar: {
    width: "100%",
    maxWidth: 350,
    height: 64,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    backgroundColor: C.surface,
    borderRadius: 32,
    borderWidth: 1,
    borderColor: C.border,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.16,
    shadowRadius: 12,
    elevation: 8,
  },
  navItem: {
    flex: 1,
    height: 54,
    alignItems: "center",
    justifyContent: "center",
    gap: 1,
  },
  circleBackground: { position: "absolute", top: 0, left: 0 },
  iconWrap: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  navLabel: { color: C.muted, fontSize: 10, fontWeight: "500" },
  navLabelActive: { color: C.white, fontWeight: "600" },
  scanButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
});
