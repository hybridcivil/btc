import React, { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, QrCode } from 'lucide-react';
import {
  ADDRESS_META,
  ADDRESS_TYPES,
  type AddressMap,
  type AddressType,
  NETWORKS,
  type NetworkId,
  parseBtcAmount,
} from '../lib/bitcoin';

interface ReceivePanelProps {
  networkId: NetworkId;
  addresses: AddressMap | null;
  selectedType: AddressType;
  onChangeType: (type: AddressType) => void;
  onGoToWallet: () => void;
}

export function ReceivePanel({
  networkId,
  addresses,
  selectedType,
  onChangeType,
  onGoToWallet,
}: ReceivePanelProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [requestAmount, setRequestAmount] = useState('');
  const [qrError, setQrError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const net = NETWORKS[networkId];
  const activeAddress = addresses?.[selectedType] ?? '';

  const { paymentUri, amountError } = useMemo(() => {
    if (!activeAddress) return { paymentUri: '', amountError: null };
    const trimmed = requestAmount.trim();
    if (!trimmed) return { paymentUri: activeAddress, amountError: null };
    try {
      const sats = parseBtcAmount(trimmed);
      if (sats <= 0n) {
        return { paymentUri: activeAddress, amountError: 'Amount must be greater than zero.' };
      }
      const normalized = trimmed.startsWith('.') ? `0${trimmed}` : trimmed;
      return { paymentUri: `bitcoin:${activeAddress}?amount=${normalized}`, amountError: null };
    } catch (err) {
      return {
        paymentUri: activeAddress,
        amountError: err instanceof Error ? err.message : 'Invalid amount.',
      };
    }
  }, [activeAddress, requestAmount]);

  useEffect(() => {
    if (!paymentUri || !canvasRef.current) return;
    setQrError(null);
    QRCode.toCanvas(canvasRef.current, paymentUri, {
      width: 220,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#0B0F17', light: '#FFFFFF' },
    }).catch(() => {
      setQrError('Unable to render QR code. Copy the address below instead.');
    });
  }, [paymentUri]);

  const handleCopy = async (id: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(id);
      setTimeout(() => setCopiedKey((p) => (p === id ? null : p)), 2000);
    } catch {
      setCopiedKey(null);
    }
  };

  if (!addresses) {
    return (
      <section className="rounded-xl border border-[#222D3F] bg-[#121824] p-8 text-center">
        <QrCode className="mx-auto h-10 w-10 text-[#64748B]" />
        <h2 className="mt-4 text-lg font-semibold text-[#F8FAFC]">No Active Wallet</h2>
        <p className="mx-auto mt-1 max-w-md text-sm text-[#94A3B8]">
          Generate a new wallet or import an existing private key first to display receiving addresses and QR codes.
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
    <section className="rounded-xl border border-[#222D3F] bg-[#121824] p-6">
      <div className="grid gap-8 lg:grid-cols-[1.2fr_0.8fr] lg:items-start">
        <div className="space-y-5">
          <div>
            <h2 className="text-lg font-semibold text-[#F8FAFC]">Receive {net.unit}</h2>
            <p className="mt-1 text-sm text-[#94A3B8]">
              Share only the public receiving address or payment QR code on {net.name}.
            </p>
          </div>

          <div>
            <label htmlFor="receive-type" className="block text-sm font-medium text-[#CBD5E1]">
              Address format
            </label>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {ADDRESS_TYPES.map((type) => {
                const active = type === selectedType;
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => onChangeType(type)}
                    className={`min-h-[42px] rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors ${
                      active
                        ? 'border-[#F7931A] bg-[#F7931A]/15 text-[#FDE68A]'
                        : 'border-[#2D3B4E] bg-[#0B0F17] text-[#CBD5E1] hover:border-[#475569]'
                    }`}
                  >
                    <div className="font-semibold whitespace-nowrap">{ADDRESS_META[type].label}</div>
                    <div className="mt-0.5 font-mono text-[11px] text-[#94A3B8]">
                      {ADDRESS_META[type].scriptLabel}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="text-xs font-medium text-[#94A3B8]">
              {ADDRESS_META[selectedType].label} Address · {net.name}
            </div>
            <div className="mt-1.5 rounded-lg border border-[#2D3B4E] bg-[#0B0F17] p-3.5 font-mono text-sm break-all text-[#F8FAFC] select-all">
              {activeAddress}
            </div>
          </div>

          <div>
            <label htmlFor="receive-amount" className="block text-sm font-medium text-[#CBD5E1]">
              Requested amount ({net.unit}, optional BIP21 QR)
            </label>
            <input
              id="receive-amount"
              type="text"
              inputMode="decimal"
              value={requestAmount}
              onChange={(e) => setRequestAmount(e.target.value)}
              placeholder="0.00100000"
              className="mt-2 w-full rounded-lg border border-[#2D3B4E] bg-[#0B0F17] px-3.5 py-2.5 font-mono text-sm text-[#F8FAFC] placeholder-[#64748B] focus:border-[#F7931A] focus:outline-none tabular-nums"
            />
            {amountError && <p className="mt-1.5 text-xs text-[#FCA5A5]">{amountError}</p>}
          </div>

          <div className="flex flex-wrap gap-3 pt-1">
            <button
              type="button"
              onClick={() => handleCopy('address', activeAddress)}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#F7931A] px-4 py-2 text-sm font-semibold text-[#0B0F17] transition-colors hover:bg-[#FFA233] whitespace-nowrap shrink-0"
            >
              {copiedKey === 'address' ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              <span>{copiedKey === 'address' ? 'Address Copied' : 'Copy Address'}</span>
            </button>

            {requestAmount.trim() && !amountError && (
              <button
                type="button"
                onClick={() => handleCopy('uri', paymentUri)}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-[#2D3B4E] bg-[#182030] px-4 py-2 text-sm font-medium text-[#E2E8F0] transition-colors hover:bg-[#222D42] whitespace-nowrap shrink-0"
              >
                {copiedKey === 'uri' ? (
                  <Check className="h-4 w-4 text-[#4ADE80]" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
                <span>{copiedKey === 'uri' ? 'URI Copied' : 'Copy Payment URI'}</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-col items-center justify-center rounded-xl border border-[#1E293B] bg-[#0B0F17] p-6">
          {qrError ? (
            <p className="text-center text-sm text-[#FCA5A5]">{qrError}</p>
          ) : (
            <div className="rounded-xl bg-white p-3 shadow-sm">
              <canvas ref={canvasRef} className="block max-w-full" />
            </div>
          )}
          <div className="mt-3 text-center text-xs text-[#94A3B8]">
            {requestAmount.trim() && !amountError
              ? `BIP21 QR · ${requestAmount.trim()} ${net.unit}`
              : `${ADDRESS_META[selectedType].label} · ${net.shortName}`}
          </div>
        </div>
      </div>
    </section>
  );
}
