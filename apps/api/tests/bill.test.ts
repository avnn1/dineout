import { describe, expect, it } from "vitest";
import { calculateBillLine } from "@dineout/shared";
import { computeBill } from "../src/services/bill.js";

describe("calculateBillLine", () => {
  it("memotong minuman 5k dengan subsidi 10k, sisa 5k hangus", () => {
    const line = calculateBillLine(0, 5_000, 10_000);
    expect(line.drinkPayable).toBe(0);
    expect(line.payable).toBe(0);
  });

  it("memotong minuman 15k dengan subsidi 10k sehingga bayar 5k", () => {
    const line = calculateBillLine(0, 15_000, 10_000);
    expect(line.drinkPayable).toBe(5_000);
    expect(line.payable).toBe(5_000);
  });

  it("subsidi hanya memotong minuman dan tidak memotong makanan", () => {
    const line = calculateBillLine(20_000, 5_000, 10_000);
    expect(line.foodPayable).toBe(20_000);
    expect(line.drinkPayable).toBe(0);
    expect(line.payable).toBe(20_000);
  });

  it("tidak pernah menghasilkan nilai negatif", () => {
    const line = calculateBillLine(0, 0, 100_000);
    expect(line.payable).toBe(0);
  });

  it("menghitung pajak persen dari subtotal makanan dan minuman", () => {
    const line = calculateBillLine(20_000, 15_000, 10_000, 10);
    expect(line.taxAmount).toBe(3_500);
    expect(line.payable).toBe(28_500);
  });
});

describe("computeBill", () => {
  const prices = [
    { itemType: "food" as const, name: "Nasi Goreng", price: 25_000 },
    { itemType: "food" as const, name: "Ayam Geprek", price: 20_000 },
    { itemType: "drink" as const, name: "Es Teh Manis", price: 5_000 },
    { itemType: "drink" as const, name: "Es Jeruk", price: 8_000 },
  ];

  it("menghitung total per user dari qty dan harga dengan subsidi minuman", () => {
    const result = computeBill(
      [
        {
          userId: "u1",
          items: [
            { itemType: "food", name: "Nasi Goreng", qty: 2 },
            { itemType: "drink", name: "Es Teh Manis", qty: 3 },
          ],
        },
      ],
      prices,
      [{ userId: "u1", subsidy: 10_000 }],
    );

    expect(result.rows[0]).toMatchObject({
      foodTotal: 50_000,
      drinkTotal: 15_000,
      subsidy: 10_000,
      payable: 55_000,
    });
    expect(result.warnings).toHaveLength(0);
  });

  it("mencocokkan nama item tanpa membedakan huruf besar/kecil dan spasi", () => {
    const result = computeBill(
      [{ userId: "u1", items: [{ itemType: "food", name: "  nasi   goreng ", qty: 1 }] }],
      prices,
      [],
    );
    expect(result.rows[0].foodTotal).toBe(25_000);
  });

  it("mencocokkan item dengan nama yang lebih panjang", () => {
    const result = computeBill(
      [{ userId: "u1", items: [{ itemType: "food", name: "Nasi Goreng Spesial", qty: 1 }] }],
      prices,
      [],
    );
    expect(result.rows[0].foodTotal).toBe(25_000);
  });

  it("memberi warning dan harga 0 untuk item yang belum punya harga", () => {
    const result = computeBill(
      [{ userId: "u1", items: [{ itemType: "food", name: "Sate Kambing", qty: 3 }] }],
      prices,
      [],
    );
    expect(result.rows[0].foodTotal).toBe(0);
    expect(result.warnings.some((w) => w.message.includes("Sate Kambing"))).toBe(true);
  });

  it("menandai sisa subsidi minuman yang hangus tanpa memotong makanan", () => {
    const result = computeBill(
      [
        {
          userId: "u1",
          items: [
            { itemType: "food", name: "Ayam Geprek", qty: 1 },
            { itemType: "drink", name: "Es Teh Manis", qty: 1 },
          ],
        },
      ],
      prices,
      [{ userId: "u1", subsidy: 10_000 }],
    );
    expect(result.rows[0].payable).toBe(20_000);
    expect(result.warnings.some((w) => w.message.includes("hangus"))).toBe(true);
  });

  it("menghitung service charge persen per pesanan", () => {
    const result = computeBill(
      [{ userId: "u1", items: [{ itemType: "food", name: "Ayam Geprek", qty: 1 }] }],
      prices,
      [],
      10,
      "percent",
      5,
    );
    expect(result.rows[0].taxAmount).toBe(2_000);
    expect(result.rows[0].serviceChargeAmount).toBe(1_000);
    expect(result.rows[0].payable).toBe(23_000);
  });

  it("membagi service charge rupiah secara proporsional dengan total tepat", () => {
    const result = computeBill(
      [
        { userId: "u1", items: [{ itemType: "food", name: "Nasi Goreng", qty: 1 }] },
        { userId: "u2", items: [{ itemType: "food", name: "Ayam Geprek", qty: 1 }] },
      ],
      prices,
      [],
      0,
      "fixed",
      9_000,
    );
    expect(result.rows[0].serviceChargeAmount).toBe(5_000);
    expect(result.rows[1].serviceChargeAmount).toBe(4_000);
    expect(result.rows[0].payable).toBe(30_000);
    expect(result.rows[1].payable).toBe(24_000);
  });

  it("membagi pajak rupiah secara proporsional dengan total tepat", () => {
    const result = computeBill(
      [
        { userId: "u1", items: [{ itemType: "food", name: "Nasi Goreng", qty: 1 }] },
        { userId: "u2", items: [{ itemType: "food", name: "Ayam Geprek", qty: 1 }] },
      ],
      prices,
      [],
      0,
      "percent",
      0,
      "fixed",
      9_000,
    );
    expect(result.rows[0].taxAmount).toBe(5_000);
    expect(result.rows[1].taxAmount).toBe(4_000);
    expect(result.rows[0].payable).toBe(30_000);
    expect(result.rows[1].payable).toBe(24_000);
  });
});
