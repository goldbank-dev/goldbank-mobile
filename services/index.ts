import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './api';
import { fingerprintHeaders } from './gtk';

export * from './gtk';

// --- Interfaces ---

export interface WalletBalance {
  balance: number;
  availableBalance: number;
  totalTransferValue: number;
  isDemo?: boolean;
  message?: string;
}

export interface PixDepositResponse {
  qrCodeBase64: string;
  qrCodePayload: string;
  value: number;
  chargeId: string;
}

export interface CryptoPrice {
  coin: string;
  last: number;
  open: number;
}

export interface BinancePrice {
  symbol: string;
  price: number;
}

export interface DashboardSummary {
  totalBalanceBRL: number;
  bankBalanceBRL: number;
  cryptoBalanceBRL: number;
  accountsCount: number;
  monthlyInflow: number;
  monthlyOutflow: number;
}

export interface Transaction {
  id: string;
  type: 'INFLOW' | 'OUTFLOW';
  category: string;
  amount: number;
  description: string;
  date: string;
  status: 'COMPLETED' | 'PENDING' | 'FAILED';
}

// --- Hooks ---

export const useGetDashboardSummary = () => {
  return useQuery<DashboardSummary>({
    queryKey: ['dashboard-summary'],
    queryFn: async () => {
      const { data } = await api.get('/api/dashboard/summary');
      return data;
    },
  });
};

export const useGetRecentTransactions = () => {
  return useQuery<Transaction[]>({
    queryKey: ['recent-transactions'],
    queryFn: async () => {
      const { data } = await api.get('/api/wallet/transactions');
      return data;
    },
  });
};

export const useGetWalletBalance = () => {
  return useQuery<WalletBalance>({
    queryKey: ['wallet-balance'],
    queryFn: async () => {
      const { data } = await api.get('/api/wallet/balance');
      return data;
    },
  });
};

export const useCreatePixDeposit = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: { data: { amount: number; description: string; customerId?: string } }) => {
      const { data } = await api.post('/api/pix/deposit', payload.data);
      return data as PixDepositResponse;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['wallet-balance'] });
    },
  });
};

export const useGetMbPrices = () => {
  return useQuery<CryptoPrice[]>({
    queryKey: ['mb-prices'],
    queryFn: async () => {
      const { data } = await api.get('/api/crypto/mb/prices');
      return data;
    },
    refetchInterval: 30000,
  });
};

export const useGetBinancePrices = () => {
  return useQuery<BinancePrice[]>({
    queryKey: ['binance-prices'],
    queryFn: async () => {
      const { data } = await api.get('/api/crypto/binance/prices');
      return data;
    },
    refetchInterval: 30000,
  });
};

export const useBuyCrypto = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: { data: { coin: string; amountBRL: number } }) => {
      const { data } = await api.post('/api/crypto/buy', payload.data);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['wallet-balance'] });
    },
  });
};

export const useSaveMbCredentials = () => {
  return useMutation({
    mutationFn: async (payload: { data: { mbApiKey: string; mbApiSecret: string; mbAccountId: string } }) => {
      const { data } = await api.post('/api/user/mb-credentials', payload.data);
      return data;
    },
  });
};

export interface SendPixRequest {
  pixKey: string;
  amount: number;
  description?: string;
}

export interface SendPixResponse {
  id: string;
  status: string;
  value: number;
  pixKey: string;
  keyType: string;
}

export interface SendGTKRequest {
  toAddress: string;
  amount: string;
}

export interface SendGTKResponse {
  txHash: string;
  from: string;
  to: string;
  amount: string;
  status: string;
}

export const useSendPix = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: SendPixRequest) => {
      const { data } = await api.post('/api/pix/send', payload, {
        headers: fingerprintHeaders(),
      });
      return data as SendPixResponse;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['wallet-balance'] });
      queryClient.invalidateQueries({ queryKey: ['recent-transactions'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
    },
  });
};

export const useSendGTK = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: SendGTKRequest) => {
      const { data } = await api.post('/api/gtk/transfer', payload, {
        headers: fingerprintHeaders(),
      });
      return data as SendGTKResponse;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['gtk-balance'] });
    },
  });
};

// ─── PIX Keys ─────────────────────────────────────────────────────────────────

export interface PixKey {
  key: string;
  type: 'EMAIL' | 'CPF' | 'CNPJ' | 'PHONE' | 'EVP';
  createdAt: string;
}

export interface PixLookupResult {
  key: string;
  keyType: string;
  keyTypeLabel: string;
  valid: boolean;
}

export const useGetPixKeys = () =>
  useQuery<PixKey[]>({
    queryKey: ['pix-keys'],
    queryFn: async () => {
      const { data } = await api.get('/api/user/pix-keys');
      return data;
    },
  });

export const useAddPixKey = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (key: string) => {
      const { data } = await api.post('/api/user/pix-key', { key });
      return data as { success: boolean; pixKey: PixKey };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pix-keys'] });
    },
  });
};

export const useDeletePixKey = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (key: string) => {
      const { data } = await api.delete(`/api/user/pix-key/${encodeURIComponent(key)}`);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pix-keys'] });
    },
  });
};

export const usePixLookup = () =>
  useMutation({
    mutationFn: async (key: string) => {
      const { data } = await api.get('/api/pix/lookup', { params: { key } });
      return data as PixLookupResult;
    },
  });

// ─── KYC ──────────────────────────────────────────────────────────────────────

export type KYCStatus = 'NOT_STARTED' | 'PENDING' | 'APPROVED' | 'REJECTED';

export interface KYCStatusResponse {
  kycStatus: KYCStatus;
  documents?: Array<{ id: string; type: string; status: string; createdAt?: string }>;
}

export const useGetKYCStatus = () =>
  useQuery<KYCStatusResponse>({
    queryKey: ['kyc-status'],
    queryFn: async () => {
      const { data } = await api.get('/api/user/kyc-status');
      return data;
    },
    refetchInterval: 60_000,
    staleTime: 30_000,
  });

export const useSubmitKYC = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: { frontBase64: string; backBase64: string; selfieBase64: string }) => {
      const { data } = await api.post('/api/user/kyc', payload);
      return data as { success: boolean; kycStatus: KYCStatus; documentId: string; message: string };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['kyc-status'] });
    },
  });
};
