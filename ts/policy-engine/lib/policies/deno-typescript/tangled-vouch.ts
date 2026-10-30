import { evaluateTrust, tangledVouchAllows } from "@publicdomainrelay/policy-deno-typescript-shared";
import type { PolicyEvalCtx, PolicyResult, PreFilterInput, TrustPolicy } from "@publicdomainrelay/policy-deno-typescript-shared";

export const BIDDER_TANGLED_VOUCH_POLICY_NAME = "bidder-tangled-vouch";
export const REQUESTER_TANGLED_VOUCH_POLICY_NAME = "requester-tangled-vouch";

function decide({ did, selfDid, query }: PreFilterInput): boolean | undefined {
  if (!query) return undefined;
  return tangledVouchAllows(query, selfDid, did);
}

function evaluateTangledVouch(ctx: PolicyEvalCtx): Promise<PolicyResult> {
  return evaluateTrust(ctx, "tangled-vouch", tangledVouchAllows, "not vouched");
}

export function createBidderTangledVouchPolicy(): TrustPolicy {
  return {
    kind: "trust",
    name: BIDDER_TANGLED_VOUCH_POLICY_NAME,
    description: "Only bid on RFPs from a requester whose operator appears in the bidder's Tangled vouch graph.",
    needsVouchSet: true,
    needsTrustSnapshot: true,
    decide,
    evaluate: evaluateTangledVouch,
  };
}

export function createRequesterTangledVouchPolicy(): TrustPolicy {
  return {
    kind: "trust",
    name: REQUESTER_TANGLED_VOUCH_POLICY_NAME,
    description: "Only accept bids from a bidder whose operator appears in the requester's Tangled vouch graph.",
    needsVouchSet: true,
    needsTrustSnapshot: true,
    decide,
    evaluate: evaluateTangledVouch,
  };
}
