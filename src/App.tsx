import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Download, ExternalLink, LogOut } from 'lucide-react';
import { ConfirmModal } from './components/ConfirmModal';
import { HistoryPanel, type HistoryItem } from './components/HistoryPanel';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ReceivePanel } from './components/ReceivePanel';
import { SendPanel } from './components/SendPanel';
import { WalletPanel } from './components/WalletPanel';
import {
  ADDRESS_TYPES,
  type AddressBalance,
  type AddressMap,
  type AddressType,
  deriveAddresses,
  encodeHex,
  encodeWif,
  fetchAddressBalance,
  fetchAddressTxs,
  generateSecretKey,
  NETWORKS,
  type NetworkId,
  parsePrivateKey,
} from './lib/bitcoin';

type TabId = 'wallet' | 'receive' | 'send' | 'history';

export default function App() {
  const secretRef = useRef<Uint8Array | null>(null);

  const [networkId, setNetworkId] = useState<NetworkId>('mainnet');
  const [activeTab, setActiveTab] = useState<TabId>('wallet');
  const [hasWallet, setHasWallet] = useState(false);
  const [addresses, setAddresses] = useState<AddressMap | null>(null);

  const [balances, setBalances] = useState<Partial<Record<AddressType, AddressBalance>>>({});
  const [balanceErrors, setBalanceErrors] = useState<Partial<Record<AddressType, string>>>({});
  const [loadingSync, setLoadingSync] = useState(false);

  const [historyItems, setHistoryItems] = useState<HistoryItem[]>([]);
  const [historyCursors, setHistoryCursors] = useState<Partial<Record<AddressType, string>>>({});
  const [loadingMoreHistory, setLoadingMoreHistory] = useState(false);

  const [receiveType, setReceiveType] = useState<AddressType>('segwit');
  const [sendFromType, setSendFromType] = useState<AddressType>('segwit');

  const [statusMessage, setStatusMessage] = useState<{
    text: string;
    kind: 'ok' | 'err' | 'info';
  } | null>(null);

  const [showExitModal, setShowExitModal] = useState(false);
  const [wiping, setWiping] = useState(false);
  const [wiped, setWiped] = useState(false);

  const net = NETWORKS[networkId];

  const wipeMemory = useCallback(() => {
    if (secretRef.current) {
      secretRef.current.fill(0);
      secretRef.current = null;
    }
    setHasWallet(false);
    setAddresses(null);
    setBalances({});
    setBalanceErrors({});
    setHistoryItems([]);
    setHistoryCursors({});
  }, []);

  useEffect(() => {
    const onPageHide = () => {
      if (secretRef.current) {
        secretRef.current.fill(0);
        secretRef.current = null;
      }
    };
    window.addEventListener('pagehide', onPageHide);
    return () => {
      window.removeEventListener('pagehide', onPageHide);
      onPageHide();
    };
  }, []);

  const syncWalletData = useCallback(
    async (targetNetwork: NetworkId, targetAddresses: AddressMap) => {
      setLoadingSync(true);
      setBalanceErrors({});
      setStatusMessage({
        text: `Syncing balances and history on ${NETWORKS[targetNetwork].name}...`,
        kind: 'info',
      });

      const nextBalances: Partial<Record<AddressType, AddressBalance>> = {};
      const nextErrors: Partial<Record<AddressType, string>> = {};
      const nextHistory: HistoryItem[] = [];
      const nextCursors: Partial<Record<AddressType, string>> = {};

      await Promise.all(
        ADDRESS_TYPES.map(async (type) => {
          const addr = targetAddresses[type];
          try {
            nextBalances[type] = await fetchAddressBalance(targetNetwork, addr);
          } catch (err) {
            nextErrors[type] = err instanceof Error ? err.message : 'Balance unavailable';
          }

          try {
            const txs = await fetchAddressTxs(targetNetwork, addr);
            for (const tx of txs) {
              nextHistory.push({ tx, type, address: addr });
            }
            if (txs.length >= 25) {
              const confirmed = txs.filter((t) => t.status?.confirmed);
              if (confirmed.length > 0) {
                nextCursors[type] = confirmed[confirmed.length - 1].txid;
              }
            }
          } catch {
            // Balance error already surfaced if endpoint failed
          }
        })
      );

      // Guard against stale async completion after lock or network switch
      if (!secretRef.current) {
        setLoadingSync(false);
        return;
      }

      setBalances(nextBalances);
      setBalanceErrors(nextErrors);
      setHistoryItems(nextHistory);
      setHistoryCursors(nextCursors);
      setLoadingSync(false);
      setStatusMessage({
        text: `Synced with ${NETWORKS[targetNetwork].name}.`,
        kind: 'ok',
      });
    },
    []
  );

  const handleGenerate = () => {
    try {
      wipeMemory();
      const key = generateSecretKey();
      const derived = deriveAddresses(key, networkId);
      secretRef.current = key;
      setHasWallet(true);
      setAddresses(derived);
      syncWalletData(networkId, derived);
    } catch (err) {
      setStatusMessage({
        text: err instanceof Error ? err.message : 'Key generation failed.',
        kind: 'err',
      });
    }
  };

  const handleImport = (rawKey: string) => {
    try {
      const parsed = parsePrivateKey(rawKey, networkId);
      wipeMemory();
      const derived = deriveAddresses(parsed, networkId);
      secretRef.current = parsed;
      setHasWallet(true);
      setAddresses(derived);
      syncWalletData(networkId, derived);
    } catch (err) {
      setStatusMessage({
        text: err instanceof Error ? err.message : 'Invalid private key.',
        kind: 'err',
      });
    }
  };

  const handleLock = () => {
    wipeMemory();
    setStatusMessage({
      text: 'Wallet locked and private key overwritten in page memory.',
      kind: 'info',
    });
  };

  const handleSwitchNetwork = (nextNet: NetworkId) => {
    if (nextNet === networkId) return;
    setNetworkId(nextNet);
    setBalances({});
    setBalanceErrors({});
    setHistoryItems([]);
    setHistoryCursors({});
    setStatusMessage(null);

    if (secretRef.current) {
      const derived = deriveAddresses(secretRef.current, nextNet);
      setAddresses(derived);
      syncWalletData(nextNet, derived);
    }
  };

  const handleLoadMoreHistory = async () => {
    if (!addresses) return;
    const entries = Object.entries(historyCursors) as Array<[AddressType, string]>;
    if (entries.length === 0) return;

    setLoadingMoreHistory(true);
    const appended: HistoryItem[] = [];
    const nextCursors: Partial<Record<AddressType, string>> = {};

    await Promise.all(
      entries.map(async ([type, lastTxid]) => {
        try {
          const older = await fetchAddressTxs(networkId, addresses[type], lastTxid);
          for (const tx of older) {
            appended.push({ tx, type, address: addresses[type] });
          }
          if (older.length >= 25) {
            const confirmed = older.filter((t) => t.status?.confirmed);
            if (confirmed.length > 0) {
              nextCursors[type] = confirmed[confirmed.length - 1].txid;
            }
          }
        } catch {
          // Keep partial results
        }
      })
    );

    setHistoryItems((prev) => [...prev, ...appended]);
    setHistoryCursors(nextCursors);
    setLoadingMoreHistory(false);
  };

  const handleDownloadStandalone = async () => {
    try {
      const response = await fetch('./bitcoin-wallet-studio.html', {
        cache: 'no-store',
        credentials: 'omit',
      });
      if (!response.ok) throw new Error('Could not fetch standalone HTML file.');
      const html = await response.text();
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'bitcoin-wallet-studio.html';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setStatusMessage({
        text: err instanceof Error ? err.message : 'Download failed.',
        kind: 'err',
      });
    }
  };

  const handleConfirmExitAndWipe = async () => {
    setWiping(true);
    wipeMemory();

    document.querySelectorAll('input, textarea').forEach((el) => {
      (el as HTMLInputElement | HTMLTextAreaElement).value = '';
    });
    document.querySelectorAll('canvas').forEach((canvas) => {
      const ctx = canvas.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    });

    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText('');
    } catch {
      // Clipboard write may require focus
    }
    try {
      document.cookie.split(';').forEach((cookie) => {
        const name = cookie.split('=')[0].trim();
        if (name) document.cookie = `${name}=; Max-Age=0; path=/`;
      });
    } catch {
      // Ignore
    }
    try {
      localStorage.clear();
      sessionStorage.clear();
    } catch {
      // Ignore
    }
    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
    } catch {
      // Ignore
    }
    try {
      if (navigator.serviceWorker) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
    } catch {
      // Ignore
    }

    setWiping(false);
    setShowExitModal(false);
    setWiped(true);
  };

  if (wiped) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#0B0F17] p-6 text-center">
        <div className="max-w-md rounded-xl border border-[#222D3F] bg-[#121824] p-8">
          <h1 className="text-xl font-semibold text-[#F8FAFC]">Session Wiped</h1>
          <p className="mt-2 text-sm leading-relaxed text-[#94A3B8]">
            Private keys in page memory have been overwritten, form inputs and QR canvases cleared, and accessible browser storage emptied. You can safely close this tab.
          </p>
          <button
            type="button"
            onClick={() => setWiped(false)}
            className="mt-6 min-h-[42px] rounded-lg border border-[#2D3B4E] bg-[#182030] px-5 py-2 text-sm font-medium text-[#E2E8F0] transition-colors hover:bg-[#222D42]"
          >
            Start Fresh Session
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0B0F17] text-[#F1F5F9]">
      <header className="border-b border-[#222D3F] bg-[#121824]">
        <div className="mx-auto flex max-w-[1120px] flex-wrap items-center justify-between gap-4 px-5 py-3 md:gap-8">
          <span className="text-base font-bold tracking-tight text-[#F8FAFC] whitespace-nowrap shrink-0">
            Bitcoin Wallet Studio
          </span>

          <nav className="flex items-center gap-1 sm:gap-2" aria-label="Workspace sections">
            {(
              [
                { id: 'wallet', label: 'Wallet' },
                { id: 'receive', label: 'Receive' },
                { id: 'send', label: 'Send' },
                { id: 'history', label: 'History' },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'border border-[#F7931A]/40 bg-[#F7931A]/15 text-[#FDE68A]'
                      : 'text-[#94A3B8] hover:bg-[#182030] hover:text-[#F8FAFC]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={() => setShowExitModal(true)}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#7F1D1D] bg-[#450A0A]/60 px-3.5 py-1.5 text-xs font-semibold text-[#FCA5A5] transition-colors hover:bg-[#7F1D1D]/70 whitespace-nowrap shrink-0"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Exit & Wipe</span>
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-[1120px] px-5 py-6">
        <div className="mb-5 flex flex-col gap-3 border-b border-[#1E293B] pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs font-medium text-[#94A3B8]">Network</span>
            <div
              className="inline-flex rounded-lg border border-[#222D3F] bg-[#121824] p-1"
              role="group"
              aria-label="Select Bitcoin network"
            >
              {(['mainnet', 'testnet3', 'testnet4'] as const).map((id) => {
                const active = networkId === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleSwitchNetwork(id)}
                    className={`min-h-[34px] rounded-md px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#F7931A] text-[#0B0F17]'
                        : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                    }`}
                  >
                    {NETWORKS[id].shortName}
                  </button>
                );
              })}
            </div>
            <span className="text-xs text-[#64748B]">
              {net.name} · Zero storage, cookies, or cache
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
            <PWAInstallButton />
            <button
              type="button"
              onClick={handleDownloadStandalone}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#2D3B4E] bg-[#182030] px-3.5 py-1.5 text-xs font-medium text-[#E2E8F0] transition-colors hover:bg-[#222D42] whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5 text-[#F7931A]" />
              <span>Download Standalone HTML</span>
            </button>
          </div>
        </div>

        <div
          className={`mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs leading-relaxed ${
            net.isTestnet
              ? 'border-[#F7931A]/40 bg-[#F7931A]/10 text-[#FDE68A]'
              : 'border-[#222D3F] bg-[#121824] text-[#CBD5E1]'
          }`}
        >
          <span>
            {net.isTestnet
              ? `${net.name} active. Testnet coins (${net.unit}) carry zero monetary value and are ideal for testing transactions safely.`
              : 'Bitcoin Mainnet active. Private keys live strictly in page memory and are never stored. Verify addresses and fees before broadcasting.'}
          </span>
          {net.faucetUrl && (
            <a
              href={net.faucetUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-[#F7931A] hover:underline whitespace-nowrap shrink-0"
            >
              <span>Get Testnet Coins</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>

        {activeTab === 'wallet' && (
          <WalletPanel
            networkId={networkId}
            hasWallet={hasWallet}
            addresses={addresses}
            balances={balances}
            balanceErrors={balanceErrors}
            loadingBalances={loadingSync}
            statusMessage={statusMessage}
            onGenerate={handleGenerate}
            onImport={handleImport}
            onRefresh={() => addresses && syncWalletData(networkId, addresses)}
            onLock={handleLock}
            onSelectReceive={(type) => {
              setReceiveType(type);
              setActiveTab('receive');
            }}
            onSelectSend={(type) => {
              setSendFromType(type);
              setActiveTab('send');
            }}
            getWif={() =>
              secretRef.current ? encodeWif(secretRef.current, networkId) : ''
            }
            getHex={() => (secretRef.current ? encodeHex(secretRef.current) : '')}
          />
        )}

        {activeTab === 'receive' && (
          <ReceivePanel
            networkId={networkId}
            addresses={addresses}
            selectedType={receiveType}
            onChangeType={setReceiveType}
            onGoToWallet={() => setActiveTab('wallet')}
          />
        )}

        {activeTab === 'send' && (
          <SendPanel
            networkId={networkId}
            addresses={addresses}
            balances={balances}
            selectedFromType={sendFromType}
            onChangeFromType={setSendFromType}
            getSecretKey={() => secretRef.current}
            onBroadcastSuccess={() => addresses && syncWalletData(networkId, addresses)}
            onGoToWallet={() => setActiveTab('wallet')}
          />
        )}

        {activeTab === 'history' && (
          <HistoryPanel
            networkId={networkId}
            addresses={addresses}
            items={historyItems}
            loading={loadingSync}
            canLoadMore={Object.keys(historyCursors).length > 0}
            loadingMore={loadingMoreHistory}
            onRefresh={() => addresses && syncWalletData(networkId, addresses)}
            onLoadMore={handleLoadMoreHistory}
            onGoToWallet={() => setActiveTab('wallet')}
          />
        )}

        <footer className="mt-10 border-t border-[#1E293B] pt-5 text-xs leading-relaxed text-[#64748B]">
          Non-custodial client-side signing powered by audited secp256k1/Schnorr cryptography. No cookies, localStorage, sessionStorage, IndexedDB, or server persistence are used. Public addresses and signed raw transactions are sent over HTTPS without credentials or referrer headers to mempool.space (with blockstream.info fallback). Use the Download Standalone HTML button to save a single zero-server file runnable directly in your browser.
        </footer>
      </main>

      <ConfirmModal
        open={showExitModal}
        title="Exit & Wipe Session?"
        description="This overwrites the private key buffer in memory, clears all form fields, QR canvases, and clipboard, and clears any accessible browser storage."
        confirmLabel="Wipe & Exit"
        danger
        busy={wiping}
        onConfirm={handleConfirmExitAndWipe}
        onCancel={() => setShowExitModal(false)}
      />
      <OfflineIndicator />
    </div>
  );
}
