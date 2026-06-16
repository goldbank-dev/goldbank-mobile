import { LinearGradient } from "expo-linear-gradient";
import { Link, router } from "expo-router";
import React, { useState } from "react";
import {
  ActivityIndicator,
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

type Field = {
  key: string;
  label: string;
  placeholder: string;
  keyboardType?: "default" | "email-address" | "numeric" | "phone-pad";
  autoCapitalize?: "none" | "words" | "sentences";
  secure?: boolean;
  autoComplete?: "email" | "name" | "postal-code" | "tel" | "password" | "off";
};

const FIELDS: Field[] = [
  { key: "name", label: "Nome completo", placeholder: "João da Silva", autoCapitalize: "words", autoComplete: "name" },
  { key: "email", label: "E-mail", placeholder: "joao@email.com", keyboardType: "email-address", autoCapitalize: "none", autoComplete: "email" },
  { key: "cpfCnpj", label: "CPF ou CNPJ", placeholder: "000.000.000-00", keyboardType: "numeric", autoComplete: "off" },
  { key: "phone", label: "Telefone", placeholder: "(11) 99999-9999", keyboardType: "phone-pad", autoComplete: "tel" },
  { key: "birthDate", label: "Data de nascimento", placeholder: "AAAA-MM-DD", autoComplete: "off" },
  { key: "postalCode", label: "CEP", placeholder: "00000-000", keyboardType: "numeric", autoComplete: "postal-code" },
  { key: "address", label: "Endereço (rua)", placeholder: "Rua das Flores", autoCapitalize: "words", autoComplete: "off" },
  { key: "addressNumber", label: "Número", placeholder: "100", keyboardType: "numeric", autoComplete: "off" },
  { key: "complement", label: "Complemento (opcional)", placeholder: "Apto 42", autoCapitalize: "words", autoComplete: "off" },
  { key: "neighborhood", label: "Bairro", placeholder: "Centro", autoCapitalize: "words", autoComplete: "off" },
  { key: "password", label: "Senha", placeholder: "Mínimo 8 caracteres", secure: true, autoComplete: "password" },
];

const ADDRESS_FIELDS = ["address", "neighborhood"];

export default function RegisterScreen() {
  const { register } = useAuth();
  const [form, setForm] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [focusedKey, setFocusedKey] = useState<string | null>(null);
  const [cepLoading, setCepLoading] = useState(false);
  const [showPass, setShowPass] = useState(false);

  function setValue(key: string, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleCepChange(value: string) {
    setValue("postalCode", value);
    const digits = value.replace(/\D/g, "");
    if (digits.length === 8) {
      setCepLoading(true);
      try {
        const res = await fetch(`https://viacep.com.br/ws/${digits}/json/`);
        const data = await res.json();
        if (!data.erro) {
          setForm((prev) => ({
            ...prev,
            address: data.logradouro ?? prev.address,
            neighborhood: data.bairro ?? prev.neighborhood,
          }));
        }
      } catch {
      } finally {
        setCepLoading(false);
      }
    }
  }

  async function handleRegister() {
    const required = ["name", "email", "cpfCnpj", "phone", "birthDate", "address", "addressNumber", "neighborhood", "postalCode", "password"];
    for (const k of required) {
      if (!form[k]?.trim()) {
        setError(`Campo obrigatório: ${FIELDS.find((f) => f.key === k)?.label ?? k}`);
        return;
      }
    }
    setError(null);
    setLoading(true);
    try {
      await register({
        name: form.name,
        email: form.email.toLowerCase().trim(),
        cpfCnpj: form.cpfCnpj.replace(/\D/g, ""),
        phone: form.phone.replace(/\D/g, ""),
        birthDate: form.birthDate,
        address: form.address,
        addressNumber: form.addressNumber,
        complement: form.complement ?? "",
        neighborhood: form.neighborhood,
        postalCode: form.postalCode.replace(/\D/g, ""),
        password: form.password,
      });
      router.replace("/(tabs)");
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Erro ao criar conta.");
    } finally {
      setLoading(false);
    }
  }

  const sections = [
    { title: "Dados pessoais", keys: ["name", "email", "cpfCnpj", "phone", "birthDate"] },
    { title: "Endereço", keys: ["postalCode", "address", "addressNumber", "complement", "neighborhood"] },
    { title: "Segurança", keys: ["password"] },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: "#080800" }}>
      <View style={styles.root}>
        <View style={styles.orbTopRight} />
        <View style={styles.orbBottomLeft} />

        <SafeAreaView style={styles.safe}>
          <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.kav}>
            <ScrollView
              contentContainerStyle={styles.scroll}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <TouchableOpacity style={styles.back} onPress={() => router.replace("/(auth)/welcome")}>
                <Text style={styles.backText}>← Voltar</Text>
              </TouchableOpacity>

              <View style={styles.topSection}>
                <View style={styles.headerRow}>
                  <View style={styles.headerAccent} />
                  <Text style={styles.header}>GOLD BANK</Text>
                </View>
                <Text style={styles.title}>Criar conta</Text>
                <Text style={styles.subtitle}>Preencha os dados para abrir sua conta digital</Text>
              </View>

              <View style={styles.divider} />

              {sections.map((section) => (
                <View key={section.title} style={styles.section}>
                  <View style={styles.sectionHeader}>
                    <Text style={styles.sectionTitle}>{section.title}</Text>
                    <View style={styles.sectionLine} />
                  </View>

                  <View style={styles.form}>
                    {FIELDS.filter((f) => section.keys.includes(f.key)).map((f) => {
                      const isFocused = focusedKey === f.key;
                      const isAutoFilled = ADDRESS_FIELDS.includes(f.key) && !!form[f.key];

                      return (
                        <View key={f.key} style={styles.field}>
                          <View style={styles.labelRow}>
                            <Text style={styles.label}>{f.label}</Text>
                            {f.key === "postalCode" && cepLoading && (
                              <ActivityIndicator size="small" color="#C9960C" />
                            )}
                            {isAutoFilled && !cepLoading && (
                              <Text style={styles.autoTag}>preenchido</Text>
                            )}
                          </View>

                          <View style={[
                            styles.inputWrap,
                            isFocused && styles.inputWrapFocused,
                            isAutoFilled && styles.inputWrapAuto,
                          ]}>
                            <TextInput
                              style={[styles.input, f.secure && { flex: 1 }]}
                              value={form[f.key] ?? ""}
                              onChangeText={(v) =>
                                f.key === "postalCode" ? handleCepChange(v) : setValue(f.key, v)
                              }
                              placeholder={f.placeholder}
                              placeholderTextColor="#2A2000"
                              keyboardType={f.keyboardType ?? "default"}
                              autoCapitalize={f.autoCapitalize ?? "sentences"}
                              secureTextEntry={f.secure ? !showPass : false}
                              autoComplete={f.autoComplete ?? "off"}
                              autoCorrect={false}
                              onFocus={() => setFocusedKey(f.key)}
                              onBlur={() => setFocusedKey(null)}
                            />
                            {f.secure && (
                              <TouchableOpacity
                                onPress={() => setShowPass(!showPass)}
                                style={styles.eyeBtn}
                              >
                                <Text style={styles.eyeText}>{showPass ? "○" : "◎"}</Text>
                              </TouchableOpacity>
                            )}
                          </View>
                        </View>
                      );
                    })}
                  </View>
                </View>
              ))}

              {error && (
                <View style={styles.errorBox}>
                  <Text style={styles.errorDot}>▸</Text>
                  <Text style={styles.errorText}>{error}</Text>
                </View>
              )}

              <TouchableOpacity
                onPress={handleRegister}
                disabled={loading}
                activeOpacity={0.85}
                style={{ marginTop: 24 }}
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
                      <Text style={styles.btnText}>Criar minha conta</Text>
                      <Text style={styles.btnArrow}>→</Text>
                    </>
                  )}
                </LinearGradient>
              </TouchableOpacity>

              <View style={styles.footer}>
                <View style={styles.footerLine} />
                <View style={styles.footerInner}>
                  <Text style={styles.footerText}>Já tem conta?</Text>
                  <Link href="/(auth)/login" asChild>
                    <TouchableOpacity>
                      <Text style={styles.footerLink}>Entrar</Text>
                    </TouchableOpacity>
                  </Link>
                </View>
                <View style={styles.footerLine} />
              </View>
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
    top: -80,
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

  back: { marginBottom: 36 },
  backText: { fontFamily: "Inter_500Medium", fontSize: 13, color: "#6A5A30", letterSpacing: 0.3 },

  topSection: { gap: 8, marginBottom: 28 },
  headerRow: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 4 },
  headerAccent: { width: 3, height: 14, borderRadius: 2, backgroundColor: "#C9960C" },
  header: { fontFamily: "Inter_700Bold", fontSize: 12, color: "#C9960C", letterSpacing: 4 },
  title: { fontFamily: "Inter_700Bold", fontSize: 30, color: "#F5F0E8", letterSpacing: -0.5 },
  subtitle: { fontFamily: "Inter_400Regular", fontSize: 14, color: "#6A5A30", marginTop: 2 },

  divider: { height: 1, backgroundColor: "#1A1500", marginBottom: 28 },

  section: { marginBottom: 28 },
  sectionHeader: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 16 },
  sectionTitle: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    color: "#C9960C",
    letterSpacing: 2,
    textTransform: "uppercase",
  },
  sectionLine: { flex: 1, height: 1, backgroundColor: "#1A1500" },

  form: { gap: 16 },
  field: { gap: 8 },
  labelRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  label: {
    fontFamily: "Inter_500Medium",
    fontSize: 12,
    color: "#7A6A40",
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  autoTag: {
    fontFamily: "Inter_400Regular",
    fontSize: 10,
    color: "#6A9A50",
    letterSpacing: 0.5,
    borderWidth: 1,
    borderColor: "#2A4A20",
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  inputWrap: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#0F0D00",
    borderWidth: 1,
    borderColor: "#2A2000",
    borderRadius: 14,
    paddingHorizontal: 16,
  },
  inputWrapFocused: { borderColor: "#C9960C", backgroundColor: "#110F00" },
  inputWrapAuto: { borderColor: "#2A4A20" },
  input: {
    flex: 1,
    paddingVertical: 15,
    fontFamily: "Inter_400Regular",
    fontSize: 15,
    color: "#F5F0E8",
  },
  eyeBtn: { paddingLeft: 8, paddingVertical: 4 },
  eyeText: { fontSize: 14, color: "#6A5A30" },

  errorBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    backgroundColor: "#1A0505",
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: "#4A0F0F",
    marginTop: 4,
  },
  errorDot: { fontFamily: "Inter_700Bold", fontSize: 12, color: "#C94A4A", marginTop: 1 },
  errorText: { flex: 1, fontFamily: "Inter_400Regular", fontSize: 13, color: "#C94A4A", lineHeight: 18 },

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
  btnText: { fontFamily: "Inter_700Bold", fontSize: 16, color: "#1A1300", letterSpacing: 0.3 },
  btnArrow: { fontFamily: "Inter_700Bold", fontSize: 18, color: "#1A1300" },

  footer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: 32,
    paddingBottom: 32,
  },
  footerLine: { flex: 1, height: 1, backgroundColor: "#1A1500" },
  footerInner: { flexDirection: "row", gap: 6, alignItems: "center" },
  footerText: { fontFamily: "Inter_400Regular", fontSize: 13, color: "#4A3A20" },
  footerLink: { fontFamily: "Inter_600SemiBold", fontSize: 13, color: "#C9960C" },
});
