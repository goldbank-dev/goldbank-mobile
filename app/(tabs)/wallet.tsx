import { LinearGradient } from "expo-linear-gradient";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  ToastAndroid,
  TouchableOpacity,
  View,
  Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { GoldCard } from "@/components/GoldCard";
import { WalletCard } from "@/components/WalletCard";
import { useAuth } from "@/context/auth";
import { useColors } from "@/hooks/useColors";
import { formatBRL } from "@/utils/formatters";
import {
  useCreatePixDeposit,
  useGetWalletBalance,
  useCreateGTKDeposit,
  useGetGTKBalance,
  useGetPixKeys,
  useAddPixKey,
  useDeletePixKey,
  type PixKey,
} from "@/services";

const KEY_TYPE_COLORS: Record<string, string> = {
  CPF: "#4A7FBF",
  CNPJ: "#7F4ABF",
  EMAIL: "#4A9A50",
  PHONE: "#BF7A1A",
  EVP: "#C9960C",
};

const KEY_TYPE_LABELS: Record<string, string> = {
  CPF: "CPF",
  CNPJ: "CNPJ",
  EMAIL: "E-mail",
  PHONE: "Telefone",
  EVP: "Aleatória",
};

export default function WalletScreen() {
  const colors = useColors();
  const { user } = useAuth();

  // ── Deposit ──────────────────────────────────────────────────────────────────
  const [depositModal, setDepositModal] = useState(false);
  const [depositMode, setDepositMode] = useState<"brl" | "gold">("brl");
  const [amount, setAmount] = useState("");
  const [qrData, setQrData] = useState<{
    qrCodeBase64: string;
    qrCodePayload: string;
    value: number;
    chargeId: string;
    goldGrams?: string;
    estimatedGTK?: string;
  } | null>(null);

  const { data: wallet, isLoading, refetch } = useGetWalletBalance();
  const { data: gtkData, refetch: refetchGTK } = useGetGTKBalance(user?.walletAddress);
  const depositMutation = useCreatePixDeposit();
  const gtkDepositMutation = useCreateGTKDeposit();

  // ── PIX Keys ─────────────────────────────────────────────────────────────────
  const { data: pixKeys = [], isLoading: keysLoading, refetch: refetchKeys } = useGetPixKeys();
  const addKeyMutation = useAddPixKey();
  const deleteKeyMutation = useDeletePixKey();
  const [showAddKey, setShowAddKey] = useState(false);
  const [newKey, setNewKey] = useState("");
  const [addKeyError, setAddKeyError] = useState("");

  // ── Refresh ──────────────────────────────────────────────────────────────────
  const [refreshing, setRefreshing] = useState(false);
  async function onRefresh() {
    setRefreshing(true);
    await Promise.all([refetch(), refetchGTK(), refetchKeys()]);
    setRefreshing(false);
  }

  // ── Copiar código PIX ────────────────────────────────────────────────────────
  async function copyPixPayload(payload: string) {
    try {
      await Share.share({ message: payload, title: "Código PIX Copia e Cola" });
    } catch {
      if (Platform.OS === "android") {
        ToastAndroid.show("Use o botão 'Copiar' no menu de compartilhamento", ToastAndroid.SHORT);
      }
    }
  }

  // ── Deposit handler ───────────────────────────────────────────────────────────
  async function handleDeposit() {
    const val = parseFloat(amount.replace(",", "."));
    if (!val || val < 1) {
      Alert.alert("Valor inválido", "Informe um valor de R$ 1,00 ou mais.");
      return;
    }
    try {
      if (depositMode === "gold" && user?.walletAddress) {
        const result = await gtkDepositMutation.mutateAsync({
          amountBRL: val,
          userAddress: user.walletAddress,
          description: "Compra de Ouro GTK via PIX",
        });
        setQrData({
          qrCodeBase64: result.qrCodeBase64,
          qrCodePayload: result.qrCodePayload,
          value: result.amountBRL,
          chargeId: result.pixId,
          goldGrams: result.goldGrams,
          estimatedGTK: result.estimatedGTK,
        });
      } else {
        const result = await depositMutation.mutateAsync({
          data: { amount: val, description: "Depósito via PIX - GOLD BANK", customerId: user?.id },
        });
        setQrData({
          qrCodeBase64: result.qrCodeBase64,
          qrCodePayload: result.qrCodePayload,
          value: result.value,
          chargeId: result.chargeId,
        });
      }
    } catch (e: unknown) {
      Alert.alert("Erro", e instanceof Error ? e.message : "Erro ao gerar cobrança PIX.");
    }
  }

  // ── Add PIX key handler ───────────────────────────────────────────────────────
  async function handleAddKey() {
    if (!newKey.trim()) {
      setAddKeyError("Informe uma chave PIX.");
      return;
    }
    setAddKeyError("");
    try {
      await addKeyMutation.mutateAsync(newKey.trim());
      setNewKey("");
      setShowAddKey(false);
    } catch (e: any) {
      setAddKeyError(e?.response?.data?.error || e?.message || "Erro ao cadastrar chave.");
    }
  }

  function confirmDeleteKey(pixKey: PixKey) {
    Alert.alert(
      "Remover chave PIX",
      `Deseja remover a chave\n${pixKey.key}?`,
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Remover",
          style: "destructive",
          onPress: () => deleteKeyMutation.mutate(pixKey.key),
        },
      ],
    );
  }

  const isPending = depositMutation.isPending || gtkDepositMutation.isPending;
  const hasGTKWallet = !!user?.walletAddress;

  return (
    <View style={styles.root}>
      <View style={styles.orbTopRight} />
      <View style={styles.orbBottomLeft} />

      <SafeAreaView style={styles.safe} edges={["top"]}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.gold600} />
          }
        >
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <View style={styles.headerAccent} />
              <View>
                <Text style={styles.headerSub}>Minha</Text>
                <Text style={styles.screenTitle}>Carteira</Text>
              </View>
            </View>
            <View style={styles.headerBadge}>
              <Text style={styles.headerBadgeText}>GOLD BANK</Text>
            </View>
          </View>

          <View style={styles.headerDivider} />

          {/* Card BRL */}
          <WalletCard
            balance={wallet?.balance ?? 0}
            availableBalance={wallet?.availableBalance}
            userName={user?.name}
            isLoading={isLoading}
          />

          {/* Gold Card GTK */}
          <View style={{ marginTop: 16 }}>
            <GoldCard walletAddress={user?.walletAddress} />
          </View>

          {wallet?.isDemo && (
            <View style={styles.demoBox}>
              <View style={styles.demoDot} />
              <Text style={styles.demoText}>
                {wallet.message ?? "Saldo demonstrativo — conta Asaas pendente de ativação."}
              </Text>
            </View>
          )}

          {/* Balance details */}
          {wallet && (
            <View style={styles.infoCard}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>Detalhes do saldo</Text>
                <View style={styles.sectionLine} />
              </View>
              <View style={styles.balanceRow}>
                <Text style={styles.balLabel}>Saldo total</Text>
                <Text style={styles.balValue}>{formatBRL(wallet.balance)}</Text>
              </View>
              <View style={styles.divider} />
              <View style={styles.balanceRow}>
                <Text style={styles.balLabel}>Saldo disponível</Text>
                <Text style={[styles.balValue, { color: "#6ABF70" }]}>
                  {formatBRL(wallet.availableBalance)}
                </Text>
              </View>
              <View style={styles.divider} />
              <View style={styles.balanceRow}>
                <Text style={styles.balLabel}>Total transferido</Text>
                <Text style={styles.balValue}>{formatBRL(wallet.totalTransferValue)}</Text>
              </View>
            </View>
          )}

          {/* Actions */}
          <View style={styles.actions}>
            <TouchableOpacity
              onPress={() => { setDepositMode("brl"); setDepositModal(true); }}
              activeOpacity={0.85}
            >
              <LinearGradient
                colors={["#E8B422", "#C9960C", "#A87800"]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.actionBtn}
              >
                <Text style={styles.actionIcon}>↓</Text>
                <Text style={styles.actionText}>Depositar via PIX</Text>
              </LinearGradient>
            </TouchableOpacity>

            {hasGTKWallet && (
              <TouchableOpacity
                style={styles.goldActionBtn}
                onPress={() => { setDepositMode("gold"); setDepositModal(true); }}
                activeOpacity={0.85}
              >
                <Text style={styles.goldActionText}>⬡ Comprar Ouro (GTK)</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* ── Minhas Chaves PIX ──────────────────────────────────────────────── */}
          <View style={styles.infoCard}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Minhas Chaves PIX</Text>
              <View style={styles.sectionLine} />
              {pixKeys.length < 5 && (
                <TouchableOpacity
                  style={styles.addKeyBtn}
                  onPress={() => { setNewKey(""); setAddKeyError(""); setShowAddKey(true); }}
                >
                  <Text style={styles.addKeyBtnText}>+ Adicionar</Text>
                </TouchableOpacity>
              )}
            </View>

            {keysLoading ? (
              <ActivityIndicator color={colors.gold600} style={{ marginVertical: 12 }} />
            ) : pixKeys.length === 0 ? (
              <View style={styles.emptyKeys}>
                <Text style={styles.emptyKeysIcon}>○</Text>
                <Text style={styles.emptyKeysText}>Nenhuma chave cadastrada</Text>
                <Text style={styles.emptyKeysSub}>Adicione uma chave para receber PIX</Text>
              </View>
            ) : (
              pixKeys.map((k, i) => (
                <View
                  key={k.key}
                  style={[styles.keyRow, i < pixKeys.length - 1 && styles.keyRowBorder]}
                >
                  <View
                    style={[styles.keyTypeBadge, { backgroundColor: (KEY_TYPE_COLORS[k.type] ?? "#C9960C") + "22" }]}
                  >
                    <Text style={[styles.keyTypeText, { color: KEY_TYPE_COLORS[k.type] ?? "#C9960C" }]}>
                      {KEY_TYPE_LABELS[k.type] ?? k.type}
                    </Text>
                  </View>
                  <Text style={styles.keyValue} numberOfLines={1}>{k.key}</Text>
                  <TouchableOpacity
                    style={styles.keyDeleteBtn}
                    onPress={() => confirmDeleteKey(k)}
                    disabled={deleteKeyMutation.isPending}
                  >
                    {deleteKeyMutation.isPending && deleteKeyMutation.variables === k.key ? (
                      <ActivityIndicator color="#C96A6A" size="small" />
                    ) : (
                      <Text style={styles.keyDeleteText}>✕</Text>
                    )}
                  </TouchableOpacity>
                </View>
              ))
            )}

            {pixKeys.length >= 5 && (
              <Text style={styles.keysLimitText}>Limite de 5 chaves atingido</Text>
            )}
          </View>

          {/* Status */}
          <View style={styles.infoCard}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Status da conta</Text>
              <View style={styles.sectionLine} />
            </View>
            <View style={styles.statusRow}>
              <View style={[styles.statusDot, { backgroundColor: user?.asaasStatus === "ACTIVE" ? "#6ABF70" : "#6A5A30" }]} />
              <Text style={[styles.statusValue, { color: user?.asaasStatus === "ACTIVE" ? "#6ABF70" : "#6A5A30" }]}>
                {user?.asaasStatus === "ACTIVE" ? "Conta ativa" : user?.asaasStatus === "REJECTED" ? "Conta rejeitada" : "Aguardando ativação"}
              </Text>
            </View>
            {user?.walletId && (
              <View style={styles.walletIdRow}>
                <Text style={styles.walletIdLabel}>ID</Text>
                <Text style={styles.walletId}>{user.walletId}</Text>
              </View>
            )}
            {user?.walletAddress && (
              <View style={styles.walletIdRow}>
                <Text style={styles.walletIdLabel}>ETH</Text>
                <Text style={styles.walletId}>
                  {user.walletAddress.slice(0, 6)}…{user.walletAddress.slice(-4)}
                </Text>
              </View>
            )}
          </View>

          <View style={{ height: 100 }} />
        </ScrollView>

        {/* ── Modal: Depositar PIX ──────────────────────────────────────────── */}
        <Modal
          visible={depositModal}
          transparent
          animationType="slide"
          onRequestClose={() => { setDepositModal(false); setQrData(null); setAmount(""); }}
        >
          <View style={styles.modalOverlay}>
            <View style={styles.modalSheet}>
              <View style={styles.modalHandle} />

              {qrData ? (
                <>
                  <View style={styles.modalHeader}>
                    <View style={styles.headerAccent} />
                    <Text style={styles.modalTitle}>QR Code PIX</Text>
                  </View>
                  <Text style={styles.modalSubtitle}>
                    Valor: <Text style={styles.modalAmount}>{formatBRL(qrData.value)}</Text>
                  </Text>
                  {qrData.goldGrams && (
                    <View style={styles.goldPreview}>
                      <Text style={styles.goldPreviewText}>
                        ⬡ Você receberá ≈ {qrData.goldGrams}g de ouro (GTK)
                      </Text>
                    </View>
                  )}
                  <View style={styles.qrWrapper}>
                    <Image
                      source={
                        qrData.qrCodeBase64
                          ? { uri: `data:image/png;base64,${qrData.qrCodeBase64}` }
                          : { uri: `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(qrData.qrCodePayload)}` }
                      }
                      style={styles.qrImage}
                      resizeMode="contain"
                    />
                  </View>
                  {qrData._mock && (
                    <Text style={styles.mockWarning}>⚠ QR demonstrativo — aguardando aprovação PIX no banco</Text>
                  )}
                  <View style={styles.payloadBox}>
                    <Text style={styles.payloadLabel}>Código PIX (Copia e Cola)</Text>
                    <Text style={styles.payloadText} numberOfLines={4} selectable>{qrData.qrCodePayload}</Text>
                    <TouchableOpacity
                      style={styles.copyBtn}
                      onPress={() => copyPixPayload(qrData.qrCodePayload)}
                    >
                      <Text style={styles.copyBtnText}>📋 Copiar código PIX</Text>
                    </TouchableOpacity>
                  </View>
                  <TouchableOpacity onPress={() => { setDepositModal(false); setQrData(null); setAmount(""); }}>
                    <LinearGradient colors={["#E8B422", "#C9960C", "#A87800"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.modalBtn}>
                      <Text style={styles.modalBtnText}>Fechar</Text>
                    </LinearGradient>
                  </TouchableOpacity>
                </>
              ) : (
                <>
                  <View style={styles.modalHeader}>
                    <View style={styles.headerAccent} />
                    <Text style={styles.modalTitle}>
                      {depositMode === "gold" ? "⬡ Comprar Ouro (GTK)" : "Depositar via PIX"}
                    </Text>
                  </View>
                  <Text style={styles.modalSubtitle}>
                    {depositMode === "gold"
                      ? "O ouro será creditado automaticamente após o PIX"
                      : "Informe o valor a depositar na sua carteira GOLD BANK"}
                  </Text>
                  <View style={styles.inputWrapper}>
                    <Text style={styles.inputPrefix}>R$</Text>
                    <TextInput
                      style={styles.modalInput}
                      value={amount}
                      onChangeText={setAmount}
                      placeholder="0,00"
                      placeholderTextColor="#2A2000"
                      keyboardType="decimal-pad"
                      autoFocus
                    />
                  </View>
                  <TouchableOpacity onPress={handleDeposit} disabled={isPending} style={{ opacity: isPending ? 0.6 : 1 }}>
                    <LinearGradient
                      colors={depositMode === "gold" ? ["#FFD700", "#D4A017", "#B8860B"] : ["#E8B422", "#C9960C", "#A87800"]}
                      start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.modalBtn}
                    >
                      {isPending ? <ActivityIndicator color="#1A1300" /> : (
                        <Text style={styles.modalBtnText}>
                          {depositMode === "gold" ? "Gerar PIX + Mint Ouro" : "Gerar QR Code"}
                        </Text>
                      )}
                    </LinearGradient>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => setDepositModal(false)} style={styles.cancelBtn}>
                    <Text style={styles.cancelText}>Cancelar</Text>
                  </TouchableOpacity>
                </>
              )}
            </View>
          </View>
        </Modal>

        {/* ── Modal: Adicionar Chave PIX ────────────────────────────────────── */}
        <Modal
          visible={showAddKey}
          transparent
          animationType="slide"
          onRequestClose={() => setShowAddKey(false)}
        >
          <View style={styles.modalOverlay}>
            <View style={styles.modalSheet}>
              <View style={styles.modalHandle} />
              <View style={styles.modalHeader}>
                <View style={styles.headerAccent} />
                <Text style={styles.modalTitle}>Adicionar Chave PIX</Text>
              </View>
              <Text style={styles.modalSubtitle}>
                CPF, CNPJ, e-mail, telefone ou chave aleatória (EVP)
              </Text>

              <View style={[styles.inputWrapper, { marginTop: 8 }]}>
                <TextInput
                  style={[styles.modalInput, { fontSize: 16 }]}
                  value={newKey}
                  onChangeText={(t) => { setNewKey(t); setAddKeyError(""); }}
                  placeholder="Digite sua chave PIX"
                  placeholderTextColor="#2A2000"
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoFocus
                />
              </View>

              {addKeyError ? (
                <Text style={styles.addKeyErrorText}>{addKeyError}</Text>
              ) : null}

              <TouchableOpacity
                onPress={handleAddKey}
                disabled={addKeyMutation.isPending}
                style={{ opacity: addKeyMutation.isPending ? 0.6 : 1 }}
              >
                <LinearGradient
                  colors={["#E8B422", "#C9960C", "#A87800"]}
                  start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
                  style={styles.modalBtn}
                >
                  {addKeyMutation.isPending
                    ? <ActivityIndicator color="#1A1300" />
                    : <Text style={styles.modalBtnText}>Cadastrar chave</Text>}
                </LinearGradient>
              </TouchableOpacity>

              <TouchableOpacity onPress={() => setShowAddKey(false)} style={styles.cancelBtn}>
                <Text style={styles.cancelText}>Cancelar</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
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
  headerBadge: {
    borderWidth: 1, borderColor: "#2A2000", borderRadius: 8,
    paddingHorizontal: 10, paddingVertical: 4, backgroundColor: "rgba(201,150,12,0.06)",
  },
  headerBadgeText: { fontFamily: "Inter_600SemiBold", fontSize: 10, color: "#C9960C", letterSpacing: 2 },
  headerDivider: { height: 1, backgroundColor: "#1A1500", marginHorizontal: 20, marginBottom: 8 },

  demoBox: {
    flexDirection: "row", alignItems: "flex-start", gap: 10,
    marginHorizontal: 16, marginTop: 12, borderRadius: 12, padding: 14,
    backgroundColor: "#0F0D00", borderWidth: 1, borderColor: "#2A1800",
  },
  demoDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#C9960C", marginTop: 4 },
  demoText: { flex: 1, fontFamily: "Inter_400Regular", fontSize: 13, color: "#7A6A40", lineHeight: 18 },

  infoCard: {
    marginHorizontal: 16, marginTop: 16, borderRadius: 16, padding: 16,
    backgroundColor: "#0F0D00", borderWidth: 1, borderColor: "#1A1500", gap: 12,
  },
  sectionHeader: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 4 },
  sectionTitle: {
    fontFamily: "Inter_600SemiBold", fontSize: 11, color: "#C9960C",
    letterSpacing: 1.5, textTransform: "uppercase",
  },
  sectionLine: { flex: 1, height: 1, backgroundColor: "#1A1500" },

  balanceRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  balLabel: { fontFamily: "Inter_400Regular", fontSize: 13, color: "#6A5A30" },
  balValue: { fontFamily: "Inter_600SemiBold", fontSize: 15, color: "#F5F0E8" },
  divider: { height: 1, backgroundColor: "#1A1500" },

  actions: { marginHorizontal: 16, marginTop: 16, gap: 10 },
  actionBtn: {
    borderRadius: 16, paddingVertical: 17, flexDirection: "row",
    alignItems: "center", justifyContent: "center", gap: 8,
    shadowColor: "#C9960C", shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35, shadowRadius: 14, elevation: 10,
  },
  actionIcon: { fontFamily: "Inter_700Bold", fontSize: 18, color: "#1A1300" },
  actionText: { fontFamily: "Inter_700Bold", fontSize: 15, color: "#1A1300", letterSpacing: 0.3 },
  goldActionBtn: {
    borderRadius: 16, paddingVertical: 17, alignItems: "center",
    borderWidth: 1, borderColor: "rgba(255,215,0,0.4)", backgroundColor: "rgba(255,215,0,0.1)",
  },
  goldActionText: { fontFamily: "Inter_600SemiBold", fontSize: 15, color: "#FFD700" },

  // PIX Keys
  addKeyBtn: {
    borderWidth: 1, borderColor: "#C9960C", borderRadius: 8,
    paddingHorizontal: 10, paddingVertical: 3,
  },
  addKeyBtnText: { fontFamily: "Inter_600SemiBold", fontSize: 11, color: "#C9960C" },
  emptyKeys: { alignItems: "center", paddingVertical: 16, gap: 6 },
  emptyKeysIcon: { fontSize: 24, color: "#2A2000" },
  emptyKeysText: { fontFamily: "Inter_500Medium", fontSize: 14, color: "#4A3A20" },
  emptyKeysSub: { fontFamily: "Inter_400Regular", fontSize: 12, color: "#2A2000" },
  keyRow: {
    flexDirection: "row", alignItems: "center", gap: 10,
    paddingVertical: 10,
  },
  keyRowBorder: { borderBottomWidth: 1, borderBottomColor: "#1A1500" },
  keyTypeBadge: {
    borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3, minWidth: 68, alignItems: "center",
  },
  keyTypeText: { fontFamily: "Inter_600SemiBold", fontSize: 10, letterSpacing: 0.5 },
  keyValue: {
    flex: 1, fontFamily: "Inter_400Regular", fontSize: 13, color: "#B0A080",
  },
  keyDeleteBtn: { padding: 6 },
  keyDeleteText: { fontSize: 14, color: "#C96A6A" },
  keysLimitText: {
    fontFamily: "Inter_400Regular", fontSize: 11,
    color: "#4A3A20", textAlign: "center", paddingVertical: 6,
  },
  addKeyErrorText: {
    fontFamily: "Inter_400Regular", fontSize: 13,
    color: "#C96A6A", textAlign: "center", marginTop: -4,
  },

  // Status
  statusRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  statusValue: { fontFamily: "Inter_600SemiBold", fontSize: 14 },
  walletIdRow: {
    flexDirection: "row", alignItems: "center", gap: 8,
    paddingTop: 4, borderTopWidth: 1, borderTopColor: "#1A1500",
  },
  walletIdLabel: {
    fontFamily: "Inter_600SemiBold", fontSize: 10, color: "#C9960C",
    letterSpacing: 1.5, borderWidth: 1, borderColor: "#2A2000",
    borderRadius: 4, paddingHorizontal: 5, paddingVertical: 2,
  },
  walletId: { fontFamily: "Inter_400Regular", fontSize: 12, color: "#4A3A20" },

  // Modal
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.8)", justifyContent: "flex-end" },
  modalSheet: {
    backgroundColor: "#0F0D00", borderTopLeftRadius: 28, borderTopRightRadius: 28,
    padding: 24, gap: 16, borderTopWidth: 1, borderColor: "#2A2000",
  },
  modalHandle: {
    width: 40, height: 4, borderRadius: 2, backgroundColor: "#2A2000",
    alignSelf: "center", marginBottom: 4,
  },
  modalHeader: { flexDirection: "row", alignItems: "center", gap: 10 },
  modalTitle: { fontFamily: "Inter_700Bold", fontSize: 20, color: "#F5F0E8" },
  modalSubtitle: { fontFamily: "Inter_400Regular", fontSize: 14, color: "#6A5A30" },
  modalAmount: { fontFamily: "Inter_700Bold", color: "#C9960C" },
  goldPreview: {
    backgroundColor: "rgba(255,215,0,0.1)", borderRadius: 10,
    padding: 10, borderWidth: 1, borderColor: "rgba(255,215,0,0.3)",
  },
  goldPreviewText: { fontFamily: "Inter_600SemiBold", fontSize: 13, color: "#FFD700", textAlign: "center" },
  qrWrapper: {
    alignItems: "center", padding: 16, backgroundColor: "#FFF",
    borderRadius: 16, alignSelf: "center",
  },
  qrImage: { width: 200, height: 200 },
  qrPlaceholder: {
    width: 220, height: 220, alignSelf: "center", borderRadius: 12,
    justifyContent: "center", alignItems: "center",
    backgroundColor: "#1A1500", borderWidth: 1, borderColor: "#2A2000",
  },
  qrPlaceholderText: { fontFamily: "Inter_400Regular", fontSize: 13, color: "#6A5A30" },
  payloadBox: {
    borderRadius: 12, padding: 14, backgroundColor: "#080800",
    borderWidth: 1, borderColor: "#1A1500", gap: 6,
  },
  payloadLabel: {
    fontFamily: "Inter_500Medium", fontSize: 10, color: "#C9960C",
    letterSpacing: 1.5, textTransform: "uppercase",
  },
  payloadText: { fontFamily: "Inter_400Regular", fontSize: 11, color: "#6A5A30", lineHeight: 16 },
  copyBtn: {
    marginTop: 8, borderRadius: 10, paddingVertical: 10, alignItems: "center",
    backgroundColor: "rgba(201,150,12,0.15)", borderWidth: 1, borderColor: "#C9960C",
  },
  copyBtnText: { fontFamily: "Inter_600SemiBold", fontSize: 13, color: "#C9960C" },
  mockWarning: {
    fontFamily: "Inter_400Regular", fontSize: 11, color: "#BF7A1A",
    textAlign: "center", backgroundColor: "rgba(191,122,26,0.1)",
    borderRadius: 8, paddingVertical: 6, paddingHorizontal: 10,
  },
  inputWrapper: {
    flexDirection: "row", alignItems: "center",
    backgroundColor: "#080800", borderWidth: 1,
    borderColor: "#C9960C", borderRadius: 16, paddingHorizontal: 20,
  },
  inputPrefix: { fontFamily: "Inter_700Bold", fontSize: 22, color: "#C9960C", marginRight: 8 },
  modalInput: {
    flex: 1, paddingVertical: 18,
    fontFamily: "Inter_700Bold", fontSize: 32, color: "#F5F0E8",
  },
  modalBtn: {
    borderRadius: 16, paddingVertical: 17, alignItems: "center",
    shadowColor: "#C9960C", shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3, shadowRadius: 10, elevation: 8,
  },
  modalBtnText: { fontFamily: "Inter_700Bold", fontSize: 16, color: "#1A1300" },
  cancelBtn: { alignItems: "center", paddingVertical: 6 },
  cancelText: { fontFamily: "Inter_500Medium", fontSize: 14, color: "#4A3A20" },
});
