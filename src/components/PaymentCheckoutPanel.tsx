import React, { useState } from 'react';
import { Building2, CreditCard, Lock, Smartphone } from 'lucide-react';
import { formatMoney } from '../lib/customs.ts';
import type { CurrencyCode, PaymentMethod } from '../lib/types.ts';

interface PaymentCheckoutPanelProps {
  title: string;
  amount: number;
  currency: CurrencyCode;
  breakdownRows: Array<{ label: string; value: number }>;
  onConfirmPayment: (method: Exclude<PaymentMethod, 'unpaid'>) => Promise<void>;
  submitting?: boolean;
}

export function PaymentCheckoutPanel({
  title,
  amount,
  currency,
  breakdownRows,
  onConfirmPayment,
  submitting = false,
}: PaymentCheckoutPanelProps) {
  const [method, setMethod] = useState<Exclude<PaymentMethod, 'unpaid'>>('credit_card');
  const [cardNumber, setCardNumber] = useState('4242 •••• •••• 4242');
  const [expiry, setExpiry] = useState('09/29');
  const [ibanRef, setIbanRef] = useState('DE89 3704 0044 0532 0130 00');
  const [walletHandle, setWalletHandle] = useState('Apple Pay · Express');
  const [validationError, setValidationError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);
    if (method === 'credit_card' && (!cardNumber.trim() || !expiry.trim())) {
      setValidationError('Enter valid card details to proceed.');
      return;
    }
    if (method === 'bank_transfer' && !ibanRef.trim()) {
      setValidationError('Enter an IBAN or SWIFT reference.');
      return;
    }
    if (method === 'digital_wallet' && !walletHandle.trim()) {
      setValidationError('Select a digital wallet method.');
      return;
    }
    await onConfirmPayment(method);
  };

  return (
    <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
      <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900">{title}</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Encrypted multi-currency gateway · Instant customs & invoice release
          </p>
        </div>
        <div className="text-right">
          <div className="text-xs text-slate-500">Total Due</div>
          <div className="text-xl font-bold text-slate-900 font-[var(--font-mono)] tabular-nums">
            {formatMoney(amount, currency)}
          </div>
        </div>
      </div>

      <div className="space-y-2 text-sm">
        {breakdownRows.map((row) => (
          <div key={row.label} className="flex items-center justify-between text-slate-600">
            <span>{row.label}</span>
            <span className="font-[var(--font-mono)] tabular-nums text-slate-900">
              {formatMoney(row.value, currency)}
            </span>
          </div>
        ))}
      </div>

      <div>
        <span className="block text-xs font-medium text-slate-700 mb-2">Payment Method</span>
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => setMethod('credit_card')}
            className={`px-3 py-2.5 text-xs font-medium rounded-lg border flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
              method === 'credit_card'
                ? 'bg-blue-50 border-blue-700 text-blue-900'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <CreditCard className="w-3.5 h-3.5" aria-hidden="true" />
            Credit Card
          </button>
          <button
            type="button"
            onClick={() => setMethod('bank_transfer')}
            className={`px-3 py-2.5 text-xs font-medium rounded-lg border flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
              method === 'bank_transfer'
                ? 'bg-blue-50 border-blue-700 text-blue-900'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" aria-hidden="true" />
            Bank Transfer
          </button>
          <button
            type="button"
            onClick={() => setMethod('digital_wallet')}
            className={`px-3 py-2.5 text-xs font-medium rounded-lg border flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
              method === 'digital_wallet'
                ? 'bg-blue-50 border-blue-700 text-blue-900'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
            Digital Wallet
          </button>
        </div>
      </div>

      {method === 'credit_card' && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <label htmlFor="card-num" className="block text-xs font-medium text-slate-700 mb-1">
              Card Number
            </label>
            <input
              id="card-num"
              type="text"
              value={cardNumber}
              onChange={(e) => setCardNumber(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-[var(--font-mono)]"
              required
            />
          </div>
          <div>
            <label htmlFor="card-exp" className="block text-xs font-medium text-slate-700 mb-1">
              Expiry
            </label>
            <input
              id="card-exp"
              type="text"
              value={expiry}
              onChange={(e) => setExpiry(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-[var(--font-mono)]"
              required
            />
          </div>
        </div>
      )}

      {method === 'bank_transfer' && (
        <div>
          <label htmlFor="iban-ref" className="block text-xs font-medium text-slate-700 mb-1">
            SEPA / SWIFT Account Reference
          </label>
          <input
            id="iban-ref"
            type="text"
            value={ibanRef}
            onChange={(e) => setIbanRef(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-[var(--font-mono)]"
            required
          />
        </div>
      )}

      {method === 'digital_wallet' && (
        <div>
          <label htmlFor="wallet-select" className="block text-xs font-medium text-slate-700 mb-1">
            Wallet Provider
          </label>
          <select
            id="wallet-select"
            value={walletHandle}
            onChange={(e) => setWalletHandle(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          >
            <option value="Apple Pay · Express">Apple Pay · Express</option>
            <option value="Google Pay · Verified">Google Pay · Verified</option>
            <option value="SEPA Instant Wallet">SEPA Instant Wallet</option>
          </select>
        </div>
      )}

      {validationError && (
        <p className="text-xs text-red-700 font-medium" role="alert">
          {validationError}
        </p>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="w-full px-4 py-2.5 bg-blue-700 text-white text-sm font-semibold rounded-lg hover:bg-blue-800 disabled:opacity-60 transition-colors flex items-center justify-center gap-2"
      >
        <Lock className="w-4 h-4" aria-hidden="true" />
        {submitting ? 'Authorizing Settlement...' : `Pay ${formatMoney(amount, currency)} Now`}
      </button>
    </form>
  );
}
