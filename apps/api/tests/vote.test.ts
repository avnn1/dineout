import { describe, expect, it } from "vitest";
import { resolveVoteWinner, tallyVotes, voteStatusAt } from "@dineout/shared";

const HOUR = 60 * 60 * 1000;

describe("voteStatusAt", () => {
  const now = new Date("2026-11-16T10:00:00.000Z");

  it("open sebelum batas voting", () => {
    expect(voteStatusAt(now, new Date(now.getTime() + HOUR), null)).toBe("open");
  });

  it("pending setelah batas voting bila menu belum diunggah", () => {
    expect(voteStatusAt(now, new Date(now.getTime() - HOUR), null, false)).toBe("pending");
  });

  it("ordering setelah menu diunggah", () => {
    expect(
      voteStatusAt(now, new Date(now.getTime() - HOUR), new Date(now.getTime() + HOUR), true),
    ).toBe("ordering");
  });

  it("closed setelah batas isi form", () => {
    expect(
      voteStatusAt(now, new Date(now.getTime() - 2 * HOUR), new Date(now.getTime() - HOUR), true),
    ).toBe("closed");
  });
});

describe("tallyVotes", () => {
  it("menghitung suara hanya untuk tempat aktif", () => {
    const { max, leaders, counts } = tallyVotes(["a", "b"], ["a", "a", "b", "c"]);
    expect(max).toBe(2);
    expect(leaders).toEqual(["a"]);
    expect(counts.get("a")).toBe(2);
    expect(counts.get("b")).toBe(1);
    expect(counts.has("c")).toBe(false);
  });

  it("mengembalikan semua tempat yang seri", () => {
    const { leaders } = tallyVotes(["a", "b", "c"], ["a", "b", "c", "c", "b"]);
    expect(leaders.sort()).toEqual(["b", "c"]);
  });

  it("tanpa suara tidak ada pemimpin", () => {
    const { max, leaders } = tallyVotes(["a", "b"], []);
    expect(max).toBe(0);
    expect(leaders).toEqual([]);
  });
});

describe("resolveVoteWinner", () => {
  const now = new Date("2026-11-16T10:00:00.000Z");
  const pastDeadline = new Date(now.getTime() - HOUR);
  const futureDeadline = new Date(now.getTime() + HOUR);

  it("belum ada pemenang selama voting berjalan", () => {
    expect(resolveVoteWinner(now, futureDeadline, ["a", "b"], ["a", "a"])).toBeNull();
  });

  it("suara terbanyak menang otomatis", () => {
    expect(resolveVoteWinner(now, pastDeadline, ["a", "b", "c"], ["a", "b", "b"])).toBe("b");
  });

  it("seri mengembalikan null agar voting diulang", () => {
    expect(resolveVoteWinner(now, pastDeadline, ["a", "b"], ["a", "b"])).toBeNull();
  });

  it("pemenang yang sudah ditetapkan dipakai bila masih aktif", () => {
    expect(resolveVoteWinner(now, pastDeadline, ["a", "b"], ["a", "b"], "b")).toBe("b");
  });

  it("pemenang yang sudah tersingkir diabaikan", () => {
    expect(resolveVoteWinner(now, pastDeadline, ["b", "c"], ["b", "c"], "a")).toBeNull();
  });

  it("voting lama dengan satu tempat otomatis memakai tempat itu", () => {
    expect(resolveVoteWinner(now, pastDeadline, ["only"], [])).toBe("only");
  });

  it("tanpa suara belum ada pemenang", () => {
    expect(resolveVoteWinner(now, pastDeadline, ["a", "b"], [])).toBeNull();
  });
});
