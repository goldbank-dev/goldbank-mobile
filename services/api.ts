import axios from 'axios';
import { Platform } from 'react-native';

const BASE_URL =
  process.env.EXPO_PUBLIC_API_URL ||
  'https://goldbank-server-529742420922.southamerica-east1.run.app';

// eslint-disable-next-line no-console
if (__DEV__) console.log('[API] baseURL:', BASE_URL);

export const api = axios.create({
  baseURL: BASE_URL,
  timeout: 12000,
  headers: {
    'Content-Type': 'application/json',
    'X-App-Version': '1.0.0',
  },
});

let authTokenGetter: (() => string | null) | null = null;

export const setAuthTokenGetter = (getter: (() => string | null) | null) => {
  authTokenGetter = getter;
};

api.interceptors.request.use((config) => {
  if (authTokenGetter) {
    const token = authTokenGetter();
    if (token) config.headers.Authorization = `Bearer ${token}`;
  }
  // Adiciona headers de fingerprint em todas as requisições
  config.headers['X-Request-Timestamp'] = Date.now().toString();
  config.headers['X-App-Platform'] = Platform.OS;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    // NÃO limpar authTokenGetter aqui: o getter lê tokenRef.current que
    // já é null quando o usuário não está logado. Anulá-lo aqui quebra
    // requisições autenticadas após um 401 em restoreSession (race condition).
    return Promise.reject(error);
  },
);
