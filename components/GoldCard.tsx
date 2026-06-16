import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useGetGTKBalance, useGetGTKPrice, formatGoldGrams } from '@/services/gtk';
import { useColors } from '@/hooks/useColors';

interface GoldCardProps {
  walletAddress?: string;
}

export function GoldCard({ walletAddress }: GoldCardProps) {
  const colors = useColors();
  const { data: gtkData, isLoading: loadingBalance } = useGetGTKBalance(walletAddress);
  const { data: priceData, isLoading: loadingPrice } = useGetGTKPrice();

  const goldGrams = gtkData?.goldGrams ?? '0';
  const goldValueBRL = gtkData?.goldValueBRL ?? '0';
  const pricePerGram = priceData?.goldPricePerGram;

  const isLoading = loadingBalance || loadingPrice;
  const hasWallet = !!walletAddress;

  return (
    <LinearGradient
      colors={['#1A0A00', '#4A3000', '#8B6914']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.card}
    >
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.tokenBadge}>
          <Text style={styles.tokenSymbol}>⬡ GTK</Text>
        </View>
        <Text style={styles.cardLabel}>GOLD TOKEN</Text>
      </View>

      {/* Balance */}
      <View style={styles.balanceSection}>
        {isLoading ? (
          <ActivityIndicator color="#FFD700" size="small" />
        ) : !hasWallet ? (
          <Text style={styles.noWallet}>Conecte sua carteira para ver seu saldo de ouro</Text>
        ) : (
          <>
            <Text style={styles.gramsLabel}>Saldo em Ouro</Text>
            <Text style={styles.grams}>{formatGoldGrams(goldGrams)}</Text>
            <Text style={styles.brlValue}>
              ≈ R$ {parseFloat(goldValueBRL).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
            </Text>
          </>
        )}
      </View>

      {/* Footer */}
      <View style={styles.footer}>
        <View>
          <Text style={styles.footerLabel}>1 GTK = 1g Au 99,99%</Text>
          {pricePerGram && (
            <Text style={styles.footerPrice}>
              US$ {pricePerGram.toFixed(2)}/g
            </Text>
          )}
        </View>
        <View style={[styles.backingBadge, { backgroundColor: 'rgba(255,215,0,0.2)' }]}>
          <Text style={styles.backingText}>100% LASTREADO</Text>
        </View>
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 22,
    padding: 24,
    marginHorizontal: 16,
    height: 196,
    justifyContent: 'space-between',
    shadowColor: '#FFD700',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.4,
    shadowRadius: 20,
    elevation: 16,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  tokenBadge: {
    backgroundColor: 'rgba(255,215,0,0.15)',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: 'rgba(255,215,0,0.3)',
  },
  tokenSymbol: {
    fontFamily: 'Inter_700Bold',
    fontSize: 13,
    color: '#FFD700',
    letterSpacing: 2,
  },
  cardLabel: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 10,
    color: 'rgba(255,215,0,0.6)',
    letterSpacing: 2,
  },
  balanceSection: {
    flex: 1,
    justifyContent: 'center',
    gap: 2,
  },
  gramsLabel: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    color: 'rgba(255,215,0,0.65)',
  },
  grams: {
    fontFamily: 'Inter_700Bold',
    fontSize: 32,
    color: '#FFD700',
    letterSpacing: -0.5,
  },
  brlValue: {
    fontFamily: 'Inter_500Medium',
    fontSize: 14,
    color: 'rgba(255,215,0,0.8)',
  },
  noWallet: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    color: 'rgba(255,215,0,0.6)',
    lineHeight: 20,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  footerLabel: {
    fontFamily: 'Inter_500Medium',
    fontSize: 11,
    color: 'rgba(255,215,0,0.7)',
  },
  footerPrice: {
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
    color: 'rgba(255,215,0,0.55)',
    marginTop: 2,
  },
  backingBadge: {
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: 'rgba(255,215,0,0.25)',
  },
  backingText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 9,
    color: '#FFD700',
    letterSpacing: 1,
  },
});
