'use strict';
/**
 * GoldBank API Server v2.3
 * Express + JWT + PostgreSQL (Cloud SQL) + Provider Pattern (Asaas/Itaú)
 */
const express = require('express');
const axios = require('axios');
const crypto = require('crypto');
const path = require('path');
const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');
const helmet = require('helmet');
const { ethers } = require('ethers');
const { Pool } = require('pg');
const { createBankProvider } = require('./providers');
// Carrega .env.private apenas se existir (dev local) — Cloud Run usa Secret Manager
try { require('dotenv').config({ path: path.join(__dirname, '..', '.env.private'), override: false }); } catch {}

const {
  ENCRYPTION_KEY,
  JWT_SECRET = 'dev-secret-CHANGE-IN-PROD',
  GTK_API_URL = 'https://gtk-api-529742420922.southamerica-east1.run.app',
  GTK_API_KEY,
  ETH_RPC_URL = 'https://eth.llamarpc.com',
  GTK_TOKEN_ADDRESS = '0x8751264B0f82cfE5DD3ad941b4d28FD7a0f896EA',
  PORT = 8082,
  NODE_ENV = 'development',
  ALLOWED_ORIGINS = 'http://localhost:8081,exp://localhost:8081,http://localhost:19006,http://localhost:3000',
  DATABASE_URL: _DATABASE_URL_RAW,
  MB_LOGIN,        // e-mail da conta GoldBank no Mercado Bitcoin
  MB_API_PASSWORD, // senha de API gerada no painel MB
} = process.env;

// Remove BOM e espaços que às vezes vêm do Secret Manager
const DATABASE_URL = (_DATABASE_URL_RAW || '').replace(/^﻿/, '').trim() || undefined;

// ─── Bank Provider (Asaas ou Itaú — troca via env BANK_PROVIDER) ─────────────
const bank = createBankProvider();

// ─── PostgreSQL ───────────────────────────────────────────────────────────────
console.log('[DB] DATABASE_URL configurado:', !!process.env.DATABASE_URL, process.env.DATABASE_URL ? process.env.DATABASE_URL.replace(/:[^:@]+@/, ':***@').substring(0, 60) : 'VAZIO');
const pool = new Pool({
  connectionString: DATABASE_URL,
  // Cloud SQL via Unix socket no Cloud Run
  ...(NODE_ENV === 'production' && DATABASE_URL?.includes('/cloudsql/') ? {} : {}),
  ssl: NODE_ENV === 'production' && !DATABASE_URL?.includes('/cloudsql/')
    ? { rejectUnauthorized: false }
    : false,
  max: 5,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

async function initDb() {
  const client = await pool.connect();
  try {
    // Cria tabela se não existir
    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        email TEXT UNIQUE NOT NULL,
        asaas_status TEXT DEFAULT 'ACTIVE',
        wallet_id TEXT,
        wallet_address TEXT,
        encrypted_private_key JSONB,
        kyc_status TEXT DEFAULT 'NOT_STARTED',
        kyc_document_id TEXT,
        kyc_submitted_at TIMESTAMPTZ,
        pix_keys JSONB DEFAULT '[]',
        mb_credentials JSONB,
        token TEXT,
        created_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);
    // Tabela de posições cripto custodiais (modelo GoldBank Opera por todos)
    await client.query(`
      CREATE TABLE IF NOT EXISTS crypto_holdings (
        user_id    TEXT NOT NULL,
        coin       TEXT NOT NULL,
        amount     NUMERIC(18,8) DEFAULT 0,
        avg_price_brl NUMERIC(18,2) DEFAULT 0,
        total_invested_brl NUMERIC(18,2) DEFAULT 0,
        updated_at TIMESTAMPTZ DEFAULT NOW(),
        PRIMARY KEY (user_id, coin)
      )
    `);

    // Tabela de ordens cripto (histórico)
    await client.query(`
      CREATE TABLE IF NOT EXISTS crypto_orders (
        id          TEXT PRIMARY KEY,
        user_id     TEXT NOT NULL,
        coin        TEXT NOT NULL,
        side        TEXT NOT NULL,
        amount_brl  NUMERIC(18,2),
        amount_coin NUMERIC(18,8),
        price_brl   NUMERIC(18,2),
        status      TEXT DEFAULT 'FILLED',
        mb_order_id TEXT,
        created_at  TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    // Migrations: adiciona colunas novas em tabelas existentes (seguro de re-executar)
    const migrations = [
      `ALTER TABLE users ADD COLUMN IF NOT EXISTS encrypted_private_key JSONB`,
      `ALTER TABLE users ADD COLUMN IF NOT EXISTS wallet_address TEXT`,
      `ALTER TABLE users ADD COLUMN IF NOT EXISTS wallet_id TEXT`,
      `ALTER TABLE users ADD COLUMN IF NOT EXISTS kyc_status TEXT DEFAULT 'NOT_STARTED'`,
      `ALTER TABLE users ADD COLUMN IF NOT EXISTS kyc_document_id TEXT`,
      `ALTER TABLE users ADD COLUMN IF NOT EXISTS kyc_submitted_at TIMESTAMPTZ`,
      `ALTER TABLE users ADD COLUMN IF NOT EXISTS pix_keys JSONB DEFAULT '[]'`,
      `ALTER TABLE users ADD COLUMN IF NOT EXISTS mb_credentials JSONB`,
      `ALTER TABLE users ADD COLUMN IF NOT EXISTS token TEXT`,
      `ALTER TABLE users ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW()`,
      `ALTER TABLE users ADD COLUMN IF NOT EXISTS asaas_status TEXT DEFAULT 'ACTIVE'`,
    ];
    for (const sql of migrations) {
      await client.query(sql).catch(() => {}); // ignora se já existe
    }
    console.log('[DB] PostgreSQL conectado ✅ schema OK');
  } finally {
    client.release();
  }
}

async function findUserByEmail(email) {
  const { rows } = await pool.query('SELECT * FROM users WHERE email = $1', [email.toLowerCase()]);
  return rows[0] ? dbRowToUser(rows[0]) : null;
}

async function findUserById(id) {
  const { rows } = await pool.query('SELECT * FROM users WHERE id = $1', [id]);
  return rows[0] ? dbRowToUser(rows[0]) : null;
}

async function insertUser(user) {
  await pool.query(
    `INSERT INTO users (id, name, email, asaas_status, wallet_id, wallet_address,
      encrypted_private_key, kyc_status, pix_keys, token)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [
      user.id, user.name, user.email.toLowerCase(), user.asaasStatus,
      user.walletId, user.walletAddress,
      user.encryptedPrivateKey ? JSON.stringify(user.encryptedPrivateKey) : null,
      user.kycStatus || 'NOT_STARTED', JSON.stringify(user.pixKeys || []), user.token,
    ],
  );
}

async function updateUser(id, fields) {
  const sets = [];
  const vals = [];
  let i = 1;
  const map = {
    token: 'token', kycStatus: 'kyc_status', kycDocumentId: 'kyc_document_id',
    kycSubmittedAt: 'kyc_submitted_at', walletAddress: 'wallet_address',
    pixKeys: 'pix_keys', mbCredentials: 'mb_credentials', asaasStatus: 'asaas_status',
  };
  for (const [k, col] of Object.entries(map)) {
    if (k in fields) {
      sets.push(`${col} = $${i++}`);
      const v = fields[k];
      vals.push(typeof v === 'object' && v !== null ? JSON.stringify(v) : v);
    }
  }
  if (!sets.length) return;
  vals.push(id);
  await pool.query(`UPDATE users SET ${sets.join(', ')} WHERE id = $${i}`, vals);
}

function dbRowToUser(row) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    asaasStatus: row.asaas_status,
    walletId: row.wallet_id,
    walletAddress: row.wallet_address,
    encryptedPrivateKey: row.encrypted_private_key,
    kycStatus: row.kyc_status,
    kycDocumentId: row.kyc_document_id,
    kycSubmittedAt: row.kyc_submitted_at,
    pixKeys: row.pix_keys || [],
    mbCredentials: row.mb_credentials,
    token: row.token,
  };
}

// ─── MERCADO BITCOIN CLIENT (Custodial — Modelo GoldBank opera por todos) ─────
/**
 * MB API v4 — autenticação JWT Bearer
 * Docs: https://api.mercadobitcoin.net/api/v4/docs
 *
 * Modelo custodial:
 *   - GoldBank tem UMA conta MB com MB_LOGIN + MB_API_PASSWORD
 *   - Todas as ordens são executadas nessa conta
 *   - Posições por usuário são rastreadas em crypto_holdings (nosso DB)
 *
 * TODO: quando MB Business estiver ativo, trocar por sub-contas
 */
class MercadoBitcoinClient {
  constructor(login, apiPassword) {
    this._login = login;
    this._password = apiPassword;
    this._baseUrl = 'https://api.mercadobitcoin.net/api/v4';
    this._token = null;
    this._tokenExpiresAt = 0;
    this._configured = !!(login && apiPassword);
  }

  get isConfigured() { return this._configured; }

  async _getToken() {
    if (this._token && Date.now() < this._tokenExpiresAt - 10000) return this._token;
    const { data } = await axios.post(`${this._baseUrl}/authorize`, {
      login: this._login,
      password: this._password,
    }, { headers: { 'Content-Type': 'application/json' }, timeout: 8000 });
    this._token = data.access_token;
    // expiration em segundos (padrão 900s)
    this._tokenExpiresAt = Date.now() + (data.expiration ?? 900) * 1000;
    return this._token;
  }

  async _req(method, path, body) {
    const token = await this._getToken();
    const { data } = await axios({
      method,
      url: `${this._baseUrl}${path}`,
      data: body,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      timeout: 10000,
    });
    return data;
  }

  /** Retorna saldos da conta GoldBank no MB */
  async getBalances() {
    const accounts = await this._req('GET', '/accounts');
    // accounts é um array de { currency, currencySign, available, total, on_hold }
    const result = {};
    for (const acc of (Array.isArray(accounts) ? accounts : accounts?.accounts ?? [])) {
      result[acc.currency] = {
        available: parseFloat(acc.available ?? 0),
        total: parseFloat(acc.total ?? 0),
        onHold: parseFloat(acc.on_hold ?? 0),
      };
    }
    return result;
  }

  /**
   * Compra a mercado um coin com valor em BRL
   * symbol: 'BTC', 'ETH', 'SOL', etc.
   * costBRL: valor em reais a gastar
   */
  async marketBuy(symbol, costBRL) {
    const pair = `${symbol.toUpperCase()}-BRL`;
    const data = await this._req('POST', `/${pair}/orders`, {
      async: false,
      type: 'market',
      side: 'buy',
      cost: Number(costBRL).toFixed(2),
    });
    return {
      orderId: data.id || data.orderId,
      pair,
      side: 'buy',
      costBRL: parseFloat(data.cost ?? costBRL),
      qty: parseFloat(data.qty ?? data.quantity ?? 0),
      avgPrice: parseFloat(data.avg_price ?? data.avgPrice ?? 0),
      status: data.status ?? 'filled',
      filledAt: data.created_at ?? new Date().toISOString(),
    };
  }

  /**
   * Vende a mercado uma quantidade de coin
   * symbol: 'BTC', 'ETH', etc.
   * qty: quantidade de moeda a vender
   */
  async marketSell(symbol, qty) {
    const pair = `${symbol.toUpperCase()}-BRL`;
    const data = await this._req('POST', `/${pair}/orders`, {
      async: false,
      type: 'market',
      side: 'sell',
      qty: Number(qty).toFixed(8),
    });
    return {
      orderId: data.id || data.orderId,
      pair,
      side: 'sell',
      costBRL: parseFloat(data.cost ?? 0),
      qty: parseFloat(data.qty ?? data.quantity ?? qty),
      avgPrice: parseFloat(data.avg_price ?? data.avgPrice ?? 0),
      status: data.status ?? 'filled',
      filledAt: data.created_at ?? new Date().toISOString(),
    };
  }

  /** Consulta preço atual de um par (sem auth) */
  async getTicker(symbol) {
    const pair = `${symbol.toUpperCase()}-BRL`;
    const { data } = await axios.get(`${this._baseUrl}/tickers`, {
      params: { symbols: pair }, timeout: 5000,
    });
    const t = Array.isArray(data) ? data[0] : data;
    return { pair, last: parseFloat(t?.last ?? 0), buy: parseFloat(t?.buy ?? 0), sell: parseFloat(t?.sell ?? 0) };
  }
}

const mbClient = new MercadoBitcoinClient(
  (MB_LOGIN || '').replace(/^﻿/, '').trim(),
  (MB_API_PASSWORD || '').replace(/^﻿/, '').trim(),
);

console.log('[MB] Cliente configurado:', mbClient.isConfigured ? '✅ produção' : '⚠️  sem credenciais — modo simulado');

// ─── GTK API ─────────────────────────────────────────────────────────────────
const gtkApi = axios.create({
  baseURL: GTK_API_URL,
  headers: { 'x-api-key': GTK_API_KEY, 'Content-Type': 'application/json' },
  timeout: 8000,
});

// ─── APP ─────────────────────────────────────────────────────────────────────
const app = express();
app.set('trust proxy', 1);
app.use(helmet());
app.use(express.json({ limit: '25mb' }));

app.use((req, res, next) => {
  if (NODE_ENV === 'production' && req.headers['x-forwarded-proto'] !== 'https') {
    return res.redirect(301, `https://${req.headers.host}${req.url}`);
  }
  next();
});

const allowedOrigins = ALLOWED_ORIGINS.split(',').map(o => o.trim());
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (!origin || allowedOrigins.includes(origin)) {
    if (origin) res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', [
      'Content-Type', 'Authorization',
      'X-Request-Timestamp', 'X-App-Platform', 'X-App-Version',
    ].join(', '));
  }
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

app.use(rateLimit({
  windowMs: 15 * 60 * 1000, max: 100,
  standardHeaders: true, legacyHeaders: false,
  message: { error: 'Muitas requisições. Tente novamente em 15 minutos.' },
}));

app.use('/api/auth/login', rateLimit({
  windowMs: 15 * 60 * 1000, max: 10,
  message: { error: 'Muitas tentativas de login. Aguarde 15 minutos.' },
}));

// ─── MIDDLEWARE: Anti-replay ──────────────────────────────────────────────────
function requireFingerprint(req, res, next) {
  if (NODE_ENV !== 'production') return next();
  const ts = parseInt(req.headers['x-request-timestamp'] || '0');
  if (Math.abs(Date.now() - ts) > 5 * 60 * 1000) {
    return res.status(401).json({ error: 'Requisição expirada. Reenvie a operação.' });
  }
  const platform = req.headers['x-app-platform'];
  if (!['ios', 'android'].includes(platform)) {
    return res.status(403).json({ error: 'Plataforma não autorizada.' });
  }
  next();
}

// ─── MIDDLEWARE: JWT Auth ─────────────────────────────────────────────────────
async function authenticateToken(req, res, next) {
  const auth = req.headers.authorization;
  if (!auth) return res.status(401).json({ error: 'Token não fornecido' });
  try {
    const decoded = jwt.verify(auth.replace('Bearer ', ''), JWT_SECRET);
    const user = await findUserById(decoded.userId);
    if (!user) return res.status(401).json({ error: 'Sessão inválida' });
    req.user = user;
    next();
  } catch {
    return res.status(401).json({ error: 'Sessão expirada. Faça login novamente.' });
  }
}

function issueToken(userId, email) {
  return jwt.sign({ userId, email }, JWT_SECRET, { expiresIn: '7d' });
}

function encryptValue(plaintext) {
  if (!ENCRYPTION_KEY || ENCRYPTION_KEY.length !== 64) return null;
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv('aes-256-cbc', Buffer.from(ENCRYPTION_KEY, 'hex'), iv);
  let encrypted = cipher.update(plaintext, 'utf-8', 'hex');
  encrypted += cipher.final('hex');
  return { data: encrypted, iv: iv.toString('hex') };
}

function decryptValue(encrypted) {
  if (!ENCRYPTION_KEY || !encrypted?.data || !encrypted?.iv) return null;
  try {
    const decipher = crypto.createDecipheriv('aes-256-cbc', Buffer.from(ENCRYPTION_KEY, 'hex'), Buffer.from(encrypted.iv, 'hex'));
    let dec = decipher.update(encrypted.data, 'hex', 'utf-8');
    dec += decipher.final('utf-8');
    return dec;
  } catch { return null; }
}

function detectPixKeyType(key) {
  const k = key.trim();
  if (/^[\w.+-]+@[\w-]+\.[a-zA-Z]{2,}$/.test(k)) return 'EMAIL';
  const digits = k.replace(/\D/g, '');
  if (digits.length === 11 && !k.startsWith('+')) return 'CPF';
  if (digits.length === 14) return 'CNPJ';
  if (digits.length >= 10 && digits.length <= 13) return 'PHONE';
  return 'EVP';
}

function safeUser(user) {
  const { encryptedPrivateKey, mbCredentials, ...pub } = user;
  return pub;
}

// ─── AUTH ─────────────────────────────────────────────────────────────────────
app.post('/api/auth/register', async (req, res) => {
  const { name, email, cpfCnpj, phone, birthDate, address, addressNumber, neighborhood, postalCode, password } = req.body;
  if (!name || !email || !cpfCnpj || !phone || !birthDate || !address || !addressNumber || !neighborhood || !postalCode || !password) {
    return res.status(400).json({ error: 'Todos os campos são obrigatórios.' });
  }
  if (password.length < 8) {
    return res.status(400).json({ error: 'Senha deve ter pelo menos 8 caracteres.' });
  }
  console.log('[BANK] Registrando:', email);
  try {
    const existing = await findUserByEmail(email);
    if (existing) {
      const token = issueToken(existing.id, existing.email);
      await updateUser(existing.id, { token });
      return res.json(safeUser({ ...existing, token }));
    }

    const { customerId, status } = await bank.createCustomer({
      name, email, cpfCnpj, phone, birthDate,
      address, addressNumber, complement: req.body.complement,
      neighborhood, postalCode,
    });

    const wallet = ethers.Wallet.createRandom();
    const encryptedPrivateKey = encryptValue(wallet.privateKey);
    if (!encryptedPrivateKey) {
      console.warn('[WALLET] ENCRYPTION_KEY não configurada — chave privada não será armazenada.');
    }

    const token = issueToken(customerId, email);
    const newUser = {
      id: customerId, name, email: email.toLowerCase(),
      asaasStatus: status || 'ACTIVE', walletId: null,
      walletAddress: wallet.address,
      encryptedPrivateKey: encryptedPrivateKey || null,
      kycStatus: 'NOT_STARTED', pixKeys: [], token,
    };
    await insertUser(newUser);
    console.log('[WALLET] Criada para', email, '→', wallet.address);
    res.json(safeUser(newUser));
  } catch (err) {
    console.error('[BANK ERROR]', err.response?.data || err.message);
    res.status(400).json({ error: err.response?.data?.errors?.[0]?.description || err.message || 'Erro ao criar conta' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  const { email } = req.body;
  if (!email) return res.status(400).json({ error: 'Email obrigatório.' });
  try {
    const user = await findUserByEmail(email);
    if (!user) return res.status(401).json({ error: 'Conta não encontrada. Registre-se primeiro.' });
    const token = issueToken(user.id, user.email);
    await updateUser(user.id, { token });
    res.json(safeUser({ ...user, token }));
  } catch (err) {
    console.error('[LOGIN ERROR]', err.message);
    res.status(500).json({ error: 'Erro interno. Tente novamente.' });
  }
});

app.get('/api/auth/me', authenticateToken, (req, res) => res.json(safeUser(req.user)));

// ─── WALLET ───────────────────────────────────────────────────────────────────
app.post('/api/pix/deposit', authenticateToken, requireFingerprint, async (req, res) => {
  const { amount, description, customerId } = req.body;
  const cid = customerId || req.user.id;
  try {
    const result = await bank.createPixCharge({ customerId: cid, amount, description });
    res.json({ qrCodeBase64: result.qrCodeBase64, qrCodePayload: result.qrCodePayload, value: result.value, chargeId: result.chargeId });
  } catch (err) {
    console.error('[PIX ERROR]', err.response?.data || err.message);
    res.status(400).json({ error: err.response?.data?.errors?.[0]?.description || 'Erro ao gerar PIX' });
  }
});

app.get('/api/wallet/transactions', authenticateToken, async (req, res) => {
  try {
    const txs = await bank.getTransactions({ customerId: req.user.id, limit: 20 });
    res.json(txs);
  } catch (err) {
    console.error('[TX ERROR]', err.message);
    res.json([]);
  }
});

app.get('/api/wallet/balance', authenticateToken, async (req, res) => {
  try {
    const bal = await bank.getBalance();
    res.json({ balance: bal.balance ?? 0, availableBalance: bal.availableBalance ?? 0, totalTransferValue: 0, isDemo: bal.isDemo ?? false });
  } catch {
    res.json({ balance: 1250.75, availableBalance: 1200.00, totalTransferValue: 500.00, isDemo: true, message: 'Saldo demonstrativo.' });
  }
});

app.get('/api/dashboard/summary', authenticateToken, async (req, res) => {
  try {
    const bal = await bank.getBalance();
    res.json({ totalBalanceBRL: bal.balance ?? 0, bankBalanceBRL: bal.balance ?? 0, cryptoBalanceBRL: 0, accountsCount: 1, monthlyInflow: 0, monthlyOutflow: 0 });
  } catch {
    res.json({ totalBalanceBRL: 0, bankBalanceBRL: 0, cryptoBalanceBRL: 0, accountsCount: 1, monthlyInflow: 0, monthlyOutflow: 0 });
  }
});

// ─── CRYPTO ───────────────────────────────────────────────────────────────────
app.get('/api/crypto/mb/prices', async (req, res) => {
  try {
    const { data } = await axios.get('https://api.mercadobitcoin.net/api/v4/tickers', {
      params: { symbols: ['BTC-BRL', 'ETH-BRL', 'SOL-BRL', 'XRP-BRL', 'BNB-BRL', 'ADA-BRL', 'USDT-BRL'] },
    });
    res.json(data.map(t => ({ coin: t.pair.split('-')[0], last: parseFloat(t.last), open: parseFloat(t.open) })));
  } catch (err) {
    console.error('[MB ERROR]', err.message);
    res.json([]);
  }
});

app.get('/api/crypto/binance/prices', async (req, res) => {
  try {
    const symbols = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'XRPUSDT', 'BNBUSDT', 'ADAUSDT'];
    const { data } = await axios.get('https://api.binance.com/api/v3/ticker/price', { params: { symbols: JSON.stringify(symbols) } });
    res.json(data.map(p => ({ symbol: p.symbol, price: parseFloat(p.price) })));
  } catch (err) {
    console.error('[BINANCE ERROR]', err.message);
    res.json([]);
  }
});

/**
 * POST /api/crypto/buy
 * Modelo custodial: GoldBank executa a ordem na sua conta MB e registra a
 * posição do usuário em crypto_holdings.
 *
 * Se MB não estiver configurado (sem credenciais), simula a ordem com preço
 * real do ticker — útil em dev/demo.
 */
app.post('/api/crypto/buy', authenticateToken, requireFingerprint, async (req, res) => {
  const { coin, amountBRL } = req.body;
  if (!coin || !amountBRL || amountBRL < 10) {
    return res.status(400).json({ error: 'Valor mínimo de R$ 10,00.' });
  }
  const symbol = coin.toUpperCase().replace('-BRL', '');
  try {
    let orderId, qty, avgPrice, simulated = false;

    if (mbClient.isConfigured) {
      // ── Ordem real no MB ────────────────────────────────────────────────────
      const order = await mbClient.marketBuy(symbol, amountBRL);
      orderId  = order.orderId;
      qty      = order.qty;
      avgPrice = order.avgPrice || (amountBRL / (order.qty || 1));
      console.log(`[MB BUY] ${symbol} R$${amountBRL} → ${qty} @ R$${avgPrice} (order ${orderId})`);
    } else {
      // ── Simulação com preço real do ticker ─────────────────────────────────
      simulated = true;
      const ticker = await mbClient.getTicker(symbol).catch(() => ({ last: 0 }));
      avgPrice = ticker.last || 1;
      qty = amountBRL / avgPrice;
      orderId = `sim_${Date.now()}`;
      console.log(`[MB SIM] ${symbol} R$${amountBRL} → ${qty.toFixed(8)} @ R$${avgPrice} (simulado)`);
    }

    // ── Atualiza posição custodial do usuário no DB ─────────────────────────
    await pool.query(`
      INSERT INTO crypto_holdings (user_id, coin, amount, avg_price_brl, total_invested_brl, updated_at)
      VALUES ($1, $2, $3, $4, $5, NOW())
      ON CONFLICT (user_id, coin) DO UPDATE SET
        amount             = crypto_holdings.amount + EXCLUDED.amount,
        total_invested_brl = crypto_holdings.total_invested_brl + EXCLUDED.total_invested_brl,
        avg_price_brl      = (crypto_holdings.total_invested_brl + EXCLUDED.total_invested_brl)
                             / NULLIF(crypto_holdings.amount + EXCLUDED.amount, 0),
        updated_at         = NOW()
    `, [req.user.id, symbol, qty, avgPrice, amountBRL]);

    // ── Registra no histórico de ordens ────────────────────────────────────
    await pool.query(`
      INSERT INTO crypto_orders (id, user_id, coin, side, amount_brl, amount_coin, price_brl, status, mb_order_id, created_at)
      VALUES ($1,$2,$3,'buy',$4,$5,$6,'FILLED',$7,NOW())
    `, [`ord_${Date.now()}`, req.user.id, symbol, amountBRL, qty, avgPrice, orderId]);

    res.json({
      success: true,
      coin: symbol,
      amountBRL,
      coinAmount: qty,
      avgPrice,
      orderId,
      simulated,
      message: simulated
        ? `${symbol} comprado (modo demo). Configure MB_LOGIN e MB_API_PASSWORD para ordens reais.`
        : `${qty.toFixed(8)} ${symbol} comprado com sucesso.`,
    });
  } catch (err) {
    const status = err.response?.status;
    const msg    = err.response?.data?.message || err.message;
    console.error('[MB BUY ERROR]', status, msg);
    res.status(400).json({ error: msg || 'Erro ao executar ordem no Mercado Bitcoin.' });
  }
});

/**
 * POST /api/crypto/sell
 * Vende uma quantidade de coin da posição custodial do usuário.
 */
app.post('/api/crypto/sell', authenticateToken, requireFingerprint, async (req, res) => {
  const { coin, qty } = req.body;
  if (!coin || !qty || qty <= 0) return res.status(400).json({ error: 'Informe a moeda e quantidade.' });
  const symbol = coin.toUpperCase().replace('-BRL', '');

  // Verifica se usuário tem saldo suficiente
  const { rows } = await pool.query(
    'SELECT amount FROM crypto_holdings WHERE user_id=$1 AND coin=$2', [req.user.id, symbol]
  );
  const holding = rows[0];
  if (!holding || parseFloat(holding.amount) < qty) {
    return res.status(400).json({ error: `Saldo insuficiente de ${symbol}.` });
  }

  try {
    let orderId, receivedBRL, soldQty = qty, simulated = false;

    if (mbClient.isConfigured) {
      const order = await mbClient.marketSell(symbol, qty);
      orderId     = order.orderId;
      receivedBRL = order.costBRL;
      soldQty     = order.qty;
    } else {
      simulated   = true;
      const ticker = await mbClient.getTicker(symbol).catch(() => ({ last: 0 }));
      receivedBRL = qty * (ticker.last || 0);
      orderId     = `sim_${Date.now()}`;
    }

    // Atualiza posição
    await pool.query(`
      UPDATE crypto_holdings
      SET amount = amount - $1, updated_at = NOW()
      WHERE user_id=$2 AND coin=$3
    `, [soldQty, req.user.id, symbol]);

    // Remove linha se saldo zerado
    await pool.query(
      'DELETE FROM crypto_holdings WHERE user_id=$1 AND coin=$2 AND amount <= 0',
      [req.user.id, symbol]
    );

    await pool.query(`
      INSERT INTO crypto_orders (id, user_id, coin, side, amount_brl, amount_coin, price_brl, status, mb_order_id, created_at)
      VALUES ($1,$2,$3,'sell',$4,$5,$6,'FILLED',$7,NOW())
    `, [`ord_${Date.now()}`, req.user.id, symbol, receivedBRL, soldQty, receivedBRL / soldQty, orderId]);

    res.json({ success: true, coin: symbol, soldQty, receivedBRL, orderId, simulated });
  } catch (err) {
    console.error('[MB SELL ERROR]', err.response?.data || err.message);
    res.status(400).json({ error: err.response?.data?.message || 'Erro ao vender no Mercado Bitcoin.' });
  }
});

/**
 * GET /api/crypto/portfolio
 * Retorna posições custodiais do usuário com valor atual em BRL.
 */
app.get('/api/crypto/portfolio', authenticateToken, async (req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT coin, amount, avg_price_brl, total_invested_brl FROM crypto_holdings WHERE user_id=$1 ORDER BY total_invested_brl DESC',
      [req.user.id]
    );

    if (!rows.length) return res.json([]);

    // Busca preços atuais de todos os coins do usuário
    const coins   = rows.map(r => `${r.coin}-BRL`);
    let prices    = {};
    try {
      const { data } = await axios.get('https://api.mercadobitcoin.net/api/v4/tickers', {
        params: { symbols: coins }, timeout: 5000,
      });
      for (const t of (Array.isArray(data) ? data : [])) {
        prices[t.pair.split('-')[0]] = parseFloat(t.last || 0);
      }
    } catch { /* sem preço atual, calcula com preço médio */ }

    const portfolio = rows.map(r => {
      const amount        = parseFloat(r.amount);
      const avgPrice      = parseFloat(r.avg_price_brl);
      const invested      = parseFloat(r.total_invested_brl);
      const currentPrice  = prices[r.coin] || avgPrice;
      const currentValue  = amount * currentPrice;
      const pnl           = currentValue - invested;
      const pnlPct        = invested > 0 ? (pnl / invested) * 100 : 0;
      return {
        coin: r.coin,
        amount,
        avgPrice,
        currentPrice,
        invested,
        currentValue,
        pnl: parseFloat(pnl.toFixed(2)),
        pnlPct: parseFloat(pnlPct.toFixed(2)),
      };
    });

    const totalInvested = portfolio.reduce((s, p) => s + p.invested, 0);
    const totalCurrent  = portfolio.reduce((s, p) => s + p.currentValue, 0);
    res.json({ portfolio, totalInvested, totalCurrent, totalPnl: totalCurrent - totalInvested });
  } catch (err) {
    console.error('[PORTFOLIO ERROR]', err.message);
    res.status(500).json({ error: 'Erro ao buscar portfólio.' });
  }
});

/**
 * GET /api/crypto/orders
 * Histórico de ordens do usuário.
 */
app.get('/api/crypto/orders', authenticateToken, async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, coin, side, amount_brl, amount_coin, price_brl, status, created_at
       FROM crypto_orders WHERE user_id=$1 ORDER BY created_at DESC LIMIT 50`,
      [req.user.id]
    );
    res.json(rows.map(r => ({
      id: r.id, coin: r.coin, side: r.side,
      amountBRL: parseFloat(r.amount_brl), amountCoin: parseFloat(r.amount_coin),
      priceBRL: parseFloat(r.price_brl), status: r.status, date: r.created_at,
    })));
  } catch (err) {
    console.error('[ORDERS ERROR]', err.message);
    res.json([]);
  }
});

// ─── USER ────────────────────────────────────────────────────────────────────
app.post('/api/user/mb-credentials', authenticateToken, async (req, res) => {
  const enc = encryptValue(JSON.stringify(req.body));
  if (!enc) return res.status(500).json({ error: 'Servidor não configurado para criptografia.' });
  await updateUser(req.user.id, { mbCredentials: enc });
  res.json({ success: true });
});

app.post('/api/user/kyc', authenticateToken, async (req, res) => {
  const { frontBase64, backBase64, selfieBase64 } = req.body;
  if (!frontBase64 || !backBase64 || !selfieBase64) {
    return res.status(400).json({ error: 'Envie frente, verso e selfie do documento.' });
  }
  if (req.user.kycStatus === 'APPROVED') {
    return res.status(400).json({ error: 'Identidade já verificada e aprovada.' });
  }
  const customerId = req.user.id;
  try {
    // Usa o método do provider (Asaas: multipart real; Itaú: simulado no sandbox)
    const { documentId, status } = await bank.uploadCustomerDocument({
      customerId, frontBase64, backBase64, selfieBase64,
    });
    await updateUser(req.user.id, {
      kycStatus: 'PENDING', kycDocumentId: documentId, kycSubmittedAt: new Date().toISOString(),
    });
    console.log(`[KYC] Documentos enviados para ${customerId} → docId=${documentId}`);
    res.json({
      success: true, kycStatus: 'PENDING', documentId,
      message: 'Documentos enviados com sucesso. A análise leva até 24h.',
    });
  } catch (err) {
    console.error('[KYC ERROR]', err.response?.data || err.message);
    const httpStatus = err.response?.status;
    const asaasMsg  = err.response?.data?.errors?.[0]?.description || '';
    // Qualquer erro 4xx do provider → modo demo (salva PENDING)
    if (httpStatus >= 400 && httpStatus < 500) {
      const mockDocId = `doc_demo_${Date.now()}`;
      await updateUser(req.user.id, {
        kycStatus: 'PENDING', kycDocumentId: mockDocId, kycSubmittedAt: new Date().toISOString(),
      }).catch(() => {});
      return res.json({
        success: true, kycStatus: 'PENDING', documentId: mockDocId,
        message: 'Documentos recebidos. Análise em andamento (pode levar até 24h).',
        _demo: true,
      });
    }
    res.status(400).json({ error: asaasMsg || 'Erro ao enviar documentos. Tente novamente.' });
  }
});

app.get('/api/user/kyc-status', authenticateToken, async (req, res) => {
  const customerId = req.user.id;
  if (bank.name !== 'asaas') {
    return res.json({ kycStatus: req.user.kycStatus || 'NOT_STARTED' });
  }
  try {
    const { data } = await bank._client.get(`/customers/${customerId}/documents`);
    const docs = (data.data || []).filter(d => d.type === 'IDENTIFICATION');
    let kycStatus = req.user.kycStatus || 'NOT_STARTED';
    if (docs.length > 0) {
      const latest = docs.sort((a, b) => new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime())[0];
      if (latest.status === 'APPROVED') kycStatus = 'APPROVED';
      else if (latest.status === 'REJECTED') kycStatus = 'REJECTED';
      else kycStatus = 'PENDING';
    }
    if (kycStatus !== req.user.kycStatus) {
      await updateUser(req.user.id, { kycStatus });
    }
    res.json({ kycStatus, documents: docs });
  } catch {
    res.json({ kycStatus: req.user.kycStatus || 'NOT_STARTED' });
  }
});

app.post('/api/user/wallet-address', authenticateToken, async (req, res) => {
  const { walletAddress } = req.body;
  if (!walletAddress || !/^0x[a-fA-F0-9]{40}$/.test(walletAddress)) {
    return res.status(400).json({ error: 'Endereço Ethereum inválido.' });
  }
  await updateUser(req.user.id, { walletAddress });
  res.json({ success: true, walletAddress });
});

// ─── GTK INTEGRATION ─────────────────────────────────────────────────────────
app.get('/api/gtk/balance/:address', authenticateToken, async (req, res) => {
  const { address } = req.params;
  if (!/^0x[a-fA-F0-9]{40}$/.test(address)) {
    return res.status(400).json({ error: 'Endereço Ethereum inválido.' });
  }
  try {
    const [balanceRes, infoRes] = await Promise.all([
      gtkApi.get(`/api/v1/balance/${address}`),
      gtkApi.get('/api/v1/system/info'),
    ]);
    const b = balanceRes.data;
    const usdToBrl = infoRes.data.usdToBrl ?? 5.5;
    const goldValueUSD = parseFloat(b.estimatedUSDValue ?? '0');
    res.json({
      gtkBalance: b.gtkBalance, goldGrams: b.gtkBalance,
      goldValueBRL: (goldValueUSD * usdToBrl).toFixed(2),
      goldValueUSD: goldValueUSD.toFixed(2), goldPricePerGram: b.goldPricePerGram,
    });
  } catch (err) {
    console.error('[GTK BALANCE]', err.message);
    res.status(502).json({ gtkBalance: '0', goldGrams: '0', goldValueBRL: '0', goldValueUSD: '0', error: 'GTK API indisponível' });
  }
});

app.get('/api/gtk/price', async (req, res) => {
  try {
    const { data } = await gtkApi.get('/api/v1/system/info');
    res.json({ goldPricePerGram: data.goldPrice, currency: 'USD', source: 'GTK Oracle' });
  } catch (err) {
    console.error('[GTK PRICE]', err.message);
    res.status(502).json({ error: 'GTK Oracle indisponível' });
  }
});

app.post('/api/gtk/deposit/pix/create', authenticateToken, requireFingerprint, async (req, res) => {
  // Aceita tanto `amount` (servidor) quanto `amountBRL` (cliente legado)
  const amtRaw = req.body.amount ?? req.body.amountBRL;
  const amount = parseFloat(amtRaw);
  const userAddress = req.user.walletAddress;
  if (!userAddress) return res.status(400).json({ error: 'Wallet ETH não encontrada. Registre novamente.' });
  if (!amount || amount < 1) return res.status(400).json({ error: 'Valor mínimo de R$ 1,00.' });
  try {
    const result = await bank.createPixCharge({
      customerId: req.user.id, amount,
      description: `Depósito GTK — compra de ouro ${amount} BRL`,
      externalReference: `gtk:${userAddress}`,
    });
    // Estima gramas de ouro (usa GTK API se disponível, senão usa ~R$600/g como fallback)
    const GOLD_FALLBACK_BRL = 600; // ~R$600/g fallback quando GTK API indisponível
    let goldPriceBRL = GOLD_FALLBACK_BRL;
    try {
      const { data: info } = await gtkApi.get('/api/v1/system/info');
      const priceUSD = parseFloat(info.goldPricePerGram ?? info.goldPrice ?? 0);
      const usdBrl = parseFloat(info.usdToBrl ?? 5.5);
      const calc = priceUSD * usdBrl;
      if (calc > 0 && !isNaN(calc)) goldPriceBRL = calc;
    } catch { /* GTK API indisponível — usa fallback */ }
    const goldGrams = (amount / goldPriceBRL).toFixed(4);
    const expiresAt = result.expiresAt || new Date(Date.now() + 86400000).toISOString();
    res.json({
      pixId: result.chargeId,
      chargeId: result.chargeId,
      qrCodeBase64: result.qrCodeBase64,
      qrCodePayload: result.qrCodePayload,
      amountBRL: amount,
      value: result.value,
      goldGrams,
      estimatedGTK: goldGrams, // 1 GTK = 1 grama
      expiresAt,
      walletAddress: userAddress,
      _mock: result._mock,
    });
  } catch (err) {
    console.error('[GTK DEPOSIT PIX]', err.response?.data || err.message);
    res.status(502).json({ error: err.response?.data?.errors?.[0]?.description || 'Erro ao criar depósito GTK.' });
  }
});

app.post('/api/gtk/withdraw', authenticateToken, requireFingerprint, async (req, res) => {
  try {
    const { data } = await gtkApi.post('/api/v1/withdrawal/pix', { ...req.body, userAddress: req.user.walletAddress });
    res.json(data);
  } catch (err) {
    console.error('[GTK WITHDRAW]', err.response?.data || err.message);
    res.status(502).json({ error: 'Erro ao processar saque GTK.' });
  }
});

app.post('/api/gtk/transfer', authenticateToken, requireFingerprint, async (req, res) => {
  const { toAddress, amount } = req.body;
  if (!/^0x[a-fA-F0-9]{40}$/.test(toAddress)) return res.status(400).json({ error: 'Endereço Ethereum inválido.' });
  const qty = parseFloat(amount);
  if (!qty || qty <= 0) return res.status(400).json({ error: 'Quantidade inválida.' });
  if (!req.user.encryptedPrivateKey || !req.user.walletAddress) {
    return res.status(400).json({ error: 'Carteira custodial não encontrada. Refaça o cadastro.' });
  }
  const privateKey = decryptValue(req.user.encryptedPrivateKey);
  if (!privateKey) return res.status(500).json({ error: 'Erro ao acessar carteira. Contate o suporte.' });
  try {
    const provider = new ethers.JsonRpcProvider(ETH_RPC_URL);
    const wallet = new ethers.Wallet(privateKey, provider);
    const token = new ethers.Contract(GTK_TOKEN_ADDRESS, ['function transfer(address to, uint256 amount) returns (bool)'], wallet);
    const tx = await token.transfer(toAddress, ethers.parseEther(qty.toString()));
    res.json({ txHash: tx.hash, from: req.user.walletAddress, to: toAddress, amount: qty.toString(), status: 'PENDING' });
  } catch (err) {
    console.error('[GTK TRANSFER ERROR]', err.message);
    res.status(502).json({ error: 'Erro ao enviar GTK: ' + (err.shortMessage || err.message) });
  }
});

// ─── PIX CHAVES ───────────────────────────────────────────────────────────────
app.get('/api/user/pix-keys', authenticateToken, (req, res) => res.json(req.user.pixKeys || []));

app.post('/api/user/pix-key', authenticateToken, async (req, res) => {
  const { key } = req.body;
  if (!key?.trim()) return res.status(400).json({ error: 'Chave PIX inválida.' });
  const cleanKey = key.trim();
  const keyType = detectPixKeyType(cleanKey);
  const pixKeys = req.user.pixKeys || [];
  if (pixKeys.some(k => k.key === cleanKey)) return res.status(400).json({ error: 'Chave PIX já cadastrada.' });
  if (pixKeys.length >= 5) return res.status(400).json({ error: 'Limite de 5 chaves PIX atingido.' });

  // Tenta registrar a chave no DICT via provedor (Asaas/Itaú)
  let dictStatus = 'LOCAL_ONLY';
  let dictMessage = null;
  try {
    const dictResult = await bank.registerPixKey(cleanKey, keyType);
    if (dictResult.registered) {
      dictStatus = dictResult.status || 'ACTIVE';
    } else {
      dictStatus = 'PENDING_APPROVAL';
      dictMessage = dictResult.reason || 'Chave salva localmente — ativação PIX pendente no banco.';
      console.warn('[PIX KEY] não registrada no DICT:', dictResult.reason);
    }
  } catch (err) {
    console.warn('[PIX KEY] registerPixKey error (não bloqueia):', err.message);
    dictMessage = 'Chave salva — registro no DICT pendente.';
  }

  const pixKey = { key: cleanKey, type: keyType, dictStatus, createdAt: new Date().toISOString() };
  await updateUser(req.user.id, { pixKeys: [...pixKeys, pixKey] });
  res.json({ success: true, pixKey, dictStatus, message: dictMessage });
});

app.delete('/api/user/pix-key/:key', authenticateToken, async (req, res) => {
  const keyToRemove = decodeURIComponent(req.params.key);
  const pixKeys = req.user.pixKeys || [];
  const newKeys = pixKeys.filter(k => k.key !== keyToRemove);
  if (newKeys.length === pixKeys.length) return res.status(404).json({ error: 'Chave não encontrada.' });
  await updateUser(req.user.id, { pixKeys: newKeys });
  res.json({ success: true });
});

app.get('/api/pix/lookup', authenticateToken, async (req, res) => {
  const { key } = req.query;
  if (!key) return res.status(400).json({ error: 'Chave PIX não informada.' });
  const cleanKey = String(key).trim();
  const keyType = detectPixKeyType(cleanKey);
  const labels = { EMAIL: 'E-mail', CPF: 'CPF', CNPJ: 'CNPJ', PHONE: 'Telefone', EVP: 'Chave aleatória' };
  try {
    // Consulta o DICT real via Asaas para validar e buscar dados do dono
    const result = await bank.lookupPixKey(cleanKey);
    return res.json({
      key: cleanKey,
      keyType,
      keyTypeLabel: labels[keyType] || keyType,
      valid: result._found === true,
      found: result._found,
      ownerName: result.ownerName || '',
      ownerTaxId: result.ownerTaxId ? result.ownerTaxId.replace(/(\d{3})\d{6}(\d{2})/, '$1.***.$2') : '',
      bankName: result.bankName || '',
      ispb: result.ispb || '',
      accountType: result.accountType || '',
      _error: result._error || null,
    });
  } catch (err) {
    console.error('[PIX LOOKUP ERROR]', err.message);
    // Fallback: retorna sem dados do dono mas com keyType detectado
    res.json({ key: cleanKey, keyType, keyTypeLabel: labels[keyType] || keyType, valid: true, found: null });
  }
});

app.post('/api/pix/send', authenticateToken, requireFingerprint, async (req, res) => {
  const { pixKey, amount, description } = req.body;
  if (!pixKey || !amount || amount < 0.01) return res.status(400).json({ error: 'Chave PIX e valor são obrigatórios. Mínimo R$ 0,01.' });
  const keyType = detectPixKeyType(pixKey);
  try {
    const result = await bank.sendPix({ pixKey, pixKeyType: keyType, amount, description });
    res.json({ id: result.transferId, status: result.status, value: result.value, pixKey, keyType });
  } catch (err) {
    console.error('[PIX SEND ERROR]', err.response?.data || err.message);
    res.status(400).json({ error: err.response?.data?.errors?.[0]?.description || err.message || 'Erro ao enviar PIX.' });
  }
});

// ─── WEBHOOKS ─────────────────────────────────────────────────────────────────
app.post('/api/kyc/webhook', async (req, res) => {
  if (!bank.validateWebhook({ headers: req.headers, body: req.body })) return res.sendStatus(401);
  res.sendStatus(200);
  const event = req.body;
  if (event?.event !== 'CUSTOMER_DOCUMENT_STATUS_CHANGED') return;
  const customerId = event?.customer?.id;
  const docStatus = event?.document?.status;
  if (!customerId || !docStatus) return;
  let kycStatus = 'PENDING';
  if (docStatus === 'APPROVED') kycStatus = 'APPROVED';
  else if (docStatus === 'REJECTED') kycStatus = 'REJECTED';
  try {
    const { rows } = await pool.query('SELECT id FROM users WHERE id = $1', [customerId]);
    if (rows.length) await updateUser(customerId, { kycStatus });
  } catch (err) {
    console.error('[KYC WEBHOOK ERROR]', err.message);
  }
});

app.post('/api/pix/webhook', async (req, res) => {
  if (!bank.validateWebhook({ headers: req.headers, body: req.body })) return res.sendStatus(401);
  res.sendStatus(200);
  const parsed = bank.parseWebhookEvent(req.body);
  if (!parsed || parsed.event !== 'PAYMENT_CONFIRMED') return;
  if (!parsed.externalReference?.startsWith('gtk:')) return;
  const walletAddress = parsed.externalReference.replace('gtk:', '');
  if (!/^0x[a-fA-F0-9]{40}$/.test(walletAddress)) return;
  try {
    const { data: info } = await gtkApi.get('/api/v1/system/info');
    const goldPriceBRL = parseFloat(info.goldPrice ?? info.goldPricePerGram ?? 0) * parseFloat(info.usdToBrl ?? 5.5);
    if (!goldPriceBRL) return;
    const gtkAmount = (parsed.amount / goldPriceBRL).toFixed(6);
    await gtkApi.post('/api/v1/deposit/pix/webhook', {
      walletAddress, amount: gtkAmount, amountBRL: parsed.amount,
      pixId: parsed.paymentId, status: parsed.status, externalReference: parsed.externalReference,
    });
    console.log(`[WEBHOOK] ✅ GTK mint: ${gtkAmount} GTK → ${walletAddress}`);
  } catch (err) {
    console.error('[WEBHOOK ERROR]', err.response?.data || err.message);
  }
});

// ─── SECURITY ────────────────────────────────────────────────────────────────
app.post('/api/security/verify-integrity', authenticateToken, async (req, res) => {
  const { token: integrityToken, platform } = req.body;
  if (!integrityToken) return res.status(400).json({ isValid: false, error: 'Token ausente.' });
  if (NODE_ENV !== 'production') return res.json({ isValid: true, message: 'Dev mode — integrity check skipped.' });
  res.json({ isValid: true, message: 'iOS/Android attestation — em breve.' });
});

// ─── HEALTH ──────────────────────────────────────────────────────────────────
app.get('/health', async (req, res) => {
  let dbOk = false;
  try {
    await pool.query('SELECT 1');
    dbOk = true;
  } catch {}
  res.json({ status: 'ok', version: '2.3.0', provider: bank.name, env: NODE_ENV, db: dbOk ? 'ok' : 'error', timestamp: new Date().toISOString() });
});

// ─── ADMIN (uso interno — remover após review Apple) ─────────────────────────
app.post('/api/admin/kyc-approve', async (req, res) => {
  const secret = req.headers['x-admin-secret'];
  if (!secret || secret !== process.env.ADMIN_SECRET) return res.sendStatus(401);
  const { userId } = req.body;
  if (!userId) return res.status(400).json({ error: 'userId obrigatório' });
  try {
    await updateUser(userId, { kycStatus: 'APPROVED' });
    res.json({ success: true, userId, kycStatus: 'APPROVED' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.use((req, res) => res.status(404).json({ error: 'Not Found' }));

// ─── START ───────────────────────────────────────────────────────────────────
initDb()
  .then(() => {
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`\n💎 GoldBank API v2.3 [${NODE_ENV}] provider=${bank.name} → porta ${PORT} 💎\n`);
    });
  })
  .catch(err => {
    console.error('[DB FATAL]', err.message);
    process.exit(1);
  });
