'use strict';
const AsaasProvider = require('./AsaasProvider');
const ItauProvider = require('./ItauProvider');

/**
 * Retorna o provider ativo com base na variável de ambiente BANK_PROVIDER.
 *
 * BANK_PROVIDER=asaas  → AsaasProvider (padrão, funcional para demonstrações)
 * BANK_PROVIDER=itau   → ItauProvider  (em desenvolvimento)
 *
 * Para trocar de banco em produção: alterar secret BANK_PROVIDER no GCP Secret Manager
 * e redeploy. Nenhuma mudança de código necessária.
 */
function createBankProvider() {
  const provider = (process.env.BANK_PROVIDER || 'asaas').toLowerCase();

  if (provider === 'itau') {
    console.log('[BANK] Provider: Itaú');
    return new ItauProvider({
      clientId:      process.env.ITAU_CLIENT_ID,
      clientSecret:  process.env.ITAU_CLIENT_SECRET,
      sandbox:       process.env.ITAU_SANDBOX !== 'false',
      cnpj:          process.env.ITAU_CHAVE_PIX_CNPJ,
      webhookSecret: process.env.ITAU_WEBHOOK_SECRET,
    });
  }

  console.log('[BANK] Provider: Asaas');
  return new AsaasProvider({
    apiKey:       process.env.ASAAS_API_KEY,
    baseUrl:      process.env.ASAAS_BASE_URL,
    walletId:     process.env.ASAAS_WALLET_ID,
    webhookToken: process.env.ASAAS_WEBHOOK_TOKEN,
  });
}

module.exports = { createBankProvider };
