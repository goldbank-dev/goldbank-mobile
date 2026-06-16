import { router } from "expo-router";
import React from "react";
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { useAuth } from "@/context/auth";

type MenuItem = {
  label: string;
  sublabel?: string;
  action?: () => void;
  danger?: boolean;
  badge?: { label: string; color: string };
};

const KYC_BADGE: Record<string, { label: string; color: string; sublabel: string }> = {
  NOT_STARTED: { label: "Pendente",    color: "#6A5A30", sublabel: "Verificação necessária" },
  PENDING:     { label: "Em análise",  color: "#C9960C", sublabel: "Documentos em análise" },
  APPROVED:    { label: "Aprovado",    color: "#6ABF70", sublabel: "Identidade verificada" },
  REJECTED:    { label: "Reprovado",   color: "#C96A6A", sublabel: "Reenvie os documentos" },
};

export default function ProfileScreen() {
  const { user, logout } = useAuth();

  const displayName = user?.name ?? "Usuário";
  const initials = displayName
    .split(" ")
    .slice(0, 2)
    .map((n) => n[0])
    .join("")
    .toUpperCase();

  function confirmLogout() {
    Alert.alert(
      "Sair da conta",
      "Tem certeza que deseja sair?",
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Sair",
          style: "destructive",
          onPress: async () => {
            await logout();
            router.replace("/(auth)/welcome");
          },
        },
      ],
    );
  }

  const isActive = user?.asaasStatus === "ACTIVE";
  const isRejected = user?.asaasStatus === "REJECTED";
  const statusLabel = isActive ? "Conta ativa" : isRejected ? "Conta rejeitada" : "Aguardando ativação";
  const statusColor = isActive ? "#6ABF70" : isRejected ? "#C96A6A" : "#6A5A30";

  const kycStatus = user?.kycStatus ?? "NOT_STARTED";
  const kycCfg = KYC_BADGE[kycStatus];

  const menuGroups: { title: string; items: MenuItem[] }[] = [
    {
      title: "Conta",
      items: [
        {
          label: "Verificação KYC",
          sublabel: kycCfg.sublabel,
          badge: { label: kycCfg.label, color: kycCfg.color },
          action: () => router.push("/(auth)/kyc"),
        },
        { label: "Open Finance", sublabel: "Conectar contas externas" },
      ],
    },
    {
      title: "Preferências",
      items: [
        { label: "Segurança", sublabel: "Senha e autenticação" },
        { label: "Notificações", sublabel: "Alertas e avisos" },
      ],
    },
    {
      title: "Ajuda",
      items: [
        { label: "Suporte", sublabel: "Central de ajuda" },
        { label: "Sobre o app", sublabel: "GOLD BANK v1.0.0" },
      ],
    },
  ];

  return (
    <View style={styles.root}>
      <View style={styles.orbTopRight} />
      <View style={styles.orbBottomLeft} />

      <SafeAreaView style={styles.safe} edges={["top"]}>
        <ScrollView showsVerticalScrollIndicator={false}>

          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <View style={styles.headerAccent} />
              <View>
                <Text style={styles.headerSub}>Minha conta</Text>
                <Text style={styles.screenTitle}>Perfil</Text>
              </View>
            </View>
          </View>

          <View style={styles.headerDivider} />

          {/* Avatar card */}
          <LinearGradient
            colors={["#1A1000", "#0F0D00"]}
            style={styles.avatarCard}
          >
            <View style={styles.avatarOuter}>
              <LinearGradient
                colors={["#E8B422", "#C9960C", "#A87800"]}
                style={styles.avatarGradient}
              >
                <Text style={styles.avatarText}>{initials}</Text>
              </LinearGradient>
            </View>

            <View style={styles.userInfo}>
              <Text style={styles.userName}>{user?.name ?? "—"}</Text>
              <Text style={styles.userEmail}>{user?.email ?? "—"}</Text>
              <View style={styles.statusBadge}>
                <View style={[styles.statusDot, { backgroundColor: statusColor }]} />
                <Text style={[styles.statusText, { color: statusColor }]}>{statusLabel}</Text>
              </View>
            </View>

            <View style={styles.avatarCardAccent} />
          </LinearGradient>

          {/* Wallet ID */}
          {user?.walletId && (
            <View style={styles.idBox}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>ID da Wallet</Text>
                <View style={styles.sectionLine} />
              </View>
              <Text style={styles.idValue}>{user.walletId}</Text>
            </View>
          )}

          {/* Menu groups */}
          {menuGroups.map((group) => (
            <View key={group.title} style={styles.menuGroup}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>{group.title}</Text>
                <View style={styles.sectionLine} />
              </View>

              <View style={styles.menu}>
                {group.items.map((item, idx) => (
                  <TouchableOpacity
                    key={item.label}
                    style={[
                      styles.menuItem,
                      idx < group.items.length - 1 && styles.menuItemBorder,
                    ]}
                    onPress={item.action}
                    activeOpacity={item.action ? 0.7 : 1}
                  >
                    <View style={styles.menuTextCol}>
                      <Text style={styles.menuLabel}>{item.label}</Text>
                      {item.sublabel && (
                        <Text style={styles.menuSublabel}>{item.sublabel}</Text>
                      )}
                    </View>
                    {item.badge && (
                      <View style={[styles.kycBadge, { backgroundColor: item.badge.color + "22", borderColor: item.badge.color + "55" }]}>
                        <Text style={[styles.kycBadgeText, { color: item.badge.color }]}>{item.badge.label}</Text>
                      </View>
                    )}
                    <Text style={styles.menuArrow}>›</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          ))}

          {/* Logout */}
          <View style={styles.logoutSection}>
            <TouchableOpacity style={styles.logoutBtn} onPress={confirmLogout} activeOpacity={0.8}>
              <Text style={styles.logoutText}>Sair da conta</Text>
              <Text style={styles.logoutArrow}>→</Text>
            </TouchableOpacity>
          </View>

          {/* Version */}
          <View style={styles.versionRow}>
            <View style={styles.versionLine} />
            <Text style={styles.version}>GOLD BANK Global Cash v1.0.0</Text>
            <View style={styles.versionLine} />
          </View>

          <View style={{ height: 100 }} />
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#080800" },
  orbTopRight: {
    position: "absolute", width: 300, height: 300, borderRadius: 150,
    backgroundColor: "#C9960C", opacity: 0.05, top: -80, right: -80,
  },
  orbBottomLeft: {
    position: "absolute", width: 240, height: 240, borderRadius: 120,
    backgroundColor: "#C9960C", opacity: 0.04, bottom: 100, left: -60,
  },
  safe: { flex: 1 },

  header: {
    flexDirection: "row", justifyContent: "space-between",
    alignItems: "center", paddingHorizontal: 20, paddingTop: 16, paddingBottom: 16,
  },
  headerLeft: { flexDirection: "row", alignItems: "center", gap: 10 },
  headerAccent: { width: 3, height: 20, borderRadius: 2, backgroundColor: "#C9960C" },
  headerSub: { fontFamily: "Inter_400Regular", fontSize: 12, color: "#6A5A30", letterSpacing: 0.5 },
  screenTitle: { fontFamily: "Inter_700Bold", fontSize: 22, color: "#F5F0E8", letterSpacing: -0.3 },
  headerDivider: { height: 1, backgroundColor: "#1A1500", marginHorizontal: 20, marginBottom: 16 },

  // Avatar card
  avatarCard: {
    marginHorizontal: 16, borderRadius: 20, padding: 20,
    flexDirection: "row", alignItems: "center", gap: 16,
    borderWidth: 1, borderColor: "#1A1500", overflow: "hidden",
  },
  avatarOuter: {
    shadowColor: "#C9960C", shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4, shadowRadius: 10, elevation: 8,
  },
  avatarGradient: {
    width: 64, height: 64, borderRadius: 32,
    justifyContent: "center", alignItems: "center",
  },
  avatarText: { fontFamily: "Inter_700Bold", fontSize: 24, color: "#1A1300" },
  userInfo: { flex: 1, gap: 4 },
  userName: { fontFamily: "Inter_700Bold", fontSize: 17, color: "#F5F0E8" },
  userEmail: { fontFamily: "Inter_400Regular", fontSize: 12, color: "#4A3A20" },
  statusBadge: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusText: { fontFamily: "Inter_500Medium", fontSize: 12 },
  avatarCardAccent: {
    position: "absolute", top: 0, left: 0, right: 0, height: 2,
    backgroundColor: "#C9960C", opacity: 0.3,
  },

  // Wallet ID
  idBox: {
    marginHorizontal: 16, marginTop: 20,
    backgroundColor: "#0F0D00", borderRadius: 14,
    padding: 14, borderWidth: 1, borderColor: "#1A1500",
  },
  idValue: {
    fontFamily: "Inter_400Regular", fontSize: 12,
    color: "#4A3A20", letterSpacing: 0.3,
  },

  // Section
  sectionHeader: {
    flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 10,
  },
  sectionTitle: {
    fontFamily: "Inter_600SemiBold", fontSize: 11, color: "#C9960C",
    letterSpacing: 1.5, textTransform: "uppercase",
  },
  sectionLine: { flex: 1, height: 1, backgroundColor: "#1A1500" },

  // Menu
  menuGroup: { marginHorizontal: 16, marginTop: 20 },
  menu: {
    backgroundColor: "#0F0D00", borderRadius: 16,
    overflow: "hidden", borderWidth: 1, borderColor: "#1A1500",
  },
  menuItem: {
    flexDirection: "row", alignItems: "center",
    paddingVertical: 14, paddingHorizontal: 16, gap: 12,
  },
  menuItemBorder: { borderBottomWidth: 1, borderBottomColor: "#1A1500" },
  menuTextCol: { flex: 1, gap: 2 },
  menuLabel: { fontFamily: "Inter_500Medium", fontSize: 15, color: "#F5F0E8" },
  menuSublabel: { fontFamily: "Inter_400Regular", fontSize: 12, color: "#4A3A20" },
  menuArrow: { fontFamily: "Inter_400Regular", fontSize: 20, color: "#2A2000" },
  kycBadge: {
    borderRadius: 8, borderWidth: 1,
    paddingVertical: 3, paddingHorizontal: 8, marginRight: 4,
  },
  kycBadgeText: { fontFamily: "Inter_600SemiBold", fontSize: 11, letterSpacing: 0.2 },

  // Logout
  logoutSection: { marginHorizontal: 16, marginTop: 20 },
  logoutBtn: {
    borderWidth: 1, borderColor: "#4A0F0F", borderRadius: 16,
    paddingVertical: 16, paddingHorizontal: 20,
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    backgroundColor: "rgba(74,15,15,0.15)",
  },
  logoutText: { fontFamily: "Inter_600SemiBold", fontSize: 15, color: "#C96A6A" },
  logoutArrow: { fontFamily: "Inter_700Bold", fontSize: 16, color: "#C96A6A" },

  // Version
  versionRow: {
    flexDirection: "row", alignItems: "center",
    gap: 10, marginHorizontal: 16, marginTop: 28,
  },
  versionLine: { flex: 1, height: 1, backgroundColor: "#1A1500" },
  version: { fontFamily: "Inter_400Regular", fontSize: 11, color: "#2A2000" },
});
