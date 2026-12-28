import type {
  CurrencyCode,
  PayerParty,
  ServiceTier,
  ShipmentPaymentStatus,
} from './types.ts';

export interface CountryTaxRegulation {
  code: string;
  name: string;
  defaultCurrency: CurrencyCode;
  vatName: string;
  vatRate: number;
  dutyRate: number;
  deMinimisUsd: number;
  customsNote: string;
}

export const COUNTRY_REGULATIONS: Record<string, CountryTaxRegulation> = {
  DE: {
    code: 'DE',
    name: 'Germany',
    defaultCurrency: 'EUR',
    vatName: 'Einfuhrumsatzsteuer (VAT)',
    vatRate: 0.19,
    dutyRate: 0.042,
    deMinimisUsd: 163,
    customsNote: 'EU IOSS applies to VAT; import duties apply above EUR 150 CIF value.',
  },
  GB: {
    code: 'GB',
    name: 'United Kingdom',
    defaultCurrency: 'GBP',
    vatName: 'UK Import VAT',
    vatRate: 0.2,
    dutyRate: 0.04,
    deMinimisUsd: 171,
    customsNote: 'UK Border Force collects 20% VAT; customs duty applies above GBP 135.',
  },
  FR: {
    code: 'FR',
    name: 'France',
    defaultCurrency: 'EUR',
    vatName: 'TVA Import',
    vatRate: 0.2,
    dutyRate: 0.042,
    deMinimisUsd: 163,
    customsNote: 'French customs assesses 20% TVA plus harmonized EU tariff above EUR 150.',
  },
  NL: {
    code: 'NL',
    name: 'Netherlands',
    defaultCurrency: 'EUR',
    vatName: 'BTW Import',
    vatRate: 0.21,
    dutyRate: 0.042,
    deMinimisUsd: 163,
    customsNote: 'Rotterdam customs clearance with 21% BTW and EU duty threshold.',
  },
  US: {
    code: 'US',
    name: 'United States',
    defaultCurrency: 'USD',
    vatName: 'Federal Excise / Fee',
    vatRate: 0.0,
    dutyRate: 0.045,
    deMinimisUsd: 800,
    customsNote: 'Section 321 de minimis exempts shipments at or below USD 800.',
  },
  CA: {
    code: 'CA',
    name: 'Canada',
    defaultCurrency: 'CAD',
    vatName: 'GST / HST',
    vatRate: 0.13,
    dutyRate: 0.055,
    deMinimisUsd: 110,
    customsNote: 'CBSA assesses HST and MFN tariff above CAD 150 threshold.',
  },
  JP: {
    code: 'JP',
    name: 'Japan',
    defaultCurrency: 'JPY',
    vatName: 'Consumption Tax',
    vatRate: 0.1,
    dutyRate: 0.038,
    deMinimisUsd: 68,
    customsNote: 'Japan Customs exempts personal parcels under JPY 10,000.',
  },
  AU: {
    code: 'AU',
    name: 'Australia',
    defaultCurrency: 'AUD',
    vatName: 'Australian GST',
    vatRate: 0.1,
    dutyRate: 0.05,
    deMinimisUsd: 660,
    customsNote: '10% GST applies on taxable importations; duty applies above AUD 1,000.',
  },
  SG: {
    code: 'SG',
    name: 'Singapore',
    defaultCurrency: 'SGD',
    vatName: 'Singapore GST',
    vatRate: 0.09,
    dutyRate: 0.0,
    deMinimisUsd: 298,
    customsNote: '9% GST applies on imported goods; zero standard customs duty.',
  },
  AE: {
    code: 'AE',
    name: 'United Arab Emirates',
    defaultCurrency: 'AED',
    vatName: 'UAE VAT',
    vatRate: 0.05,
    dutyRate: 0.05,
    deMinimisUsd: 272,
    customsNote: 'GCC standard 5% import duty above AED 1,000 plus 5% VAT.',
  },
  NG: {
    code: 'NG',
    name: 'Nigeria',
    defaultCurrency: 'NGN',
    vatName: 'Nigeria VAT',
    vatRate: 0.075,
    dutyRate: 0.125,
    deMinimisUsd: 50,
    customsNote: 'NCS tariff and 7.5% VAT assessed on CIF value above USD 50.',
  },
  BR: {
    code: 'BR',
    name: 'Brazil',
    defaultCurrency: 'BRL',
    vatName: 'ICMS Import',
    vatRate: 0.17,
    dutyRate: 0.2,
    deMinimisUsd: 50,
    customsNote: 'Receita Federal assesses import tax and ICMS on cross-border parcels.',
  },
};

export const CURRENCY_RATES_FROM_USD: Record<CurrencyCode, number> = {
  USD: 1,
  EUR: 0.92,
  GBP: 0.79,
  CAD: 1.36,
  JPY: 151.4,
  AUD: 1.52,
  SGD: 1.34,
  NGN: 1580,
  AED: 3.67,
  BRL: 5.45,
};

export const SUPPORTED_CURRENCIES: CurrencyCode[] = [
  'USD',
  'EUR',
  'GBP',
  'CAD',
  'JPY',
  'AUD',
  'SGD',
  'NGN',
  'AED',
  'BRL',
];

export function convertFromUsd(amountUsd: number, currency: CurrencyCode): number {
  const rate = CURRENCY_RATES_FROM_USD[currency] ?? 1;
  const converted = amountUsd * rate;
  if (currency === 'JPY' || currency === 'NGN') {
    return Math.round(converted);
  }
  return Math.round(converted * 100) / 100;
}

export function formatMoney(amount: number, currency: CurrencyCode): string {
  const decimals = currency === 'JPY' || currency === 'NGN' ? 0 : 2;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(amount);
}

export interface QuoteInput {
  originCountry: string;
  destCountry: string;
  weightKg: number;
  declaredValueUsd: number;
  serviceTier: ServiceTier;
  currency: CurrencyCode;
  shippingPaidBy: PayerParty;
  taxPaidBy: PayerParty;
}

export interface QuoteBreakdown {
  regulation: CountryTaxRegulation;
  currency: CurrencyCode;
  shippingFeeUsd: number;
  dutyAmountUsd: number;
  vatAmountUsd: number;
  shippingFee: number;
  dutyAmount: number;
  vatAmount: number;
  totalLandedCost: number;
  senderDueNow: number;
  receiverDueAtBorder: number;
  deMinimisApplied: boolean;
  paymentStatus: ShipmentPaymentStatus;
}

const TIER_MULTIPLIER: Record<ServiceTier, number> = {
  standard: 1.0,
  express: 1.45,
  priority_air: 2.1,
};

export function calculateShipmentQuote(input: QuoteInput): QuoteBreakdown {
  const safeWeight = Math.max(0.5, Number.isFinite(input.weightKg) ? input.weightKg : 1);
  const safeValue = Math.max(0, Number.isFinite(input.declaredValueUsd) ? input.declaredValueUsd : 0);
  const regulation = COUNTRY_REGULATIONS[input.destCountry] ?? COUNTRY_REGULATIONS.DE;

  const isDomestic = input.originCountry === input.destCountry;
  const baseHandling = isDomestic ? 14 : 28;
  const perKgRate = isDomestic ? 3.2 : 6.8;
  const tierFactor = TIER_MULTIPLIER[input.serviceTier] ?? 1.0;

  const shippingFeeUsd = Math.round((baseHandling + safeWeight * perKgRate) * tierFactor * 100) / 100;

  let dutyAmountUsd = 0;
  let vatAmountUsd = 0;
  let deMinimisApplied = false;

  if (!isDomestic) {
    if (safeValue <= regulation.deMinimisUsd) {
      deMinimisApplied = true;
      dutyAmountUsd = 0;
    } else {
      dutyAmountUsd = Math.round(safeValue * regulation.dutyRate * 100) / 100;
    }

    const cifPlusDutyUsd = safeValue + shippingFeeUsd + dutyAmountUsd;
    if (regulation.vatRate > 0) {
      // VAT applies on CIF + duty for most cross-border lanes (unless US or below VAT exemptions)
      vatAmountUsd = Math.round(cifPlusDutyUsd * regulation.vatRate * 100) / 100;
    }
  }

  const shippingFee = convertFromUsd(shippingFeeUsd, input.currency);
  const dutyAmount = convertFromUsd(dutyAmountUsd, input.currency);
  const vatAmount = convertFromUsd(vatAmountUsd, input.currency);
  const totalLandedCost = roundForCurrency(shippingFee + dutyAmount + vatAmount, input.currency);

  const senderShipping = input.shippingPaidBy === 'sender' ? shippingFee : 0;
  const senderTaxes = input.taxPaidBy === 'sender' ? dutyAmount + vatAmount : 0;
  const senderDueNow = roundForCurrency(senderShipping + senderTaxes, input.currency);

  const receiverShipping = input.shippingPaidBy === 'receiver' ? shippingFee : 0;
  const receiverTaxes = input.taxPaidBy === 'receiver' ? dutyAmount + vatAmount : 0;
  const receiverDueAtBorder = roundForCurrency(receiverShipping + receiverTaxes, input.currency);

  let paymentStatus: ShipmentPaymentStatus = 'paid';
  if (receiverShipping > 0) {
    paymentStatus = 'shipping_due_receiver';
  } else if (receiverTaxes > 0) {
    paymentStatus = 'border_duty_due_receiver';
  }

  return {
    regulation,
    currency: input.currency,
    shippingFeeUsd,
    dutyAmountUsd,
    vatAmountUsd,
    shippingFee,
    dutyAmount,
    vatAmount,
    totalLandedCost,
    senderDueNow,
    receiverDueAtBorder,
    deMinimisApplied,
    paymentStatus,
  };
}

function roundForCurrency(val: number, currency: CurrencyCode): number {
  if (currency === 'JPY' || currency === 'NGN') {
    return Math.round(val);
  }
  return Math.round(val * 100) / 100;
}
