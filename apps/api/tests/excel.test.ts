import { describe, expect, it } from "vitest";
import { buildXlsx } from "@dineout/shared";

describe("buildXlsx", () => {
  it("menghasilkan file zip xlsx yang valid beserta data cell yang ter-escape", () => {
    const bytes = buildXlsx(
      "Sudah Bayar",
      [
        { header: "No" },
        { header: "Nama" },
        { header: "Total Bayar", numeric: true },
      ],
      [
        { values: [1, "Budi & Ani", 25_000] },
        { values: ["", "TOTAL", 25_000], bold: true },
      ],
    );

    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);
    expect(bytes[2]).toBe(0x03);
    expect(bytes[3]).toBe(0x04);

    const decoded = new TextDecoder().decode(bytes);
    expect(decoded).toContain("xl/worksheets/sheet1.xml");
    expect(decoded).toContain('name="Sudah Bayar"');
    expect(decoded).toContain("Budi &amp; Ani");
    expect(decoded).toContain("<v>25000</v>");
  });
});
