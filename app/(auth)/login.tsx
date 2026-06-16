import { LinearGradient } from "expo-linear-gradient";
import { Link, router } from "expo-router";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "@/context/auth";

export default function LoginScreen() {
  const { login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showPass, setShowPass] = useState(false);
  const [emailFocused, setEmailFocused] = useState(false);
  const [passFocused, setPassFocused] = useState(false);

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(32)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, { toValue: 1, duration: 600, useNativeDriver: true }),
      Animated.timing(slideAnim, { toValue: 0, duration: 600, useNativeDriver: true }),
    ]).start();
  }, []);

  async function handleLogin() {
    if (!email.trim() || !password) {
      setError("Preencha e-mail e senha.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await login(email.trim().toLowerCase(), password);
      router.replace("/(tabs)");
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Erro ao entrar. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: "#080800" }}>
      <View style={styles.root}>
        <View style={styles.orbTopRight} />
        <View style={styles.orbBottomLeft} />

        <SafeAreaView style={styles.safe}>
          <KeyboardAvoidingView
            behavior={Platform.OS === "ios" ? "padding" : "height"}
            style={styles.kav}
          >
            <ScrollView
              contentContainerStyle={styles.scroll}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <TouchableOpacity style={styles.back} onPress={() => router.replace("/(auth)/welcome")}>
                <Text style={styles.backText}>← Voltar</Text>
              </TouchableOpacity>
              <Animated.View
                style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }}
              >
                <View style={styles.topSection}>
                  <View style={styles.headerRow}>
                    <View style={styles.headerAccent} />
                    <Text style={styles.header}>GOLD BANK</Text>
                  </View>
                  <Text style={styles.title}>Bem-vindo de volta</Text>
                  <Text style={styles.subtitle}>Entre na sua conta para continuar</Text>
                </View>

                <View style={styles.divider} />

                <View style={styles.form}>
                  <View style={styles.field}>
                    <Text style={styles.label}>E-mail</Text>
                    <View style={[styles.inputWrap, emailFocused && styles.inputWrapFocused]}>
                      <Text style={styles.inputIcon}>@</Text>
                      <TextInput
                        style={styles.input}
                        value={email}
                        onChangeText={setEmail}
                        placeholder="seu@email.com"
                        placeholderTextColor="#3A2F00"
                        keyboardType="email-address"
                        autoCapitalize="none"
                        autoCorrect={false}
                        autoComplete="email"
                        onFocus={() => setEmailFocused(true)}
                        onBlur={() => setEmailFocused(false)}
                      />
                    </View>
                  </View>

                  <View style={styles.field}>
                    <Text style={styles.label}>Senha</Text>
                    <View style={[styles.inputWrap, passFocused && styles.inputWrapFocused]}>
                      <Text style={styles.inputIcon}>—</Text>
                      <TextInput
                        style={[styles.input, { flex: 1 }]}
                        value={password}
                        onChangeText={setPassword}
                        placeholder="Mínimo 8 caracteres"
                        placeholderTextColor="#3A2F00"
                        secureTextEntry={!showPass}
                        autoComplete="password"
                        onFocus={() => setPassFocused(true)}
                        onBlur={() => setPassFocused(false)}
                      />
                      <TouchableOpacity
                        onPress={() => setShowPass(!showPass)}
                        style={styles.eyeBtn}
                      >
                        <Text style={styles.eyeText}>{showPass ? "○" : "◎"}</Text>
                      </TouchableOpacity>
                    </View>
                  </View>

                  {error && (
                    <View style={styles.errorBox}>
                      <Text style={styles.errorDot}>▸</Text>
                      <Text style={styles.errorText}>{error}</Text>
                    </View>
                  )}

                  <TouchableOpacity
                    onPress={handleLogin}
                    disabled={loading}
                    activeOpacity={0.85}
                    style={{ marginTop: 8 }}
                  >
                    <LinearGradient
                      colors={loading ? ["#5A4200", "#5A4200"] : ["#E8B422", "#C9960C", "#A87800"]}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={styles.btn}
                    >
                      {loading ? (
                        <ActivityIndicator color="#1A1300" />
                      ) : (
                        <>
                          <Text style={styles.btnText}>Entrar</Text>
                          <Text style={styles.btnArrow}>→</Text>
                        </>
                      )}
                    </LinearGradient>
                  </TouchableOpacity>
                </View>

                <View style={styles.footer}>
                  <View style={styles.footerLine} />
                  <View style={styles.footerInner}>
                    <Text style={styles.footerText}>Não tem conta?</Text>
                    <Link href="/(auth)/register" asChild>
                      <TouchableOpacity>
                        <Text style={styles.footerLink}>Criar conta</Text>
                      </TouchableOpacity>
                    </Link>
                  </View>
                  <View style={styles.footerLine} />
                </View>
              </Animated.View>
            </ScrollView>
          </KeyboardAvoidingView>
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
  orbTopRight: {
    position: "absolute",
    width: 300,
    height: 300,
    borderRadius: 150,
    backgroundColor: "#C9960C",
    opacity: 0.05,
    top: -100,
    right: -80,
  },
  orbBottomLeft: {
    position: "absolute",
    width: 240,
    height: 240,
    borderRadius: 120,
    backgroundColor: "#C9960C",
    opacity: 0.04,
    bottom: -60,
    left: -60,
  },
  safe: { flex: 1 },
  kav: { flex: 1 },
  scroll: { flexGrow: 1, paddingHorizontal: 24, paddingVertical: 16 },

  back: { marginBottom: 24 },
  backText: {
    fontFamily: "Inter_500Medium",
    fontSize: 13,
    color: "#6A5A30",
    letterSpacing: 0.3,
  },

  topSection: { gap: 8, marginBottom: 20 },
  headerRow: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 4 },
  headerAccent: {
    width: 3,
    height: 14,
    borderRadius: 2,
    backgroundColor: "#C9960C",
  },
  header: {
    fontFamily: "Inter_700Bold",
    fontSize: 12,
    color: "#C9960C",
    letterSpacing: 4,
  },
  title: {
    fontFamily: "Inter_700Bold",
    fontSize: 30,
    color: "#F5F0E8",
    letterSpacing: -0.5,
  },
  subtitle: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    color: "#6A5A30",
    marginTop: 2,
  },

  divider: {
    height: 1,
    backgroundColor: "#1A1500",
    marginBottom: 32,
  },

  form: { gap: 20 },
  field: { gap: 8 },
  label: {
    fontFamily: "Inter_500Medium",
    fontSize: 12,
    color: "#7A6A40",
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  inputWrap: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#0F0D00",
    borderWidth: 1,
    borderColor: "#2A2000",
    borderRadius: 14,
    paddingHorizontal: 16,
    gap: 10,
  },
  inputWrapFocused: {
    borderColor: "#C9960C",
    backgroundColor: "#110F00",
  },
  inputIcon: {
    fontFamily: "Inter_400Regular",
    fontSize: 16,
    color: "#4A3A10",
  },
  input: {
    flex: 1,
    paddingVertical: 15,
    fontFamily: "Inter_400Regular",
    fontSize: 15,
    color: "#F5F0E8",
  },
  eyeBtn: { paddingLeft: 8, paddingVertical: 4 },
  eyeText: {
    fontSize: 14,
    color: "#6A5A30",
  },

  errorBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    backgroundColor: "#1A0505",
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: "#4A0F0F",
  },
  errorDot: {
    fontFamily: "Inter_700Bold",
    fontSize: 12,
    color: "#C94A4A",
    marginTop: 1,
  },
  errorText: {
    flex: 1,
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    color: "#C94A4A",
    lineHeight: 18,
  },

  btn: {
    borderRadius: 16,
    paddingVertical: 17,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    shadowColor: "#C9960C",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 14,
    elevation: 10,
  },
  btnText: {
    fontFamily: "Inter_700Bold",
    fontSize: 16,
    color: "#1A1300",
    letterSpacing: 0.3,
  },
  btnArrow: {
    fontFamily: "Inter_700Bold",
    fontSize: 18,
    color: "#1A1300",
  },

  footer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: 24,
    paddingBottom: 16,
  },
  footerLine: {
    flex: 1,
    height: 1,
    backgroundColor: "#1A1500",
  },
  footerInner: {
    flexDirection: "row",
    gap: 6,
    alignItems: "center",
  },
  footerText: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    color: "#4A3A20",
  },
  footerLink: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 13,
    color: "#C9960C",
  },
});
