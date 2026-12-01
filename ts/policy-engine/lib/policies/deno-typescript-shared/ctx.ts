/**
 * PolicyEvalCtxImpl — a standalone, self-contained implementation of the
 * `PolicyEvalCtx` shape that a TrustPolicy.evaluate() / WorkPolicy.evaluate()
 * receives. All host-brokered capabilities are implemented against live
 * ATProto network data, the same way the sandbox host bridge does:
 *
 *   resolve(ref)            → com.atproto.repo.getRecord on the strongRef uri
 *   resolveOperatorDid(did) -> the host trust snapshot only (rejects without one)
 *   getVouchedDids(did)     -> the host trust snapshot only (rejects without one)
 *
 * There is no single `service`: the PDS for every repo is derived from the DID
 * via the PLC directory (`IdResolver` + `getPdsEndpoint`, mirroring
 * atproto-market's `listRecordsPublic`), and public reads are plain HTTP
 * fetches — no auth needed. Every method stays overridable (pass
 * resolve/resolveOperatorDid/getVouchedDids in the constructor) so
 * offline/unit scenarios can still inject plain data.
 *
 * `createPolicyCtx` is the record-centric entrypoint: it takes the market
 * records the caller has at its stage (`rfp`/`bid`/`accept`, each optional),
 * hydrates any missing record bodies over the network (cached under their
 * strongRef), and derives `subjectDid` / `rootRequesterDid` / `demand` /
 * `offer` from which records are present.
 */

import { getPdsEndpoint } from "@atproto/common-web";
import { IdResolver } from "@atproto/identity";
import {
  recordCacheKey,
  RECORD_VALUE_FILE,
  type CacheStore,
} from "./cache.ts";
import { splitAtUri } from "./constants.ts";
import type {
  Policy,
  PolicyArgs,
  PolicyEvalCtx,
  PolicyPerspective,
  PolicyRecord,
  PolicyResult,
  StrongRef,
} from "./types.ts";

export interface PolicyEvalCtxImplOpts {
  policyName?: string;
  args?: PolicyArgs;
  perspective?: PolicyPerspective;
  selfDid: string;
  /** Explicit overrides — normally derived from the records by createPolicyCtx. */
  subjectDid?: string;
  rootRequesterDid?: string;
  counterpartyDid?: string;
  policyRef?: StrongRef;
  demand?: PolicyEvalCtx["demand"];
  offer?: PolicyEvalCtx["offer"];
  /** The market records present at this stage (each optional). */
  rfp?: PolicyRecord;
  bid?: PolicyRecord;
  accept?: PolicyRecord;
  /** Cache store for record resolutions (rec/<uri>/<cid>) and verdict memoization. */
  store?: CacheStore;
  /** PLC directory URL for DID→PDS resolution. Default: https://plc.directory. */
  plcUrl?: string;
  /** Override resolve entirely. Default: getRecord against the repo's PDS, cached. */
  resolve?: (ref: StrongRef) => Promise<Record<string, unknown>>;
  /** The host trust snapshot's operator lookup. Default: rejects. */
  resolveOperatorDid?: (did: string) => Promise<string | null>;
  /** The host trust snapshot's vouch lookup. Default: rejects. */
  getVouchedDids?: (did: string) => Promise<Set<string>>;
  /** The host trust snapshot's follow lookup. Default: no follows. */
  getFollowedDids?: (did: string) => Promise<Set<string>>;
  /** Override the default structured logger. */
  log?: (level: string, msg: string, meta?: Record<string, unknown>) => void;
}

function noTrustSnapshot(did: string): Promise<never> {
  return Promise.reject(new Error(`no trust snapshot is seeded for ${did}: operator and vouch lookups come only from the host snapshot`));
}

export class PolicyEvalCtxImpl implements PolicyEvalCtx {
  readonly policyName: string;
  readonly args: PolicyArgs;
  readonly perspective: PolicyPerspective;
  readonly selfDid: string;
  readonly counterpartyDid: string;
  readonly subjectDid: string;
  readonly rootRequesterDid: string;
  readonly policyRef?: StrongRef;
  readonly demand?: PolicyEvalCtx["demand"];
  readonly offer?: PolicyEvalCtx["offer"];
  readonly rfp?: PolicyRecord;
  readonly bid?: PolicyRecord;
  readonly accept?: PolicyRecord;

  readonly #resolver: IdResolver;
  readonly #store: CacheStore | undefined;
  readonly #resolve: (ref: StrongRef) => Promise<Record<string, unknown>>;
  readonly #resolveOperatorDid: (did: string) => Promise<string | null>;
  readonly #getVouchedDids: (did: string) => Promise<Set<string>>;
  readonly #getFollowedDids: (did: string) => Promise<Set<string>>;
  readonly #log: ((level: string, msg: string, meta?: Record<string, unknown>) => void) | undefined;

  constructor(opts: PolicyEvalCtxImplOpts) {
    const self = opts.selfDid;
    this.policyName = opts.policyName ?? "unset";
    this.args = opts.args ?? {};
    this.perspective = opts.perspective ?? "requester";
    this.selfDid = self;
    this.subjectDid = opts.subjectDid ?? "";
    this.counterpartyDid = opts.counterpartyDid ?? opts.subjectDid ?? self;
    this.rootRequesterDid = opts.rootRequesterDid ?? "";
    this.policyRef = opts.policyRef;
    this.demand = opts.demand;
    this.offer = opts.offer;
    this.rfp = opts.rfp;
    this.bid = opts.bid;
    this.accept = opts.accept;

    this.#resolver = new IdResolver({ plcUrl: opts.plcUrl ?? "https://plc.directory" });
    this.#store = opts.store;
    this.#log = opts.log;

    this.#resolve = opts.resolve ?? ((ref) => this.#resolveCached(ref));
    this.#resolveOperatorDid = opts.resolveOperatorDid ?? noTrustSnapshot;
    this.#getVouchedDids = opts.getVouchedDids ?? noTrustSnapshot;
    this.#getFollowedDids = opts.getFollowedDids ?? (() => Promise.resolve(new Set<string>()));
  }

  /** Satisfies PolicyEvalCtx.resolve — getRecord on the strongRef, cached under rec/<uri>/<cid> when a store is present. */
  async resolve(ref: StrongRef): Promise<Record<string, unknown>> {
    return this.#resolve(ref);
  }

  /** Satisfies PolicyEvalCtx.resolveOperatorDid from the injected snapshot. */
  async resolveOperatorDid(did: string): Promise<string | null> {
    return this.#resolveOperatorDid(did);
  }

  /** Satisfies PolicyEvalCtx.getVouchedDids from the injected snapshot. */
  async getVouchedDids(did: string): Promise<Set<string>> {
    return this.#getVouchedDids(did);
  }

  /** Satisfies PolicyEvalCtx.getFollowedDids from the injected snapshot (empty when the host read no follows). */
  async getFollowedDids(did: string): Promise<Set<string>> {
    return this.#getFollowedDids(did);
  }

  /** Satisfies PolicyEvalCtx.log — JSON structured, always stderr so callers
   * (the raw-deno CLI, the gha-lite actions) keep stdout for their machine
   * readable output. In the gha-lite net-only worker console.* are shimmed to
   * the same channel, so the distinction is harmless there. */
  log(level: string, msg: string, meta?: Record<string, unknown>): void {
    this.#emit(level, msg, meta);
  }

  /** Run any policy factory (the sibling ${policyName}.ts files) against this ctx. */
  async evaluate(policy: Policy): Promise<PolicyResult> {
    return policy.evaluate(this);
  }

  /** Route through the injected logger when present, else JSON-stderr. */
  #emit(level: string, msg: string, meta?: Record<string, unknown>): void {
    if (this.#log) {
      this.#log(level, msg, meta);
      return;
    }
    const line = JSON.stringify({ ts: new Date().toISOString(), level, msg, ...(meta ?? {}) });
    console.error(line);
  }

  // ── Live ATProto reads (plain HTTP, DID→PDS resolved per repo) ────────────

  /** Resolve a DID to its PDS service endpoint via the PLC directory. */
  async #pdsFor(did: string): Promise<string> {
    const doc = await this.#resolver.did.resolve(did);
    const pds = doc ? getPdsEndpoint(doc) : undefined;
    if (!pds) throw new Error(`no PDS endpoint for ${did}`);
    return pds;
  }

  /** getRecord against the repo's PDS, memoized in the store under rec/<uri>/<cid>. */
  async #resolveCached(ref: StrongRef): Promise<Record<string, unknown>> {
    const store = this.#store;
    if (store) {
      const key = recordCacheKey(ref);
      const entry = store.get(key);
      const file = entry?.[RECORD_VALUE_FILE];
      if (file) {
        try {
          return JSON.parse(file.data) as Record<string, unknown>;
        } catch {
          // corrupt — refetch
        }
      }
      const value = await this.#getRecord(ref);
      store.set(key, { [RECORD_VALUE_FILE]: { data: JSON.stringify(value), encoding: "text" } });
      return value;
    }
    return this.#getRecord(ref);
  }

  /** com.atproto.repo.getRecord via the repo's PDS. */
  async #getRecord(ref: StrongRef): Promise<Record<string, unknown>> {
    const { repo, collection, rkey } = splitAtUri(ref.uri);
    const pds = await this.#pdsFor(repo);
    const url = new URL(`${pds}/xrpc/com.atproto.repo.getRecord`);
    url.searchParams.set("repo", repo);
    url.searchParams.set("collection", collection);
    url.searchParams.set("rkey", rkey);
    const res = await fetch(url);
    if (!res.ok) throw new Error(`getRecord ${ref.uri} failed: ${res.status}`);
    const data = await res.json() as { value?: unknown };
    return (data.value ?? {}) as Record<string, unknown>;
  }

  toJSON(): Record<string, unknown> {
    return {
      policyName: this.policyName,
      args: this.args,
      perspective: this.perspective,
      selfDid: this.selfDid,
      counterpartyDid: this.counterpartyDid,
      subjectDid: this.subjectDid,
      rootRequesterDid: this.rootRequesterDid,
      policyRef: this.policyRef,
      demand: this.demand,
      offer: this.offer,
      rfp: this.rfp,
      bid: this.bid,
      accept: this.accept,
    };
  }
}

// ── Record-centric factory ───────────────────────────────────────────────────

export interface CreatePolicyCtxInput {
  policyName?: string;
  args?: PolicyArgs;
  perspective: PolicyPerspective;
  /** The evaluator's own DID — the one thing no market record names. */
  selfDid: string;
  /** Explicit subject DID override — wins over record derivation. Set when the
   *  caller knows the counterparty being evaluated but no record names it
   *  (e.g. the bidder evaluating an RFP's policy before any bid exists). */
  subjectDid?: string;
  /** Explicit root requester DID override — wins over record derivation. */
  rootRequesterDid?: string;
  /** Explicit counterparty DID override — defaults to subjectDid. */
  counterpartyDid?: string;
  /** The market records present at this stage (each optional). */
  rfp?: PolicyRecord | null;
  bid?: PolicyRecord | null;
  accept?: PolicyRecord | null;
  policyRef?: StrongRef;
  /** Cache store for record resolutions + verdict memoization. */
  store?: CacheStore;
  /** PLC directory URL for DID→PDS resolution. Default: https://plc.directory. */
  plcUrl?: string;
  resolve?: (ref: StrongRef) => Promise<Record<string, unknown>>;
  resolveOperatorDid?: (did: string) => Promise<string | null>;
  getVouchedDids?: (did: string) => Promise<Set<string>>;
  getFollowedDids?: (did: string) => Promise<Set<string>>;
  log?: (level: string, msg: string, meta?: Record<string, unknown>) => void;
}

function authorOf(r: { uri: string } | undefined): string {
  return r ? splitAtUri(r.uri).repo : "";
}

/** The counterparty being evaluated: the bidder on the requester side, the requester on the bidder side. */
function deriveSubject(
  perspective: PolicyPerspective,
  rfp?: PolicyRecord,
  bid?: PolicyRecord,
  accept?: PolicyRecord,
): string {
  if (perspective === "requester") return authorOf(bid);
  return authorOf(rfp ?? accept);
}

function deriveRootRequester(perspective: PolicyPerspective, selfDid: string, subjectDid: string): string {
  return perspective === "requester" ? selfDid : subjectDid;
}

/** The bidder-side workload, from the RFP record's payload strongRef. */
function deriveDemand(rfp?: PolicyRecord): PolicyEvalCtx["demand"] {
  if (!rfp) return undefined;
  const payload = rfp.value?.payload as StrongRef | undefined;
  if (!payload || !payload.uri || !payload.cid) return undefined;
  return {
    rfpRef: { uri: rfp.uri, cid: rfp.cid },
    payloadRef: payload,
    payloadNsid: splitAtUri(payload.uri).collection,
    payload: rfp.payload,
  };
}

/** The requester-side bid, from the bid record's payload strongRef. */
function deriveOffer(bid?: PolicyRecord): PolicyEvalCtx["offer"] {
  if (!bid) return undefined;
  const payload = bid.value?.payload as StrongRef | undefined;
  if (!payload || !payload.uri || !payload.cid) return undefined;
  return {
    bidRef: { uri: bid.uri, cid: bid.cid },
    payloadRef: payload,
    payloadNsid: splitAtUri(payload.uri).collection,
    payload: bid.payload,
  };
}

/**
 * Build a PolicyEvalCtx from the records present at the caller's stage.
 * Hydrates any record without a `value` over the network (cached under its
 * strongRef when a store is supplied), then derives subjectDid /
 * rootRequesterDid / demand / offer from which records exist.
 */
export async function createPolicyCtx(input: CreatePolicyCtxInput): Promise<PolicyEvalCtxImpl> {
  // A scratch impl provides the (caching) resolve used to hydrate records.
  const scratch = new PolicyEvalCtxImpl({
    policyName: input.policyName,
    args: input.args,
    perspective: input.perspective,
    selfDid: input.selfDid,
    plcUrl: input.plcUrl,
    store: input.store,
    resolve: input.resolve,
    resolveOperatorDid: input.resolveOperatorDid,
    getVouchedDids: input.getVouchedDids,
    getFollowedDids: input.getFollowedDids,
    log: input.log,
  });

  // Best-effort hydration: a record whose value cannot be resolved (offline
  // test envs, unreachable PDS) stays {uri,cid} rather than crashing the
  // evaluation. subject/root/demand are derived from whatever is present.
  const hydrate = async (r?: PolicyRecord | null): Promise<PolicyRecord | undefined> => {
    if (!r) return undefined;
    if (r.value) return r;
    try {
      return { ...r, value: await scratch.resolve({ uri: r.uri, cid: r.cid }) };
    } catch {
      return r;
    }
  };
  const rfp = await hydrate(input.rfp);
  const bid = await hydrate(input.bid);
  const accept = await hydrate(input.accept);

  const subjectDid = input.subjectDid ?? deriveSubject(input.perspective, rfp, bid, accept);
  const rootRequesterDid = input.rootRequesterDid ?? deriveRootRequester(input.perspective, input.selfDid, subjectDid);

  return new PolicyEvalCtxImpl({
    policyName: input.policyName,
    args: input.args,
    perspective: input.perspective,
    selfDid: input.selfDid,
    subjectDid,
    rootRequesterDid,
    counterpartyDid: input.counterpartyDid ?? subjectDid,
    policyRef: input.policyRef,
    demand: deriveDemand(rfp),
    offer: deriveOffer(bid),
    rfp,
    bid,
    accept,
    plcUrl: input.plcUrl,
    store: input.store,
    resolve: input.resolve,
    resolveOperatorDid: input.resolveOperatorDid,
    getVouchedDids: input.getVouchedDids,
    getFollowedDids: input.getFollowedDids,
    log: input.log,
  });
}
