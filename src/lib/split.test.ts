import { describe, expect, it } from "vitest";
import {
  calculateSplit,
  parseReceiptServiceCharge,
  parseReceiptText,
  type Diner,
  type ReceiptItem,
} from "./split";
import { findReceiptBounds } from "./receipt-image";

const diners: Diner[] = [
  { id: "avery", name: "Avery" },
  { id: "jordan", name: "Jordan" },
];

function item(
  amount: number,
  quantity: number,
  allocations: Record<string, number>,
): ReceiptItem {
  return { id: "item", name: "Dinner", amount, quantity, allocations };
}

describe("calculateSplit", () => {
  it("keeps the unassigned portion value outstanding", () => {
    const summary = calculateSplit(
      [item(14, 1, { avery: 0.5 })],
      diners,
      { value: 0, mode: "amount" },
      { value: 0, mode: "amount" },
    );

    expect(summary.outstandingCents).toBe(700);
    expect(summary.outstandingPortions).toBe(0.5);
    expect(summary.dinerTotals.avery.subtotalCents).toBe(700);
  });

  it("splits a shared discount and service percentage evenly after full assignment", () => {
    const summary = calculateSplit(
      [item(10, 1, { avery: 0.5, jordan: 0.5 })],
      diners,
      { value: 3, mode: "amount" },
      { value: 10, mode: "percent" },
    );

    expect(summary.outstandingCents).toBe(0);
    expect(summary.outstandingPortions).toBe(0);
    expect(summary.dinerTotals.avery).toEqual({
      subtotalCents: 500,
      discountCents: 150,
      serviceCents: 50,
      totalCents: 400,
    });
    expect(summary.dinerTotals.jordan.totalCents).toBe(400);
  });

  it("supports equal allocation across people when portions cannot be halved", () => {
    const threeDiners: Diner[] = [
      ...diners,
      { id: "morgan", name: "Morgan" },
    ];
    const equalShare = 1 / threeDiners.length;
    const summary = calculateSplit(
      [
        item(12, 1, {
          avery: equalShare,
          jordan: equalShare,
          morgan: 1 - equalShare * 2,
        }),
      ],
      threeDiners,
      { value: 0, mode: "amount" },
      { value: 0, mode: "amount" },
    );

    expect(summary.outstandingPortions).toBeCloseTo(0);
    expect(summary.outstandingCents).toBe(0);
    expect(
      Object.values(summary.dinerTotals).reduce(
        (sum, total) => sum + total.subtotalCents,
        0,
      ),
    ).toBe(1200);
  });

  it("supports manual portion splits smaller than one half", () => {
    const summary = calculateSplit(
      [item(8, 1, { avery: 0.25, jordan: 0.75 })],
      diners,
      { value: 0, mode: "amount" },
      { value: 0, mode: "amount" },
    );

    expect(summary.outstandingPortions).toBe(0);
    expect(summary.dinerTotals.avery.subtotalCents).toBe(200);
    expect(summary.dinerTotals.jordan.subtotalCents).toBe(600);
  });

  it("distributes fractional cents without losing the group total", () => {
    const summary = calculateSplit(
      [item(0.05, 1, { avery: 0.5, jordan: 0.5 })],
      diners,
      { value: 0.03, mode: "amount" },
      { value: 0, mode: "amount" },
    );

    expect(summary.discountCents).toBe(3);
    expect(summary.dinerTotals.avery.discountCents).toBe(2);
    expect(summary.dinerTotals.jordan.discountCents).toBe(1);
    expect(
      summary.dinerTotals.avery.totalCents +
        summary.dinerTotals.jordan.totalCents,
    ).toBe(2);
  });
});

describe("parseReceiptText", () => {
  it("extracts priced item lines and ignores receipt totals", () => {
    expect(
      parseReceiptText(
        "2x Garlic noodles $18.00\nTax $1.44\nSubtotal $18.00\nTotal $19.44",
      ),
    ).toEqual([{ name: "Garlic noodles", quantity: 2, amount: 18 }]);
  });

  it("parses quantities and amounts from a photographed restaurant receipt", () => {
    expect(
      parseReceiptText(
        [
          "Date: 09/12/2026 Time: 19:38",
          "VAT No.: 439899908 VAT Rate: 20.00%",
          "+1 Qty Description Price ~~",
          "1 x Nyonya Lemongrass Chicken 15.80 -",
          "ong 1 x Morning Glory — 13.80 id",
          "& 1 x Mongolia Beef 16.80 543",
          "= 1 x KAM-PONG PRAWN FRICE 15.80",
          "= 2 x JASMINE RICE 7.80",
          "1 X House Special Seafood 18.80 3 i",
          "3 Xx SWEET CENDOL 16.50 B=",
          "Sub-total: 105.30",
          "Service Charge: 13.20",
          "Total: 118.50",
        ].join("\n"),
      ),
    ).toEqual([
      { name: "Nyonya Lemongrass Chicken", quantity: 1, amount: 15.8 },
      { name: "Morning Glory", quantity: 1, amount: 13.8 },
      { name: "Mongolia Beef", quantity: 1, amount: 16.8 },
      { name: "KAM-PONG PRAWN FRICE", quantity: 1, amount: 15.8 },
      { name: "JASMINE RICE", quantity: 2, amount: 7.8 },
      { name: "House Special Seafood", quantity: 1, amount: 18.8 },
      { name: "SWEET CENDOL", quantity: 3, amount: 16.5 },
    ]);
  });

  it("uses the first cents-style price when OCR appends stray digits", () => {
    expect(
      parseReceiptText(
        "1 x Morning Glory — 1380 155\n1 x Lemongrass Chicken 1580 88",
      ),
    ).toEqual([
      { name: "Morning Glory", quantity: 1, amount: 13.8 },
      { name: "Lemongrass Chicken", quantity: 1, amount: 15.8 },
    ]);
  });

  it("recognizes a printed service charge without treating it as an item", () => {
    const receipt = "Service Charge: 13.20 ©\nTotal: 118.50";
    expect(parseReceiptText(receipt)).toEqual([]);
    expect(parseReceiptServiceCharge(receipt)).toBe(13.2);
  });
});

describe("findReceiptBounds", () => {
  it("finds the largest light, low-saturation paper region", () => {
    const width = 8;
    const height = 8;
    const pixels = new Uint8ClampedArray(width * height * 4);
    for (let index = 0; index < width * height; index += 1) {
      const offset = index * 4;
      pixels[offset] = 130;
      pixels[offset + 1] = 75;
      pixels[offset + 2] = 35;
      pixels[offset + 3] = 255;
    }
    for (let y = 2; y <= 6; y += 1) {
      for (let x = 2; x <= 5; x += 1) {
        const offset = (y * width + x) * 4;
        pixels[offset] = 180;
        pixels[offset + 1] = 178;
        pixels[offset + 2] = 174;
      }
    }

    expect(findReceiptBounds(pixels, width, height)).toEqual({
      left: 2,
      top: 2,
      right: 5,
      bottom: 6,
    });
  });

  it("returns no bounds when the photo has no large paper region", () => {
    const pixels = new Uint8ClampedArray(8 * 8 * 4);
    expect(findReceiptBounds(pixels, 8, 8)).toBeNull();
  });
});
