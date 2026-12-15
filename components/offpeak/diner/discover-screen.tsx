/* eslint-disable @typescript-eslint/no-explicit-any */
import { ArrowRight, ArrowUpRight, Clock, Dot, Gift, MapPin, Search } from "lucide-react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DiscoveryShowcase } from "@/components/discovery-showcase";
import { date, imageSource, images } from "../shared";
import type { Discovery, ServiceWindow } from "./use-discovery";

type DiscoverScreenProps = {
  discovery: Discovery;
  loading: boolean;
  role?: string;
  open: (modal: any) => void;
  navigate: (view: string) => void;
  go: (view: string) => void;
};

/** The public offer catalogue: search, filters, the featured carousel and the offer grid. */
export function DiscoverScreen({ discovery, loading, role, open, navigate, go }: DiscoverScreenProps) {
  const {
    query,
    setQuery,
    cuisine,
    setCuisine,
    serviceWindow,
    setServiceWindow,
    filterMotionTick,
    setFilterMotionTick,
    showTimeHelp,
    setShowTimeHelp,
    setSelectedOfferId,
    clearFilters,
    discoveryResults,
    featuredOffers,
    resolvedSelectedOfferId,
    selectedOffer,
  } = discovery;

  return (
    <>
      <section className="discovery-stage">
        <div className="discovery-copy">
          <div className="discovery-title-row">
            <div>
              <p className="eyebrow">MELBOURNE AFTER HOURS</p>
              <h1>Good food. Better after hours.</h1>
              <p className="discovery-intro">Find Melbourne dining offers outside the rush.</p>
            </div>
            <div className="discovery-meta">
              <span className="discovery-time-label">Melbourne time</span>
              <button
                type="button"
                className="time-help-button"
                aria-expanded={showTimeHelp}
                aria-controls="discover-time-help"
                onClick={() => setShowTimeHelp((current) => !current)}
              >
                What do these filters mean?
              </button>
            </div>
          </div>

          <div className="searchbar">
            <Search size={21} />
            <input
              aria-label="Search restaurants"
              placeholder="A cuisine, a neighbourhood, a craving..."
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            <span className="search-location">
              <MapPin size={16} /> Melbourne
            </span>
          </div>

          <div className="discovery-filter-stack">
            <div className="filter-group">
              <span className="filter-label">Cuisine</span>
              <Tabs
                value={cuisine}
                onValueChange={(value) => {
                  setCuisine(value);
                  setFilterMotionTick((current) => current + 1);
                }}
              >
                <TabsList className="cuisine-list">
                  {["All food", "Italian", "Indian", "Asian"].map((item) => (
                    <TabsTrigger key={item} value={item}>
                      {item}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>
            </div>
            <div className="filter-group">
              <span className="filter-label">Timing</span>
              <Tabs
                value={serviceWindow}
                onValueChange={(value) => {
                  setServiceWindow(value as ServiceWindow);
                  setFilterMotionTick((current) => current + 1);
                }}
              >
                <TabsList className="cuisine-list service-window-list">
                  <TabsTrigger value="all">All windows</TabsTrigger>
                  <TabsTrigger value="available-now">Available now</TabsTrigger>
                  <TabsTrigger value="later-today">Later today</TabsTrigger>
                </TabsList>
              </Tabs>
            </div>
          </div>

          {showTimeHelp ? (
            <p id="discover-time-help" className="muted discovery-filter-note">
              Available now means the dining window is already open. Later today means it begins later on the
              same Melbourne calendar day.
            </p>
          ) : null}
        </div>

        {selectedOffer ? (
          <DiscoveryShowcase
            offers={featuredOffers}
            selectedOfferId={resolvedSelectedOfferId}
            onSelectOffer={setSelectedOfferId}
            onOpenOffer={(offer) => open({ type: "offer", offer })}
            images={images}
          />
        ) : (
          <div className="featured-offer-empty">
            <p className="eyebrow">Discover</p>
            <h2>No matching offers right now</h2>
            <p className="muted">Try another cuisine, adjust the timing filter, or check back a little later.</p>
            <button
              className="secondary small"
              onClick={clearFilters}
            >
              Clear filters
            </button>
          </div>
        )}
      </section>

      <div className="section-heading discovery-results-heading">
        <div>
          <h2>Melbourne dining windows</h2>
          <p className="muted">Real offer windows, real remaining claim counts, and state cues driven by live data.</p>
        </div>
        <span className="muted">{discoveryResults.length} matching offers</span>
      </div>

      {loading ? (
        <div className="empty-state">Finding your next table...</div>
      ) : discoveryResults.length ? (
        <div className="restaurant-grid">
          {discoveryResults.map((restaurant: any) => (
            <article
              className="restaurant-card"
              key={restaurant.offer_id}
              data-filter-motion={filterMotionTick % 2 === 0 ? "even" : "odd"}
            >
              <button
                className="photo-button"
                onClick={() => open({ type: "offer", offer: restaurant })}
                aria-label={`View ${restaurant.name}`}
              >
                <img
                  src={imageSource(restaurant.image)}
                  alt={`${restaurant.cuisine} food at demo restaurant ${restaurant.name}`}
                  onError={(event) => {
                    event.currentTarget.style.display = "none";
                  }}
                />
                <span className="discount">
                  {restaurant.percent}% <small>off food</small>
                </span>
                <span className="photo-label">{restaurant.cuisine}</span>
              </button>
              <div className="card-body">
                <div className="row">
                  <div>
                    <h3>{restaurant.name}</h3>
                    <p className="muted location">
                      <MapPin size={14} />
                      {restaurant.suburb} <Dot size={14} /> {restaurant.cuisine}
                    </p>
                  </div>
                  <span className={`pill offer-pill ${restaurant.discoveryState.key}`}>
                    {restaurant.discoveryState.label}
                  </span>
                </div>
                <p className="card-description">{restaurant.description}</p>
                <div className="offer-meta-grid compact">
                  <div className="time-line">
                    <Clock size={15} />
                    <span>
                      {date(restaurant.start)} - {date(restaurant.end)}
                      <small>Melbourne time</small>
                    </span>
                  </div>
                </div>
                <div className="card-bottom card-action-row">
                  <div>
                    <span>{restaurant.discoveryState.detail}</span>
                  </div>
                  {restaurant.discoveryState.ctaMode === "claims" ? (
                    <button className="card-action" onClick={() => navigate("claims")}>
                      View my offer <ArrowRight size={16} />
                    </button>
                  ) : (
                    <button className="card-action" onClick={() => open({ type: "offer", offer: restaurant })}>
                      View details <ArrowRight size={16} />
                    </button>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="empty-state">
          <Search />
          <h3>No matching offers</h3>
          <p>Try a different cuisine or search, or check back for fresh offers.</p>
          <button
            className="secondary"
            onClick={clearFilters}
          >
            Clear filters
          </button>
        </div>
      )}

      {!role || role === "diner" ? (
        <section className="loyalty-banner spotlight-panel page-reveal">
          <div className="reward-icon">
            <Gift size={28} />
          </div>
          <div>
            <h3>Your appetite has its rewards.</h3>
            <p>Earn 1 point per $1 spent. Turn 500 points into $10 dining credit.</p>
          </div>
          <button onClick={() => go("wallet")}>
            Explore rewards <ArrowUpRight size={18} />
          </button>
        </section>
      ) : null}

      <p className="demo-note">Hackathon prototype · Sample restaurants · Simulated verification and payments</p>
    </>
  );
}
