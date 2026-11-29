package market

import "time"

//go:generate go run ../../lexgen -err ErrInvalidRecord -include computer.socialweb.market.,computer.socialweb.ingress.,computer.socialweb.compute.,computer.socialweb.badgeBlueKeys,network.attested.signature,com.atproto.repo.strongRef -trim computer.socialweb.market.,computer.socialweb.,com.atproto.repo.,network. -name network.attested.signature#signatures=Signatures,computer.socialweb.market.offering#endpoint=Endpoint,computer.socialweb.compute.events.vm.hostKeys#hostKey=HostKey

const (
	StrongRefNSID = "com.atproto.repo.strongRef"

	RFPNSID                = "computer.socialweb.market.rfp"
	BidNSID                = "computer.socialweb.market.bid"
	AcceptNSID             = "computer.socialweb.market.accept"
	ReceiptNSID            = "computer.socialweb.market.receipt"
	EventNSID              = "computer.socialweb.market.event"
	OfferingNSID           = "computer.socialweb.market.offering"
	HeartbeatNSID          = "computer.socialweb.market.heartbeat"
	AssociationNSID        = "computer.socialweb.market.association"
	AssociationRequestNSID = "computer.socialweb.market.associationRequest"
	EndorsementNSID        = "link.ident.endorsement"

	BidsFreeNSID     = "computer.socialweb.market.bids.free"
	BidsX402NSID     = "computer.socialweb.market.bids.x402"
	AcceptsFreeNSID  = "computer.socialweb.market.accepts.free"
	AcceptsX402NSID  = "computer.socialweb.market.accepts.x402"
	ReceiptsFreeNSID = "computer.socialweb.market.receipts.free"
	ReceiptsX402NSID = "computer.socialweb.market.receipts.x402"

	SubmitRFPNSID    = "computer.socialweb.market.submitRfp"
	SubmitBidNSID    = "computer.socialweb.market.submitBid"
	SubmitAcceptNSID = "computer.socialweb.market.submitAccept"
	SubmitEventNSID  = "computer.socialweb.market.submitEvent"

	SubmitRFPLXM    = SubmitRFPNSID
	SubmitBidLXM    = SubmitBidNSID
	SubmitAcceptLXM = SubmitAcceptNSID
	SubmitEventLXM  = SubmitEventNSID

	ComputeVMNSID                = "computer.socialweb.compute.vm"
	ComputeEventsVMDeleteNSID    = "computer.socialweb.compute.events.vm.delete"
	ComputeEventsVMOnNetworkNSID = "computer.socialweb.compute.events.vm.onNetwork"

	ComputeEventsVMSandboxNSID          = "computer.socialweb.compute.events.vm.sandbox"
	ComputeEventsVMStartedNSID          = "computer.socialweb.compute.events.vm.started"
	ComputeEventsVMTerminatedNSID       = "computer.socialweb.compute.events.vm.terminated"
	ComputeEventsVMHostKeysNSID         = "computer.socialweb.compute.events.vm.hostKeys"
	ComputeEventsVMRegisterIdentityNSID = "computer.socialweb.compute.events.vm.registerIdentity"
	ComputeEventsVMMemoryPressureNSID   = "computer.socialweb.compute.events.vm.memoryPressure"
	ComputeEventsVMOOMKilledNSID        = "computer.socialweb.compute.events.vm.oomKilled"

	GuestEventNSIDPrefix                   = "computer.socialweb.compute.events.guest."
	ComputeEventsGuestPublicKeyNSID        = GuestEventNSIDPrefix + "publicKey"
	ComputeEventsGuestSignalWebRTCNSID     = GuestEventNSIDPrefix + "signalWebRTC"
	ComputeEventsGuestSecretsNSID          = GuestEventNSIDPrefix + "secrets"
	ComputeEventsGuestSecretsAppliedNSID   = GuestEventNSIDPrefix + "secretsApplied"
	ComputeEventsGuestSecretsRequestedNSID = GuestEventNSIDPrefix + "secretsRequested"
	ComputeEventsGuestAgentStartNSID       = GuestEventNSIDPrefix + "agentStart"
	ComputeEventsGuestRequesterDIDNSID     = GuestEventNSIDPrefix + "requesterDid"
	ComputeEventsGuestSecretsUpdatedNSID   = GuestEventNSIDPrefix + "secretsUpdated"
	ComputeEventsGuestR2StartNSID          = GuestEventNSIDPrefix + "r2Start"
	ComputeEventsGuestR2ReleaseNSID        = GuestEventNSIDPrefix + "r2Release"
	ComputeEventsGuestR2ReleasedNSID       = GuestEventNSIDPrefix + "r2Released"
	ComputeEventsGuestMemoryPressureNSID   = GuestEventNSIDPrefix + "memoryPressure"
	ComputeEventsGuestOOMKillNSID          = GuestEventNSIDPrefix + "oomKill"
	ComputeEventsGuestImageNSID            = GuestEventNSIDPrefix + "image"
	ComputeGuestSubscribeEventsNSID        = "computer.socialweb.compute.guest.subscribeEvents"

	IngressWebRTCNSID = "computer.socialweb.ingress.webRTC"

	IngressListenNSID = "computer.socialweb.ingress.listen"
	IngressOfferNSID  = "computer.socialweb.ingress.offer"
	IngressAnswerNSID = "computer.socialweb.ingress.answer"

	MarketListenRKey = "market"

	IngressModeListen = "listen"
	IngressModeOffer  = "offer"
	IngressModeAnswer = "answer"

	BadgeBlueKeysNSID = "computer.socialweb.badgeBlueKeys"
	VouchNSID         = "sh.tangled.graph.vouch"
	RelaysNSID        = "computer.socialweb.market.relays"

	AttestedSignatureNSID = "network.attested.signature"
	AttestedProofNSID     = "network.attested.proof"
	AttestedVerifyNSID    = "network.attested.verify"

	DefaultMarketServiceID       = "pdr_temp_market"
	DefaultComputeEventServiceID = "pdr_temp_compute_event"

	HeartbeatRKey = "self"
	OfferingRKey  = "self"
	RelaysRKey    = "self"
)

const (
	HeartbeatInterval = 60 * time.Second
	HeartbeatTTL      = 300 * time.Second
)

var VMTerminatedReasons = []string{
	"guest_poweroff",
	"vmm_exited",
	"oom",
	"host_reboot",
	"identity_mismatch",
	"deleted_on_request",
	"expired",
	"image_refused",
}

var VMHostKeyTypes = []string{
	"ssh-ed25519",
	"ecdsa-sha2-nistp256",
	"ssh-rsa",
}
