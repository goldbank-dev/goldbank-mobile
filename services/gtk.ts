import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Platform } from 'react-native';
import { api } from './api';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface GTKBalance {
  gtkBalance: string;        // em wei (string para precisão)
  goldGrams: string;         // gramas de ouro formatadas
  goldValueBRL: string;      // valor em BRL
  goldValueUSD: string;
  error?: string;
}

export interface GTKPrice {
  goldPricePerGram: number;  // USD por grama
  currency: string;
  source: string;
}

export interface GTKDepositRequest {
  amountBRL: number;
  userAddress: string;
  description?: string;
}

export interface GTKDepositResponse {
  pixId: string;
  qrCodeBase64: string;
  qrCodePayload: string;
  amountBRL: number;
  goldGrams: string;
  estimatedGTK: string;
  expiresAt: string;
}

export interface GTKWithdrawRequest {
  amountGTK: string;
  pixKey: string;
  userAddress: string;
}

export interface IntegrityCheckResponse {
  isValid: boolean;
  verdict?: string;
  message?: string;
}

// ─── Fingerprint headers para requisições financeiras ────────────────────────
export function fingerprintHeaders() {
  return {
    'X-Request-Timestamp': Date.now().toString(),
    'X-App-Platform': Platform.OS,
    'X-App-Version': '1.0.0',
  };
}

// ─── Hooks ───────────────────────────────────────────────────────────────────

export const useGetGTKBalance = (address?: string) => {
  return useQuery<GTKBalance>({
    queryKey: ['gtk-balance', address],
    queryFn: async () => {
      if (!address) throw new Error('Endereço não informado');
      const { data } = await api.get(`/api/gtk/balance/${address}`);
      return data;
    },
    enabled: !!address && /^0x[a-fA-F0-9]{40}$/.test(address),
    refetchInterval: 30_000,
    retry: 1,
  });
};

export const useGetGTKPrice = () => {
  return useQuery<GTKPrice>({
    queryKey: ['gtk-price'],
    queryFn: async () => {
      const { data } = await api.get('/api/gtk/price');
      return data;
    },
    refetchInterval: 60_000,
    retry: 2,
  });
};

export const useCreateGTKDeposit = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: GTKDepositRequest): Promise<GTKDepositResponse> => {
      const { data } = await api.post('/api/gtk/deposit/pix/create', payload, {
        headers: fingerprintHeaders(),
      });
      return data;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['gtk-balance', variables.userAddress] });
      queryClient.invalidateQueries({ queryKey: ['wallet-balance'] });
    },
  });
};

export const useWithdrawGTK = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: GTKWithdrawRequest) => {
      const { data } = await api.post('/api/gtk/withdraw', payload, {
        headers: fingerprintHeaders(),
      });
      return data;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['gtk-balance', variables.userAddress] });
    },
  });
};

export const useVerifyIntegrity = () => {
  return useMutation({
    mutationFn: async (payload: { token: string; platform: string }): Promise<IntegrityCheckResponse> => {
      const { data } = await api.post('/api/security/verify-integrity', payload);
      return data;
    },
  });
};

// ─── Formatadores GTK ────────────────────────────────────────────────────────

export function formatGoldGrams(grams: string | number): string {
  const n = typeof grams === 'string' ? parseFloat(grams) : grams;
  if (isNaN(n)) return '0,000g';
  if (n < 0.001) return '< 0,001g';
  return n.toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 }) + 'g';
}

export function formatGTKToken(wei: string): string {
  try {
    const n = parseFloat(wei) / 1e18;
    return n.toLocaleString('pt-BR', { minimumFractionDigits: 4, maximumFractionDigits: 4 }) + ' GTK';
  } catch {
    return '0,0000 GTK';
  }
}
