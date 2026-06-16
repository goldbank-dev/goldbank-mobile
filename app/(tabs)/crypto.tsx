import { LinearGradient } from "expo-linear-gradient";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { CryptoRow } from "@/components/CryptoRow";
import { useAuth } from "@/context/auth";
import { useColors } from "@/hooks/useColors";
import { formatBRL } from "@/utils/formatters";
import {
  useBuyCrypto,
  useGetBinancePrices,
  useGetMbPrices,
  useSaveMbCredentials,
  useCreateGTKDeposit,
  useGetGTKPrice,
  useGetGTKBalance,
  formatGoldGrams,
} from "@/services";

const BUYABLE = ["BTC", "ETH", "SOL", "XRP", "BNB", "ADA", "USDT"];

type Tab = "gold" | "mb" | "binance";

export default function CryptoScreen() {
  const colors = useColors();
  const { user } = useAuth();
  const [tab, setTab] = useState<Tab>("mb");
  const [buyModal, setBuyModal] = useState(false);
  const [selectedCoin, setSelectedCoin] = useState<string | null>(null);
  const [amountBRL, setAmountBRL] = useState("");
  const [credModal, setCredModal] = useState(false);
  const [mbKey, setMbKey] = useState("");
  const [mbSecret, setMbSecret] = useState("");
  const [mbAccount, setMbAccount] = useState("");

  const { data: binancePrices, isLoading: binanceLoading, refetch: refetchBinance } = useGetBinancePrices();
  const { data: mbPrices, isLoading: mbLoading, refetch: refetchMb } = useGetMbPrices();
  const { data: gtkPrice, isLoading: gtkPriceLoading, refetch: refetchGTKPrice } = useGetGTKPrice();
  const { data: gtkBalance, refetch: refetchGTKBalance } = useGetGTKBalance(user?.walletAddress);

  const buyMutation = useBuyCrypto();
  const credMutation = useSaveMbCredentials();
  const gtkDepositMutation = useCreateGTKDeposit();

  const [refreshing, setRefreshing] = useState(false);
  async function onRefresh() {
    setRefreshing(true);
    await Promise.all([refetchBinance(), refetchMb(), refetchGTKPrice(), refetchGTKBalance()]);
    setRefreshing(false);
  }

  async function handleBuy() {
    if (!selectedCoin) return;
    const val = parseFloat(amountBRL.replace(",", "."));
    if (!val || val < 10) {
      Alert.alert("Valor mínimo", "O valor mínimo para compra é R$ 10,00.");
      return;
    }
    try {
      const result = await buyMutation.mutateAsync({ data: { coin: selectedCoin, amountBRL: val } });
      Alert.alert("Compra realizada!", `${result.estimatedCoinAmount.toFixed(8)} ${result.coin}\nPor ${formatBRL(result.amountBRL)}`);
      setBuyModal(false);
      setAmountBRL("");
    } catch (e: unknown) {
      Alert.alert("Erro", e instanceof Error ? e.message : "Erro ao comprar cripto.");
    }
  }

  async function handleBuyGold() {
    const val = parseFloat(amountBRL.replace(",", "."));
    if (!val || val < 10) {
      Alert.alert("Valor mínimo", "O valor mínimo para compra de ouro é R$ 10,00.");
      return;
    }
    if (!user?.walletAddress) {
      Alert.alert("Carteira necessária", "Configure seu endereço Ethereum no perfil para comprar GTK.");
      return;
    }
    try {
      const result = await gtkDepositMutation.mutateAsync({
        amountBRL: val,
        userAddress: user.walletAddress,
        description: "Compra de Ouro GTK",
      });
      Alert.alert(
        "PIX Gerado!",
        `Pague R$ ${formatBRL(result.amountBRL)} via PIX.\nVocê receberá ≈ ${result.goldGrams}g de ouro (GTK) após a confirmação.`,
        [{ text: "Ver QR Code", onPress: () => { setBuyModal(false); setAmountBRL(""); } }],
      );
    } catch (e: unknown) {
      Alert.alert("Erro", e instanceof Error ? e.message : "Erro ao iniciar compra de ouro.");
    }
  }

  async function handleSaveCred() {
    if (!mbKey.trim() || !mbSecret.trim() || !mbAccount.trim()) {
      Alert.alert("Preencha todos os campos");
      return;
    }
    try {
      await credMutation.mutateAsync({ data: { mbApiKey: mbKey.trim(), mbApiSecret: mbSecret.trim(), mbAccountId: mbAccount.trim() } });
      Alert.alert("Credenciais salvas!", "Suas credenciais Mercado Bitcoin foram salvas com AES-256.");
      setCredModal(false);
    } catch (e: unknown) {
      Alert.alert("Erro", e instanceof Error ? e.message : "Erro ao salvar credenciais.");
    }
  }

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
                <Text style={styles.headerSub}>Mercado</Text>
                <Text style={styles.screenTitle}>Cripto</Text>
              </View>
            </View>
            {tab !== "gold" && (
              <TouchableOpacity style={styles.credBtn} onPress={() => setCredModal(true)}>
                <Text style={styles.credBtnText}>MB API</Text>
              </TouchableOpacity>
            )}
          </View>

          <View style={styles.headerDivider} />

          {/* Tab switcher */}
          <View style={styles.tabs}>
            {(["mb", "binance", "gold"] as Tab[]).map((t) => (
              <TouchableOpacity
                key={t}
                style={styles.tabItem}
                onPress={() => setTab(t)}
                activeOpacity={0.8}
              >
                {tab === t ? (
                  <LinearGradient
                    colors={["#E8B422", "#C9960C", "#A87800"]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.tabActive}
                  >
                    <Text style={styles.tabTextActive}>
                      {t === "mb" ? "Mercado Bitcoin" : t === "binance" ? "Binance" : "⬡ Ouro GTK"}
                    </Text>
                  </LinearGradient>
                ) : (
                  <View style={styles.tabInactive}>
                    <Text style={styles.tabTextInactive}>
                      {t === "mb" ? "Mercado Bitcoin" : t === "binance" ? "Binance" : "⬡ Ouro"}
                    </Text>
                  </View>
                )}
              </TouchableOpacity>
            ))}
          </View>

          {/* ── TAB: MB ────────────────────────────────────────────── */}
          {tab === "mb" && (
            mbLoading ? (
              <View style={styles.loadingBox}>
                <ActivityIndicator color={colors.gold600} size="large" />
                <Text style={styles.loadingText}>Carregando preços...</Text>
              </View>
            ) : (
              <>
                <View style={styles.sourceBadgeRow}>
                  <View style={styles.sourceBadge}>
                    <View style={styles.liveDot} />
                    <Text style={styles.sourceBadgeText}>Mercado Bitcoin — ao vivo</Text>
                  </View>
                  <Text style={styles.updateHint}>Atualiza a cada 30s</Text>
                </View>
                <View style={styles.list}>
                  {Array.isArray(mbPrices) && mbPrices.map((p, i) => (
                    <TouchableOpacity
                      key={p.coin}
                      onPress={() => {
                        if (BUYABLE.includes(p.coin)) {
                          setSelectedCoin(p.coin);
                          setBuyModal(true);
                        }
                      }}
                      activeOpacity={BUYABLE.includes(p.coin) ? 0.75 : 1}
                      style={[
                        styles.rowWrapper,
                        i < mbPrices.length - 1 && styles.rowBorder,
                        BUYABLE.includes(p.coin) && styles.rowBuyable,
                      ]}
                    >
                      <CryptoRow symbol={p.coin} price={p.last} openPrice={p.open} />
                      {BUYABLE.includes(p.coin) && (
                        <View style={styles.buyTag}>
                          <Text style={styles.buyTagText}>comprar</Text>
                        </View>
                      )}
                    </TouchableOpacity>
                  ))}
                </View>
              </>
            )
          )}

          {/* ── TAB: BINANCE ──────────────────────────────────────── */}
          {tab === "binance" && (
            binanceLoading ? (
              <View style={styles.loadingBox}>
                <ActivityIndicator color={colors.gold600} size="large" />
                <Text style={styles.loadingText}>Carregando preços...</Text>
              </View>
            ) : (
              <>
                <View style={styles.sourceBadgeRow}>
                  <View style={styles.sourceBadge}>
                    <View style={[styles.liveDot, { backgroundColor: "#FFD700" }]} />
                    <Text style={styles.sourceBadgeText}>Binance — ao vivo</Text>
                  </View>
                  <Text style={styles.updateHint}>Atualiza a cada 30s</Text>
                </View>
                <View style={styles.list}>
                  {(binancePrices ?? []).map((p, i) => (
                    <View
                      key={p.symbol}
                      style={[
                        styles.rowWrapper,
                        i < (binancePrices?.length ?? 0) - 1 && styles.rowBorder,
                      ]}
                    >
                      <CryptoRow
                        symbol={p.symbol.replace("USDT", "").replace("BRL", "")}
                        price={p.price}
                      />
                    </View>
                  ))}
                </View>
              </>
            )
          )}

          {/* ── TAB: OURO GTK ─────────────────────────────────────── */}
          {tab === "gold" && (
            <View style={styles.goldSection}>
              <View style={styles.goldHeader}>
                <View>
                  <Text style={styles.goldTitle}>Gold Token (GTK)</Text>
                  <Text style={styles.goldSubtitle}>1 GTK = 1 grama de ouro 99,99%</Text>
                </View>
                <View style={styles.gtkBadge}>
                  <Text style={styles.gtkBadgeText}>⬡ GTK</Text>
                </View>
              </View>

              {gtkPriceLoading ? (
                <ActivityIndicator color="#FFD700" style={{ paddingVertical: 20 }} />
              ) : (
                <View style={styles.priceRow}>
                  <View style={styles.priceItem}>
                    <Text style={styles.priceLabel}>Preço do Ouro</Text>
                    <Text style={styles.priceValue}>
                      US$ {gtkPrice?.goldPricePerGram?.toFixed(2) ?? '—'}/g
                    </Text>
                  </View>
                  <View style={styles.priceDivider} />
                  <View style={styles.priceItem}>
                    <Text style={styles.priceLabel}>Fonte</Text>
                    <Text style={styles.priceSource}>
                      {gtkPrice?.source ?? 'GTK Oracle'}
                    </Text>
                  </View>
                </View>
              )}

              <View style={styles.gtkBalanceBox}>
                <Text style={styles.gtkBalanceLabel}>Meu saldo em ouro</Text>
                <Text style={styles.gtkBalanceValue}>
                  {formatGoldGrams(gtkBalance?.goldGrams ?? '0')}
                </Text>
                {gtkBalance?.goldValueBRL && parseFloat(gtkBalance.goldValueBRL) > 0 && (
                  <Text style={styles.gtkBalanceBRL}>
                    ≈ {formatBRL(parseFloat(gtkBalance.goldValueBRL))}
                  </Text>
                )}
              </View>

              <TouchableOpacity
                style={styles.buyGoldBtn}
                onPress={() => { setSelectedCoin("GTK"); setBuyModal(true); }}
                activeOpacity={0.85}
              >
                <Text style={styles.buyGoldBtnText}>Comprar Ouro via PIX</Text>
              </TouchableOpacity>

              <View style={styles.infoCards}>
                {[
                  { label: "Lastro", value: "100% ouro físico" },
                  { label: "Custódia", value: "Brink's" },
                  { label: "Padrão", value: "ERC-20 Upgradeable" },
                  { label: "Resgate", value: "Mín. 100g" },
                ].map((item) => (
                  <View key={item.label} style={styles.infoCard}>
                    <Text style={styles.infoLabel}>{item.label}</Text>
                    <Text style={styles.infoValue}>{item.value}</Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          {/* Hint */}
          {tab !== "gold" && (
            <View style={styles.hintRow}>
              <View style={styles.hintLine} />
              <Text style={styles.hint}>
                {tab === "mb" ? "Toque para comprar via Mercado Bitcoin" : "Somente visualização"}
              </Text>
              <View style={styles.hintLine} />
            </View>
          )}

          <View style={{ height: 100 }} />
        </ScrollView>

        {/* Buy Modal */}
        <Modal visible={buyModal} transparent animationType="slide" onRequestClose={() => setBuyModal(false)}>
          <View style={styles.modalOverlay}>
            <View style={styles.modalSheet}>
              <View style={styles.modalHandle} />
              <View style={styles.modalHeader}>
                <View style={styles.headerAccent} />
                <Text style={styles.modalTitle}>
                  {selectedCoin === "GTK" ? "⬡ Comprar Ouro (GTK)" : `Comprar ${selectedCoin}`}
                </Text>
              </View>
              <Text style={styles.modalSubtitle}>
                {selectedCoin === "GTK"
                  ? "Ouro creditado automaticamente após o PIX"
                  : "Valor em BRL — mínimo R$ 10,00"}
              </Text>

              <View style={styles.inputWrapper}>
                <Text style={styles.inputPrefix}>R$</Text>
                <TextInput
                  style={styles.modalInput}
                  value={amountBRL}
                  onChangeText={setAmountBRL}
                  placeholder="0,00"
                  placeholderTextColor="#2A2000"
                  keyboardType="decimal-pad"
                  autoFocus
                />
              </View>

              <TouchableOpacity
                onPress={selectedCoin === "GTK" ? handleBuyGold : handleBuy}
                disabled={buyMutation.isPending || gtkDepositMutation.isPending}
                style={{ opacity: buyMutation.isPending || gtkDepositMutation.isPending ? 0.6 : 1 }}
              >
                <LinearGradient
                  colors={selectedCoin === "GTK" ? ["#FFD700", "#D4A017", "#B8860B"] : ["#E8B422", "#C9960C", "#A87800"]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.modalBtn}
                >
                  {buyMutation.isPending || gtkDepositMutation.isPending ? (
                    <ActivityIndicator color="#1A1300" />
                  ) : (
                    <Text style={styles.modalBtnText}>
                      {selectedCoin === "GTK" ? "Gerar PIX + Mint Ouro" : "Confirmar compra"}
                    </Text>
                  )}
                </LinearGradient>
              </TouchableOpacity>

              <TouchableOpacity onPress={() => setBuyModal(false)} style={styles.cancelBtn}>
                <Text style={styles.cancelText}>Cancelar</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

        {/* Credentials Modal */}
        <Modal visible={credModal} transparent animationType="slide" onRequestClose={() => setCredModal(false)}>
          <View style={styles.modalOverlay}>
            <View style={styles.modalSheet}>
              <View style={styles.modalHandle} />
              <View style={styles.modalHeader}>
                <View style={styles.headerAccent} />
                <Text style={styles.modalTitle}>Credenciais MB</Text>
              </View>
              <Text style={styles.modalSubtitle}>
                Chaves armazenadas com criptografia AES-256.
              </Text>

              {[
                { label: "API Key", value: mbKey, set: setMbKey, placeholder: "Sua MB API Key" },
                { label: "API Secret", value: mbSecret, set: setMbSecret, placeholder: "Seu MB API Secret", secure: true },
                { label: "Account ID", value: mbAccount, set: setMbAccount, placeholder: "ID da conta MB" },
              ].map((f) => (
                <View key={f.label} style={styles.credField}>
                  <Text style={styles.credLabel}>{f.label}</Text>
                  <TextInput
                    style={styles.credInput}
                    value={f.value}
                    onChangeText={f.set}
                    placeholder={f.placeholder}
                    placeholderTextColor="#2A2000"
                    secureTextEntry={f.secure}
                    autoCapitalize="none"
                    autoCorrect={false}
                  />
                </View>
              ))}

              <TouchableOpacity
                onPress={handleSaveCred}
                disabled={credMutation.isPending}
                style={{ opacity: credMutation.isPending ? 0.6 : 1 }}
              >
                <LinearGradient
                  colors={["#E8B422", "#C9960C", "#A87800"]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.modalBtn}
                >
                  {credMutation.isPending ? (
                    <ActivityIndicator color="#1A1300" />
                  ) : (
                    <Text style={styles.modalBtnText}>Salvar credenciais</Text>
                  )}
                </LinearGradient>
              </TouchableOpacity>

              <TouchableOpacity onPress={() => setCredModal(false)} style={styles.cancelBtn}>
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
  credBtn: {
    borderWidth: 1, borderColor: "#2A2000", borderRadius: 8,
    paddingHorizontal: 12, paddingVertical: 6, backgroundColor: "rgba(201,150,12,0.06)",
  },
  credBtnText: { fontFamily: "Inter_600SemiBold", fontSize: 12, color: "#C9960C", letterSpacing: 1 },
  headerDivider: { height: 1, backgroundColor: "#1A1500", marginHorizontal: 20, marginBottom: 16 },

  tabs: {
    flexDirection: "row", marginHorizontal: 16, marginBottom: 12,
    backgroundColor: "#0F0D00", borderRadius: 14, padding: 4, gap: 4,
    borderWidth: 1, borderColor: "#1A1500",
  },
  tabItem: { flex: 1 },
  tabActive: { borderRadius: 10, paddingVertical: 10, alignItems: "center" },
  tabInactive: { borderRadius: 10, paddingVertical: 10, alignItems: "center" },
  tabTextActive: { fontFamily: "Inter_700Bold", fontSize: 12, color: "#1A1300" },
  tabTextInactive: { fontFamily: "Inter_500Medium", fontSize: 12, color: "#4A3A20" },

  sourceBadgeRow: {
    flexDirection: "row", justifyContent: "space-between",
    alignItems: "center", marginHorizontal: 16, marginBottom: 10,
  },
  sourceBadge: { flexDirection: "row", alignItems: "center", gap: 6 },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#6ABF70" },
  sourceBadgeText: { fontFamily: "Inter_400Regular", fontSize: 11, color: "#4A3A20" },
  updateHint: { fontFamily: "Inter_400Regular", fontSize: 11, color: "#2A2000" },

  loadingBox: { padding: 48, alignItems: "center", gap: 12 },
  loadingText: { fontFamily: "Inter_400Regular", fontSize: 13, color: "#4A3A20" },

  list: {
    marginHorizontal: 16, borderRadius: 16, overflow: "hidden",
    backgroundColor: "#0F0D00", borderWidth: 1, borderColor: "#1A1500",
  },
  rowWrapper: { position: "relative" },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: "#1A1500" },
  rowBuyable: { backgroundColor: "rgba(201,150,12,0.02)" },
  buyTag: {
    position: "absolute", right: 16, top: "50%",
    borderWidth: 1, borderColor: "#2A2000", borderRadius: 6,
    paddingHorizontal: 7, paddingVertical: 2,
    backgroundColor: "rgba(201,150,12,0.06)",
    transform: [{ translateY: -10 }],
  },
  buyTagText: { fontFamily: "Inter_400Regular", fontSize: 10, color: "#C9960C", letterSpacing: 0.5 },

  hintRow: { flexDirection: "row", alignItems: "center", gap: 10, marginHorizontal: 16, marginTop: 14 },
  hintLine: { flex: 1, height: 1, backgroundColor: "#1A1500" },
  hint: { fontFamily: "Inter_400Regular", fontSize: 11, color: "#2A2000" },

  // GTK section
  goldSection: { marginHorizontal: 16, backgroundColor: "#0F0D00", borderRadius: 16, padding: 20, gap: 16, borderWidth: 1, borderColor: "#1A1500" },
  goldHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  goldTitle: { fontFamily: "Inter_700Bold", fontSize: 16, color: "#FFD700" },
  goldSubtitle: { fontFamily: "Inter_400Regular", fontSize: 12, color: "rgba(255,215,0,0.65)", marginTop: 2 },
  gtkBadge: { backgroundColor: "rgba(255,215,0,0.15)", borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4, borderWidth: 1, borderColor: "rgba(255,215,0,0.3)" },
  gtkBadgeText: { fontFamily: "Inter_700Bold", fontSize: 12, color: "#FFD700", letterSpacing: 1 },
  priceRow: { flexDirection: "row", alignItems: "center" },
  priceItem: { flex: 1, gap: 4 },
  priceLabel: { fontFamily: "Inter_400Regular", fontSize: 12, color: "#6A5A30" },
  priceValue: { fontFamily: "Inter_700Bold", fontSize: 18, color: "#FFD700" },
  priceSource: { fontFamily: "Inter_500Medium", fontSize: 13, color: "#4A3A20" },
  priceDivider: { width: 1, height: 40, backgroundColor: "#1A1500", marginHorizontal: 16 },
  gtkBalanceBox: { borderWidth: 1, borderColor: "rgba(255,215,0,0.2)", borderRadius: 12, padding: 16, gap: 4, backgroundColor: "rgba(255,215,0,0.03)" },
  gtkBalanceLabel: { fontFamily: "Inter_400Regular", fontSize: 12, color: "#6A5A30" },
  gtkBalanceValue: { fontFamily: "Inter_700Bold", fontSize: 28, color: "#FFD700" },
  gtkBalanceBRL: { fontFamily: "Inter_500Medium", fontSize: 13, color: "#4A3A20" },
  buyGoldBtn: { backgroundColor: "#FFD700", borderRadius: 14, paddingVertical: 15, alignItems: "center" },
  buyGoldBtnText: { fontFamily: "Inter_700Bold", fontSize: 16, color: "#1A1300" },
  infoCards: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  infoCard: { borderWidth: 1, borderColor: "rgba(255,215,0,0.15)", backgroundColor: "rgba(255,215,0,0.03)", borderRadius: 10, padding: 10, minWidth: "47%", flex: 1 },
  infoLabel: { fontFamily: "Inter_400Regular", fontSize: 11, color: "#6A5A30", marginBottom: 2 },
  infoValue: { fontFamily: "Inter_600SemiBold", fontSize: 13, color: "#FFD700" },

  // Modal
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.8)", justifyContent: "flex-end" },
  modalSheet: {
    backgroundColor: "#0F0D00", borderTopLeftRadius: 28, borderTopRightRadius: 28,
    padding: 24, gap: 14, borderTopWidth: 1, borderColor: "#2A2000",
  },
  modalHandle: { width: 40, height: 4, borderRadius: 2, backgroundColor: "#2A2000", alignSelf: "center", marginBottom: 4 },
  modalHeader: { flexDirection: "row", alignItems: "center", gap: 10 },
  modalTitle: { fontFamily: "Inter_700Bold", fontSize: 20, color: "#F5F0E8" },
  modalSubtitle: { fontFamily: "Inter_400Regular", fontSize: 13, color: "#6A5A30" },

  inputWrapper: {
    flexDirection: "row", alignItems: "center",
    backgroundColor: "#080800", borderWidth: 1, borderColor: "#C9960C",
    borderRadius: 16, paddingHorizontal: 20,
  },
  inputPrefix: { fontFamily: "Inter_700Bold", fontSize: 22, color: "#C9960C", marginRight: 8 },
  modalInput: {
    flex: 1, paddingVertical: 18, fontFamily: "Inter_700Bold",
    fontSize: 32, color: "#F5F0E8",
  },

  modalBtn: {
    borderRadius: 16, paddingVertical: 17, alignItems: "center",
    shadowColor: "#C9960C", shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3, shadowRadius: 10, elevation: 8,
  },
  modalBtnText: { fontFamily: "Inter_700Bold", fontSize: 16, color: "#1A1300" },
  cancelBtn: { alignItems: "center", paddingVertical: 6 },
  cancelText: { fontFamily: "Inter_500Medium", fontSize: 14, color: "#4A3A20" },

  credField: { gap: 6 },
  credLabel: {
    fontFamily: "Inter_500Medium", fontSize: 11, color: "#7A6A40",
    letterSpacing: 1, textTransform: "uppercase",
  },
  credInput: {
    backgroundColor: "#080800", borderWidth: 1, borderColor: "#2A2000",
    borderRadius: 14, paddingVertical: 13, paddingHorizontal: 16,
    fontFamily: "Inter_400Regular", fontSize: 14, color: "#F5F0E8",
  },
});
