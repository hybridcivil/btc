import * as btc from '@scure/btc-signer';
import { hex } from '@scure/base';
import { pubECDSA, pubSchnorr, randomPrivateKeyBytes } from '@scure/btc-signer/utils.js';

export type NetworkId = 'mainnet' | 'testnet3' | 'testnet4';
export type AddressType = 'segwit' | 'taproot' | 'nested' | 'legacy';

export interface NetworkConfig {
  id: NetworkId;
  name: string;
  shortName: string;
  unit: string;
  isTestnet: boolean;
  btcNetwork: typeof btc.NETWORK;
  apiBases: string[];
  explorerTxBase: string;
  explorerAddrBase: string;
  wifPrefixHint: string;
  faucetUrl?: string;
}

export const NETWORKS: Record<NetworkId, NetworkConfig> = {
  mainnet: {
    id: 'mainnet',
    name: 'Bitcoin Mainnet',
    shortName: 'Mainnet',
    unit: 'BTC',
    isTestnet: false,
    btcNetwork: btc.NETWORK,
    apiBases: ['https://mempool.space/api', 'https://blockstream.info/api'],
    explorerTxBase: 'https://mempool.space/tx/',
    explorerAddrBase: 'https://mempool.space/address/',
    wifPrefixHint: 'K or L',
  },
  testnet3: {
    id: 'testnet3',
    name: 'Bitcoin Testnet3',
    shortName: 'Testnet3',
    unit: 'tBTC',
    isTestnet: true,
    btcNetwork: btc.TEST_NETWORK,
    apiBases: ['https://mempool.space/testnet/api', 'https://blockstream.info/testnet/api'],
    explorerTxBase: 'https://mempool.space/testnet/tx/',
    explorerAddrBase: 'https://mempool.space/testnet/address/',
    wifPrefixHint: 'c',
    faucetUrl: 'https://bitcoinfaucet.uo1.net/',
  },
  testnet4: {
    id: 'testnet4',
    name: 'Bitcoin Testnet4',
    shortName: 'Testnet4',
    unit: 'tBTC',
    isTestnet: true,
    btcNetwork: btc.TEST_NETWORK,
    apiBases: ['https://mempool.space/testnet4/api'],
    explorerTxBase: 'https://mempool.space/testnet4/tx/',
    explorerAddrBase: 'https://mempool.space/testnet4/address/',
    wifPrefixHint: 'c',
    faucetUrl: 'https://mempool.space/testnet4/faucet',
  },
};

export const ADDRESS_META: Record<
  AddressType,
  { label: string; scriptLabel: string; description: string }
> = {
  segwit: {
    label: 'Native SegWit',
    scriptLabel: 'P2WPKH',
    description: 'Lowest standard fees and broad modern wallet compatibility.',
  },
  taproot: {
    label: 'Taproot',
    scriptLabel: 'P2TR',
    description: 'BIP341 Schnorr key-path address with compact witness footprint.',
  },
  nested: {
    label: 'Nested SegWit',
    scriptLabel: 'P2SH-P2WPKH',
    description: 'Wrapped SegWit inside P2SH for legacy sender compatibility.',
  },
  legacy: {
    label: 'Legacy',
    scriptLabel: 'P2PKH',
    description: 'Original Pay-to-PubKey-Hash address format.',
  },
};

export const ADDRESS_TYPES: AddressType[] = ['segwit', 'taproot', 'nested', 'legacy'];
export const DUST_LIMIT_SATS = 546n;
export const RBF_SEQUENCE = 0xfffffffd;
const SECP256K1_N = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;

export type AddressMap = Record<AddressType, string>;

export interface AddressBalance {
  confirmed: bigint;
  unconfirmed: bigint;
  total: bigint;
  txCount: number;
}

export interface EsploraUtxo {
  txid: string;
  vout: number;
  value: number;
  status: {
    confirmed: boolean;
    block_height?: number;
    block_time?: number;
  };
}

export interface EsploraTx {
  txid: string;
  fee?: number;
  size?: number;
  weight?: number;
  status: {
    confirmed: boolean;
    block_height?: number;
    block_time?: number;
  };
  vin: Array<{
    txid?: string;
    vout?: number;
    prevout?: {
      scriptpubkey_address?: string;
      value: number;
    };
  }>;
  vout: Array<{
    scriptpubkey_address?: string;
    value: number;
  }>;
}

export interface RecommendedFees {
  fastestFee: number;
  halfHourFee: number;
  hourFee: number;
  economyFee: number;
  minimumFee: number;
}

export interface PreparedTransaction {
  txid: string;
  rawHex: string;
  vsize: number;
  weight: number;
  feeSats: bigint;
  effectiveFeeRate: number;
  sendAmountSats: bigint;
  changeSats: bigint;
  hasChange: boolean;
  inputsUsed: number;
  fromAddress: string;
  toAddress: string;
}

export function generateSecretKey(): Uint8Array {
  return randomPrivateKeyBytes();
}

function assertValidSecp256k1Key(bytes: Uint8Array): void {
  if (bytes.length !== 32) {
    throw new Error('Private key must be exactly 32 bytes.');
  }
  const scalar = BigInt('0x' + hex.encode(bytes));
  if (scalar < 1n || scalar >= SECP256K1_N) {
    throw new Error('Private key is outside the valid secp256k1 scalar range.');
  }
  // Verify ECDSA & Schnorr key derivation succeed
  pubECDSA(bytes, true);
  pubSchnorr(bytes);
}

export function parsePrivateKey(rawInput: string, networkId: NetworkId): Uint8Array {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    throw new Error('Paste a compressed WIF key or 64-character HEX private key.');
  }

  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    const bytes = hex.decode(trimmed.toLowerCase());
    assertValidSecp256k1Key(bytes);
    return bytes;
  }

  const net = NETWORKS[networkId];
  const otherNet = net.isTestnet ? NETWORKS.mainnet : NETWORKS.testnet3;

  try {
    const decoded = btc.WIF(net.btcNetwork).decode(trimmed);
    assertValidSecp256k1Key(decoded);
    return decoded;
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('Wrong WIF length')) {
      throw new Error(
        'Uncompressed WIF keys (starting with 5 or 9) are not supported. Use a compressed WIF or 64-character HEX key.'
      );
    }
    if (msg.includes('Wrong WIF prefix')) {
      try {
        btc.WIF(otherNet.btcNetwork).decode(trimmed);
        throw new Error(
          net.isTestnet
            ? 'This WIF key belongs to Bitcoin Mainnet (starts with K or L). Switch to Mainnet to import it.'
            : 'This WIF key belongs to Bitcoin Testnet (starts with c). Switch to Testnet3 or Testnet4 to import it.'
        );
      } catch (otherErr) {
        if (otherErr instanceof Error && otherErr.message.includes('belongs to')) {
          throw otherErr;
        }
      }
    }
    throw new Error(
      `Invalid key format. Use a compressed ${net.shortName} WIF (starts with ${net.wifPrefixHint}) or 64 HEX characters.`
    );
  }
}

export function encodeWif(secret: Uint8Array, networkId: NetworkId): string {
  return btc.WIF(NETWORKS[networkId].btcNetwork).encode(secret);
}

export function encodeHex(secret: Uint8Array): string {
  return hex.encode(secret);
}

export function deriveAddresses(secret: Uint8Array, networkId: NetworkId): AddressMap {
  const net = NETWORKS[networkId].btcNetwork;
  const pubCompressed = pubECDSA(secret, true);
  const pubXOnly = pubSchnorr(secret);

  const segwit = btc.p2wpkh(pubCompressed, net).address;
  const taproot = btc.p2tr(pubXOnly, undefined, net).address;
  const nested = btc.p2sh(btc.p2wpkh(pubCompressed, net), net).address;
  const legacy = btc.p2pkh(pubCompressed, net).address;

  if (!segwit || !taproot || !nested || !legacy) {
    throw new Error('Failed to derive all Bitcoin address types from key.');
  }

  return { segwit, taproot, nested, legacy };
}

export function validateRecipientAddress(
  address: string,
  networkId: NetworkId
): { valid: boolean; type?: string; error?: string } {
  const trimmed = address.trim();
  if (!trimmed) {
    return { valid: false };
  }
  const net = NETWORKS[networkId];
  const otherNet = net.isTestnet ? NETWORKS.mainnet : NETWORKS.testnet3;

  try {
    const decoded = btc.Address(net.btcNetwork).decode(trimmed);
    return { valid: true, type: decoded.type.toUpperCase() };
  } catch {
    try {
      btc.Address(otherNet.btcNetwork).decode(trimmed);
      return {
        valid: false,
        error: net.isTestnet
          ? 'This is a Mainnet address, but Testnet is active.'
          : 'This is a Testnet address, but Mainnet is active.',
      };
    } catch {
      return {
        valid: false,
        error: `Invalid ${net.shortName} address or checksum.`,
      };
    }
  }
}

export function parseBtcAmount(input: string): bigint {
  const raw = input.trim();
  if (!raw) {
    throw new Error('Enter an amount in BTC.');
  }
  const normalized = raw.startsWith('.') ? `0${raw}` : raw;
  if (!/^(?:0|[1-9]\d*)(?:\.\d{1,8})?$/.test(normalized)) {
    throw new Error('Enter a valid amount with up to 8 decimal places.');
  }
  const [whole, frac = ''] = normalized.split('.');
  const sats = BigInt(whole) * 100_000_000n + BigInt((frac + '00000000').slice(0, 8));
  if (sats > 2_100_000_000_000_000n) {
    throw new Error('Amount exceeds total possible Bitcoin supply.');
  }
  return sats;
}

export function formatBtc(sats: bigint): string {
  const neg = sats < 0n;
  const abs = neg ? -sats : sats;
  const whole = abs / 100_000_000n;
  const frac = (abs % 100_000_000n).toString().padStart(8, '0');
  return `${neg ? '-' : ''}${whole}.${frac}`;
}

export function formatSats(sats: bigint): string {
  return sats.toLocaleString('en-US');
}

async function fetchWithTimeout(url: string, opts: RequestInit = {}, timeoutMs = 15000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...opts,
      cache: 'no-store',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

export async function apiRequest(
  networkId: NetworkId,
  path: string,
  opts: RequestInit = {}
): Promise<string> {
  const bases = NETWORKS[networkId].apiBases;
  let lastError: Error | null = null;

  for (const base of bases) {
    try {
      const response = await fetchWithTimeout(`${base}${path}`, opts);
      const body = await response.text();
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}${body ? `: ${body.slice(0, 180)}` : ''}`);
      }
      return body;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
    }
  }

  throw new Error(
    `Network provider error (${NETWORKS[networkId].shortName}): ${lastError?.message ?? 'Request failed'}`
  );
}

export async function fetchAddressBalance(
  networkId: NetworkId,
  address: string
): Promise<AddressBalance> {
  const raw = await apiRequest(networkId, `/address/${encodeURIComponent(address)}`);
  const data = JSON.parse(raw);
  const confirmed =
    BigInt(data.chain_stats?.funded_txo_sum ?? 0) -
    BigInt(data.chain_stats?.spent_txo_sum ?? 0);
  const unconfirmed =
    BigInt(data.mempool_stats?.funded_txo_sum ?? 0) -
    BigInt(data.mempool_stats?.spent_txo_sum ?? 0);
  const txCount = Number(data.chain_stats?.tx_count ?? 0) + Number(data.mempool_stats?.tx_count ?? 0);
  return {
    confirmed,
    unconfirmed,
    total: confirmed + unconfirmed,
    txCount,
  };
}

export async function fetchAddressTxs(
  networkId: NetworkId,
  address: string,
  lastSeenTxid?: string
): Promise<EsploraTx[]> {
  const suffix = lastSeenTxid ? `/txs/chain/${encodeURIComponent(lastSeenTxid)}` : '/txs';
  const raw = await apiRequest(networkId, `/address/${encodeURIComponent(address)}${suffix}`);
  return JSON.parse(raw) as EsploraTx[];
}

export async function fetchUtxos(networkId: NetworkId, address: string): Promise<EsploraUtxo[]> {
  const raw = await apiRequest(networkId, `/address/${encodeURIComponent(address)}/utxo`);
  return JSON.parse(raw) as EsploraUtxo[];
}

export async function fetchRecommendedFees(networkId: NetworkId): Promise<RecommendedFees> {
  const bases = NETWORKS[networkId].apiBases;
  // Primary: mempool.space /v1/fees/recommended
  try {
    const res = await fetchWithTimeout(`${bases[0]}/v1/fees/recommended`);
    if (res.ok) {
      const data = await res.json();
      return {
        fastestFee: Math.max(1, Number(data.fastestFee || 1)),
        halfHourFee: Math.max(1, Number(data.halfHourFee || data.fastestFee || 1)),
        hourFee: Math.max(1, Number(data.hourFee || data.halfHourFee || 1)),
        economyFee: Math.max(1, Number(data.economyFee || data.hourFee || 1)),
        minimumFee: Math.max(1, Number(data.minimumFee || 1)),
      };
    }
  } catch {
    // Fallback below
  }

  // Fallback: Esplora /fee-estimates
  for (const base of bases) {
    try {
      const res = await fetchWithTimeout(`${base}/fee-estimates`);
      if (res.ok) {
        const est = (await res.json()) as Record<string, number>;
        const fast = Math.max(1, Math.ceil(est['2'] ?? est['1'] ?? 2));
        const half = Math.max(1, Math.ceil(est['3'] ?? est['6'] ?? fast));
        const hour = Math.max(1, Math.ceil(est['6'] ?? half));
        const econ = Math.max(1, Math.ceil(est['12'] ?? est['24'] ?? 1));
        return {
          fastestFee: fast,
          halfHourFee: half,
          hourFee: hour,
          economyFee: econ,
          minimumFee: 1,
        };
      }
    } catch {
      // Try next base
    }
  }

  return {
    fastestFee: 5,
    halfHourFee: 3,
    hourFee: 2,
    economyFee: 1,
    minimumFee: 1,
  };
}

export async function broadcastTransaction(networkId: NetworkId, rawHex: string): Promise<string> {
  const txid = await apiRequest(networkId, '/tx', {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain' },
    body: rawHex,
  });
  return txid.trim();
}

function selectMinimalUtxos(
  utxos: EsploraUtxo[],
  targetWithoutFee: bigint,
  feeRate: number,
  perInputVbytes: number,
  baseAndOutVbytes: number,
  sendMax: boolean
): EsploraUtxo[] {
  if (sendMax) {
    return [...utxos];
  }

  // 1. Check for a single UTXO that covers target + 1-input fee (smallest waste)
  const oneInputFee = BigInt(Math.ceil((baseAndOutVbytes + perInputVbytes) * feeRate));
  const sortedAsc = [...utxos].sort((a, b) => a.value - b.value);
  const singleMatch = sortedAsc.find((u) => BigInt(u.value) >= targetWithoutFee + oneInputFee);
  if (singleMatch) {
    return [singleMatch];
  }

  // 2. Accumulate largest UTXOs first until target + estimated fee is covered
  const sortedDesc = [...utxos].sort((a, b) => b.value - a.value);
  const picked: EsploraUtxo[] = [];
  let sum = 0n;
  for (const u of sortedDesc) {
    picked.push(u);
    sum += BigInt(u.value);
    const estFee = BigInt(
      Math.ceil((baseAndOutVbytes + picked.length * perInputVbytes) * feeRate)
    );
    if (sum >= targetWithoutFee + estFee) {
      return picked;
    }
  }

  return picked;
}

export async function prepareAndSignTransaction(params: {
  secret: Uint8Array;
  networkId: NetworkId;
  fromType: AddressType;
  fromAddress: string;
  toAddress: string;
  amountSats: bigint;
  feeRate: number;
  sendMax: boolean;
  includeUnconfirmed: boolean;
}): Promise<PreparedTransaction> {
  const {
    secret,
    networkId,
    fromType,
    fromAddress,
    toAddress,
    amountSats,
    feeRate,
    sendMax,
    includeUnconfirmed,
  } = params;

  const net = NETWORKS[networkId];
  const recipientCheck = validateRecipientAddress(toAddress, networkId);
  if (!recipientCheck.valid) {
    throw new Error(recipientCheck.error || `Invalid ${net.shortName} recipient address.`);
  }

  if (!Number.isFinite(feeRate) || feeRate <= 0 || feeRate > 5000) {
    throw new Error('Fee rate must be between 0.1 and 5000 sat/vB.');
  }

  const allUtxos = await fetchUtxos(networkId, fromAddress);
  if (allUtxos.length === 0) {
    throw new Error(`No UTXOs found on ${ADDRESS_META[fromType].label} (${fromAddress}).`);
  }

  const spendable = includeUnconfirmed
    ? allUtxos
    : allUtxos.filter((u) => Boolean(u.status?.confirmed));

  if (spendable.length === 0) {
    throw new Error(
      'No confirmed UTXOs available. Wait for 1 confirmation or enable "Include unconfirmed UTXOs".'
    );
  }

  const totalAvailable = spendable.reduce((acc, u) => acc + BigInt(u.value), 0n);
  if (!sendMax) {
    if (amountSats < DUST_LIMIT_SATS) {
      throw new Error(`Amount must be at least ${DUST_LIMIT_SATS} sats (dust threshold).`);
    }
    if (amountSats > totalAvailable) {
      throw new Error(
        `Insufficient spendable balance. Available: ${formatBtc(totalAvailable)} ${net.unit}.`
      );
    }
  }

  const perInputVbytes =
    fromType === 'legacy' ? 148 : fromType === 'nested' ? 91 : fromType === 'taproot' ? 58 : 68;
  const baseAndOutVbytes = 11 + 43 + 43; // header + recipient + worst-case change

  const pubCompressed = pubECDSA(secret, true);
  const pubXOnly = pubSchnorr(secret);
  const rawTxCache = new Map<string, Uint8Array>();

  const buildSigned = async (
    chosenUtxos: EsploraUtxo[],
    outAmount: bigint,
    changeAmount: bigint
  ): Promise<btc.Transaction> => {
    const tx = new btc.Transaction();

    for (const u of chosenUtxos) {
      if (fromType === 'segwit') {
        const pay = btc.p2wpkh(pubCompressed, net.btcNetwork);
        tx.addInput({
          txid: u.txid,
          index: u.vout,
          sequence: RBF_SEQUENCE,
          witnessUtxo: { amount: BigInt(u.value), script: pay.script },
        });
      } else if (fromType === 'taproot') {
        const pay = btc.p2tr(pubXOnly, undefined, net.btcNetwork);
        tx.addInput({
          txid: u.txid,
          index: u.vout,
          sequence: RBF_SEQUENCE,
          witnessUtxo: { amount: BigInt(u.value), script: pay.script },
          tapInternalKey: pay.tapInternalKey,
        });
      } else if (fromType === 'nested') {
        const pay = btc.p2sh(btc.p2wpkh(pubCompressed, net.btcNetwork), net.btcNetwork);
        tx.addInput({
          txid: u.txid,
          index: u.vout,
          sequence: RBF_SEQUENCE,
          witnessUtxo: { amount: BigInt(u.value), script: pay.script },
          redeemScript: pay.redeemScript,
        });
      } else {
        let nonWitness = rawTxCache.get(u.txid);
        if (!nonWitness) {
          const rawHex = await apiRequest(networkId, `/tx/${u.txid}/hex`);
          nonWitness = hex.decode(rawHex.trim());
          rawTxCache.set(u.txid, nonWitness);
        }
        tx.addInput({
          txid: u.txid,
          index: u.vout,
          sequence: RBF_SEQUENCE,
          nonWitnessUtxo: nonWitness,
        });
      }
    }

    tx.addOutputAddress(toAddress.trim(), outAmount, net.btcNetwork);
    if (changeAmount >= DUST_LIMIT_SATS) {
      tx.addOutputAddress(fromAddress, changeAmount, net.btcNetwork);
    }

    tx.sign(secret);
    tx.finalize();
    return tx;
  };

  if (sendMax) {
    // Pass 1: estimate vsize with 1 output
    const probeAmount = totalAvailable > DUST_LIMIT_SATS ? totalAvailable - DUST_LIMIT_SATS : totalAvailable;
    const probeTx = await buildSigned(spendable, probeAmount, 0n);
    const exactFee = BigInt(Math.ceil(probeTx.vsize * feeRate));
    const finalSend = totalAvailable - exactFee;
    if (finalSend < DUST_LIMIT_SATS) {
      throw new Error(
        `Available balance (${formatSats(totalAvailable)} sats) cannot cover the required fee (${formatSats(exactFee)} sats) above dust.`
      );
    }
    const finalTx = await buildSigned(spendable, finalSend, 0n);
    return {
      txid: finalTx.id,
      rawHex: finalTx.hex,
      vsize: finalTx.vsize,
      weight: finalTx.weight,
      feeSats: exactFee,
      effectiveFeeRate: Number((Number(exactFee) / finalTx.vsize).toFixed(2)),
      sendAmountSats: finalSend,
      changeSats: 0n,
      hasChange: false,
      inputsUsed: spendable.length,
      fromAddress,
      toAddress: toAddress.trim(),
    };
  }

  // Normal send with iterative UTXO expansion & exact vsize fee convergence
  let selected = selectMinimalUtxos(
    spendable,
    amountSats,
    feeRate,
    perInputVbytes,
    baseAndOutVbytes,
    false
  );

  // Sort remaining UTXOs descending in case we need to pull more
  const byValueDesc = [...spendable].sort((a, b) => b.value - a.value);

  while (true) {
    const selectedSum = selected.reduce((acc, u) => acc + BigInt(u.value), 0n);
    const roughChange = selectedSum > amountSats + DUST_LIMIT_SATS ? selectedSum - amountSats - DUST_LIMIT_SATS : 0n;

    // Pass 1: measure exact vsize with candidate change state
    const probeTx = await buildSigned(selected, amountSats, roughChange >= DUST_LIMIT_SATS ? roughChange : 0n);
    const requiredFee = BigInt(Math.ceil(probeTx.vsize * feeRate));
    const remaining = selectedSum - amountSats - requiredFee;

    if (remaining < 0n) {
      const usedSet = new Set(selected.map((u) => `${u.txid}:${u.vout}`));
      const nextUtxo = byValueDesc.find((u) => !usedSet.has(`${u.txid}:${u.vout}`));
      if (!nextUtxo) {
        throw new Error(
          `Insufficient spendable funds for amount + exact fee (${formatSats(requiredFee)} sats). Available: ${formatBtc(totalAvailable)} ${net.unit}.`
        );
      }
      selected = [...selected, nextUtxo];
      continue;
    }

    if (remaining >= DUST_LIMIT_SATS) {
      // Ensure probeTx had change output; if not, rebuild with change output and re-check fee
      const finalTx =
        probeTx.outputsLength === 2
          ? await buildSigned(selected, amountSats, remaining)
          : await buildSigned(selected, amountSats, remaining);

      const finalRequiredFee = BigInt(Math.ceil(finalTx.vsize * feeRate));
      const finalChange = selectedSum - amountSats - finalRequiredFee;

      if (finalChange < 0n) {
        const usedSet = new Set(selected.map((u) => `${u.txid}:${u.vout}`));
        const nextUtxo = byValueDesc.find((u) => !usedSet.has(`${u.txid}:${u.vout}`));
        if (!nextUtxo) {
          throw new Error(
            `Insufficient spendable funds for amount + fee (${formatSats(finalRequiredFee)} sats).`
          );
        }
        selected = [...selected, nextUtxo];
        continue;
      }

      if (finalChange >= DUST_LIMIT_SATS) {
        const committedTx = await buildSigned(selected, amountSats, finalChange);
        const actualFee = selectedSum - amountSats - finalChange;
        return {
          txid: committedTx.id,
          rawHex: committedTx.hex,
          vsize: committedTx.vsize,
          weight: committedTx.weight,
          feeSats: actualFee,
          effectiveFeeRate: Number((Number(actualFee) / committedTx.vsize).toFixed(2)),
          sendAmountSats: amountSats,
          changeSats: finalChange,
          hasChange: true,
          inputsUsed: selected.length,
          fromAddress,
          toAddress: toAddress.trim(),
        };
      }
    }

    // No change output (remaining < DUST_LIMIT_SATS, dust absorbed into miner fee)
    const noChangeTx = await buildSigned(selected, amountSats, 0n);
    const actualFee = selectedSum - amountSats;
    return {
      txid: noChangeTx.id,
      rawHex: noChangeTx.hex,
      vsize: noChangeTx.vsize,
      weight: noChangeTx.weight,
      feeSats: actualFee,
      effectiveFeeRate: Number((Number(actualFee) / noChangeTx.vsize).toFixed(2)),
      sendAmountSats: amountSats,
      changeSats: 0n,
      hasChange: false,
      inputsUsed: selected.length,
      fromAddress,
      toAddress: toAddress.trim(),
    };
  }
}
