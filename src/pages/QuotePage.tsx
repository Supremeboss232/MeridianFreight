import React, { useMemo, useState } from 'react';
import { CheckCircle2, Globe2, Receipt } from 'lucide-react';
import { PaymentCheckoutPanel } from '../components/PaymentCheckoutPanel.tsx';
import {
  COUNTRY_REGULATIONS,
  SUPPORTED_CURRENCIES,
  calculateShipmentQuote,
  formatMoney,
} from '../lib/customs.ts';
import type {
  CurrencyCode,
  InvoiceRecord,
  PayerParty,
  PaymentMethod,
  ServiceTier,
  ShipmentRecord,
} from '../lib/types.ts';

interface QuotePageProps {
  onBookedTrack: (trackingCode: string) => void;
}

const COUNTRY_DEFAULT_CITY: Record<string, string> = {
  DE: 'Munich',
  GB: 'London',
  FR: 'Paris',
  NL: 'Amsterdam',
  US: 'Newark',
  CA: 'Toronto',
  JP: 'Tokyo',
  AU: 'Sydney',
  SG: 'Singapore',
  AE: 'Dubai',
  NG: 'Lagos',
  BR: 'Sao Paulo',
};

export function QuotePage({ onBookedTrack }: QuotePageProps) {
  const [originCountry, setOriginCountry] = useState('US');
  const [destCountry, setDestCountry] = useState('DE');
  const [originCity, setOriginCity] = useState('Newark');
  const [destCity, setDestCity] = useState('Munich');
  const [weightKg, setWeightKg] = useState(6);
  const [declaredValueUsd, setDeclaredValueUsd] = useState(500);
  const [serviceTier, setServiceTier] = useState<ServiceTier>('express');
  const [currency, setCurrency] = useState<CurrencyCode>('EUR');
  const [shippingPaidBy, setShippingPaidBy] = useState<PayerParty>('sender');
  const [taxPaidBy, setTaxPaidBy] = useState<PayerParty>('receiver');
  const [senderName, setSenderName] = useState('');
  const [receiverName, setReceiverName] = useState('');
  const [smsEnabled, setSmsEnabled] = useState(true);
  const [emailEnabled, setEmailEnabled] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bookedResult, setBookedResult] = useState<{
    shipment: ShipmentRecord;
    invoice: InvoiceRecord;
  } | null>(null);

  const quote = useMemo(
    () =>
      calculateShipmentQuote({
        originCountry,
        destCountry,
        weightKg,
        declaredValueUsd,
        serviceTier,
        currency,
        shippingPaidBy,
        taxPaidBy,
      }),
    [originCountry, destCountry, weightKg, declaredValueUsd, serviceTier, currency, shippingPaidBy, taxPaidBy],
  );

  const handleOriginCountryChange = (nextOrigin: string) => {
    setOriginCountry(nextOrigin);
    if (COUNTRY_DEFAULT_CITY[nextOrigin]) {
      setOriginCity(COUNTRY_DEFAULT_CITY[nextOrigin]);
    }
  };

  const handleCountryChange = (nextDest: string) => {
    setDestCountry(nextDest);
    const reg = COUNTRY_REGULATIONS[nextDest];
    if (reg) {
      setCurrency(reg.defaultCurrency);
    }
    if (COUNTRY_DEFAULT_CITY[nextDest]) {
      setDestCity(COUNTRY_DEFAULT_CITY[nextDest]);
    }
  };

  const handleBookShipment = async (paymentMethod: Exclude<PaymentMethod, 'unpaid'>) => {
    setError(null);
    if (!senderName.trim() || !receiverName.trim() || !originCity.trim() || !destCity.trim()) {
      setError('Enter sender name, receiver name, origin city, and destination city.');
      return;
    }

    setSubmitting(true);
    try {
      const resp = await fetch('/api/public/shipments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          originCountry,
          destCountry,
          originCity,
          destCity,
          weightKg,
          declaredValueUsd,
          serviceTier,
          currency,
          shippingPaidBy,
          taxPaidBy,
          senderName,
          receiverName,
          paymentMethod,
          smsEnabled,
          emailEnabled,
        }),
      });
      const data = (await resp.json()) as {
        shipment?: ShipmentRecord;
        invoice?: InvoiceRecord;
        error?: string;
      };
      if (!resp.ok || !data.shipment || !data.invoice) {
        setError(data.error || 'Unable to book shipment.');
        return;
      }
      setBookedResult({ shipment: data.shipment, invoice: data.invoice });
    } catch {
      setError('Network error while booking shipment.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReceiverPayDeferredBook = async (e: React.FormEvent) => {
    e.preventDefault();
    await handleBookShipment('credit_card');
  };

  return (
    <main className="max-w-7xl mx-auto px-6 py-8 space-y-8">
      <div>
        <h1 className="text-2xl md:text-3xl font-bold text-slate-900 tracking-tight">
          Dynamic VAT, Customs Duty & Multi-Currency Calculator
        </h1>
        <p className="text-sm text-slate-600 mt-1 max-w-2xl">
          Calculate destination-country import VAT and tariffs in real time. Choose whether the sender
          pays upfront or prompts the receiver upon border delivery.
        </p>
      </div>

      {bookedResult && (
        <div
          role="status"
          className="bg-emerald-50 border border-emerald-200 rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4"
        >
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-emerald-900 font-semibold text-base">
              <CheckCircle2 className="w-5 h-5 text-emerald-700" aria-hidden="true" />
              Shipment Booked · Tracking Code{' '}
              <span className="font-[var(--font-mono)]">{bookedResult.shipment.trackingCode}</span>
            </div>
            <p className="text-xs text-emerald-800">
              Automated Invoice {bookedResult.invoice.invoiceNumber} issued ({bookedResult.invoice.status}).
              {bookedResult.shipment.totalDue > 0
                ? ` Receiver will be prompted for ${formatMoney(
                    bookedResult.shipment.totalDue,
                    bookedResult.shipment.currency,
                  )} upon border arrival.`
                : ' All shipping and customs duties prepaid.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onBookedTrack(bookedResult.shipment.trackingCode)}
            className="px-4 py-2 bg-emerald-800 text-white text-sm font-semibold rounded-lg hover:bg-emerald-900 whitespace-nowrap shrink-0"
          >
            Track {bookedResult.shipment.trackingCode}
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left 7 cols: Configuration Inputs */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="origin-country" className="block text-xs font-medium text-slate-700 mb-1">
                Origin Country
              </label>
              <select
                id="origin-country"
                value={originCountry}
                onChange={(e) => handleOriginCountryChange(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {Object.values(COUNTRY_REGULATIONS).map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name} ({c.code})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="dest-country" className="block text-xs font-medium text-slate-700 mb-1">
                Destination Country
              </label>
              <select
                id="dest-country"
                value={destCountry}
                onChange={(e) => handleCountryChange(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {Object.values(COUNTRY_REGULATIONS).map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name} ({c.code})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="origin-city" className="block text-xs font-medium text-slate-700 mb-1">
                Origin City
              </label>
              <input
                id="origin-city"
                type="text"
                value={originCity}
                onChange={(e) => setOriginCity(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                required
              />
            </div>
            <div>
              <label htmlFor="dest-city" className="block text-xs font-medium text-slate-700 mb-1">
                Destination City
              </label>
              <input
                id="dest-city"
                type="text"
                value={destCity}
                onChange={(e) => setDestCity(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                required
              />
            </div>

            <div>
              <label htmlFor="weight-kg" className="block text-xs font-medium text-slate-700 mb-1">
                Parcel Weight (kg)
              </label>
              <input
                id="weight-kg"
                type="number"
                min={0.5}
                step={0.5}
                value={weightKg}
                onChange={(e) => setWeightKg(Number(e.target.value) || 0.5)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-[var(--font-mono)]"
              />
            </div>
            <div>
              <label htmlFor="declared-usd" className="block text-xs font-medium text-slate-700 mb-1">
                Declared Goods Value (USD)
              </label>
              <input
                id="declared-usd"
                type="number"
                min={0}
                step={10}
                value={declaredValueUsd}
                onChange={(e) => setDeclaredValueUsd(Math.max(0, Number(e.target.value) || 0))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-[var(--font-mono)]"
              />
            </div>

            <div>
              <label htmlFor="service-tier" className="block text-xs font-medium text-slate-700 mb-1">
                Service Speed
              </label>
              <select
                id="service-tier"
                value={serviceTier}
                onChange={(e) => setServiceTier(e.target.value as ServiceTier)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="standard">Standard Ground / Sea (3–5 days)</option>
                <option value="express">Express Cross-Border (1–2 days)</option>
                <option value="priority_air">Priority Air Charter (Next Day)</option>
              </select>
            </div>
            <div>
              <label htmlFor="quote-currency" className="block text-xs font-medium text-slate-700 mb-1">
                Billing Currency
              </label>
              <select
                id="quote-currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white font-[var(--font-mono)]"
              >
                {SUPPORTED_CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Payment Split Controls */}
          <div className="border-t border-slate-200 pt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <span className="block text-xs font-medium text-slate-700 mb-2">
                Who Pays Shipping?
              </span>
              <div className="flex gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setShippingPaidBy('sender')}
                  className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors ${
                    shippingPaidBy === 'sender' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  Sender Upfront
                </button>
                <button
                  type="button"
                  onClick={() => setShippingPaidBy('receiver')}
                  className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors ${
                    shippingPaidBy === 'receiver' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  Receiver Pays
                </button>
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-700 mb-2">
                Who Pays VAT & Customs Duties?
              </span>
              <div className="flex gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setTaxPaidBy('sender')}
                  className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors ${
                    taxPaidBy === 'sender' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  Sender (DDP)
                </button>
                <button
                  type="button"
                  onClick={() => setTaxPaidBy('receiver')}
                  className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors ${
                    taxPaidBy === 'receiver' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  Receiver at Border
                </button>
              </div>
            </div>
          </div>

          {/* Sender / Receiver party names for booking */}
          <div className="border-t border-slate-200 pt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="sender-name" className="block text-xs font-medium text-slate-700 mb-1">
                Sender Name / Company
              </label>
              <input
                id="sender-name"
                type="text"
                placeholder="e.g. Nordic Precision Ltd"
                value={senderName}
                onChange={(e) => setSenderName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                required
              />
            </div>
            <div>
              <label htmlFor="receiver-name" className="block text-xs font-medium text-slate-700 mb-1">
                Receiver Name
              </label>
              <input
                id="receiver-name"
                type="text"
                placeholder="e.g. Klara Hoffmann"
                value={receiverName}
                onChange={(e) => setReceiverName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                required
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-6 text-xs text-slate-700">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={smsEnabled}
                onChange={(e) => setSmsEnabled(e.target.checked)}
                className="w-4 h-4 accent-blue-700"
              />
              Send SMS tracking & customs updates
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={emailEnabled}
                onChange={(e) => setEmailEnabled(e.target.checked)}
                className="w-4 h-4 accent-blue-700"
              />
              Send Email automated invoice & POD
            </label>
          </div>
        </div>

        {/* Right 5 cols: Live Regulation Breakdown + Checkout */}
        <div className="lg:col-span-5 space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                  <Globe2 className="w-4 h-4 text-blue-700" aria-hidden="true" />
                  {quote.regulation.name} Customs Assessment
                </h2>
                <p className="text-xs text-slate-500 mt-1">{quote.regulation.customsNote}</p>
              </div>
              <span className="text-xs font-[var(--font-mono)] text-slate-700">
                De Minimis ${quote.regulation.deMinimisUsd}
              </span>
            </div>

            <div className="border-t border-b border-slate-100 py-3 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-600">Freight Shipping ({serviceTier})</span>
                <span className="font-[var(--font-mono)] tabular-nums text-slate-900">
                  {formatMoney(quote.shippingFee, currency)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">
                  {quote.regulation.vatName} ({(quote.regulation.vatRate * 100).toFixed(1)}%)
                </span>
                <span className="font-[var(--font-mono)] tabular-nums text-slate-900">
                  {formatMoney(quote.vatAmount, currency)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">
                  Import Duty ({(quote.regulation.dutyRate * 100).toFixed(1)}%)
                  {quote.deMinimisApplied ? ' · Exempt' : ''}
                </span>
                <span className="font-[var(--font-mono)] tabular-nums text-slate-900">
                  {formatMoney(quote.dutyAmount, currency)}
                </span>
              </div>
            </div>

            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between font-semibold text-slate-900">
                <span>Sender Due at Checkout</span>
                <span className="font-[var(--font-mono)] tabular-nums">
                  {formatMoney(quote.senderDueNow, currency)}
                </span>
              </div>
              <div className="flex justify-between text-amber-800 font-medium">
                <span>Receiver Due at Border / Delivery</span>
                <span className="font-[var(--font-mono)] tabular-nums">
                  {formatMoney(quote.receiverDueAtBorder, currency)}
                </span>
              </div>
            </div>
          </div>

          {error && (
            <p role="alert" className="text-xs text-red-700 font-medium">
              {error}
            </p>
          )}

          {quote.senderDueNow > 0 ? (
            <PaymentCheckoutPanel
              title="Sender Upfront Checkout"
              amount={quote.senderDueNow}
              currency={currency}
              breakdownRows={[
                ...(shippingPaidBy === 'sender'
                  ? [{ label: 'Freight Shipping', value: quote.shippingFee }]
                  : []),
                ...(taxPaidBy === 'sender'
                  ? [
                      { label: quote.regulation.vatName, value: quote.vatAmount },
                      { label: 'Import Duty', value: quote.dutyAmount },
                    ]
                  : []),
              ]}
              onConfirmPayment={handleBookShipment}
              submitting={submitting}
            />
          ) : (
            <form
              onSubmit={handleReceiverPayDeferredBook}
              className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
            >
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Receipt className="w-4 h-4 text-blue-700" aria-hidden="true" />
                Zero Upfront Charge — Receiver Pays Upon Delivery
              </div>
              <p className="text-xs text-slate-600">
                Both freight and border taxes are assigned to the receiver. Dispatch creates an
                automated invoice payable by the receiver before final release.
              </p>
              <button
                type="submit"
                disabled={submitting}
                className="w-full px-4 py-2.5 bg-slate-900 text-white text-sm font-semibold rounded-lg hover:bg-slate-800 disabled:opacity-60"
              >
                {submitting ? 'Dispatching...' : 'Dispatch Shipment (Receiver Pays)'}
              </button>
            </form>
          )}
        </div>
      </div>
    </main>
  );
}
