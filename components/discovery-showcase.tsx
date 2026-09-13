"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

type DiscoveryOffer = {
  offer_id: string;
  image: string;
  name: string;
  percent: number;
  suburb: string;
  start: string;
  end: string;
  discoveryState: {
    key: string;
    label: string;
    detail: string;
    ctaMode: string;
  };
};

type DiscoveryShowcaseProps = {
  offers: DiscoveryOffer[];
  selectedOfferId: string;
  onSelectOffer: (offerId: string) => void;
  onOpenOffer: (offer: DiscoveryOffer) => void;
  images: Record<string, string>;
};

const TRANSITION_MS = 300;

function imageSource(image: string, images: Record<string, string>) {
  return image.startsWith("data:image/") ? image : (images[image] ?? images.pizza);
}

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;

    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  return reduced;
}

export function DiscoveryShowcase({
  offers,
  selectedOfferId,
  onSelectOffer,
  onOpenOffer,
  images,
}: DiscoveryShowcaseProps) {
  const prefersReducedMotion = usePrefersReducedMotion();
  const showcaseRef = useRef<HTMLDivElement | null>(null);
  const touchStartXRef = useRef<number | null>(null);
  const timeoutRef = useRef<number | null>(null);
  const transitionTokenRef = useRef(0);
  const currentOfferRef = useRef<DiscoveryOffer | null>(selectedOfferId ? offers.find((offer) => offer.offer_id === selectedOfferId) ?? null : null);
  const selectedIndex = Math.max(0, offers.findIndex((offer) => offer.offer_id === selectedOfferId));
  const selectedOffer = offers[selectedIndex] ?? null;
  const [transitionState, setTransitionState] = useState<{
    currentOffer: DiscoveryOffer | null;
    outgoingOffer: DiscoveryOffer | null;
    transitioning: boolean;
  }>({
    currentOffer: selectedOffer,
    outgoingOffer: null,
    transitioning: false,
  });

  function clearTransitionTimer() {
    if (timeoutRef.current) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    transitionTokenRef.current += 1;
  }

  useEffect(() => {
    return () => {
      clearTransitionTimer();
    };
  }, []);

  useEffect(() => {
    if (!selectedOffer) {
      clearTransitionTimer();
      currentOfferRef.current = null;
      setTransitionState({
        currentOffer: null,
        outgoingOffer: null,
        transitioning: false,
      });
      return;
    }

    if (prefersReducedMotion) {
      clearTransitionTimer();
      currentOfferRef.current = selectedOffer;
      setTransitionState({
        currentOffer: selectedOffer,
        outgoingOffer: null,
        transitioning: false,
      });
      return;
    }

    const currentOffer = currentOfferRef.current;

    if (!currentOffer) {
      currentOfferRef.current = selectedOffer;
      setTransitionState({
        currentOffer: selectedOffer,
        outgoingOffer: null,
        transitioning: false,
      });
      return;
    }

    if (currentOffer.offer_id === selectedOffer.offer_id) {
      currentOfferRef.current = selectedOffer;
      setTransitionState((state) => ({
        currentOffer: selectedOffer,
        outgoingOffer: state.outgoingOffer,
        transitioning: state.transitioning,
      }));
      return;
    }

    clearTransitionTimer();
    currentOfferRef.current = selectedOffer;
    const token = transitionTokenRef.current;
    setTransitionState({
      currentOffer: selectedOffer,
      outgoingOffer: currentOffer,
      transitioning: true,
    });
    timeoutRef.current = window.setTimeout(() => {
      if (transitionTokenRef.current !== token) return;
      setTransitionState((latest) => ({
        currentOffer: latest.currentOffer,
        outgoingOffer: null,
        transitioning: false,
      }));
      timeoutRef.current = null;
    }, TRANSITION_MS);
  }, [prefersReducedMotion, selectedOffer]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const visibleOffer = transitionState.currentOffer;
  const leavingOffer = transitionState.outgoingOffer;
  const transitioning = transitionState.transitioning;

  function shiftSelection(direction: -1 | 1) {
    if (offers.length <= 1) return;
    const nextIndex = (selectedIndex + direction + offers.length) % offers.length;
    onSelectOffer(offers[nextIndex].offer_id);
  }

  function resetPointerMotion() {
    if (!showcaseRef.current) return;
    showcaseRef.current.style.setProperty("--showcase-pointer-x", "0px");
    showcaseRef.current.style.setProperty("--showcase-pointer-y", "0px");
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    if (prefersReducedMotion || event.pointerType !== "mouse" || !showcaseRef.current) return;
    const bounds = showcaseRef.current.getBoundingClientRect();
    const offsetX = ((event.clientX - bounds.left) / bounds.width - 0.5) * 12;
    const offsetY = ((event.clientY - bounds.top) / bounds.height - 0.5) * 12;
    showcaseRef.current.style.setProperty("--showcase-pointer-x", `${offsetX.toFixed(2)}px`);
    showcaseRef.current.style.setProperty("--showcase-pointer-y", `${offsetY.toFixed(2)}px`);
  }

  if (!offers.length || !selectedOffer || !visibleOffer) return null;

  return (
    <section
      ref={showcaseRef}
      className="discovery-showcase"
      aria-label="Featured restaurant offers"
      tabIndex={0}
      onKeyDown={(event) => {
        if (event.key === "ArrowLeft") {
          event.preventDefault();
          shiftSelection(-1);
        }
        if (event.key === "ArrowRight") {
          event.preventDefault();
          shiftSelection(1);
        }
      }}
      onPointerMove={handlePointerMove}
      onPointerLeave={resetPointerMotion}
      onTouchStart={(event) => {
        touchStartXRef.current = event.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(event) => {
        const startX = touchStartXRef.current;
        const endX = event.changedTouches[0]?.clientX ?? null;
        touchStartXRef.current = null;
        if (startX == null || endX == null) return;
        const deltaX = endX - startX;
        if (Math.abs(deltaX) < 40) return;
        shiftSelection(deltaX > 0 ? -1 : 1);
      }}
    >
      <div className="showcase-frame">
        {leavingOffer ? <ShowcaseImage offer={leavingOffer} images={images} state="leaving" /> : null}
        <ShowcaseImage offer={visibleOffer} images={images} state={transitioning ? "entering" : "current"} />

        <div className="showcase-topline">
          <span className="showcase-position">
            {selectedIndex + 1} of {offers.length}
          </span>
          <div className="showcase-controls">
            <button
              type="button"
              className="showcase-nav"
              onClick={() => shiftSelection(-1)}
              aria-label="Previous offer"
              disabled={offers.length <= 1}
            >
              <ChevronLeft size={18} />
            </button>
            <button
              type="button"
              className="showcase-nav"
              onClick={() => shiftSelection(1)}
              aria-label="Next offer"
              disabled={offers.length <= 1}
            >
              <ChevronRight size={18} />
            </button>
          </div>
        </div>

        <div className="showcase-overlay-stack">
          {leavingOffer ? (
            <ShowcaseOverlay offer={leavingOffer} onOpenOffer={onOpenOffer} state="leaving" interactive={false} />
          ) : null}
          <ShowcaseOverlay
            offer={visibleOffer}
            onOpenOffer={onOpenOffer}
            state={transitioning ? "entering" : "current"}
            interactive
          />
        </div>
      </div>

      {offers.length > 1 ? (
        <div className="showcase-thumbnails" aria-label="Choose a featured restaurant offer">
          {offers.map((offer, index) => {
            const selected = offer.offer_id === selectedOfferId;
            return (
              <button
                key={offer.offer_id}
                type="button"
                aria-pressed={selected}
                className={selected ? "showcase-thumb active" : "showcase-thumb"}
                onClick={() => onSelectOffer(offer.offer_id)}
              >
                <img src={imageSource(offer.image, images)} alt="" aria-hidden="true" />
                <span>
                  {offer.name}
                  <small>
                    {index + 1}. {offer.percent}% off
                  </small>
                </span>
              </button>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}

function ShowcaseImage({
  offer,
  images,
  state,
}: {
  offer: DiscoveryOffer;
  images: Record<string, string>;
  state: string;
}) {
  return (
    <div className={`showcase-image-layer ${state}`} aria-hidden="true">
      <img src={imageSource(offer.image, images)} alt="" />
    </div>
  );
}

function ShowcaseOverlay({
  offer,
  onOpenOffer,
  state,
  interactive,
}: {
  offer: DiscoveryOffer;
  onOpenOffer: (offer: DiscoveryOffer) => void;
  state: string;
  interactive: boolean;
}) {
  return (
    <div
      className={`showcase-overlay ${state}`}
      aria-hidden={interactive ? undefined : true}
      style={interactive ? undefined : { pointerEvents: "none" }}
    >
      <div className="showcase-copy">
        <span className={`pill offer-pill ${offer.discoveryState.key}`}>{offer.discoveryState.label}</span>
        <h2>{offer.name}</h2>
        <p>
          <strong>{offer.percent}% off food</strong> - {offer.suburb}
        </p>
        {offer.discoveryState.key !== "available" ? <p>{offer.discoveryState.detail}</p> : null}
        <small>
          {new Date(offer.start).toLocaleString("en-AU", {
            timeZone: "Australia/Melbourne",
            month: "short",
            day: "numeric",
            hour: "numeric",
            minute: "2-digit",
          })}{" "}
          -{" "}
          {new Date(offer.end).toLocaleString("en-AU", {
            timeZone: "Australia/Melbourne",
            month: "short",
            day: "numeric",
            hour: "numeric",
            minute: "2-digit",
          })}
        </small>
      </div>
      {interactive ? (
        <button type="button" className="primary small showcase-action" onClick={() => onOpenOffer(offer)}>
          {offer.discoveryState.ctaMode === "claims" ? "View my offer" : "View details"}
        </button>
      ) : null}
    </div>
  );
}
