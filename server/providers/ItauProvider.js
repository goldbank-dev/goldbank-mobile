'use strict';
const axios = require('axios');
const BankProvider = require('./BankProvider');

/**
 * Provider Itaú — API PIX (devportal.itau.com.br)
 *
 * Autenticação: OAuth2 client_credentials
 *   Sandbox:   POST https://devportal.itau.com.br/api/jwt
 *   Produção:  POST https://sts.itau.com.br/api/jwt  (+mTLS obrigatório)
 *
 * Access token expira em 300s — renovado automaticamente.
 *
 * TODO produção:
 *   - Gerar certificado auto-assinado e enviar ao gerente Itaú
 *   - Configurar mTLS: passar { httpsAgent } com cert+key no axios
 *   - Registrar webhook: PUT /webhook/{CNPJ}
 *   - Onboarding de clientes: API IaaS (KYC completo)
 */
class ItauProvider extends BankProvider {
  constructor({ clientId, clientSecret, sandbox = true, cnpj, webhookSecret }) {
    super();
    this._clientId = clientId;
    this._clientSecret = clientSecret;
    this._sandbox = sandbox;
    this._cnpj = cnpj;
    this._webhookSecret = webhookSecret;
    this._accessToken = null;
    this._tokenExpiresAt = 0;

    this._authUrl = sandbox
      ? 'https://devportal.itau.com.br/api/jwt'
      : 'https://sts.itau.com.br/api/jwt';

    this._baseUrl = sandbox
      ? 'https://devportal.itau.com.br/sandboxapi/pix_recebimentos_ext_v2/v2'
      : 'https://secure.api.itau/pix_recebimentos/v2';

    // TODO produção: adicionar httpsAgent com mTLS
    // const https = require('https');
    // this._agent = new https.Agent({ cert: fs.readFileSync('cert.pem'), key: fs.readFileSync('key.pem') });
  }

  get name() { return 'itau'; }

  async _getToken() {
    if (this._accessToken && Date.now() < this._tokenExpiresAt - 10000) {
      return this._accessToken;
    }
    const params = new URLSearchParams({ grant_type: 'client_credentials' });
    const { data } = await axios.post(this._authUrl, params.toString(), {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      auth: { username: this._clientId, password: this._clientSecret },
      // TODO produção: httpsAgent: this._agent
    });
    this._accessToken = data.access_token;
    // token dura 300s; guardamos com 10s de margem
    this._tokenExpiresAt = Date.now() + (data.expires_in ?? 300) * 1000;
    return this._accessToken;
  }

  async _request(method, path, data) {
    const token = await this._getToken();
    const res = await axios({ method, url: `${this._baseUrl}${path}`, data, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } });
    return res.data;
  }

  /**
   * No Itaú não existe endpoint simples de "criar cliente".
   * Em produção, o onboarding é feito pela API IaaS (KYC completo).
   * No sandbox/demo, retornamos um ID simulado para não bloquear o fluxo.
   *
   * TODO: implementar fluxo IaaS completo
   *   POST https://devportal.itau.com.br/api/onboarding/...
   */
  async createCustomer({ name, email, cpfCnpj }) {
    if (this._sandbox) {
      // Sandbox: simula criação (Itaú não tem endpoint simples de cliente no sandbox PIX)
      const mockId = `itau_${cpfCnpj.replace(/\D/g, '')}_${Date.now()}`;
      console.log('[ITAU] sandbox createCustomer simulado:', mockId);
      return { customerId: mockId, status: 'ACTIVE' };
    }
    // TODO produção: chamar API IaaS de onboarding
    throw new Error('Itaú produção: implementar onboarding IaaS. Ver: https://devportal.itau.com.br/manual-de-integracao-full-iaas');
  }

  /**
   * POST /cob/{txid} — Cria cobrança PIX imediata
   * O QR Code é retornado no campo `pixCopiaECola`
   */
  async createPixCharge({ customerId, amount, description, externalReference }) {
    const txid = externalReference
      ? externalReference.replace(/[^a-zA-Z0-9]/g, '').slice(0, 35)
      : `GB${Date.now()}`;

    const body = {
      calendario: { expiracao: 86400 },
      devedor: { cpf: customerId.replace(/\D/g, '').slice(0, 11), nome: 'Cliente GoldBank' },
      valor: { original: Number(amount).toFixed(2) },
      chave: this._cnpj || '00000000000000', // chave PIX CNPJ da empresa
      solicitacaoPagador: description || 'Depósito GoldBank',
      infoAdicionais: [{ nome: 'ref', valor: externalReference || txid }],
    };

    const data = await this._request('PUT', `/cob/${txid}`, body);

    return {
      chargeId: data.txid || txid,
      qrCodeBase64: data.imagemQrcode || '',
      qrCodePayload: data.pixCopiaECola || '',
      value: amount,
      expiresAt: new Date(Date.now() + 86400000).toISOString(),
      _mock: this._sandbox,
    };
  }

  /**
   * Itaú não expõe saldo via API PIX padrão.
   * Saldo via API de conta requer escopo separado (OpenFinance/IaaS).
   * TODO: implementar via API de conta corrente Itaú
   */
  async getBalance() {
    console.warn('[ITAU] getBalance não implementado — retornando demonstrativo');
    return { balance: 0, availableBalance: 0, isDemo: true, message: 'Saldo via API Itaú — a implementar.' };
  }

  /**
   * Transferência PIX outgoing via Itaú.
   * TODO: implementar via API de transferências (escopo separado do PIX recebimentos)
   */
  async sendPix({ pixKey, pixKeyType, amount, description }) {
    throw new Error('Itaú: sendPix não implementado. Ver API de transferências no devportal.itau.com.br');
  }

  /**
   * GET /cob — Lista cobranças (equivalente a transações de entrada)
   */
  async getTransactions({ customerId, limit = 20 }) {
    try {
      const data = await this._request('GET', `/cob?cpf=${customerId.replace(/\D/g, '').slice(0, 11)}&paginacao.itensPorPagina=${limit}`);
      return (data.cobs || []).map(c => ({
        id: c.txid,
        type: 'INFLOW',
        category: 'Depósito PIX',
        amount: parseFloat(c.valor?.original || 0),
        description: c.solicitacaoPagador || 'Depósito PIX',
        date: c.calendario?.criacao || new Date().toISOString(),
        status: c.status === 'CONCLUIDA' ? 'COMPLETED' : 'PENDING',
      }));
    } catch (err) {
      console.error('[ITAU] getTransactions error:', err.message);
      return [];
    }
  }

  /**
   * Itaú assina webhooks com mTLS — valida pelo certificado CA público.
   * Em sandbox, aceita sem validação.
   * TODO produção: validar CA pública do Itaú
   *   CA: https://developer.itau.com.br/docs/ca-cert.zip
   */
  validateWebhook({ headers }) {
    if (this._sandbox) return true;
    // TODO produção: validar certificado mTLS do Itaú
    // const tlsClientCert = req.socket.getPeerCertificate();
    // return tlsClientCert.issuer?.O === 'Itau Unibanco S.A.';
    return true;
  }

  /**
   * Webhook Itaú chega em POST /pix (path fixo)
   * Body: { pix: [{ txid, endToEndId, chave, valor, horario, infoPagador, ... }] }
   */
  parseWebhookEvent(body) {
    const pix = body?.pix?.[0];
    if (!pix) return null;
    return {
      event: 'PAYMENT_CONFIRMED',
      paymentId: pix.endToEndId || pix.txid,
      customerId: pix.pagador?.cpf || null,
      amount: parseFloat(pix.valor || 0),
      externalReference: pix.txid,
      status: 'CONFIRMED',
    };
  }

  /** Itaú: lookup via GET /dict/v2/chaves/{key} — TODO produção */
  async lookupPixKey(key) {
    try {
      const token = await this._getToken();
      const { data } = await axios.get(
        `${this._baseUrl}/dict/v2/chaves/${encodeURIComponent(key)}`,
        { headers: { Authorization: `Bearer ${token}` } },
      );
      return {
        key: data.chave || key,
        keyType: data.tipoConta || 'EVP',
        ownerName: data.nomeProprietario || '',
        ownerTaxId: data.cpf || data.cnpj || '',
        bankName: data.nomeInstituicao || '',
        ispb: data.ispb || '',
        _found: true,
      };
    } catch {
      return { key, _found: null, _error: 'Lookup Itaú indisponível no sandbox.' };
    }
  }

  /** Itaú: registro de chave PIX — TODO produção */
  async registerPixKey(key, keyType) {
    if (this._sandbox) {
      console.log('[ITAU] sandbox registerPixKey simulado:', key, keyType);
      return { registered: true, key, keyType, status: 'ACTIVE' };
    }
    throw new Error('Itaú produção: registerPixKey não implementado. Ver API DICT no devportal.itau.com.br');
  }

  /** Itaú: KYC via IaaS — TODO produção */
  async uploadCustomerDocument({ customerId }) {
    if (this._sandbox) {
      const mockDocId = `itau_doc_${Date.now()}`;
      console.log('[ITAU] sandbox uploadCustomerDocument simulado:', mockDocId);
      return { documentId: mockDocId, status: 'PENDING' };
    }
    throw new Error('Itaú produção: uploadCustomerDocument requer API IaaS. Ver devportal.itau.com.br');
  }
}

module.exports = ItauProvider;
