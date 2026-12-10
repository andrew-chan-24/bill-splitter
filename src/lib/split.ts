export type AdjustmentMode = "amount" | "percent";

export interface Diner {
  id: string;
  name: string;
}

export interface ReceiptItem {
  id: string;
  name: string;
  amount: number;
  quantity: number;
  allocations: Record<string, number>;
}

export interface Adjustment {
  value: number;
  mode: AdjustmentMode;
}

export interface DinerTotal {
  subtotalCents: number;
  discountCents: number;
  serviceCents: number;
  totalCents: number;
}

export interface SplitSummary {
  receiptCents: number;
  outstandingCents: number;
  outstandingPortions: number;
  discountCents: number;
  serviceCents: number;
  dinerTotals: Record<string, DinerTotal>;
  hasOverallocatedItem: boolean;
}

export interface ParsedReceiptLine {
  name: string;
  quantity: number;
  amount: number;
}

const excludedReceiptLabels =
  /\b(subtotal|tax|vat|service charge|gratuity|tip|total|amount due|balance|cashier|cash|change|visa|mastercard|amex|discount|coupon|thank you|date|time|table|guest|phone|tel|qty|quantity|description|price)\b/i;

export function formatMoney(cents: number, currency = "USD"): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
  }).format(cents / 100);
}

function findReceiptAmount(
  line: string,
): { index: number; amount: number } | null {
  const matches = [
    ...line.matchAll(/([$£€]\s*)?(\d[\d,]*(?:[.,:]\d{1,2})?)/g),
  ];
  const decimalMatches = matches.filter((match) =>
    /[.,:]\d{1,2}$/.test(match[2]),
  );
  const centMatches = matches.filter((match) => {
    const digits = match[2].replace(/\D/g, "").length;
    return digits >= 3 && digits <= 5;
  });
  const currencyMatches = matches.filter((match) => Boolean(match[1]));
  const match =
    decimalMatches[0] ??
    centMatches[0] ??
    currencyMatches[0] ??
    matches[matches.length - 1];
  if (!match || match.index === undefined) return null;

  const amountText = match[2];
  const isDecimal = /[.:]\d{1,2}$/.test(amountText);
  const isDecimalComma =
    /,\d{1,2}$/.test(amountText) && !/,\d{3}$/.test(amountText);
  const amount = Number(
    isDecimal
      ? amountText.replace(/:/g, ".").replace(/,/g, "")
      : isDecimalComma
        ? amountText.replace(/\./g, "").replace(",", ".")
        : amountText.includes(",")
          ? amountText.replace(/,/g, "")
          : amountText.length > 2
            ? `${amountText.slice(0, -2)}.${amountText.slice(-2)}`
            : amountText,
  );
  return Number.isFinite(amount) && amount >= 0
    ? { index: match.index, amount }
    : null;
}

function splitCentsByWeights(totalCents: number, weights: number[]): number[] {
  const totalWeight = weights.reduce((sum, weight) => sum + Math.max(0, weight), 0);
  if (totalWeight === 0 || totalCents <= 0) return weights.map(() => 0);

  const exactShares = weights.map(
    (weight) => (totalCents * Math.max(0, weight)) / totalWeight,
  );
  const shares = exactShares.map(Math.floor);
  let remainder = totalCents - shares.reduce((sum, share) => sum + share, 0);
  const priority = exactShares
    .map((share, index) => ({ index, fraction: share - shares[index] }))
    .sort((a, b) => b.fraction - a.fraction || a.index - b.index);

  for (let index = 0; index < remainder; index += 1) {
    shares[priority[index % priority.length].index] += 1;
  }
  return shares;
}

function getAdjustmentCents(
  subtotalCents: number,
  adjustment: Adjustment,
): number {
  const value = Number.isFinite(adjustment.value)
    ? Math.max(0, adjustment.value)
    : 0;
  const cents =
    adjustment.mode === "percent"
      ? Math.round((subtotalCents * value) / 100)
      : Math.round(value * 100);
  return Math.max(0, cents);
}

export function calculateSplit(
  items: ReceiptItem[],
  diners: Diner[],
  discount: Adjustment,
  serviceCharge: Adjustment,
): SplitSummary {
  const dinerSubtotals = Object.fromEntries(
    diners.map((diner) => [diner.id, 0]),
  ) as Record<string, number>;
  let outstandingCents = 0;
  let outstandingPortions = 0;
  let receiptCents = 0;
  let hasOverallocatedItem = false;

  for (const item of items) {
    const itemCents = Math.max(0, Math.round(item.amount * 100));
    const quantity = Math.max(0.5, item.quantity);
    const portions = diners.map((diner) =>
      Math.max(0, item.allocations[diner.id] ?? 0),
    );
    const assigned = portions.reduce((sum, portion) => sum + portion, 0);
    hasOverallocatedItem ||= assigned > quantity;
    const unassigned = Math.max(0, quantity - assigned);
    const shares = splitCentsByWeights(itemCents, [...portions, unassigned]);

    receiptCents += itemCents;
    diners.forEach((diner, index) => {
      dinerSubtotals[diner.id] += shares[index];
    });
    outstandingCents += shares[shares.length - 1] ?? itemCents;
    outstandingPortions += unassigned;
  }

  const assignedSubtotalCents = diners.reduce(
    (sum, diner) => sum + dinerSubtotals[diner.id],
    0,
  );
  const discountCents = Math.min(
    assignedSubtotalCents,
    getAdjustmentCents(assignedSubtotalCents, discount),
  );
  const serviceCents = getAdjustmentCents(
    assignedSubtotalCents,
    serviceCharge,
  );
  const discountsByDiner = splitCentsByWeights(
    discountCents,
    diners.map(() => 1),
  );
  const serviceByDiner = splitCentsByWeights(
    serviceCents,
    diners.map(() => 1),
  );
  const dinerTotals = Object.fromEntries(
    diners.map((diner, index) => {
      const subtotalCents = dinerSubtotals[diner.id];
      const discountShare = discountsByDiner[index] ?? 0;
      const serviceShare = serviceByDiner[index] ?? 0;
      return [
        diner.id,
        {
          subtotalCents,
          discountCents: discountShare,
          serviceCents: serviceShare,
          totalCents: subtotalCents - discountShare + serviceShare,
        },
      ];
    }),
  ) as Record<string, DinerTotal>;

  return {
    receiptCents,
    outstandingCents,
    outstandingPortions,
    discountCents,
    serviceCents,
    dinerTotals,
    hasOverallocatedItem,
  };
}

export function parseReceiptText(text: string): ParsedReceiptLine[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter((line) => line && !excludedReceiptLabels.test(line))
    .flatMap((line) => {
      const price = findReceiptAmount(line);
      if (!price) return [];

      const name = line
        .slice(0, price.index)
        .replace(/^[^a-z\d]+/i, "")
        .replace(/[.\-:]+$/, "")
        .trim();
      if (!name || !/[a-z]/i.test(name)) return [];

      const quantityMatch = name.match(
        /(?:^|\s)(\d+(?:\.\d+)?)\s*[x×]\s*(.+)$/i,
      );
      const quantity = quantityMatch ? Number(quantityMatch[1]) : 1;
      const itemName = (quantityMatch ? quantityMatch[2] : name)
        .replace(/^[x×]\s+/i, "")
        .replace(/[.\-:—–|]+$/, "")
        .trim();
      if (!itemName || quantity <= 0) {
        return [];
      }

      return [{ name: itemName, quantity, amount: price.amount }];
    });
}

export function parseReceiptServiceCharge(text: string): number | null {
  const line = text
    .split(/\r?\n/)
    .find((candidate) => /\bservice[\s-]*charge\b/i.test(candidate));
  return line ? (findReceiptAmount(line)?.amount ?? null) : null;
}
