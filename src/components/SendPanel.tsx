import React, { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, CheckCircle2, ExternalLink, RefreshCw, Send } from 'lucide-react';
import {
  ADDRESS_META,
  ADDRESS_TYPES,
  type AddressBalance,
  type AddressMap,
  type AddressType,
  broadcastTransaction,
  fetchRecommendedFees,
  formatBtc,
  formatSats,
  NETWORKS,
  type NetworkId,
  parseBtcAmount,
  prepareAndSignTransaction,
  type PreparedTransaction,
  type RecommendedFees,
  validateRecipientAddress,
} from '../lib/bitcoin';
import { ConfirmModal } from './ConfirmModal';

interface SendPanelProps {
  networkId: NetworkId;
  addresses: AddressMap | null;
  balances: Partial<Record<AddressType, AddressBalance>>;
  selectedFromType: AddressType;
  onChangeFromType: (type: AddressType) => void;
  getSecretKey: () => Uint8Array | null;
  onBroadcastSuccess: () => void;
  onGoToWallet: () => void;
}

type FeeTier = 'fastest' | 'standard' | 'economy' | 'custom';

export function SendPanel({
  networkId,
  addresses,
  balances,
  selectedFromType,
  onChangeFromType,
  getSecretKey,
  onBroadcastSuccess,
  onGoToWallet,
}: SendPanelProps) {
  const [toAddress, setToAddress] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [sendMax, setSendMax] = useState(false);
  const [includeUnconfirmed, setIncludeUnconfirmed] = useState(false);
  const [feeTier, setFeeTier] = useState<FeeTier>('standard');
  const [customFeeRate, setCustomFeeRate] = useState('');
  const [recommendedFees, setRecommendedFees] = useState<RecommendedFees | null>(null);
  const [loadingFees, setLoadingFees] = useState(false);

  const [preparing, setPreparing] = useState(false);
  const [broadcasting, setBroadcasting] = useState(false);
  const [prepared, setPrepared] = useState<PreparedTransaction | null>(null);
  const [showRawHex, setShowRawHex] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [broadcastResult, setBroadcastResult] = useState<{ txid: string } | null>(null);

  const net = NETWORKS[networkId];

  const loadFees = async () => {
    setLoadingFees(true);
    try {
      const fees = await fetchRecommendedFees(networkId);
      setRecommendedFees(fees);
    } finally {
      setLoadingFees(false);
    }
  };

  useEffect(() => {
    loadFees();
    setPrepared(null);
    setBroadcastResult(null);
    setErrorMsg(null);
  }, [networkId]);

  const activeBalance = balances[selectedFromType];
  const spendableSats = activeBalance
    ? includeUnconfirmed
      ? activeBalance.total
      : activeBalance.confirmed
    : 0n;

  const recipientCheck = useMemo(
    () => validateRecipientAddress(toAddress, networkId),
    [toAddress, networkId]
  );

  const effectiveFeeRate = useMemo(() => {
    if (feeTier === 'custom') {
      const num = Number(customFeeRate.trim());
      return Number.isFinite(num) && num > 0 ? num : null;
    }
    if (!recommendedFees) return null;
    if (feeTier === 'fastest') return recommendedFees.fastestFee;
    if (feeTier === 'economy') return recommendedFees.economyFee;
    return recommendedFees.halfHourFee;
  }, [feeTier, customFeeRate, recommendedFees]);

  const handlePrepare = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setBroadcastResult(null);

    const secret = getSecretKey();
    if (!secret || !addresses) {
      setErrorMsg('Load or generate a wallet first.');
      return;
    }

    if (!recipientCheck.valid) {
      setErrorMsg(recipientCheck.error || `Enter a valid ${net.shortName} recipient address.`);
      return;
    }

    let parsedAmount = 0n;
    if (!sendMax) {
      try {
        parsedAmount = parseBtcAmount(amountInput);
        if (parsedAmount <= 0n) {
          setErrorMsg('Amount must be greater than zero.');
          return;
        }
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Invalid amount.');
        return;
      }
    }

    const rateToUse = effectiveFeeRate ?? recommendedFees?.halfHourFee;
    if (!rateToUse || !Number.isFinite(rateToUse) || rateToUse <= 0) {
      setErrorMsg('Enter a valid fee rate (sat/vB).');
      return;
    }

    setPreparing(true);
    try {
      const tx = await prepareAndSignTransaction({
        secret,
        networkId,
        fromType: selectedFromType,
        fromAddress: addresses[selectedFromType],
        toAddress,
        amountSats: parsedAmount,
        feeRate: rateToUse,
        sendMax,
        includeUnconfirmed,
      });
      setShowRawHex(false);
      setPrepared(tx);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to build transaction.');
    } finally {
      setPreparing(false);
    }
  };

  const handleConfirmBroadcast = async () => {
    if (!prepared) return;
    setBroadcasting(true);
    setErrorMsg(null);
    try {
      const txid = await broadcastTransaction(networkId, prepared.rawHex);
      setBroadcastResult({ txid });
      setPrepared(null);
      setToAddress('');
      setAmountInput('');
      setSendMax(false);
      onBroadcastSuccess();
    } catch (err) {
      setPrepared(null);
      setErrorMsg(err instanceof Error ? err.message : 'Broadcast failed.');
    } finally {
      setBroadcasting(false);
    }
  };

  if (!addresses) {
    return (
      <section className="rounded-xl border border-[#222D3F] bg-[#121824] p-8 text-center">
        <Send className="mx-auto h-10 w-10 text-[#64748B]" />
        <h2 className="mt-4 text-lg font-semibold text-[#F8FAFC]">No Active Wallet</h2>
        <p className="mx-auto mt-1 max-w-md text-sm text-[#94A3B8]">
          Generate or import a private key first to build, sign, and broadcast {net.shortName} transactions.
        </p>
        <button
          type="button"
          onClick={onGoToWallet}
          className="mt-5 min-h-[42px] rounded-lg bg-[#F7931A] px-5 py-2 text-sm font-semibold text-[#0B0F17] transition-colors hover:bg-[#FFA233]"
        >
          Go to Wallet
        </button>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-[#222D3F] bg-[#121824] p-6">
        <div className="flex flex-col gap-2 border-b border-[#1E293B] pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-[#F8FAFC]">Send {net.unit}</h2>
            <p className="mt-0.5 text-sm text-[#94A3B8]">
              Transactions are signed locally with opt-in RBF enabled. Only the signed raw hex is broadcast.
            </p>
          </div>
          <button
            type="button"
            onClick={loadFees}
            disabled={loadingFees}
            className="inline-flex min-h-[38px] items-center gap-1.5 self-start rounded-lg border border-[#2D3B4E] bg-[#182030] px-3 py-1.5 text-xs font-medium text-[#CBD5E1] transition-colors hover:bg-[#222D42] disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingFees ? 'animate-spin' : ''}`} />
            <span>Refresh Fees</span>
          </button>
        </div>

        <form onSubmit={handlePrepare} className="mt-5 space-y-5">
          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="send-from" className="text-sm font-medium text-[#CBD5E1]">
                Spend from address
              </label>
              <span className="font-mono text-xs text-[#94A3B8] tabular-nums">
                Spendable: {formatBtc(spendableSats)} {net.unit} ({formatSats(spendableSats)} sats)
              </span>
            </div>
            <select
              id="send-from"
              value={selectedFromType}
              onChange={(e) => {
                onChangeFromType(e.target.value as AddressType);
                setSendMax(false);
              }}
              className="mt-2 w-full rounded-lg border border-[#2D3B4E] bg-[#0B0F17] px-3.5 py-2.5 font-mono text-sm text-[#F8FAFC] focus:border-[#F7931A] focus:outline-none"
            >
              {ADDRESS_TYPES.map((type) => {
                const b = balances[type];
                const avail = b ? (includeUnconfirmed ? b.total : b.confirmed) : 0n;
                return (
                  <option key={type} value={type}>
                    {ADDRESS_META[type].label} ({ADDRESS_META[type].scriptLabel}) — {formatBtc(avail)} {net.unit}
                  </option>
                );
              })}
            </select>
            <p className="mt-1.5 truncate font-mono text-xs text-[#64748B]">
              From: {addresses[selectedFromType]}
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="send-to" className="text-sm font-medium text-[#CBD5E1]">
                Recipient {net.shortName} address
              </label>
              {toAddress.trim() && (
                <span
                  className={`text-xs font-medium ${
                    recipientCheck.valid ? 'text-[#4ADE80]' : 'text-[#FCA5A5]'
                  }`}
                >
                  {recipientCheck.valid
                    ? `Valid ${recipientCheck.type} address`
                    : recipientCheck.error}
                </span>
              )}
            </div>
            <input
              id="send-to"
              type="text"
              value={toAddress}
              onChange={(e) => setToAddress(e.target.value)}
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              placeholder={
                net.isTestnet ? 'tb1q... / tb1p... / 2... / m...' : 'bc1q... / bc1p... / 3... / 1...'
              }
              className="mt-2 w-full rounded-lg border border-[#2D3B4E] bg-[#0B0F17] px-3.5 py-2.5 font-mono text-sm text-[#F8FAFC] placeholder-[#64748B] focus:border-[#F7931A] focus:outline-none"
            />
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="send-amount" className="text-sm font-medium text-[#CBD5E1]">
                Amount ({net.unit})
              </label>
              <button
                type="button"
                onClick={() => {
                  const next = !sendMax;
                  setSendMax(next);
                  if (next) setAmountInput(formatBtc(spendableSats));
                }}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                  sendMax
                    ? 'bg-[#F7931A] text-[#0B0F17]'
                    : 'border border-[#2D3B4E] bg-[#182030] text-[#CBD5E1] hover:text-[#F7931A]'
                }`}
              >
                {sendMax ? 'Sending Max (Fee Deducted)' : 'Send Max'}
              </button>
            </div>
            <input
              id="send-amount"
              type="text"
              inputMode="decimal"
              disabled={sendMax}
              value={sendMax ? `Max available (${formatBtc(spendableSats)} ${net.unit} minus fee)` : amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              placeholder="0.00050000"
              className="mt-2 w-full rounded-lg border border-[#2D3B4E] bg-[#0B0F17] px-3.5 py-2.5 font-mono text-sm text-[#F8FAFC] placeholder-[#64748B] focus:border-[#F7931A] focus:outline-none disabled:opacity-70 tabular-nums"
            />
          </div>

          <div>
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-[#CBD5E1]">Network fee rate</span>
              {effectiveFeeRate !== null && (
                <span className="font-mono text-xs text-[#94A3B8] tabular-nums">
                  Target: {effectiveFeeRate} sat/vB
                </span>
              )}
            </div>

            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {(
                [
                  {
                    id: 'fastest' as FeeTier,
                    label: 'Priority',
                    rate: recommendedFees?.fastestFee,
                  },
                  {
                    id: 'standard' as FeeTier,
                    label: 'Standard',
                    rate: recommendedFees?.halfHourFee,
                  },
                  {
                    id: 'economy' as FeeTier,
                    label: 'Economy',
                    rate: recommendedFees?.economyFee,
                  },
                  { id: 'custom' as FeeTier, label: 'Custom', rate: undefined },
                ] as const
              ).map((tier) => {
                const active = feeTier === tier.id;
                return (
                  <button
                    key={tier.id}
                    type="button"
                    onClick={() => setFeeTier(tier.id)}
                    className={`min-h-[44px] rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                      active
                        ? 'border-[#F7931A] bg-[#F7931A]/15 text-[#FDE68A]'
                        : 'border-[#2D3B4E] bg-[#0B0F17] text-[#CBD5E1] hover:border-[#475569]'
                    }`}
                  >
                    <div className="font-semibold">{tier.label}</div>
                    <div className="mt-0.5 font-mono text-[11px] text-[#94A3B8] tabular-nums">
                      {tier.id === 'custom'
                        ? 'Manual sat/vB'
                        : tier.rate !== undefined
                          ? `${tier.rate} sat/vB`
                          : 'Loading...'}
                    </div>
                  </button>
                );
              })}
            </div>

            {feeTier === 'custom' && (
              <div className="mt-2.5">
                <input
                  type="text"
                  inputMode="decimal"
                  value={customFeeRate}
                  onChange={(e) => setCustomFeeRate(e.target.value)}
                  placeholder="Enter custom fee rate in sat/vB (e.g. 4.5)"
                  className="w-full rounded-lg border border-[#2D3B4E] bg-[#0B0F17] px-3.5 py-2.5 font-mono text-sm text-[#F8FAFC] placeholder-[#64748B] focus:border-[#F7931A] focus:outline-none tabular-nums"
                />
                {customFeeRate && Number(customFeeRate) > 0 && Number(customFeeRate) < 1 && (
                  <p className="mt-1 text-xs text-[#FBBF24]">
                    Fee rates below 1 sat/vB may be rejected by nodes using default minimum relay policy.
                  </p>
                )}
              </div>
            )}
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 text-sm text-[#CBD5E1]">
            <input
              type="checkbox"
              checked={includeUnconfirmed}
              onChange={(e) => setIncludeUnconfirmed(e.target.checked)}
              className="h-4 w-4 rounded border-[#334155] bg-[#0B0F17] accent-[#F7931A]"
            />
            <span>Include unconfirmed UTXOs (uncheck to spend only confirmed outputs)</span>
          </label>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-lg border border-[#7F1D1D] bg-[#450A0A]/50 px-4 py-3 text-sm text-[#FCA5A5]"
            >
              {errorMsg}
            </div>
          )}

          {broadcastResult && (
            <div className="rounded-lg border border-[#166534] bg-[#052E16]/50 p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#4ADE80]">
                <CheckCircle2 className="h-4 w-4" />
                <span>Transaction Broadcast Accepted ({net.name})</span>
              </div>
              <div className="mt-2 break-all font-mono text-xs text-[#E2E8F0]">
                {broadcastResult.txid}
              </div>
              <a
                href={`${net.explorerTxBase}${broadcastResult.txid}`}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#F7931A] hover:underline"
              >
                <span>View on {net.shortName} Explorer</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          )}

          <div className="pt-1">
            <button
              type="submit"
              disabled={preparing}
              className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg bg-[#F7931A] px-5 py-2.5 text-sm font-semibold text-[#0B0F17] transition-colors hover:bg-[#FFA233] disabled:opacity-50 sm:w-auto"
            >
              <ArrowUpRight className="h-4 w-4" />
              <span>{preparing ? 'Building & Signing...' : 'Review & Sign Transaction'}</span>
            </button>
          </div>
        </form>
      </section>

      <ConfirmModal
        open={Boolean(prepared)}
        title={`Confirm ${net.shortName} Broadcast`}
        description="Verify every detail carefully before broadcasting. Bitcoin transactions cannot be reversed once confirmed."
        confirmLabel="Broadcast Signed Transaction"
        busy={broadcasting}
        onConfirm={handleConfirmBroadcast}
        onCancel={() => setPrepared(null)}
      >
        {prepared && (
          <div className="space-y-3 text-sm">
            <div className="divide-y divide-[#1E293B] rounded-lg border border-[#263244] bg-[#0B0F17]">
              <div className="flex items-center justify-between gap-4 px-4 py-2.5">
                <span className="text-[#94A3B8]">Recipient</span>
                <span className="truncate font-mono text-xs text-[#F8FAFC]">
                  {prepared.toAddress}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 px-4 py-2.5">
                <span className="text-[#94A3B8]">Sending Amount</span>
                <span className="font-mono font-semibold text-[#F8FAFC] tabular-nums">
                  {formatBtc(prepared.sendAmountSats)} {net.unit}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 px-4 py-2.5">
                <span className="text-[#94A3B8]">Exact Network Fee</span>
                <span className="font-mono text-[#FBBF24] tabular-nums">
                  {formatSats(prepared.feeSats)} sats ({prepared.effectiveFeeRate} sat/vB ·{' '}
                  {prepared.vsize} vB)
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 px-4 py-2.5">
                <span className="text-[#94A3B8]">Change Output</span>
                <span className="font-mono text-[#CBD5E1] tabular-nums">
                  {prepared.hasChange
                    ? `${formatBtc(prepared.changeSats)} ${net.unit}`
                    : 'None (exact / dust absorbed)'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 px-4 py-2.5">
                <span className="text-[#94A3B8]">Inputs · RBF</span>
                <span className="font-mono text-xs text-[#CBD5E1] tabular-nums">
                  {prepared.inputsUsed} UTXO{prepared.inputsUsed === 1 ? '' : 's'} · BIP125 Enabled
                </span>
              </div>
              <div className="px-4 py-2.5">
                <div className="text-xs text-[#94A3B8]">Transaction ID</div>
                <div className="mt-1 break-all font-mono text-xs text-[#E2E8F0]">
                  {prepared.txid}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowRawHex((v) => !v)}
              className="text-xs font-medium text-[#94A3B8] hover:text-[#F8FAFC]"
            >
              {showRawHex ? 'Hide signed raw transaction hex' : 'Inspect signed raw transaction hex'}
            </button>

            {showRawHex && (
              <pre className="max-h-36 overflow-auto rounded-lg border border-[#263244] bg-[#0B0F17] p-3 font-mono text-[11px] break-all whitespace-pre-wrap text-[#94A3B8]">
                {prepared.rawHex}
              </pre>
            )}
          </div>
        )}
      </ConfirmModal>
    </div>
  );
}
