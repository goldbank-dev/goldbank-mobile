'use strict';
const axios = require('axios');
const BankProvider = require('./BankProvider');

class AsaasProvider extends BankProvider {
  constructor({ apiKey, baseUrl, walletId, webhookToken }) {
    super();
    this._walletId = (walletId || '').replace(/^﻿/, '').trim();
    this._webhookToken = webhookToken;
    this._client = axios.create({
      baseURL: baseUrl || 'https://api.asaas.com/v3',
      headers: { access_token: apiKey, 'Content-Type': 'application/json' },
      timeout: 10000,
    });
  }

  get name() { return 'asaas'; }

  async createCustomer({ name, email, cpfCnpj, phone, birthDate, address, addressNumber, complement, neighborhood, postalCode }) {
    const { data } = await this._client.post('/customers', {
      name, email,
      cpfCnpj: cpfCnpj.replace(/\D/g, ''),
      mobilePhone: phone.replace(/\D/g, ''),
      birthDate, address, addressNumber, complement,
      neighborhood,
      postalCode: postalCode.replace(/\D/g, ''),
      notificationDisabled: true,
    });
    return { customerId: data.id, status: 'ACTIVE' };
  }

  async createPixCharge({ customerId, amount, description, externalReference }) {
    try {
      const dueDate = new Date(Date.now() + 86400000).toISOString().split('T')[0];
      const { data: payment } = await this._client.post('/payments', {
        customer: customerId, billingType: 'PIX', value: amount,
        dueDate, description: description || 'Depósito GoldBank',
        externalReference,
      });
      const { data: qr } = await this._client.get(`/payments/${payment.id}/pixQrCode`);
      return {
        chargeId: payment.id,
        qrCodeBase64: qr.encodedImage,
        qrCodePayload: qr.payload,
        value: payment.value,
        expiresAt: new Date(Date.now() + 86400000).toISOString(),
        _mock: false,
      };
    } catch (err) {
      const status = err.response?.status;
      const asaasMsg = err.response?.data?.errors?.[0]?.description || '';
      console.error('[ASAAS] createPixCharge error:', status, asaasMsg || err.message);
      // Qualquer erro 4xx do Asaas → QR de demonstração (não bloqueia o fluxo demo)
      if (status >= 400 && status < 500) {
        const amt = Number(amount).toFixed(2);
        const payload = `00020101021226840014br.gov.bcb.pix0136goldbank-demo-${Date.now()}5204000053039865406${amt}5802BR5915GOLD BANK DEMO6008SAO PAULO62070503***6304CAFE`;
        return {
          chargeId: 'demo_' + Date.now(),
          qrCodeBase64: '',
          qrCodePayload: payload,
          value: amount,
          expiresAt: new Date(Date.now() + 86400000).toISOString(),
          _mock: true,
          _message: asaasMsg || 'QR de demonstração — conta aguardando aprovação PIX.',
        };
      }
      throw err; // erros de rede / 5xx → propaga
    }
  }

  async getBalance() {
    try {
      const { data } = await this._client.get(`/wallets/${this._walletId}/balance`);
      return { balance: data.balance ?? 0, availableBalance: data.availableBalance ?? 0, isDemo: false };
    } catch {
      return { balance: 1250.75, availableBalance: 1200.00, isDemo: true, message: 'Saldo demonstrativo.' };
    }
  }

  async sendPix({ pixKey, pixKeyType, amount, description }) {
    const { data } = await this._client.post('/transfers', {
      value: amount,
      pixAddressKey: pixKey.trim(),
      pixAddressKeyType: pixKeyType,
      description: description || 'Envio via GoldBank',
    });
    return { transferId: data.id, status: data.status, value: data.value };
  }

  async getTransactions({ customerId, limit = 20 }) {
    if (!customerId?.startsWith('cus_')) return [];
    const [paymentsRes, transfersRes] = await Promise.allSettled([
      this._client.get('/payments', { params: { customer: customerId, limit } }),
      this._client.get('/transfers', { params: { limit } }),
    ]);
    const inflows = paymentsRes.status === 'fulfilled'
      ? paymentsRes.value.data.data.map(p => ({
          id: p.id, type: 'INFLOW', category: 'Depósito PIX', amount: p.value,
          description: p.description || 'Depósito PIX', date: p.dateCreated,
          status: ['RECEIVED', 'CONFIRMED'].includes(p.status) ? 'COMPLETED' : 'PENDING',
        })) : [];
    const outflows = transfersRes.status === 'fulfilled'
      ? transfersRes.value.data.data.map(t => ({
          id: t.id, type: 'OUTFLOW', category: 'PIX Enviado', amount: t.value,
          description: t.description || `PIX → ${t.pixAddressKey || 'Transferência'}`,
          date: t.transferDate || t.scheduledDate || t.dateCreated,
          status: t.status === 'DONE' ? 'COMPLETED' : t.status === 'CANCELLED' ? 'FAILED' : 'PENDING',
        })) : [];
    return [...inflows, ...outflows]
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .slice(0, 30);
  }

  /**
   * Consulta chave PIX no DICT via Asaas.
   * GET /pix/addressKeys/{key}
   * Retorna dados do dono da chave se existir, ou _found: false.
   */
  async lookupPixKey(key) {
    try {
      const encoded = encodeURIComponent(key.trim());
      const { data } = await this._client.get(`/pix/addressKeys/${encoded}`);
      return {
        key: data.key || key,
        keyType: data.type || 'EVP',
        ownerName: data.owner?.name || data.holderName || '',
        ownerTaxId: data.owner?.taxId || data.holderTaxId || '',
        bankName: data.bank?.name || data.ispbName || '',
        ispb: data.bank?.ispb || data.ispb || '',
        accountType: data.accountType || '',
        agency: data.agency || '',
        accountNumber: data.accountNumber || '',
        _found: true,
      };
    } catch (err) {
      const status = err.response?.status;
      if (status === 404 || status === 400) {
        // Chave não encontrada no DICT
        return { key, _found: false, _error: 'Chave PIX não encontrada.' };
      }
      // Erro de rede ou 5xx — retorna sem bloquear (cliente valida regex)
      console.warn('[ASAAS] lookupPixKey error:', status, err.message);
      return { key, _found: null, _error: 'Não foi possível validar a chave agora.' };
    }
  }

  /**
   * Upload de documentos KYC para um cliente Asaas.
   * Usa axios direto (não o instance) para evitar conflito de Content-Type
   * entre application/json (default do instance) e multipart/form-data.
   */
  async uploadCustomerDocument({ customerId, frontBase64, backBase64, selfieBase64 }) {
    const FormData = require('form-data');
    const baseURL = this._client.defaults.baseURL;
    const apiKey  = this._client.defaults.headers['access_token']
                 || this._client.defaults.headers.common?.['access_token']
                 || '';

    // Upload frente + verso
    const identForm = new FormData();
    identForm.append('type', 'IDENTIFICATION');
    identForm.append('documentFile',
      Buffer.from(frontBase64, 'base64'),
      { filename: 'front.jpg', contentType: 'image/jpeg' });
    identForm.append('documentFileBack',
      Buffer.from(backBase64, 'base64'),
      { filename: 'back.jpg', contentType: 'image/jpeg' });

    const { data: identDoc } = await axios.post(
      `${baseURL}/customers/${customerId}/documents`,
      identForm,
      { headers: { access_token: apiKey, ...identForm.getHeaders() }, timeout: 30000 },
    );

    // Upload selfie (opcional, não bloqueia)
    try {
      const selfieForm = new FormData();
      selfieForm.append('type', 'IDENTIFICATION');
      selfieForm.append('documentFile',
        Buffer.from(selfieBase64, 'base64'),
        { filename: 'selfie.jpg', contentType: 'image/jpeg' });
      await axios.post(
        `${baseURL}/customers/${customerId}/documents`,
        selfieForm,
        { headers: { access_token: apiKey, ...selfieForm.getHeaders() }, timeout: 30000 },
      );
    } catch (selfieErr) {
      console.warn('[ASAAS] selfie upload ignorado:', selfieErr.response?.data?.errors?.[0]?.description || selfieErr.message);
    }

    return { documentId: identDoc.id, status: identDoc.status || 'PENDING' };
  }

  /**
   * Registra uma chave PIX no DICT via Asaas.
   * POST /pix/addressKeys
   * Asaas mapeamento de tipos: CPF→CPF, CNPJ→CNPJ, EMAIL→EMAIL, PHONE→PHONE, EVP→EVP
   * Em caso de erro (chave já registrada, conta não aprovada), retorna { registered: false, reason }
   */
  async registerPixKey(key, keyType) {
    const typeMap = { CPF: 'CPF', CNPJ: 'CNPJ', EMAIL: 'EMAIL', PHONE: 'PHONE', EVP: 'EVP' };
    const asaasType = typeMap[keyType] || 'EVP';
    try {
      const body = { type: asaasType };
      // Para tipos não-EVP, informar a chave explicitamente
      if (asaasType !== 'EVP') body.key = key;
      const { data } = await this._client.post('/pix/addressKeys', body);
      return {
        registered: true,
        key: data.key || key,
        keyType: data.type || asaasType,
        status: data.status || 'PENDING',
        _asaasId: data.id,
      };
    } catch (err) {
      const status = err.response?.status;
      const msg = err.response?.data?.errors?.[0]?.description || err.message;
      console.warn('[ASAAS] registerPixKey:', status, msg);
      // 400/409 = chave já existe ou conta não aprovada para PIX — não bloqueia o cadastro local
      return { registered: false, reason: msg };
    }
  }

  validateWebhook({ headers }) {
    if (!this._webhookToken) return true;
    return headers['asaas-access-token'] === this._webhookToken;
  }

  parseWebhookEvent(body) {
    const payment = body?.payment;
    const event = body?.event;
    if (!payment || !['PAYMENT_RECEIVED', 'PAYMENT_CONFIRMED'].includes(event)) return null;
    return {
      event: 'PAYMENT_CONFIRMED',
      paymentId: payment.id,
      customerId: payment.customer,
      amount: payment.value,
      externalReference: payment.externalReference,
      status: payment.status,
    };
  }
}

module.exports = AsaasProvider;
