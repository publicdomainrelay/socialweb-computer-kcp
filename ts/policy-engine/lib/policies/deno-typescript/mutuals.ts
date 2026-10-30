import { evaluateTrust, mutualsAllows } from "@publicdomainrelay/policy-deno-typescript-shared";
import type { PolicyEvalCtx, PolicyResult, PreFilterInput, TrustPolicy } from "@publicdomainrelay/policy-deno-typescript-shared";

export const BIDDER_MUTUALS_POLICY_NAME = "bidder-mutuals";
export const REQUESTER_MUTUALS_POLICY_NAME = "requester-mutuals";

function decide({ did, selfDid, query }: PreFilterInput): boolean | undefined {
  if (!query) return undefined;
  return mutualsAllows(query, selfDid, did);
}

function evaluateMutuals(ctx: PolicyEvalCtx): Promise<PolicyResult> {
  return evaluateTrust(ctx, "mutuals", mutualsAllows, "not mutual follows");
}

export function createBidderMutualPolicy(): TrustPolicy {
  return {
    kind: "trust",
    name: BIDDER_MUTUALS_POLICY_NAME,
    description: "Only bid on RFPs from a requester whose operator mutually follows the bidder on Bluesky.",
    needsVouchSet: true,
    needsTrustSnapshot: true,
    decide,
    evaluate: evaluateMutuals,
  };
}

export function createRequesterMutualPolicy(): TrustPolicy {
  return {
    kind: "trust",
    name: REQUESTER_MUTUALS_POLICY_NAME,
    description: "Only accept bids from a bidder whose operator mutually follows the requester on Bluesky.",
    needsVouchSet: true,
    needsTrustSnapshot: true,
    decide,
    evaluate: evaluateMutuals,
  };
}
