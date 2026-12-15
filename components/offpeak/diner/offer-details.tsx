/* eslint-disable @typescript-eslint/no-explicit-any */
import { Check, MapPin } from "lucide-react";
import { date, discoverOfferState, imageSource } from "../shared";

type OfferDetailsProps = {
  offer: any;
  user: any;
  role?: string;
  nowMs: number;
  dinerClaimsByOfferId: Map<any, any>;
  claimSuccessOfferId: string;
  setClaimSuccessOfferId: (id: string) => void;
  busy: boolean;
  act: (action: string, payload?: any, close?: boolean) => Promise<any>;
  open: (modal: any) => void;
  closeModal: () => void;
  navigate: (view: string) => void;
};

/** One offer's details and its claim button, shown in the app dialog. */
export function OfferDetails({
  offer,
  user,
  role,
  nowMs,
  dinerClaimsByOfferId,
  claimSuccessOfferId,
  setClaimSuccessOfferId,
  busy,
  act,
  open,
  closeModal,
  navigate,
}: OfferDetailsProps) {
  const modalOfferState = discoverOfferState(
    offer,
    nowMs,
    role === "diner" ? dinerClaimsByOfferId.get(offer.offer_id) : undefined,
    role,
  );
  const claimJustSucceeded = claimSuccessOfferId === offer.offer_id && modalOfferState?.ctaMode === "claims";

  return (
      <>
        <div className="offer-modal-image">
          <img src={imageSource(offer.image)} alt={`${offer.cuisine} dining`} />
          <span className="discount">
            {offer.percent}% <small>off food</small>
          </span>
        </div>
        <p>{offer.description}</p>
        <p className="location">
          <MapPin size={16} />
          {offer.address}
        </p>
        <p>
          <strong>Dining window</strong>
          <br />
          {date(offer.start)} - {date(offer.end)} (Melbourne)
        </p>
        <p className="notice">{offer.terms}</p>
        {role && role !== "diner" && modalOfferState?.key === "restricted" ? (
          <p className="notice subtle">
            Claiming is available only to diner accounts. You can review the offer details here without changing
            your current session.
          </p>
        ) : null}
        {claimJustSucceeded ? (
          <div className="success claim-success-panel">
            <Check size={18} />
            <div>
              <strong>Offer claimed.</strong>
              <p className="muted">Your claim code is ready in My offers.</p>
            </div>
          </div>
        ) : null}
        <p className="muted">{modalOfferState?.detail}</p>
        <button
          className="primary full"
          disabled={busy || (!modalOfferState || (modalOfferState.ctaMode !== "claims" && !modalOfferState.claimable))}
          onClick={async () => {
            const state = modalOfferState;
            if (!state) return;
            if (state.ctaMode === "claims") {
              closeModal();
              navigate("claims");
              return;
            }
            if (!user) {
              open({ type: "login" });
              return;
            }
            if (await act("claim", { id: offer.offer_id }, false)) {
              setClaimSuccessOfferId(offer.offer_id);
            }
          }}
        >
          {modalOfferState?.ctaMode === "claims"
            ? modalOfferState.cta
            : !modalOfferState?.claimable
              ? modalOfferState?.label
              : `Claim ${offer.percent}% off`}
        </button>
        {claimJustSucceeded ? (
          <button
            className="secondary full"
            onClick={() => {
              closeModal();
              navigate("claims");
            }}
          >
            View my offer
          </button>
        ) : null}
      </>
  );
}
