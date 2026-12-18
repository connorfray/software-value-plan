import { describe, expect, it } from "vitest";
import { makeMatcher, normalizeName, type AttributionLine } from "../src/engine/attribution.ts";
import { CONTRACTS, contract } from "../src/demo/contracts.ts";
import { reseller, VENDORS, vendor } from "../src/demo/company.ts";
import { NEGOTIATIONS } from "../src/demo/negotiations.ts";
import { goldenPlan, r } from "./helpers.ts";

const matcher = makeMatcher(CONTRACTS, VENDORS);
const line = (over: Partial<AttributionLine>): AttributionLine => ({
  ledgerAccount: "6100:Software Subscriptions",
  supplier: "",
  merchant: "",
  purchaseOrder: "",
  journalMemo: "",
  lineMemo: "",
  ...over,
});

describe("attribution rules", () => {
  it("normalizes names: case, &, punctuation and trailing company suffixes", () => {
    expect(normalizeName("Ospray Mail, LLC")).toBe("OSPRAY MAIL");
    expect(normalizeName("LOWMOOR*WHITEBOARD")).toBe("LOWMOOR WHITEBOARD");
    expect(normalizeName("Brightwater Cloud Services Ltd.")).toBe("BRIGHTWATER CLOUD SERVICES");
    expect(normalizeName("Ironbark Security Holdings, Inc.")).toBe("IRONBARK SECURITY");
    expect(normalizeName("Wren & Field")).toBe("WREN AND FIELD");
  });

  it("a PO beats the name on the line", () => {
    const tessaly = contract("tessaly-crm");
    const a = matcher.attribute(line({ purchaseOrder: tessaly.po ?? "", supplier: "OSPREY MAIL INC" }));
    expect(a).toMatchObject({ scope: "in", rule: "po", vendor: "Tessaly", contractId: "tessaly-crm" });
  });

  it("maps OSPRAY, LOWMOOR and both Brightwater names", () => {
    expect(matcher.attribute(line({ supplier: "OSPRAY MAIL LLC" }))).toMatchObject({ rule: "name", vendor: "Osprey Mail" });
    expect(matcher.attribute(line({ merchant: "LOWMOOR*WHITEBOARD" }))).toMatchObject({ rule: "name", vendor: "Lowmoor" });
    expect(matcher.attribute(line({ supplier: "BRIGHTWATER SOFTWARE INC" }))).toMatchObject({ rule: "name", vendor: "Brightwater Software" });
    expect(matcher.attribute(line({ supplier: "BRIGHTWATER CLOUD SERVICES LTD" }))).toMatchObject({ rule: "name", vendor: "Brightwater Software" });
  });

  it("names unmapped spend and keeps it in scope", () => {
    expect(matcher.attribute(line({ merchant: "PIXELRY" }))).toMatchObject({ scope: "in", rule: "unmapped", vendor: null, unmappedName: "Unmapped: PIXELRY" });
  });

  it("leaves lines outside 6100 and 6150 out of scope, whatever they name", () => {
    expect(matcher.attribute(line({ ledgerAccount: "6200:Consulting Services", supplier: "TESSALY INC" }))).toEqual({ scope: "out", account: "6200:Consulting Services" });
    expect(matcher.attribute(line({ ledgerAccount: "6150:Cloud Hosting", supplier: "OSPRAY MAIL LLC" }))).toMatchObject({ scope: "in" });
  });
});

describe("the demo ledger", () => {
  const plan = goldenPlan();
  const b = plan.baseline;

  it("counts unmapped spend in the tie", () => {
    const unmapped = b.uncontracted.filter((u) => u.vendor === null);
    expect(unmapped.map((u) => [u.label, u.ltm])).toEqual([
      ["Unmapped: PIXELRY", 3029.19],
      ["Unmapped: TOOLBENCH STORE", 2230.16],
      ["Unmapped: DELLWOOD TOOLS", 2186.4],
      ["Unmapped: FIELDKIT APPS", 1370.61],
    ]);
    expect(b.tie.unmapped).toBe(r(unmapped.reduce((sum, u) => sum + u.ltm, 0)));
    expect(r(b.tie.vendorTotals + b.tie.unmapped)).toBe(b.ltm);
  });

  it("keeps out-of-scope lines out of LTM", () => {
    expect(b.outOfScope.map((o) => [o.account, o.ltm, o.lines])).toEqual([
      ["6200:Consulting Services", 70009.4, 8],
      ["6300:Internal Recharges", 100822.04, 24],
      ["6400:Travel", 26044.87, 96],
    ]);
    const inScope = [...b.contracts.flatMap((c) => c.entries), ...b.uncontracted.flatMap((u) => u.entries)];
    expect(inScope.every((e) => e.attribution.scope === "in")).toBe(true);
    expect(b.ledger.filter((e) => e.attribution.scope === "out")).toHaveLength(8 + 24 + 96);
  });

  it("matches every in-scope line to a contract, a vendor or an unmapped name", () => {
    for (const e of b.ledger) {
      if (e.attribution.scope === "out") continue;
      expect(e.attribution.contractId !== null || e.attribution.vendor !== null || e.attribution.unmappedName !== null).toBe(true);
    }
  });

  it("every vendor and reseller in the demo data is in company.ts", () => {
    for (const c of CONTRACTS) {
      expect(() => vendor(c.vendor)).not.toThrow();
      if (c.reseller) expect(() => reseller(c.reseller as string)).not.toThrow();
    }
    for (const n of NEGOTIATIONS) {
      const item = plan.items.find((i) => i.o.id === n.opportunityId);
      expect(item).toBeDefined();
    }
  });
});
