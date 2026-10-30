import { buildTrustSnapshot } from "./scope.ts";
import type { PolicyEvalCtx, PolicyResult, TrustQuery } from "./types.ts";

export type TrustPredicate = (query: TrustQuery, selfDid: string, did: string) => boolean;

export function operatedByTrusted(query: TrustQuery, did: string): boolean {
  const op = query.operatorOf(did);
  return op !== undefined && query.trustedOperators().has(op);
}

export function trustVouched(query: TrustQuery, did: string): boolean {
  const op = query.operatorOf(did);
  for (const trusted of query.trustedOperators()) {
    const vouched = query.vouchedBy(trusted);
    if (vouched.has(did) || (op !== undefined && vouched.has(op))) return true;
  }
  return false;
}

export function vouchesTrusted(query: TrustQuery, did: string): boolean {
  const op = query.operatorOf(did);
  const trusted = query.trustedOperators();
  for (const voucher of op !== undefined && op !== did ? [did, op] : [did]) {
    const vouched = query.vouchedBy(voucher);
    for (const member of trusted) {
      if (vouched.has(member)) return true;
    }
  }
  return false;
}

export const tangledVouchAllows: TrustPredicate = (query, selfDid, did) =>
  did === selfDid || operatedByTrusted(query, did) || trustVouched(query, did);

export const mutualsAllows: TrustPredicate = (query, selfDid, did) =>
  did === selfDid || operatedByTrusted(query, did) || (trustVouched(query, did) && vouchesTrusted(query, did));

export const onlyMeAllows: TrustPredicate = (query, selfDid, did) => did === selfDid || operatedByTrusted(query, did);

function deny(ctx: PolicyEvalCtx, msg: string): PolicyResult {
  return { allow: false, violations: [{ msg, policyId: ctx.policyName }] };
}

export async function evaluateTrust(ctx: PolicyEvalCtx, label: string, allows: TrustPredicate, msg: string): Promise<PolicyResult> {
  const did = ctx.counterpartyDid;
  ctx.log("info", label + " evaluate", { counterpartyDid: did, subjectDid: ctx.subjectDid, selfDid: ctx.selfDid });
  if (!did) return deny(ctx, "no counterparty to evaluate");
  if (ctx.subjectDid && ctx.subjectDid !== did) return deny(ctx, "the subject and the counterparty differ");
  try {
    const query = await buildTrustSnapshot((d) => ctx.resolveOperatorDid(d), (d) => ctx.getVouchedDids(d), ctx.selfDid, did);
    if (allows(query, ctx.selfDid, did)) return { allow: true, violations: [] };
    ctx.log("info", label + ": " + msg, { counterpartyDid: did, selfDid: ctx.selfDid });
    return deny(ctx, msg);
  } catch (err) {
    return deny(ctx, String(err));
  }
}
