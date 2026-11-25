import { readFileSync } from "node:fs";
import { cwd } from "node:process";
import { sharedSplitRows, splitDetail } from "@web-console-next/components/kitchen/canvas-money";

// After CV-17: a person's page lists every split the two share, and one opens in full.
const base = {
  groupName: "Flat 4B",
  kind: "expense" as const,
  category: null,
  method: "equal" as const,
  currency: "INR",
  occurredAt: "2026-11-12T09:30:00.000Z",
};

describe("a person's shared splits", () => {
  it("says where each split leaves you, in colour and in words", () => {
    const rows = sharedSplitRows([
      { ...base, id: "txn_1", title: "Groceries", totalMinor: 60000, payers: [{ subjectId: "usr_me", paidMinor: 60000 }], splits: [], myNetMinor: 30000 },
      { ...base, id: "txn_2", title: "Gas", totalMinor: 46000, payers: [{ subjectId: "usr_joel", paidMinor: 46000 }], splits: [], myNetMinor: -23000 },
      { ...base, id: "txn_3", title: "", kind: "settlement" as const, method: null, totalMinor: 10000, payers: [], splits: [], myNetMinor: 10000 },
    ]);
    expect(rows.map((r) => [r.title, r.word, r.tone])).toEqual([
      ["Groceries", "you lent", "get"],
      ["Gas", "you borrowed", "owe"],
      ["Payment", "you paid", "plain"],
    ]);
    expect(rows[0]!.sub).toBe("Flat 4B · 12 Nov");
    expect(rows[0]!.amount).toContain("300");
    expect(rows[2]!.icon).toBe("coins");
  });

  it("opens one in full: total, how it was split, who paid, everyone's share", () => {
    const names = new Map<string, string | null>([["usr_joel", "Joel"], ["usr_anu", "Anu"]]);
    const v = splitDetail(
      {
        ...base,
        id: "txn_2",
        title: "Gas",
        totalMinor: 90000,
        payers: [{ subjectId: "usr_joel", paidMinor: 90000 }],
        splits: [
          { subjectId: "usr_joel", paidMinor: 90000, owedMinor: 30000 },
          { subjectId: "usr_me", paidMinor: 0, owedMinor: 30000 },
          { subjectId: "usr_anu", paidMinor: 0, owedMinor: 30000 },
        ],
        myNetMinor: -30000,
      },
      names,
      "usr_me",
    );
    expect(v.how).toBe("Split equally");
    expect(v.paid.map((p) => p.name)).toEqual(["Joel"]);
    expect(v.shares.map((s) => [s.name, s.me])).toEqual([["Joel", false], ["You", true], ["Anu", false]]);
  });

  it("is read on a person's page, and a person in a group's money opens their page", () => {
    const ui = readFileSync(`${cwd()}/../../apps/web-console-next/src/components/kitchen/canvas-money-ui.tsx`, "utf8");
    expect(ui).toContain("client.spliteco.friend(friendId");
    expect(ui).toContain("<DetailLabel>Shared splits");
    expect(ui).toContain("onOpen={() => setOpenSplit(r.id)}");
    expect(ui).toContain('onClick={() => setDetail({ kind: "person", id: b.subjectId, from: null })}');
  });
});
