import React, { useMemo, useState } from 'react';
import { Clock, ExternalLink, History, RefreshCw } from 'lucide-react';
import {
  ADDRESS_META,
  ADDRESS_TYPES,
  type AddressMap,
  type AddressType,
  type EsploraTx,
  formatBtc,
  formatSats,
  NETWORKS,
  type NetworkId,
} from '../lib/bitcoin';

export interface HistoryItem {
  tx: EsploraTx;
  type: AddressType;
  address: string;
}

interface HistoryPanelProps {
  networkId: NetworkId;
  addresses: AddressMap | null;
  items: HistoryItem[];
  loading: boolean;
  canLoadMore: boolean;
  loadingMore: boolean;
  onRefresh: () => void;
  onLoadMore: () => void;
  onGoToWallet: () => void;
}

export function HistoryPanel({
  networkId,
  addresses,
  items,
  loading,
  canLoadMore,
  loadingMore,
  onRefresh,
  onLoadMore,
  onGoToWallet,
}: HistoryPanelProps) {
  const [filterType, setFilterType] = useState<'all' | AddressType>('all');
  const net = NETWORKS[networkId];

  const rows = useMemo(() => {
    if (!addresses) return [];
    const ownedSet = new Set(
      filterType === 'all' ? Object.values(addresses) : [addresses[filterType]]
    );

    const filtered =
      filterType === 'all' ? items : items.filter((item) => item.type === filterType);

    // Group by txid so internal transfers between wallet address types are accurately totaled
    const byTxid = new Map<string, { tx: EsploraTx; types: Set<AddressType> }>();
    for (const entry of filtered) {
      const existing = byTxid.get(entry.tx.txid);
      if (existing) {
        existing.types.add(entry.type);
      } else {
        byTxid.set(entry.tx.txid, { tx: entry.tx, types: new Set([entry.type]) });
      }
    }

    const list = Array.from(byTxid.values()).map(({ tx, types }) => {
      let received = 0n;
      let sent = 0n;
      for (const vout of tx.vout || []) {
        if (vout.scriptpubkey_address && ownedSet.has(vout.scriptpubkey_address)) {
          received += BigInt(vout.value);
        }
      }
      for (const vin of tx.vin || []) {
        if (vin.prevout?.scriptpubkey_address && ownedSet.has(vin.prevout.scriptpubkey_address)) {
          sent += BigInt(vin.prevout.value);
        }
      }
      const netSats = received - sent;
      return {
        tx,
        types: Array.from(types),
        netSats,
      };
    });

    // Unconfirmed transactions ALWAYS sort first, followed by newest confirmed block_time
    list.sort((a, b) => {
      const aConf = a.tx.status?.confirmed ? 1 : 0;
      const bConf = b.tx.status?.confirmed ? 1 : 0;
      if (aConf !== bConf) return aConf - bConf;
      const aTime = a.tx.status?.block_time ?? Number.MAX_SAFE_INTEGER;
      const bTime = b.tx.status?.block_time ?? Number.MAX_SAFE_INTEGER;
      return bTime - aTime;
    });

    return list;
  }, [items, addresses, filterType]);

  if (!addresses) {
    return (
      <section className="rounded-xl border border-[#222D3F] bg-[#121824] p-8 text-center">
        <History className="mx-auto h-10 w-10 text-[#64748B]" />
        <h2 className="mt-4 text-lg font-semibold text-[#F8FAFC]">No Active Wallet</h2>
        <p className="mx-auto mt-1 max-w-md text-sm text-[#94A3B8]">
          Generate or import a private key to view recent confirmed and mempool transactions on {net.name}.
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
    <section className="rounded-xl border border-[#222D3F] bg-[#121824]">
      <div className="flex flex-col gap-4 border-b border-[#1E293B] p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-[#F8FAFC]">Transaction History</h2>
          <p className="mt-0.5 text-xs text-[#94A3B8]">
            Queried live from {net.name} public API without local caching.
          </p>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="inline-flex min-h-[38px] items-center gap-1.5 self-start rounded-lg border border-[#2D3B4E] bg-[#182030] px-3.5 py-1.5 text-xs font-medium text-[#E2E8F0] transition-colors hover:bg-[#222D42] disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{loading ? 'Refreshing...' : 'Refresh'}</span>
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 border-b border-[#1E293B] px-6 py-3">
        <button
          type="button"
          onClick={() => setFilterType('all')}
          className={`min-h-[34px] rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
            filterType === 'all'
              ? 'bg-[#F7931A] text-[#0B0F17] font-semibold'
              : 'text-[#94A3B8] hover:bg-[#182030] hover:text-[#F8FAFC]'
          }`}
        >
          All Formats
        </button>
        {ADDRESS_TYPES.map((type) => (
          <button
            key={type}
            type="button"
            onClick={() => setFilterType(type)}
            className={`min-h-[34px] rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
              filterType === type
                ? 'bg-[#F7931A] text-[#0B0F17] font-semibold'
                : 'text-[#94A3B8] hover:bg-[#182030] hover:text-[#F8FAFC]'
            }`}
          >
            {ADDRESS_META[type].label}
          </button>
        ))}
      </div>

      {rows.length === 0 ? (
        <div className="p-8 text-center text-sm text-[#94A3B8]">
          {loading
            ? 'Fetching transaction history...'
            : `No transactions found for ${
                filterType === 'all' ? 'these addresses' : ADDRESS_META[filterType].label
              } on ${net.name}.`}
        </div>
      ) : (
        <div className="divide-y divide-[#1E293B]">
          {rows.map(({ tx, types, netSats }) => {
            const isIncoming = netSats > 0n;
            const isOutgoing = netSats < 0n;
            const label = isIncoming
              ? 'Received'
              : isOutgoing
                ? 'Sent'
                : 'Self Transfer';
            const formattedTypes = types.map((t) => ADDRESS_META[t].label).join(', ');
            const confirmed = Boolean(tx.status?.confirmed);

            return (
              <div
                key={tx.txid}
                className="flex flex-col gap-3 px-6 py-4 transition-colors hover:bg-[#161E2E] sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span
                      className={`font-semibold ${
                        isIncoming
                          ? 'text-[#4ADE80]'
                          : isOutgoing
                            ? 'text-[#FCA5A5]'
                            : 'text-[#CBD5E1]'
                      }`}
                    >
                      {label}
                    </span>
                    <span className="text-[#475569]" aria-hidden="true">
                      ·
                    </span>
                    {confirmed ? (
                      <span className="text-[#94A3B8] tabular-nums">
                        Confirmed{tx.status.block_height ? ` · Block ${tx.status.block_height.toLocaleString()}` : ''}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-medium text-[#FBBF24]">
                        <Clock className="h-3 w-3" />
                        <span>Unconfirmed (Mempool)</span>
                      </span>
                    )}
                    <span className="text-[#475569]" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-[#94A3B8]">{formattedTypes}</span>
                    {tx.status?.block_time && (
                      <>
                        <span className="text-[#475569]" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-[#64748B] tabular-nums">
                          {new Date(tx.status.block_time * 1000).toLocaleString()}
                        </span>
                      </>
                    )}
                  </div>

                  <div className="mt-1.5 flex items-center gap-2">
                    <code className="truncate font-mono text-xs text-[#CBD5E1] select-all">
                      {tx.txid}
                    </code>
                    <a
                      href={`${net.explorerTxBase}${tx.txid}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-[#F7931A] hover:underline"
                    >
                      <span>Explorer</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>

                <div className="shrink-0 text-left sm:text-right">
                  <div
                    className={`font-mono text-sm font-semibold tabular-nums ${
                      isIncoming
                        ? 'text-[#4ADE80]'
                        : isOutgoing
                          ? 'text-[#F8FAFC]'
                          : 'text-[#94A3B8]'
                    }`}
                  >
                    {isIncoming ? '+' : ''}
                    {formatBtc(netSats)} {net.unit}
                  </div>
                  {tx.fee !== undefined && (
                    <div className="mt-0.5 font-mono text-xs text-[#64748B] tabular-nums">
                      Fee {formatSats(BigInt(tx.fee))} sats
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {canLoadMore && (
        <div className="border-t border-[#1E293B] px-6 py-4 text-center">
          <button
            type="button"
            onClick={onLoadMore}
            disabled={loadingMore}
            className="min-h-[40px] rounded-lg border border-[#2D3B4E] bg-[#182030] px-4 py-2 text-xs font-medium text-[#E2E8F0] transition-colors hover:bg-[#222D42] disabled:opacity-50"
          >
            {loadingMore ? 'Loading older transactions...' : 'Load Older Transactions'}
          </button>
        </div>
      )}
    </section>
  );
}
