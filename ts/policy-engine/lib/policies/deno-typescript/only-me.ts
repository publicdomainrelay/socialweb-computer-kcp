import { evaluateTrust, onlyMeAllows } from "@publicdomainrelay/policy-deno-typescript-shared";
import type { PolicyEvalCtx, PolicyResult, PreFilterInput, TrustPolicy } from "@publicdomainrelay/policy-deno-typescript-shared";

export const BIDDER_ONLY_ME_POLICY_NAME = "bidder-only-me";
export const REQUESTER_ONLY_ME_POLICY_NAME = "requester-only-me";

function decide({ did, selfDid, query }: PreFilterInput): boolean | undefined {
  if (!query) return undefined;
  return onlyMeAllows(query, selfDid, did);
}

function evaluateOnlyMe(ctx: PolicyEvalCtx): Promise<PolicyResult> {
  return evaluateTrust(ctx, "only-me", onlyMeAllows, "operator mismatch");
}

export function createBidderOnlyMePolicy(): TrustPolicy {
  return {
    kind: "trust",
    name: BIDDER_ONLY_ME_POLICY_NAME,
    description: "Only bid on RFPs from a requester that resolves to the bidder's own operator.",
    needsTrustSnapshot: true,
    decide,
    evaluate: evaluateOnlyMe,
  };
}

export function createRequesterOnlyMePolicy(): TrustPolicy {
  return {
    kind: "trust",
    name: REQUESTER_ONLY_ME_POLICY_NAME,
    description: "Only accept bids from a bidder that resolves to the requester's own operator.",
    needsTrustSnapshot: true,
    decide,
    evaluate: evaluateOnlyMe,
  };
}
