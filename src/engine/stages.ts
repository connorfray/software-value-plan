/**
 * M10 stages. The shown stage is the highest gate an item passes, never above the stage it is
 * marked at. Only contracted and realized savings carry a multiple.
 */
import type { Opportunity, Stage } from "../demo/opportunities.ts";
import { STAGES } from "../demo/opportunities.ts";
import { daysBetween, resolve, type PlanDates } from "./dates.ts";

export interface GateCheck {
  label: string;
  passed: boolean;
}

export interface StageResult {
  shown: Stage;
  marked: Stage;
  /** The checklist for each gate above identified. */
  validated: GateCheck[];
  contracted: GateCheck[];
  realized: GateCheck[];
  /** A signed date before close: the change belongs in run-rate at close. */
  signedBeforeClose: boolean;
}

export function stageRank(stage: Stage): number {
  return STAGES.indexOf(stage);
}

export function stageLabel(stage: Stage): string {
  return stage[0]?.toUpperCase() + stage.slice(1);
}

/**
 * - Validated: evidence with a source, dated on or before as-of; an owner-agreed date; the baseline check passed or explained.
 * - Contracted: all of that, plus signed between close and as-of, a contract reference and an effective date.
 * - Realized: all of that, plus invoices show the new price ("seen").
 */
export function stageOf(o: Opportunity, dates: PlanDates, baselineExplained: boolean, realizationSeen: boolean): StageResult {
  const asOf = dates.asOf;
  const evidenceOk =
    o.evidence.length > 0 && o.evidence.every((e) => e.source.trim() !== "" && daysBetween(resolve(e.date, asOf), asOf) >= 0);
  const agreed = o.ownerAgreed !== null && daysBetween(resolve(o.ownerAgreed, asOf), asOf) >= 0;
  const validated: GateCheck[] = [
    { label: "Evidence with a source, dated on or before today", passed: evidenceOk },
    { label: "An owner-agreed date", passed: agreed },
    { label: "Baseline check passed or explained", passed: baselineExplained },
  ];
  const signedDate = o.signed ? resolve(o.signed.date, asOf) : null;
  const signedBeforeClose = signedDate !== null && daysBetween(signedDate, dates.close) > 0;
  const signedInWindow = signedDate !== null && !signedBeforeClose && daysBetween(signedDate, asOf) >= 0;
  const contracted: GateCheck[] = [
    { label: "Signed between close and today", passed: signedInWindow },
    { label: "A contract reference", passed: !!o.signed?.reference.trim() },
    { label: "An effective date", passed: !!o.signed?.effective },
  ];
  const realized: GateCheck[] = [{ label: "Invoices show the new price", passed: realizationSeen }];

  let shown: Stage = "identified";
  if (validated.every((g) => g.passed)) {
    shown = "validated";
    if (contracted.every((g) => g.passed)) {
      shown = "contracted";
      if (realized.every((g) => g.passed)) shown = "realized";
    }
  }
  if (stageRank(shown) > stageRank(o.markedStage)) shown = o.markedStage;
  return { shown, marked: o.markedStage, validated, contracted, realized, signedBeforeClose };
}

export function isSigned(stage: Stage): boolean {
  return stage === "contracted" || stage === "realized";
}
