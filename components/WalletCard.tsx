import { LinearGradient } from "expo-linear-gradient";
import React, { useEffect, useRef } from "react";
import {
  ActivityIndicator,
  Animated,
  Image,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { formatBRL } from "@/utils/formatters";

interface WalletCardProps {
  balance: number;
  availableBalance?: number;
  userName?: string;
  isLoading?: boolean;
}

export function WalletCard({
  balance,
  availableBalance,
  userName,
  isLoading,
}: WalletCardProps) {
  const shimmer = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(shimmer, {
          toValue: 1,
          duration: 2800,
          useNativeDriver: true,
        }),
        Animated.timing(shimmer, {
          toValue: 0,
          duration: 2800,
          useNativeDriver: true,
        }),
      ])
    ).start();
  }, []);

  const shimmerOpacity = shimmer.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0.08, 0.18, 0.08],
  });

  return (
    <View style={styles.wrapper}>
      <View style={styles.glow} />

      <LinearGradient
        colors={["#3D2000", "#8B6200", "#C9960C", "#E8B422", "#C9960C", "#7A5500"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.card}
      >
        <View style={styles.circleTopRight} />
        <View style={styles.circleBottomLeft} />

        <Animated.View style={[styles.shimmerOverlay, { opacity: shimmerOpacity }]} />

        <View style={styles.decorLine} />

        <View style={styles.header}>
          <View style={styles.logoRow}>
            <Image
              source={require("@/assets/images/icon2.png")}
              style={styles.logo}
              resizeMode="contain"
            />
            <Text style={styles.bankName}>GOLD BANK</Text>
          </View>
          <View style={styles.badgeRow}>
            <View style={styles.badge}>
              <Text style={styles.badgeText}>WALLET</Text>
            </View>
          </View>
        </View>

        <View style={styles.chipRow}>
          <View style={styles.chip}>
            <LinearGradient
              colors={["#D4A017", "#F5D06A", "#B8860B"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.chipGradient}
            >
              <View style={styles.chipLines}>
                <View style={styles.chipLineH} />
                <View style={styles.chipLineH} />
                <View style={styles.chipLineV} />
              </View>
            </LinearGradient>
          </View>
        </View>

        <View style={styles.balanceSection}>
          {isLoading ? (
            <ActivityIndicator color="rgba(26,19,0,0.7)" />
          ) : (
            <>
              <Text style={styles.balanceLabel}>Saldo disponível</Text>
              <Text style={styles.balance} numberOfLines={1} adjustsFontSizeToFit>
                {formatBRL(availableBalance ?? balance)}
              </Text>
            </>
          )}
        </View>

        <View style={styles.footer}>
          <View>
            <Text style={styles.footerLabel}>TITULAR</Text>
            <Text style={styles.userName} numberOfLines={1}>
              {userName?.toUpperCase() ?? "CLIENTE"}
            </Text>
          </View>
          <View style={styles.contactless}>
            <View style={[styles.arc, { width: 10, height: 10 }]} />
            <View style={[styles.arc, { width: 16, height: 16 }]} />
            <View style={[styles.arc, { width: 22, height: 22 }]} />
          </View>
        </View>
      </LinearGradient>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    marginHorizontal: 16,
    marginVertical: 8,
  },
  glow: {
    position: "absolute",
    top: 10,
    left: 20,
    right: 20,
    bottom: -10,
    borderRadius: 22,
    backgroundColor: "#C9960C",
    opacity: 0.25,
    shadowColor: "#C9960C",
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 1,
    shadowRadius: 30,
    elevation: 0,
  },
  card: {
    borderRadius: 22,
    padding: 22,
    height: 210,
    justifyContent: "space-between",
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.5,
    shadowRadius: 20,
    elevation: 16,
  },
  circleTopRight: {
    position: "absolute",
    width: 200,
    height: 200,
    borderRadius: 100,
    borderWidth: 30,
    borderColor: "rgba(255,255,255,0.06)",
    top: -80,
    right: -60,
  },
  circleBottomLeft: {
    position: "absolute",
    width: 160,
    height: 160,
    borderRadius: 80,
    borderWidth: 25,
    borderColor: "rgba(255,255,255,0.05)",
    bottom: -70,
    left: -50,
  },
  shimmerOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "#FFF8DC",
  },
  decorLine: {
    position: "absolute",
    top: 72,
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: "rgba(255,255,255,0.1)",
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  logoRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  logo: {
    width: 45,
    height: 45,
    borderRadius: 6,
    opacity: 0.9,
  },
  bankName: {
    fontFamily: "Inter_700Bold",
    fontSize: 13,
    color: "rgba(26,19,0,0.9)",
    letterSpacing: 3,
  },
  badgeRow: {
    alignItems: "flex-end",
  },
  badge: {
    borderWidth: 1,
    borderColor: "rgba(26,19,0,0.3)",
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  badgeText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 9,
    color: "rgba(26,19,0,0.7)",
    letterSpacing: 2,
  },
  chipRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  chip: {
    width: 40,
    height: 30,
    borderRadius: 6,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 4,
  },
  chipGradient: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  chipLines: {
    width: "100%",
    height: "100%",
    justifyContent: "space-around",
    alignItems: "center",
    paddingVertical: 5,
  },
  chipLineH: {
    width: "70%",
    height: 1,
    backgroundColor: "rgba(100,70,0,0.5)",
  },
  chipLineV: {
    position: "absolute",
    width: 1,
    height: "70%",
    backgroundColor: "rgba(100,70,0,0.5)",
  },
  balanceSection: {
    gap: 2,
  },
  balanceLabel: {
    fontFamily: "Inter_400Regular",
    fontSize: 11,
    color: "rgba(26,19,0,0.6)",
    letterSpacing: 0.5,
  },
  balance: {
    fontFamily: "Inter_700Bold",
    fontSize: 30,
    color: "#1A1300",
    letterSpacing: -0.5,
  },
  footer: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
  },
  footerLabel: {
    fontFamily: "Inter_400Regular",
    fontSize: 9,
    color: "rgba(26,19,0,0.5)",
    letterSpacing: 1.5,
    marginBottom: 2,
  },
  userName: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 12,
    color: "rgba(26,19,0,0.85)",
    letterSpacing: 1,
    maxWidth: 200,
  },
  contactless: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  arc: {
    borderWidth: 1.5,
    borderColor: "rgba(26,19,0,0.4)",
    borderRadius: 50,
    borderLeftColor: "transparent",
    borderBottomColor: "transparent",
    transform: [{ rotate: "45deg" }],
  },
});
