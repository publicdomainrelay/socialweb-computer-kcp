import { buildTrustSnapshot } from "./scope.ts";
import type { PolicyEvalCtx, PolicyResult, TrustQuery } from "./types.ts";

export type TrustPredicate = (query: TrustQuery, selfDid: string, did: string) => boolean;

export function operatedByTrusted(query: TrustQuery, did: string): boolean {
  const op = query.operatorOf(did);
  return op !== undefined && query.trustedOperators().has(op);
}

type Edges = (query: TrustQuery, from: string) => ReadonlySet<string>;

const vouches: Edges = (query, from) => query.vouchedBy(from);
const follows: Edges = (query, from) => query.followedBy(from);

function trustReaches(query: TrustQuery, did: string, edges: Edges): boolean {
  const op = query.operatorOf(did);
  for (const trusted of query.trustedOperators()) {
    const reached = edges(query, trusted);
    if (reached.has(did) || (op !== undefined && reached.has(op))) return true;
  }
  return false;
}

function reachesTrusted(query: TrustQuery, did: string, edges: Edges): boolean {
  const op = query.operatorOf(did);
  const trusted = query.trustedOperators();
  for (const from of op !== undefined && op !== did ? [did, op] : [did]) {
    const reached = edges(query, from);
    for (const member of trusted) {
      if (reached.has(member)) return true;
    }
  }
  return false;
}

export function trustVouched(query: TrustQuery, did: string): boolean {
  return trustReaches(query, did, vouches);
}

export function vouchesTrusted(query: TrustQuery, did: string): boolean {
  return reachesTrusted(query, did, vouches);
}

export const tangledVouchAllows: TrustPredicate = (query, selfDid, did) =>
  did === selfDid || operatedByTrusted(query, did) || trustVouched(query, did);

// Mutuals: operators who follow each other (app.bsky.graph.follow), walked as tangled-vouch walks vouches.
export const mutualsAllows: TrustPredicate = (query, selfDid, did) =>
  did === selfDid || operatedByTrusted(query, did) ||
  (trustReaches(query, did, follows) && reachesTrusted(query, did, follows));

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
    const query = await buildTrustSnapshot((d) => ctx.resolveOperatorDid(d), (d) => ctx.getVouchedDids(d), ctx.selfDid, did,
      (d) => ctx.getFollowedDids(d));
    if (allows(query, ctx.selfDid, did)) return { allow: true, violations: [] };
    ctx.log("info", label + ": " + msg, { counterpartyDid: did, selfDid: ctx.selfDid });
    return deny(ctx, msg);
  } catch (err) {
    return deny(ctx, String(err));
  }
}
