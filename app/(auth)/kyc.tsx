import { router } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "@/context/auth";
import { useColors } from "@/hooks/useColors";
import { useGetKYCStatus, useSubmitKYC, type KYCStatus } from "@/services";

const STATUS_CONFIG: Record<KYCStatus, { label: string; color: string; icon: string; desc: string }> = {
  NOT_STARTED: { label: "Não iniciado", color: "#6A5A30", icon: "○", desc: "Envie seus documentos para verificar sua identidade." },
  PENDING:     { label: "Em análise",   color: "#C9960C", icon: "◷", desc: "Seus documentos foram enviados e estão sendo analisados. Isso pode levar até 24h." },
  APPROVED:    { label: "Aprovado",     color: "#6ABF70", icon: "✓", desc: "Sua identidade foi verificada com sucesso!" },
  REJECTED:    { label: "Reprovado",    color: "#C96A6A", icon: "✕", desc: "Seus documentos foram reprovados. Por favor, envie novamente com fotos nítidas e válidas." },
};

type DocType = "front" | "back" | "selfie";

interface DocState {
  uri: string | null;
  base64: string | null;
}

export default function KYCScreen() {
  const colors = useColors();
  const { user } = useAuth();

  const { data: kycData, isLoading: statusLoading } = useGetKYCStatus();
  const submitKYC = useSubmitKYC();

  const [docs, setDocs] = useState<Record<DocType, DocState>>({
    front:  { uri: null, base64: null },
    back:   { uri: null, base64: null },
    selfie: { uri: null, base64: null },
  });

  const kycStatus: KYCStatus = kycData?.kycStatus ?? user?.kycStatus ?? "NOT_STARTED";
  const statusCfg = STATUS_CONFIG[kycStatus];
  const canResubmit = kycStatus === "NOT_STARTED" || kycStatus === "REJECTED";

  async function pickImage(type: DocType) {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert("Permissão necessária", "Permita o acesso à galeria para continuar.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: type === "selfie" ? [1, 1] : [4, 3],
      quality: 0.65,
      base64: true,
    });
    if (!result.canceled && result.assets[0].base64) {
      setDocs(prev => ({
        ...prev,
        [type]: { uri: result.assets[0].uri, base64: result.assets[0].base64 ?? null },
      }));
    }
  }

  async function handleSubmit() {
    if (!docs.front.base64 || !docs.back.base64 || !docs.selfie.base64) {
      Alert.alert("Documentação incompleta", "Envie a frente, o verso e a selfie antes de continuar.");
      return;
    }
    try {
      const result = await submitKYC.mutateAsync({
        frontBase64: docs.front.base64,
        backBase64:  docs.back.base64,
        selfieBase64: docs.selfie.base64,
      });
      Alert.alert("Enviado!", result.message ?? "Documentos enviados para análise.");
    } catch (err: any) {
      Alert.alert("Erro", err?.response?.data?.error || err?.message || "Erro ao enviar documentos.");
    }
  }

  const UPLOAD_ITEMS: Array<{ label: string; sub: string; type: DocType }> = [
    { label: "Frente do documento", sub: "RG ou CNH – frente visível", type: "front" },
    { label: "Verso do documento",  sub: "RG ou CNH – verso visível", type: "back" },
    { label: "Selfie com documento", sub: "Segure o documento próximo ao rosto", type: "selfie" },
  ];

  return (
    <View style={styles.root}>
      <View style={styles.orbTopRight} />
      <View style={styles.orbBottomLeft} />

      <SafeAreaView style={styles.safe} edges={["top"]}>
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>

          {/* Header */}
          <TouchableOpacity style={styles.backRow} onPress={() => router.back()}>
            <Text style={styles.backArrow}>←</Text>
            <Text style={styles.backText}>Voltar</Text>
          </TouchableOpacity>

          <View style={styles.titleRow}>
            <View style={styles.headerAccent} />
            <View>
              <Text style={styles.headerSub}>Conta</Text>
              <Text style={styles.title}>Verificação KYC</Text>
            </View>
          </View>

          <View style={styles.headerDivider} />

          {/* Status card */}
          {statusLoading ? (
            <ActivityIndicator color={colors.gold600} style={{ marginTop: 24 }} />
          ) : (
            <View style={[styles.statusCard, { borderColor: statusCfg.color + "44" }]}>
              <View style={styles.statusTop}>
                <Text style={[styles.statusIcon, { color: statusCfg.color }]}>{statusCfg.icon}</Text>
                <View style={styles.statusInfo}>
                  <Text style={[styles.statusLabel, { color: statusCfg.color }]}>{statusCfg.label}</Text>
                  {user?.kycSubmittedAt && kycStatus !== "NOT_STARTED" && (
                    <Text style={styles.statusDate}>
                      Enviado em {new Date(user.kycSubmittedAt).toLocaleDateString("pt-BR")}
                    </Text>
                  )}
                </View>
              </View>
              <Text style={styles.statusDesc}>{statusCfg.desc}</Text>
            </View>
          )}

          {/* Approved — done */}
          {kycStatus === "APPROVED" && (
            <View style={styles.approvedBox}>
              <Text style={styles.approvedIcon}>✓</Text>
              <Text style={styles.approvedTitle}>Identidade Verificada</Text>
              <Text style={styles.approvedSub}>
                Você tem acesso completo a todas as funcionalidades do GOLD BANK.
              </Text>
              <TouchableOpacity style={styles.doneBtn} onPress={() => router.replace("/(tabs)/profile")}>
                <Text style={styles.doneBtnText}>Ir para o Perfil</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Pending — waiting */}
          {kycStatus === "PENDING" && (
            <View style={styles.pendingBox}>
              <ActivityIndicator color={colors.gold600} size="large" />
              <Text style={styles.pendingTitle}>Análise em andamento</Text>
              <Text style={styles.pendingSub}>
                Nossa equipe está revisando seus documentos.{"\n"}
                Você será notificado quando a verificação for concluída.
              </Text>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => router.replace("/(tabs)/profile")}>
                <Text style={styles.cancelText}>Voltar ao Perfil</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Form — NOT_STARTED or REJECTED */}
          {canResubmit && (
            <>
              <View style={styles.infoBox}>
                <Text style={styles.infoTitle}>O que você precisa</Text>
                <Text style={styles.infoItem}>• RG ou CNH (frente e verso)</Text>
                <Text style={styles.infoItem}>• Selfie segurando o documento</Text>
                <Text style={styles.infoItem}>• Fotos nítidas e sem reflexo</Text>
                <Text style={styles.infoItem}>• Documento dentro do prazo de validade</Text>
              </View>

              <View style={styles.uploadsGrid}>
                {UPLOAD_ITEMS.map(item => (
                  <TouchableOpacity
                    key={item.type}
                    style={[
                      styles.uploadBox,
                      docs[item.type].uri ? styles.uploadBoxFilled : styles.uploadBoxEmpty,
                    ]}
                    onPress={() => pickImage(item.type)}
                    activeOpacity={0.8}
                  >
                    {docs[item.type].uri ? (
                      <>
                        <Image source={{ uri: docs[item.type].uri! }} style={styles.preview} />
                        <View style={styles.uploadDoneOverlay}>
                          <Text style={styles.uploadDoneIcon}>✓</Text>
                        </View>
                      </>
                    ) : (
                      <View style={styles.uploadPlaceholder}>
                        <Text style={styles.uploadPlus}>+</Text>
                        <Text style={styles.uploadLabel}>{item.label}</Text>
                        <Text style={styles.uploadSub}>{item.sub}</Text>
                      </View>
                    )}
                  </TouchableOpacity>
                ))}
              </View>

              <TouchableOpacity
                style={[
                  styles.submitBtn,
                  (!docs.front.base64 || !docs.back.base64 || !docs.selfie.base64 || submitKYC.isPending) && styles.submitBtnDisabled,
                ]}
                onPress={handleSubmit}
                disabled={!docs.front.base64 || !docs.back.base64 || !docs.selfie.base64 || submitKYC.isPending}
              >
                {submitKYC.isPending ? (
                  <ActivityIndicator color="#1A1300" />
                ) : (
                  <Text style={styles.submitBtnText}>Enviar para Análise</Text>
                )}
              </TouchableOpacity>
            </>
          )}

          <View style={{ height: 60 }} />
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#080800" },
  orbTopRight: {
    position: "absolute", width: 280, height: 280, borderRadius: 140,
    backgroundColor: "#C9960C", opacity: 0.05, top: -80, right: -80,
  },
  orbBottomLeft: {
    position: "absolute", width: 220, height: 220, borderRadius: 110,
    backgroundColor: "#C9960C", opacity: 0.04, bottom: 120, left: -60,
  },
  safe: { flex: 1 },
  scroll: { padding: 20, paddingTop: 12 },

  backRow: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 20 },
  backArrow: { fontFamily: "Inter_400Regular", fontSize: 20, color: "#6A5A30" },
  backText: { fontFamily: "Inter_500Medium", fontSize: 14, color: "#6A5A30" },

  titleRow: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 12 },
  headerAccent: { width: 3, height: 36, borderRadius: 2, backgroundColor: "#C9960C" },
  headerSub: { fontFamily: "Inter_400Regular", fontSize: 12, color: "#6A5A30", letterSpacing: 0.5 },
  title: { fontFamily: "Inter_700Bold", fontSize: 22, color: "#F5F0E8", letterSpacing: -0.3 },
  headerDivider: { height: 1, backgroundColor: "#1A1500", marginBottom: 20 },

  // Status card
  statusCard: {
    borderRadius: 16, borderWidth: 1, padding: 16,
    backgroundColor: "#0F0D00", marginBottom: 20, gap: 10,
  },
  statusTop: { flexDirection: "row", alignItems: "center", gap: 12 },
  statusIcon: { fontSize: 28, fontFamily: "Inter_700Bold" },
  statusInfo: { flex: 1, gap: 2 },
  statusLabel: { fontFamily: "Inter_700Bold", fontSize: 16 },
  statusDate: { fontFamily: "Inter_400Regular", fontSize: 12, color: "#4A3A20" },
  statusDesc: { fontFamily: "Inter_400Regular", fontSize: 13, color: "#6A5A30", lineHeight: 20 },

  // Approved
  approvedBox: {
    alignItems: "center", paddingVertical: 32, gap: 12,
    backgroundColor: "#0F0D00", borderRadius: 20,
    borderWidth: 1, borderColor: "#1A1500", marginBottom: 20,
  },
  approvedIcon: { fontSize: 56, color: "#6ABF70" },
  approvedTitle: { fontFamily: "Inter_700Bold", fontSize: 22, color: "#F5F0E8" },
  approvedSub: { fontFamily: "Inter_400Regular", fontSize: 14, color: "#6A5A30", textAlign: "center", paddingHorizontal: 24, lineHeight: 20 },
  doneBtn: {
    marginTop: 8, backgroundColor: "#6ABF70", borderRadius: 14,
    paddingVertical: 14, paddingHorizontal: 32,
  },
  doneBtnText: { fontFamily: "Inter_700Bold", fontSize: 15, color: "#0A1A0A" },

  // Pending
  pendingBox: {
    alignItems: "center", paddingVertical: 32, gap: 16,
    backgroundColor: "#0F0D00", borderRadius: 20,
    borderWidth: 1, borderColor: "#1A1500", marginBottom: 20,
  },
  pendingTitle: { fontFamily: "Inter_700Bold", fontSize: 20, color: "#C9960C" },
  pendingSub: { fontFamily: "Inter_400Regular", fontSize: 14, color: "#6A5A30", textAlign: "center", paddingHorizontal: 24, lineHeight: 20 },
  cancelBtn: { marginTop: 4, paddingVertical: 8, paddingHorizontal: 24 },
  cancelText: { fontFamily: "Inter_500Medium", fontSize: 14, color: "#4A3A20" },

  // Info box
  infoBox: {
    borderRadius: 14, padding: 16, backgroundColor: "#0F0D00",
    borderWidth: 1, borderColor: "#1A1500", marginBottom: 20, gap: 6,
  },
  infoTitle: { fontFamily: "Inter_600SemiBold", fontSize: 13, color: "#C9960C", marginBottom: 4, letterSpacing: 0.5 },
  infoItem: { fontFamily: "Inter_400Regular", fontSize: 13, color: "#6A5A30", lineHeight: 20 },

  // Upload grid
  uploadsGrid: { gap: 14, marginBottom: 24 },
  uploadBox: {
    height: 160, borderRadius: 16, overflow: "hidden",
    justifyContent: "center", alignItems: "center",
  },
  uploadBoxEmpty: {
    borderWidth: 2, borderStyle: "dashed", borderColor: "#2A2000",
    backgroundColor: "#0A0900",
  },
  uploadBoxFilled: { borderWidth: 1, borderColor: "#C9960C44" },
  uploadPlaceholder: { alignItems: "center", gap: 8, padding: 16 },
  uploadPlus: { fontSize: 36, color: "#C9960C", lineHeight: 40 },
  uploadLabel: { fontFamily: "Inter_600SemiBold", fontSize: 14, color: "#F5F0E8", textAlign: "center" },
  uploadSub: { fontFamily: "Inter_400Regular", fontSize: 12, color: "#4A3A20", textAlign: "center" },
  preview: { width: "100%", height: "100%" },
  uploadDoneOverlay: {
    position: "absolute", bottom: 10, right: 10,
    width: 28, height: 28, borderRadius: 14,
    backgroundColor: "#6ABF70", justifyContent: "center", alignItems: "center",
  },
  uploadDoneIcon: { color: "#FFF", fontSize: 14, fontFamily: "Inter_700Bold" },

  // Submit button
  submitBtn: {
    backgroundColor: "#C9960C", borderRadius: 16,
    paddingVertical: 18, alignItems: "center",
    shadowColor: "#C9960C", shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.4, shadowRadius: 14, elevation: 10,
  },
  submitBtnDisabled: { opacity: 0.4 },
  submitBtnText: { fontFamily: "Inter_700Bold", fontSize: 16, color: "#1A1300" },
});
