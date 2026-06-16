import { LinearGradient } from "expo-linear-gradient";
import { Link } from "expo-router";
import React, { useEffect, useRef } from "react";
import {
  Animated,
  Image,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export default function WelcomeScreen() {
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(40)).current;
  const cardAnim = useRef(new Animated.Value(60)).current;
  const cardOpacity = useRef(new Animated.Value(0)).current;
  const btnAnim = useRef(new Animated.Value(30)).current;
  const btnOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.sequence([
      Animated.parallel([
        Animated.timing(fadeAnim, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(slideAnim, { toValue: 0, duration: 700, useNativeDriver: true }),
      ]),
      Animated.parallel([
        Animated.timing(cardOpacity, { toValue: 1, duration: 600, useNativeDriver: true }),
        Animated.timing(cardAnim, { toValue: 0, duration: 600, useNativeDriver: true }),
      ]),
      Animated.parallel([
        Animated.timing(btnOpacity, { toValue: 1, duration: 500, useNativeDriver: true }),
        Animated.timing(btnAnim, { toValue: 0, duration: 500, useNativeDriver: true }),
      ]),
    ]).start();
  }, []);

  return (
    <View style={{ flex: 1, backgroundColor: "#080800" }}>
      <View style={styles.root}>
        <View style={styles.orbTopRight} />
        <View style={styles.orbBottomLeft} />
        <View style={styles.orbCenter} />

        <View style={[styles.decorLineH, { top: "30%" }]} />
        <View style={[styles.decorLineH, { top: "32%", opacity: 0.04 }]} />

        <SafeAreaView style={styles.safe}>
          <ScrollView
            contentContainerStyle={styles.container}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >

            <Animated.View
              style={[
                styles.logoSection,
                { opacity: fadeAnim, transform: [{ translateY: slideAnim }] },
              ]}
            >
              <View style={styles.iconWrapper}>
                <Image
                  source={require("@/assets/images/icon.png")}
                  style={[styles.icon, { marginTop: -6, marginLeft: 2 }]}
                  resizeMode="contain"
                />
                <View style={styles.iconRing} />
              </View>

              <View style={styles.titleRow}>
                <Text style={styles.title}>GOLD</Text>
                <Text style={styles.titleAccent}> BANK</Text>
              </View>

              <View style={styles.subtitleRow}>
                <View style={styles.subtitleLine} />
                <Text style={styles.subtitle}>GLOBAL CASH</Text>
                <View style={styles.subtitleLine} />
              </View>
            </Animated.View>

            <Animated.View
              style={[
                styles.miniCardWrapper,
                { opacity: cardOpacity, transform: [{ translateY: cardAnim }] },
              ]}
            >
              <LinearGradient
                colors={["#3D2000", "#8B6200", "#C9960C", "#E8B422", "#9A6A00"]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.miniCard}
              >
                <View style={styles.miniCircle1} />
                <View style={styles.miniCircle2} />

                <View style={styles.miniCardTop}>
                  <Text style={styles.miniCardBank}>GOLD BANK</Text>
                  <Text style={styles.miniCardWallet}>WALLET</Text>
                </View>

                <View style={styles.miniChip}>
                  <LinearGradient
                    colors={["#D4A017", "#F5D06A", "#B8860B"]}
                    style={styles.miniChipGradient}
                  />
                </View>

                <View style={styles.miniCardBottom}>
                  <View>
                    <Text style={styles.miniLabel}>TITULAR</Text>
                    <Text style={styles.miniName}>SEU NOME AQUI</Text>
                  </View>
                  <Text style={styles.miniHex}>⬡</Text>
                </View>
              </LinearGradient>
              <View style={styles.miniCardGlow} />
            </Animated.View>

            <Animated.View
              style={[
                styles.taglineSection,
                { opacity: cardOpacity, transform: [{ translateY: cardAnim }] },
              ]}
            >
              <Text style={styles.tagline}>
                Sua riqueza.{" "}
                <Text style={styles.taglineGold}>Seus ativos.</Text>
              </Text>
              <Text style={styles.tagline}>Tudo em um só lugar.</Text>
              <Text style={styles.description}>
                Banco digital, cripto e carteira integrados com o Open Finance brasileiro.
              </Text>

              <View style={styles.featuresRow}>
                {[" Carteira", " Cripto", " PIX"].map((f) => (
                  <View key={f} style={styles.featurePill}>
                    <Text style={styles.featureText}>{f}</Text>
                  </View>
                ))}
              </View>
            </Animated.View>

            <Animated.View
              style={[
                styles.actions,
                { opacity: btnOpacity, transform: [{ translateY: btnAnim }] },
              ]}
            >
              <Link href="/(auth)/login" asChild>
                <TouchableOpacity activeOpacity={0.85}>
                  <LinearGradient
                    colors={["#E8B422", "#C9960C", "#A87800"]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.primaryBtn}
                  >
                    <Text style={styles.primaryBtnText}>Entrar na conta</Text>
                    <Text style={styles.primaryBtnArrow}>→</Text>
                  </LinearGradient>
                </TouchableOpacity>
              </Link>

              <Link href="/(auth)/register" asChild>
                <TouchableOpacity style={styles.secondaryBtn} activeOpacity={0.85}>
                  <Text style={styles.secondaryBtnText}>Criar conta gratuita</Text>
                </TouchableOpacity>
              </Link>

              <Text style={styles.legal}>
                Ao continuar, você concorda com nossos{" "}
                <Text style={styles.legalLink}>Termos de Uso</Text>
                {" "}e{" "}
                <Text style={styles.legalLink}>Política de Privacidade</Text>.
              </Text>
            </Animated.View>

          </ScrollView>
        </SafeAreaView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#080800",
    ...Platform.select({ web: { minHeight: "100vh" as any } }),
  },
  safe: { flex: 1 },
  container: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingVertical: 8,
    justifyContent: "space-between",
  },
  orbTopRight: {
    position: "absolute",
    width: 320,
    height: 320,
    borderRadius: 160,
    backgroundColor: "#C9960C",
    opacity: 0.06,
    top: -100,
    right: -100,
  },
  orbBottomLeft: {
    position: "absolute",
    width: 280,
    height: 280,
    borderRadius: 140,
    backgroundColor: "#C9960C",
    opacity: 0.05,
    bottom: -80,
    left: -80,
  },
  orbCenter: {
    position: "absolute",
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: "#8B6200",
    opacity: 0.04,
    top: "38%",
    alignSelf: "center",
  },
  decorLineH: {
    position: "absolute",
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: "#C9960C",
    opacity: 0.07,
  },
  logoSection: { alignItems: "center", marginTop: 32, gap: 10 },
  iconWrapper: {
    width: 115,
    height: 105,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 4,
  },
  icon: { width: 70, height: 70, zIndex: 2 },
  iconFallback: { fontSize: 40, color: "#C9960C" },
  iconRing: {
    position: "absolute",
    width: 90,
    height: 90,
    borderRadius: 45,
    borderWidth: 1,
    borderColor: "#C9960C",
    opacity: 0.3,
  },
  titleRow: { flexDirection: "row", alignItems: "baseline" },
  title: {
    fontFamily: "Inter_700Bold",
    fontSize: 38,
    color: "#F5F0E8",
    letterSpacing: 6,
  },
  titleAccent: {
    fontFamily: "Inter_700Bold",
    fontSize: 38,
    color: "#C9960C",
    letterSpacing: 6,
  },
  subtitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  subtitleLine: {
    flex: 1,
    height: 1,
    backgroundColor: "#3A2F00",
  },
  subtitle: {
    fontFamily: "Inter_400Regular",
    fontSize: 11,
    color: "#7A6A30",
    letterSpacing: 4,
  },
  miniCardWrapper: { marginHorizontal: 8 },
  miniCard: {
    borderRadius: 18,
    padding: 18,
    height: 160,
    justifyContent: "space-between",
    overflow: "hidden",
  },
  miniCircle1: {
    position: "absolute",
    width: 160,
    height: 160,
    borderRadius: 80,
    borderWidth: 24,
    borderColor: "rgba(255,255,255,0.06)",
    top: -60,
    right: -40,
  },
  miniCircle2: {
    position: "absolute",
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 18,
    borderColor: "rgba(255,255,255,0.05)",
    bottom: -50,
    left: -30,
  },
  miniCardTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  miniCardBank: {
    fontFamily: "Inter_700Bold",
    fontSize: 12,
    color: "rgba(26,19,0,0.85)",
    letterSpacing: 2.5,
  },
  miniCardWallet: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 9,
    color: "rgba(26,19,0,0.6)",
    letterSpacing: 2,
    borderWidth: 1,
    borderColor: "rgba(26,19,0,0.25)",
    borderRadius: 3,
    paddingHorizontal: 5,
    paddingVertical: 2,
  },
  miniChip: {
    width: 34,
    height: 26,
    borderRadius: 5,
    overflow: "hidden",
  },
  miniChipGradient: { flex: 1 },
  miniCardBottom: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
  },
  miniLabel: {
    fontFamily: "Inter_400Regular",
    fontSize: 8,
    color: "rgba(26,19,0,0.5)",
    letterSpacing: 1.5,
    marginBottom: 2,
  },
  miniName: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    color: "rgba(26,19,0,0.8)",
    letterSpacing: 1,
  },
  miniHex: { fontSize: 20, color: "rgba(26,19,0,0.4)" },
  miniCardGlow: {
    position: "absolute",
    bottom: -12,
    left: 30,
    right: 30,
    height: 20,
    backgroundColor: "#C9960C",
    opacity: 0.2,
    borderRadius: 10,
    shadowColor: "#C9960C",
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 1,
    shadowRadius: 20,
    elevation: 0,
  },
  taglineSection: { gap: 8, alignItems: "center" },
  tagline: {
    fontFamily: "Inter_700Bold",
    fontSize: 24,
    color: "#F5F0E8",
    lineHeight: 32,
    textAlign: "center",
  },
  taglineGold: { color: "#C9960C" },
  description: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    color: "#7A6A40",
    textAlign: "center",
    lineHeight: 20,
    paddingHorizontal: 8,
  },
  featuresRow: { flexDirection: "row", gap: 8, marginTop: 4 },
  featurePill: {
    borderWidth: 1,
    borderColor: "#2A2000",
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: "rgba(201,150,12,0.06)",
  },
  featureText: {
    fontFamily: "Inter_500Medium",
    fontSize: 12,
    color: "#9A8050",
  },
  actions: { gap: 10, paddingBottom: 4 },
  primaryBtn: {
    borderRadius: 16,
    paddingVertical: 17,
    paddingHorizontal: 24,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    shadowColor: "#C9960C",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.4,
    shadowRadius: 14,
    elevation: 10,
  },
  primaryBtnText: {
    fontFamily: "Inter_700Bold",
    fontSize: 16,
    color: "#1A1300",
    letterSpacing: 0.3,
  },
  primaryBtnArrow: {
    fontFamily: "Inter_700Bold",
    fontSize: 18,
    color: "#1A1300",
  },
  secondaryBtn: {
    borderRadius: 16,
    paddingVertical: 17,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#2A2000",
    backgroundColor: "rgba(201,150,12,0.04)",
  },
  secondaryBtnText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 16,
    color: "#C9960C",
  },
  legal: {
    fontFamily: "Inter_400Regular",
    fontSize: 11,
    color: "#4A4020",
    textAlign: "center",
    lineHeight: 16,
    paddingTop: 4,
  },
  legalLink: {
    color: "#7A6030",
    textDecorationLine: "underline",
  },
});
