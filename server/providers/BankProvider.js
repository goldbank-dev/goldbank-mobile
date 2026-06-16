'use strict';
/**
 * Interface abstrata de provider bancário.
 * Todos os providers (Asaas, Itaú) devem implementar estes métodos.
 */
class BankProvider {
  get name() { throw new Error('name não implementado'); }

  /** Cria um cliente/conta no banco.
   * @param {{ name, email, cpfCnpj, phone, birthDate, address, addressNumber, neighborhood, postalCode }} data
   * @returns {{ customerId: string, status: string }}
   */
  async createCustomer(data) { throw new Error('createCustomer não implementado'); }

  /** Cria cobrança PIX para um cliente.
   * @param {{ customerId, amount, description, externalReference }} data
   * @returns {{ chargeId, qrCodeBase64, qrCodePayload, value, expiresAt }}
   */
  async createPixCharge(data) { throw new Error('createPixCharge não implementado'); }

  /** Consulta saldo da conta/carteira.
   * @returns {{ balance, availableBalance }}
   */
  async getBalance() { throw new Error('getBalance não implementado'); }

  /** Envia PIX para uma chave.
   * @param {{ pixKey, pixKeyType, amount, description }} data
   * @returns {{ transferId, status, value }}
   */
  async sendPix(data) { throw new Error('sendPix não implementado'); }

  /** Consulta transações de um cliente.
   * @param {{ customerId, limit }} opts
   * @returns {Array<{ id, type, amount, description, date, status }>}
   */
  async getTransactions(opts) { throw new Error('getTransactions não implementado'); }

  /** Valida e normaliza token de webhook recebido.
   * @param {{ headers, body }} req
   * @returns {boolean}
   */
  validateWebhook(req) { throw new Error('validateWebhook não implementado'); }

  /** Extrai dados do evento de webhook.
   * @param {object} body
   * @returns {{ event, paymentId, customerId, amount, externalReference, status } | null}
   */
  parseWebhookEvent(body) { throw new Error('parseWebhookEvent não implementado'); }

  /**
   * Consulta uma chave PIX no DICT (validação real).
   * @param {string} key  chave PIX (email/CPF/CNPJ/telefone/EVP)
   * @returns {{ key, keyType, ownerName, ownerTaxId, bankName, ispb, accountType, _found: boolean }}
   */
  async lookupPixKey(key) { throw new Error('lookupPixKey não implementado'); }

  /**
   * Registra uma chave PIX no provedor (DICT via Asaas).
   * @param {string} key   — a chave PIX
   * @param {string} keyType — CPF|CNPJ|EMAIL|PHONE|EVP
   * @returns {{ registered: boolean, key?, keyType?, status?, reason? }}
   */
  async registerPixKey(key, keyType) { throw new Error('registerPixKey não implementado'); }

  /**
   * Envia documentos de KYC de um cliente.
   * @param {{ customerId, frontBase64, backBase64, selfieBase64 }} data
   * @returns {{ documentId, status, message }}
   */
  async uploadCustomerDocument(data) { throw new Error('uploadCustomerDocument não implementado'); }
}

module.exports = BankProvider;
