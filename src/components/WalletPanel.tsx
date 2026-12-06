import React, { useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  Upload,
} from 'lucide-react';
import {
  ADDRESS_META,
  ADDRESS_TYPES,
  type AddressBalance,
  type AddressMap,
  type AddressType,
  formatBtc,
  formatSats,
  NETWORKS,
  type NetworkId,
} from '../lib/bitcoin';

interface WalletPanelProps {
  networkId: NetworkId;
  hasWallet: boolean;
  addresses: AddressMap | null;
  balances: Partial<Record<AddressType, AddressBalance>>;
  balanceErrors: Partial<Record<AddressType, string>>;
  loadingBalances: boolean;
  statusMessage: { text: string; kind: 'ok' | 'err' | 'info' } | null;
  onGenerate: () => void;
  onImport: (rawKey: string) => void;
  onRefresh: () => void;
  onLock: () => void;
  onSelectReceive: (type: AddressType) => void;
  onSelectSend: (type: AddressType) => void;
  getWif: () => string;
  getHex: () => string;
}

export function WalletPanel({
  networkId,
  hasWallet,
  addresses,
  balances,
  balanceErrors,
  loadingBalances,
  statusMessage,
  onGenerate,
  onImport,
  onRefresh,
  onLock,
  onSelectReceive,
  onSelectSend,
  getWif,
  getHex,
}: WalletPanelProps) {
  const [showImport, setShowImport] = useState(false);
  const [importInput, setImportInput] = useState('');
  const [showSecret, setShowSecret] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const net = NETWORKS[networkId];

  const handleCopy = async (id: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
    } catch {
      setCopiedId(null);
    }
  };

  const handleImportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const key = importInput;
    setImportInput('');
    onImport(key);
    setShowImport(false);
    setShowSecret(false);
  };

  const totalConfirmed = ADDRESS_TYPES.reduce(
    (sum, t) => sum + (balances[t]?.confirmed ?? 0n),
    0n
  );
  const totalUnconfirmed = ADDRESS_TYPES.reduce(
    (sum, t) => sum + (balances[t]?.unconfirmed ?? 0n),
    0n
  );
  const totalCombined = totalConfirmed + totalUnconfirmed;
  const totalTxs = ADDRESS_TYPES.reduce((sum, t) => sum + (balances[t]?.txCount ?? 0), 0);

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-[#222D3F] bg-[#121824] p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-[#F8FAFC]">
              {hasWallet ? 'Active Wallet Session' : 'Create or Import Key'}
            </h2>
            <p className="mt-1 text-sm text-[#94A3B8]">
              {hasWallet
                ? `Key stays strictly in page memory. Addresses derived for ${net.name}.`
                : `Generate a random 256-bit key or import a compressed ${net.shortName} WIF (${net.wifPrefixHint}) or 64-character HEX key.`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setShowSecret(false);
                setShowImport(false);
                onGenerate();
              }}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#F7931A] px-4 py-2 text-sm font-semibold text-[#0B0F17] transition-colors hover:bg-[#FFA233] whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span>Generate Wallet</span>
            </button>

            <button
              type="button"
              onClick={() => setShowImport((v) => !v)}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-[#2D3B4E] bg-[#182030] px-4 py-2 text-sm font-medium text-[#E2E8F0] transition-colors hover:bg-[#222D42] whitespace-nowrap shrink-0"
            >
              <Upload className="h-4 w-4" />
              <span>Import Key</span>
            </button>

            {hasWallet && (
              <>
                <button
                  type="button"
                  onClick={onRefresh}
                  disabled={loadingBalances}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-[#2D3B4E] bg-[#182030] px-4 py-2 text-sm font-medium text-[#E2E8F0] transition-colors hover:bg-[#222D42] disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <RefreshCw className={`h-4 w-4 ${loadingBalances ? 'animate-spin' : ''}`} />
                  <span>{loadingBalances ? 'Syncing...' : 'Refresh'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowSecret(false);
                    onLock();
                  }}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-[#7F1D1D] bg-[#450A0A]/60 px-4 py-2 text-sm font-medium text-[#FCA5A5] transition-colors hover:bg-[#7F1D1D]/60 whitespace-nowrap shrink-0"
                >
                  <Lock className="h-4 w-4" />
                  <span>Lock Wallet</span>
                </button>
              </>
            )}
          </div>
        </div>

        {showImport && (
          <form
            onSubmit={handleImportSubmit}
            className="mt-5 border-t border-[#1E293B] pt-5"
          >
            <label htmlFor="private-key-input" className="block text-sm font-medium text-[#CBD5E1]">
              Private key ({net.shortName} compressed WIF starting with {net.wifPrefixHint}, or 64-character HEX)
            </label>
            <textarea
              id="private-key-input"
              value={importInput}
              onChange={(e) => setImportInput(e.target.value)}
              rows={2}
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              placeholder="Paste compressed WIF or 64-char HEX private key..."
              className="mt-2 w-full rounded-lg border border-[#2D3B4E] bg-[#0B0F17] px-3.5 py-2.5 font-mono text-sm text-[#F8FAFC] placeholder-[#64748B] focus:border-[#F7931A] focus:outline-none"
            />
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <button
                type="submit"
                className="min-h-[40px] rounded-lg bg-[#F7931A] px-4 py-2 text-sm font-semibold text-[#0B0F17] transition-colors hover:bg-[#FFA233] whitespace-nowrap shrink-0"
              >
                Load Private Key
              </button>
              <button
                type="button"
                onClick={() => {
                  setImportInput('');
                  setShowImport(false);
                }}
                className="min-h-[40px] rounded-lg border border-[#2D3B4E] bg-[#182030] px-4 py-2 text-sm font-medium text-[#CBD5E1] transition-colors hover:bg-[#222D42] whitespace-nowrap shrink-0"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {statusMessage && (
          <div
            role="status"
            aria-live="polite"
            className={`mt-4 border-t border-[#1E293B] pt-3 text-sm ${
              statusMessage.kind === 'err'
                ? 'text-[#FCA5A5]'
                : statusMessage.kind === 'ok'
                  ? 'text-[#4ADE80]'
                  : 'text-[#94A3B8]'
            }`}
          >
            {statusMessage.text}
          </div>
        )}
      </section>

      {hasWallet && addresses && (
        <>
          <section className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-[#222D3F] bg-[#222D3F] lg:grid-cols-4">
            <div className="bg-[#121824] p-5">
              <div className="text-xs font-medium text-[#94A3B8]">Total Balance</div>
              <div className="mt-1.5 font-mono text-xl font-semibold text-[#F8FAFC] tabular-nums">
                {formatBtc(totalCombined)} {net.unit}
              </div>
              <div className="mt-1 font-mono text-xs text-[#64748B] tabular-nums">
                {formatSats(totalCombined)} sats
              </div>
            </div>

            <div className="bg-[#121824] p-5">
              <div className="text-xs font-medium text-[#94A3B8]">Confirmed</div>
              <div className="mt-1.5 font-mono text-xl font-semibold text-[#4ADE80] tabular-nums">
                {formatBtc(totalConfirmed)} {net.unit}
              </div>
              <div className="mt-1 font-mono text-xs text-[#64748B] tabular-nums">
                {formatSats(totalConfirmed)} sats
              </div>
            </div>

            <div className="bg-[#121824] p-5">
              <div className="text-xs font-medium text-[#94A3B8]">Unconfirmed</div>
              <div
                className={`mt-1.5 font-mono text-xl font-semibold tabular-nums ${
                  totalUnconfirmed !== 0n ? 'text-[#FBBF24]' : 'text-[#94A3B8]'
                }`}
              >
                {formatBtc(totalUnconfirmed)} {net.unit}
              </div>
              <div className="mt-1 font-mono text-xs text-[#64748B] tabular-nums">
                {formatSats(totalUnconfirmed)} sats
              </div>
            </div>

            <div className="bg-[#121824] p-5">
              <div className="text-xs font-medium text-[#94A3B8]">Transactions</div>
              <div className="mt-1.5 font-mono text-xl font-semibold text-[#F8FAFC] tabular-nums">
                {totalTxs}
              </div>
              <div className="mt-1 text-xs text-[#64748B]">Across 4 address formats</div>
            </div>
          </section>

          <section className="rounded-xl border border-[#222D3F] bg-[#121824]">
            <div className="flex items-center justify-between border-b border-[#1E293B] px-6 py-4">
              <div>
                <h3 className="text-base font-semibold text-[#F8FAFC]">
                  Derived Addresses & Balances
                </h3>
                <p className="mt-0.5 text-xs text-[#94A3B8]">
                  Single private key mapped across standard Bitcoin script types
                </p>
              </div>
            </div>

            <div className="divide-y divide-[#1E293B]">
              {ADDRESS_TYPES.map((type) => {
                const meta = ADDRESS_META[type];
                const addr = addresses[type];
                const bal = balances[type];
                const err = balanceErrors[type];
                const copyKey = `addr-${type}`;

                return (
                  <div
                    key={type}
                    className="flex flex-col gap-4 px-6 py-4 lg:flex-row lg:items-center lg:justify-between"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#94A3B8]">
                        <span className="font-semibold text-[#F1F5F9]">{meta.label}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-[#F7931A]">{meta.scriptLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span>{meta.description}</span>
                      </div>

                      <div className="mt-1.5 flex items-center gap-2">
                        <code className="block truncate font-mono text-sm text-[#E2E8F0] select-all">
                          {addr}
                        </code>
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center gap-3 text-xs">
                        <button
                          type="button"
                          onClick={() => handleCopy(copyKey, addr)}
                          className="inline-flex items-center gap-1.5 font-medium text-[#CBD5E1] transition-colors hover:text-[#F7931A]"
                        >
                          {copiedId === copyKey ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-[#4ADE80]" />
                              <span className="text-[#4ADE80]">Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>

                        <span className="text-[#334155]" aria-hidden="true">
                          |
                        </span>

                        <button
                          type="button"
                          onClick={() => onSelectReceive(type)}
                          className="font-medium text-[#CBD5E1] transition-colors hover:text-[#F7931A]"
                        >
                          Receive QR
                        </button>

                        <span className="text-[#334155]" aria-hidden="true">
                          |
                        </span>

                        <button
                          type="button"
                          onClick={() => onSelectSend(type)}
                          className="font-medium text-[#CBD5E1] transition-colors hover:text-[#F7931A]"
                        >
                          Spend
                        </button>

                        <span className="text-[#334155]" aria-hidden="true">
                          |
                        </span>

                        <a
                          href={`${net.explorerAddrBase}${addr}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-[#94A3B8] transition-colors hover:text-[#F8FAFC]"
                        >
                          <span>Explorer</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                    </div>

                    <div className="shrink-0 text-left lg:text-right">
                      {err ? (
                        <div className="text-xs text-[#FCA5A5]">{err}</div>
                      ) : bal ? (
                        <div>
                          <div className="font-mono text-base font-semibold text-[#F8FAFC] tabular-nums">
                            {formatBtc(bal.total)} {net.unit}
                          </div>
                          <div className="mt-0.5 font-mono text-xs text-[#94A3B8] tabular-nums">
                            {formatSats(bal.confirmed)} confirmed
                            {bal.unconfirmed !== 0n && (
                              <span className="text-[#FBBF24]">
                                {' '}
                                · {bal.unconfirmed > 0n ? '+' : ''}
                                {formatSats(bal.unconfirmed)} pending
                              </span>
                            )}
                            <span> · {bal.txCount} tx</span>
                          </div>
                        </div>
                      ) : (
                        <div className="font-mono text-sm text-[#64748B]">Loading...</div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="rounded-xl border border-[#222D3F] bg-[#121824] p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2.5">
                <KeyRound className="h-4 w-4 text-[#F7931A]" />
                <div>
                  <h3 className="text-base font-semibold text-[#F8FAFC]">Private Key Backup</h3>
                  <p className="text-xs text-[#94A3B8]">
                    Never share these values. Keep hidden unless backing up offline.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowSecret((v) => !v)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#2D3B4E] bg-[#182030] px-3 py-1.5 text-xs font-medium text-[#E2E8F0] transition-colors hover:bg-[#222D42] whitespace-nowrap shrink-0"
                >
                  {showSecret ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  <span>{showSecret ? 'Hide Keys' : 'Reveal Keys'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleCopy('copy-wif', getWif())}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#2D3B4E] bg-[#182030] px-3 py-1.5 text-xs font-medium text-[#E2E8F0] transition-colors hover:bg-[#222D42] whitespace-nowrap shrink-0"
                >
                  {copiedId === 'copy-wif' ? (
                    <Check className="h-3.5 w-3.5 text-[#4ADE80]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>{copiedId === 'copy-wif' ? 'WIF Copied' : 'Copy WIF'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleCopy('copy-hex', getHex())}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#2D3B4E] bg-[#182030] px-3 py-1.5 text-xs font-medium text-[#E2E8F0] transition-colors hover:bg-[#222D42] whitespace-nowrap shrink-0"
                >
                  {copiedId === 'copy-hex' ? (
                    <Check className="h-3.5 w-3.5 text-[#4ADE80]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>{copiedId === 'copy-hex' ? 'HEX Copied' : 'Copy HEX'}</span>
                </button>
              </div>
            </div>

            {showSecret && (
              <div className="mt-4 grid gap-3 border-t border-[#1E293B] pt-4 md:grid-cols-2">
                <div>
                  <div className="text-xs font-medium text-[#94A3B8]">
                    Compressed WIF ({net.shortName})
                  </div>
                  <code className="mt-1 block break-all rounded-lg border border-[#2D3B4E] bg-[#0B0F17] p-3 font-mono text-xs text-[#FDE68A] select-all">
                    {getWif()}
                  </code>
                </div>
                <div>
                  <div className="text-xs font-medium text-[#94A3B8]">Raw 256-bit HEX</div>
                  <code className="mt-1 block break-all rounded-lg border border-[#2D3B4E] bg-[#0B0F17] p-3 font-mono text-xs text-[#FDE68A] select-all">
                    {getHex()}
                  </code>
                </div>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
