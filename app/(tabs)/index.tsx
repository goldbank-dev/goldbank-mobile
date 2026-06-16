import React from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { TransactionRow } from "@/components/TransactionRow";
import { WalletCard } from "@/components/WalletCard";
import { useAuth } from "@/context/auth";
import { useColors } from "@/hooks/useColors";
import { formatBRL, formatCompact } from "@/utils/formatters";
import {
  useGetDashboardSummary,
  useGetRecentTransactions,
  useGetWalletBalance,
  useSendPix,
  useSendGTK,
  usePixLookup,
  type PixLookupResult,
} from "@/services";

type ModalStep = "form" | "confirm" | "loading" | "success" | "error";

export default function HomeScreen() {
  const colors = useColors();
  const { user } = useAuth();

  const {
    data: summary,
    isLoading: summaryLoading,
    refetch: refetchSummary,
  } = useGetDashboardSummary();

  const {
    data: transactions,
    isLoading: txLoading,
    refetch: refetchTx,
  } = useGetRecentTransactions();

  const { data: wallet } = useGetWalletBalance();

  const [refreshing, setRefreshing] = React.useState(false);

  // ── Send PIX state ────────────────────────────────────────────────────────
  const [showPix, setShowPix] = React.useState(false);
  const [pixStep, setPixStep] = React.useState<ModalStep>("form");
  const [pixKey, setPixKey] = React.useState("");
  const [pixAmount, setPixAmount] = React.useState("");
  const [pixDesc, setPixDesc] = React.useState("");
  const [pixResult, setPixResult] = React.useState<{ id: string; value: number } | null>(null);
  const [pixError, setPixError] = React.useState("");
  const [pixLookup, setPixLookup] = React.useState<PixLookupResult | null>(null);

  // ── Send GTK state ────────────────────────────────────────────────────────
  const [showGtk, setShowGtk] = React.useState(false);
  const [gtkStep, setGtkStep] = React.useState<ModalStep>("form");
  const [gtkAddress, setGtkAddress] = React.useState("");
  const [gtkAmount, setGtkAmount] = React.useState("");
  const [gtkTxHash, setGtkTxHash] = React.useState("");
  const [gtkError, setGtkError] = React.useState("");

  const sendPix = useSendPix();
  const sendGtk = useSendGTK();
  const pixLookupMutation = usePixLookup();

  async function onRefresh() {
    setRefreshing(true);
    await Promise.all([refetchSummary(), refetchTx()]);
    setRefreshing(false);
  }

  function resetPix() {
    setPixStep("form");
    setPixKey("");
    setPixAmount("");
    setPixDesc("");
    setPixResult(null);
    setPixError("");
    setPixLookup(null);
  }

  function resetGtk() {
    setGtkStep("form");
    setGtkAddress("");
    setGtkAmount("");
    setGtkTxHash("");
    setGtkError("");
  }

  async function handleNextPix() {
    const amount = parseFloat(pixAmount.replace(",", "."));
    if (!pixKey.trim()) return Alert.alert("Atenção", "Informe a chave PIX.");
    if (!amount || amount < 0.01) return Alert.alert("Atenção", "Valor mínimo R$ 0,01.");
    const available = wallet?.availableBalance ?? 0;
    if (available > 0 && amount > available) {
      return Alert.alert("Saldo insuficiente", `Seu saldo disponível é ${formatBRL(available)}.`);
    }
    // Lookup chave e avança para confirmação
    try {
      const result = await pixLookupMutation.mutateAsync(pixKey.trim());
      setPixLookup(result);
    } catch {
      setPixLookup(null);
    }
    setPixStep("confirm");
  }

  async function handleSendPix() {
    const amount = parseFloat(pixAmount.replace(",", "."));
    setPixStep("loading");
    try {
      const result = await sendPix.mutateAsync({ pixKey: pixKey.trim(), amount, description: pixDesc || undefined });
      setPixResult({ id: result.id, value: result.value });
      setPixStep("success");
    } catch (err: any) {
      setPixError(err?.response?.data?.error || err?.message || "Erro ao enviar PIX.");
      setPixStep("error");
    }
  }

  async function handleSendGtk() {
    if (!/^0x[a-fA-F0-9]{40}$/.test(gtkAddress)) {
      return Alert.alert("Atenção", "Endereço Ethereum inválido.");
    }
    const qty = parseFloat(gtkAmount.replace(",", "."));
    if (!qty || qty <= 0) return Alert.alert("Atenção", "Informe a quantidade de GTK.");
    if (!user?.walletAddress) {
      return Alert.alert("Atenção", "Você não possui carteira GTK. Refaça o cadastro.");
    }
    setGtkStep("loading");
    try {
      const result = await sendGtk.mutateAsync({ toAddress: gtkAddress.trim(), amount: qty.toString() });
      setGtkTxHash(result.txHash);
      setGtkStep("success");
    } catch (err: any) {
      setGtkError(err?.response?.data?.error || err?.message || "Erro ao enviar GTK.");
      setGtkStep("error");
    }
  }

  const displayName = user?.name?.split(" ")[0] ?? "Cliente";

  return (
    <View style={styles.root}>
      <View style={styles.orbTopRight} />
      <View style={styles.orbBottomLeft} />

      <SafeAreaView style={styles.safe} edges={["top"]}>
        <ScrollView
          style={styles.scroll}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.gold600} />
          }
        >
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <Text style={styles.greeting}>Olá, {displayName}</Text>
              <View style={styles.bankNameRow}>
                <View style={styles.bankAccent} />
                <Text style={styles.bankName}>GOLD BANK</Text>
              </View>
            </View>
            <View style={styles.avatarOuter}>
              <View style={styles.avatarInner}>
                <Text style={styles.avatar}>
                  {displayName.charAt(0).toUpperCase()}
                </Text>
              </View>
            </View>
          </View>

          {/* Divider */}
          <View style={styles.headerDivider} />

          {/* Main balance */}
          {summaryLoading ? (
            <View style={styles.balanceLoading}>
              <ActivityIndicator color={colors.gold600} size="large" />
            </View>
          ) : (
            <View style={styles.totalSection}>
              <Text style={styles.totalLabel}>Patrimônio total</Text>
              <Text style={styles.totalValue}>
                {formatBRL(summary?.totalBalanceBRL ?? 0)}
              </Text>
              <View style={styles.totalUnderline} />
            </View>
          )}

          {/* Wallet card */}
          <WalletCard
            balance={wallet?.balance ?? 0}
            availableBalance={wallet?.availableBalance}
            userName={user?.name}
            isLoading={!wallet}
          />

          {/* Quick actions */}
          <View style={styles.actionsRow}>
            <TouchableOpacity
              style={[styles.actionBtn, { backgroundColor: colors.darkGold, borderColor: colors.borderGold }]}
              onPress={() => { resetPix(); setShowPix(true); }}
            >
              <Text style={[styles.actionIcon, { color: colors.gold600 }]}>↑</Text>
              <Text style={[styles.actionLabel, { color: colors.whiteGold }]}>Enviar PIX</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.actionBtn, { backgroundColor: colors.darkGold, borderColor: colors.borderGold }]}
              onPress={() => { resetGtk(); setShowGtk(true); }}
            >
              <Text style={[styles.actionIcon, { color: colors.gold600 }]}>⬡</Text>
              <Text style={[styles.actionLabel, { color: colors.whiteGold }]}>Enviar Cripto</Text>
            </TouchableOpacity>
          </View>

          {/* Summary cards */}
          {summary && (
            <View style={styles.summaryRow}>
              {[
                { label: "Bancos", value: formatCompact(summary.bankBalanceBRL) },
                { label: "Cripto", value: formatCompact(summary.cryptoBalanceBRL) },
                { label: "Contas", value: String(summary.accountsCount) },
              ].map((item, i) => (
                <View key={i} style={styles.summaryCard}>
                  <View style={styles.summaryCardAccent} />
                  <Text style={styles.summaryLabel}>{item.label}</Text>
                  <Text style={styles.summaryValue}>{item.value}</Text>
                </View>
              ))}
            </View>
          )}

          {/* Monthly flow */}
          {summary && (
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>Este mês</Text>
                <View style={styles.sectionLine} />
              </View>
              <View style={styles.flowRow}>
                <View style={styles.flowItem}>
                  <View style={styles.flowIconRow}>
                    <View style={[styles.flowDot, { backgroundColor: "#4A9A50" }]} />
                    <Text style={styles.flowLabel}>Entradas</Text>
                  </View>
                  <Text style={[styles.flowValue, { color: "#6ABF70" }]}>
                    {formatBRL(summary.monthlyInflow)}
                  </Text>
                </View>
                <View style={styles.flowDivider} />
                <View style={styles.flowItem}>
                  <View style={styles.flowIconRow}>
                    <View style={[styles.flowDot, { backgroundColor: "#9A4A4A" }]} />
                    <Text style={styles.flowLabel}>Saídas</Text>
                  </View>
                  <Text style={[styles.flowValue, { color: "#C96A6A" }]}>
                    {formatBRL(summary.monthlyOutflow)}
                  </Text>
                </View>
              </View>
            </View>
          )}

          {/* Recent transactions */}
          <View style={styles.txSection}>
            <View style={styles.txHeader}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>Últimas transações</Text>
                <View style={styles.sectionLine} />
              </View>
              <TouchableOpacity style={styles.seeAllBtn}>
                <Text style={styles.seeAll}>Ver tudo</Text>
              </TouchableOpacity>
            </View>

            {txLoading ? (
              <ActivityIndicator color={colors.gold600} style={{ padding: 24 }} />
            ) : (transactions?.length ?? 0) === 0 ? (
              <View style={styles.emptyBox}>
                <Text style={styles.emptyIcon}>—</Text>
                <Text style={styles.emptyText}>Nenhuma transação ainda</Text>
                <Text style={styles.emptySubtext}>Suas movimentações aparecerão aqui</Text>
              </View>
            ) : (
              <View style={styles.txList}>
                {(transactions ?? []).slice(0, 8).map((tx) => (
                  <TransactionRow key={tx.id} transaction={tx} />
                ))}
              </View>
            )}
          </View>

          <View style={{ height: 100 }} />
        </ScrollView>
      </SafeAreaView>

      {/* ── Modal: Enviar PIX ──────────────────────────────────────────────── */}
      <Modal visible={showPix} animationType="slide" transparent presentationStyle="overFullScreen">
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.overlay}>
          <View style={[styles.sheet, { backgroundColor: "#1A1300" }]}>
            <View style={styles.sheetHandle} />
            <Text style={[styles.sheetTitle, { color: colors.gold600 }]}>Enviar PIX</Text>

            {pixStep === "form" && (
              <>
                {wallet && (
                  <View style={[styles.infoBox, { borderColor: colors.borderGold, marginBottom: 8 }]}>
                    <Text style={[styles.infoText, { color: colors.platina }]}>
                      💰  Saldo disponível: <Text style={{ color: colors.gold600, fontFamily: "Inter_700Bold" }}>{formatBRL(wallet.availableBalance ?? wallet.balance)}</Text>
                    </Text>
                  </View>
                )}
                <Text style={[styles.inputLabel, { color: colors.platina }]}>Chave PIX</Text>
                <TextInput
                  style={[styles.input, { color: colors.whiteGold, borderColor: colors.borderGold }]}
                  placeholder="CPF, e-mail, celular ou chave aleatória"
                  placeholderTextColor={colors.platina}
                  value={pixKey}
                  onChangeText={setPixKey}
                  autoCapitalize="none"
                  keyboardType="email-address"
                />
                <Text style={[styles.inputLabel, { color: colors.platina }]}>Valor (R$)</Text>
                <TextInput
                  style={[styles.input, { color: colors.whiteGold, borderColor: colors.borderGold }]}
                  placeholder="0,00"
                  placeholderTextColor={colors.platina}
                  value={pixAmount}
                  onChangeText={setPixAmount}
                  keyboardType="decimal-pad"
                />
                <Text style={[styles.inputLabel, { color: colors.platina }]}>Descrição (opcional)</Text>
                <TextInput
                  style={[styles.input, { color: colors.whiteGold, borderColor: colors.borderGold }]}
                  placeholder="Ex: aluguel, divisão de conta..."
                  placeholderTextColor={colors.platina}
                  value={pixDesc}
                  onChangeText={setPixDesc}
                />
                <TouchableOpacity
                  style={[styles.btnPrimary, { backgroundColor: colors.gold600, opacity: pixLookupMutation.isPending ? 0.6 : 1 }]}
                  onPress={handleNextPix}
                  disabled={pixLookupMutation.isPending}
                >
                  <Text style={styles.btnPrimaryText}>
                    {pixLookupMutation.isPending ? "Verificando..." : "Próximo →"}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.btnCancel} onPress={() => setShowPix(false)}>
                  <Text style={[styles.btnCancelText, { color: colors.platina }]}>Cancelar</Text>
                </TouchableOpacity>
              </>
            )}

            {pixStep === "confirm" && (
              <>
                <View style={[styles.infoBox, { borderColor: colors.borderGold }]}>
                  <Text style={[styles.infoText, { color: colors.platina, marginBottom: 8 }]}>Confirme os dados do envio:</Text>
                  <View style={{ gap: 6 }}>
                    <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                      <Text style={[styles.infoText, { color: colors.platina }]}>Chave</Text>
                      <Text style={[styles.infoText, { color: colors.whiteGold, flex: 1, textAlign: "right" }]} numberOfLines={1}>
                        {pixKey}
                      </Text>
                    </View>
                    <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                      <Text style={[styles.infoText, { color: colors.platina }]}>Tipo</Text>
                      <Text style={[styles.infoText, { color: colors.gold600 }]}>
                        {pixLookup?.keyTypeLabel ?? "—"}
                      </Text>
                    </View>
                    <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                      <Text style={[styles.infoText, { color: colors.platina }]}>Valor</Text>
                      <Text style={[styles.infoText, { color: colors.whiteGold, fontFamily: "Inter_700Bold" }]}>
                        {formatBRL(parseFloat(pixAmount.replace(",", ".")) || 0)}
                      </Text>
                    </View>
                    {pixDesc ? (
                      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                        <Text style={[styles.infoText, { color: colors.platina }]}>Desc.</Text>
                        <Text style={[styles.infoText, { color: colors.platina }]}>{pixDesc}</Text>
                      </View>
                    ) : null}
                  </View>
                </View>
                <TouchableOpacity style={[styles.btnPrimary, { backgroundColor: colors.gold600 }]} onPress={handleSendPix}>
                  <Text style={styles.btnPrimaryText}>Confirmar envio</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.btnCancel} onPress={() => setPixStep("form")}>
                  <Text style={[styles.btnCancelText, { color: colors.platina }]}>← Voltar</Text>
                </TouchableOpacity>
              </>
            )}

            {pixStep === "loading" && (
              <View style={styles.stateCenter}>
                <ActivityIndicator color={colors.gold600} size="large" />
                <Text style={[styles.stateText, { color: colors.platina }]}>Processando envio...</Text>
              </View>
            )}

            {pixStep === "success" && (
              <View style={styles.stateCenter}>
                <Text style={styles.successIcon}>✓</Text>
                <Text style={[styles.stateTitle, { color: colors.whiteGold }]}>PIX enviado!</Text>
                <Text style={[styles.stateText, { color: colors.platina }]}>
                  {formatBRL(pixResult?.value ?? 0)} enviado com sucesso.
                </Text>
                <Text style={[styles.txIdText, { color: colors.platina }]} numberOfLines={1}>
                  ID: {pixResult?.id}
                </Text>
                <TouchableOpacity style={[styles.btnPrimary, { backgroundColor: colors.gold600, marginTop: 24 }]} onPress={() => setShowPix(false)}>
                  <Text style={styles.btnPrimaryText}>Fechar</Text>
                </TouchableOpacity>
              </View>
            )}

            {pixStep === "error" && (
              <View style={styles.stateCenter}>
                <Text style={styles.errorIcon}>✕</Text>
                <Text style={[styles.stateTitle, { color: "#E24B4A" }]}>Erro no envio</Text>
                <Text style={[styles.stateText, { color: colors.platina }]}>{pixError}</Text>
                <TouchableOpacity style={[styles.btnPrimary, { backgroundColor: colors.gold600, marginTop: 24 }]} onPress={() => setPixStep("form")}>
                  <Text style={styles.btnPrimaryText}>Tentar novamente</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.btnCancel} onPress={() => setShowPix(false)}>
                  <Text style={[styles.btnCancelText, { color: colors.platina }]}>Fechar</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ── Modal: Enviar Cripto (GTK) ────────────────────────────────────── */}
      <Modal visible={showGtk} animationType="slide" transparent presentationStyle="overFullScreen">
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.overlay}>
          <View style={[styles.sheet, { backgroundColor: "#1A1300" }]}>
            <View style={styles.sheetHandle} />
            <Text style={[styles.sheetTitle, { color: colors.gold600 }]}>Enviar GTK</Text>

            {gtkStep === "form" && (
              <>
                <View style={[styles.infoBox, { borderColor: colors.borderGold }]}>
                  <Text style={[styles.infoText, { color: colors.platina }]}>
                    ⬡  Gold Token (GTK) — transferência na Ethereum Mainnet. Irreversível.
                  </Text>
                </View>
                <Text style={[styles.inputLabel, { color: colors.platina }]}>Endereço de destino (0x...)</Text>
                <TextInput
                  style={[styles.input, { color: colors.whiteGold, borderColor: colors.borderGold }]}
                  placeholder="0x0000000000000000000000000000000000000000"
                  placeholderTextColor={colors.platina}
                  value={gtkAddress}
                  onChangeText={setGtkAddress}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
                <Text style={[styles.inputLabel, { color: colors.platina }]}>Quantidade (GTK)</Text>
                <TextInput
                  style={[styles.input, { color: colors.whiteGold, borderColor: colors.borderGold }]}
                  placeholder="0.0000"
                  placeholderTextColor={colors.platina}
                  value={gtkAmount}
                  onChangeText={setGtkAmount}
                  keyboardType="decimal-pad"
                />
                <Text style={[styles.walletInfo, { color: colors.platina }]}>
                  Sua carteira: {user?.walletAddress ? user.walletAddress.slice(0, 10) + "..." + user.walletAddress.slice(-6) : "não encontrada"}
                </Text>
                <TouchableOpacity style={[styles.btnPrimary, { backgroundColor: colors.gold600 }]} onPress={handleSendGtk}>
                  <Text style={styles.btnPrimaryText}>Enviar GTK</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.btnCancel} onPress={() => setShowGtk(false)}>
                  <Text style={[styles.btnCancelText, { color: colors.platina }]}>Cancelar</Text>
                </TouchableOpacity>
              </>
            )}

            {gtkStep === "loading" && (
              <View style={styles.stateCenter}>
                <ActivityIndicator color={colors.gold600} size="large" />
                <Text style={[styles.stateText, { color: colors.platina }]}>Assinando e enviando transação...</Text>
              </View>
            )}

            {gtkStep === "success" && (
              <View style={styles.stateCenter}>
                <Text style={styles.successIcon}>✓</Text>
                <Text style={[styles.stateTitle, { color: colors.whiteGold }]}>GTK enviado!</Text>
                <Text style={[styles.stateText, { color: colors.platina }]}>
                  {gtkAmount} GTK enviados. Confirmação em ~15s.
                </Text>
                <Text style={[styles.txIdText, { color: colors.platina }]} numberOfLines={1} ellipsizeMode="middle">
                  Tx: {gtkTxHash}
                </Text>
                <TouchableOpacity style={[styles.btnPrimary, { backgroundColor: colors.gold600, marginTop: 24 }]} onPress={() => setShowGtk(false)}>
                  <Text style={styles.btnPrimaryText}>Fechar</Text>
                </TouchableOpacity>
              </View>
            )}

            {gtkStep === "error" && (
              <View style={styles.stateCenter}>
                <Text style={styles.errorIcon}>✕</Text>
                <Text style={[styles.stateTitle, { color: "#E24B4A" }]}>Erro no envio</Text>
                <Text style={[styles.stateText, { color: colors.platina }]}>{gtkError}</Text>
                <TouchableOpacity style={[styles.btnPrimary, { backgroundColor: colors.gold600, marginTop: 24 }]} onPress={() => setGtkStep("form")}>
                  <Text style={styles.btnPrimaryText}>Tentar novamente</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.btnCancel} onPress={() => setShowGtk(false)}>
                  <Text style={[styles.btnCancelText, { color: colors.platina }]}>Fechar</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#080800" },
  orbTopRight: {
    position: "absolute",
    width: 320,
    height: 320,
    borderRadius: 160,
    backgroundColor: "#C9960C",
    opacity: 0.05,
    top: -100,
    right: -100,
  },
  orbBottomLeft: {
    position: "absolute",
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: "#C9960C",
    opacity: 0.04,
    bottom: 100,
    left: -80,
  },
  safe: { flex: 1 },
  scroll: { flex: 1 },

  // Header
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 16,
  },
  headerLeft: { gap: 4 },
  greeting: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    color: "#6A5A30",
    letterSpacing: 0.3,
  },
  bankNameRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  bankAccent: { width: 3, height: 14, borderRadius: 2, backgroundColor: "#C9960C" },
  bankName: {
    fontFamily: "Inter_700Bold",
    fontSize: 18,
    color: "#C9960C",
    letterSpacing: 2,
  },
  avatarOuter: {
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: 1,
    borderColor: "#C9960C",
    justifyContent: "center",
    alignItems: "center",
    opacity: 0.9,
  },
  avatarInner: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#1A1000",
    justifyContent: "center",
    alignItems: "center",
  },
  avatar: {
    fontFamily: "Inter_700Bold",
    fontSize: 16,
    color: "#C9960C",
  },
  headerDivider: {
    height: 1,
    backgroundColor: "#1A1500",
    marginHorizontal: 20,
    marginBottom: 8,
  },

  // Balance
  balanceLoading: { paddingVertical: 28, alignItems: "center" },
  totalSection: { paddingHorizontal: 20, paddingVertical: 16, alignItems: "center", gap: 6 },
  totalLabel: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    color: "#6A5A30",
    letterSpacing: 1.5,
    textTransform: "uppercase",
  },
  totalValue: {
    fontFamily: "Inter_700Bold",
    fontSize: 40,
    color: "#F5F0E8",
    letterSpacing: -1,
  },
  totalUnderline: {
    width: 40,
    height: 2,
    borderRadius: 1,
    backgroundColor: "#C9960C",
    opacity: 0.6,
    marginTop: 4,
  },

  // Quick actions
  actionsRow: {
    flexDirection: "row",
    marginHorizontal: 16,
    marginTop: 16,
    gap: 12,
  },
  actionBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  actionIcon: { fontSize: 18 },
  actionLabel: { fontFamily: "Inter_600SemiBold", fontSize: 14 },

  // Summary cards
  summaryRow: {
    flexDirection: "row",
    marginHorizontal: 16,
    marginTop: 16,
    gap: 10,
  },
  summaryCard: {
    flex: 1,
    backgroundColor: "#0F0D00",
    borderRadius: 14,
    padding: 14,
    gap: 6,
    borderWidth: 1,
    borderColor: "#1A1500",
    overflow: "hidden",
  },
  summaryCardAccent: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 2,
    backgroundColor: "#C9960C",
    opacity: 0.4,
  },
  summaryLabel: {
    fontFamily: "Inter_400Regular",
    fontSize: 11,
    color: "#6A5A30",
    letterSpacing: 0.5,
  },
  summaryValue: {
    fontFamily: "Inter_700Bold",
    fontSize: 16,
    color: "#F5F0E8",
  },

  // Section
  section: {
    marginHorizontal: 16,
    marginTop: 16,
    backgroundColor: "#0F0D00",
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: "#1A1500",
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 16,
    flex: 1,
  },
  sectionTitle: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 13,
    color: "#C9960C",
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  sectionLine: { flex: 1, height: 1, backgroundColor: "#1A1500" },

  // Flow
  flowRow: { flexDirection: "row", alignItems: "center" },
  flowItem: { flex: 1, gap: 8, alignItems: "center" },
  flowIconRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  flowDot: { width: 6, height: 6, borderRadius: 3 },
  flowLabel: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    color: "#6A5A30",
  },
  flowValue: {
    fontFamily: "Inter_700Bold",
    fontSize: 18,
  },
  flowDivider: {
    width: 1,
    height: 48,
    backgroundColor: "#1A1500",
    marginHorizontal: 16,
  },

  // Transactions
  txSection: { marginHorizontal: 16, marginTop: 16 },
  txHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  seeAllBtn: {
    borderWidth: 1,
    borderColor: "#2A2000",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  seeAll: {
    fontFamily: "Inter_500Medium",
    fontSize: 12,
    color: "#C9960C",
  },
  txList: {
    backgroundColor: "#0F0D00",
    borderRadius: 16,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#1A1500",
  },
  emptyBox: {
    backgroundColor: "#0F0D00",
    borderRadius: 16,
    padding: 36,
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderColor: "#1A1500",
  },
  emptyIcon: {
    fontFamily: "Inter_300Light",
    fontSize: 24,
    color: "#2A2000",
    marginBottom: 4,
  },
  emptyText: {
    fontFamily: "Inter_500Medium",
    fontSize: 14,
    color: "#4A3A20",
  },
  emptySubtext: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    color: "#2A2000",
  },

  // Modal
  overlay: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.7)" },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    paddingTop: 12,
    minHeight: 380,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#3A2F00",
    alignSelf: "center",
    marginBottom: 20,
  },
  sheetTitle: { fontFamily: "Inter_700Bold", fontSize: 20, marginBottom: 20 },
  inputLabel: { fontFamily: "Inter_400Regular", fontSize: 13, marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    marginBottom: 16,
    backgroundColor: "#0D0D0D",
  },
  infoBox: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    marginBottom: 16,
  },
  infoText: { fontFamily: "Inter_400Regular", fontSize: 13, lineHeight: 18 },
  walletInfo: { fontFamily: "Inter_400Regular", fontSize: 12, marginBottom: 20, textAlign: "center" },
  btnPrimary: {
    paddingVertical: 16,
    borderRadius: 14,
    alignItems: "center",
    marginBottom: 10,
  },
  btnPrimaryText: { fontFamily: "Inter_700Bold", fontSize: 16, color: "#0D0D0D" },
  btnCancel: { paddingVertical: 12, alignItems: "center" },
  btnCancelText: { fontFamily: "Inter_500Medium", fontSize: 15 },

  // State screens
  stateCenter: { alignItems: "center", paddingVertical: 20 },
  successIcon: { fontSize: 56, color: "#1D9E75", marginBottom: 12 },
  errorIcon: { fontSize: 56, color: "#E24B4A", marginBottom: 12 },
  stateTitle: { fontFamily: "Inter_700Bold", fontSize: 22, marginBottom: 8 },
  stateText: { fontFamily: "Inter_400Regular", fontSize: 14, textAlign: "center", lineHeight: 20, paddingHorizontal: 8 },
  txIdText: { fontFamily: "Inter_400Regular", fontSize: 11, marginTop: 8, paddingHorizontal: 16, textAlign: "center" },
});
