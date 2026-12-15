/* eslint-disable @typescript-eslint/no-explicit-any */
import type { Dispatch, SetStateAction } from "react";
import { toast } from "sonner";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { localDateTimeToUtcIso } from "@/lib/offer-time";
import { DEFAULT_OFFER_TERMS } from "../shared";

export type OfferForm = {
  restaurantId: string;
  percent: string;
  capacity: string;
  start: string;
  end: string;
  terms: string;
  image: string;
};

export const initialOfferForm: OfferForm = {
  restaurantId: "",
  percent: "30",
  capacity: "10",
  start: "",
  end: "",
  terms: DEFAULT_OFFER_TERMS,
  image: "",
};

type PublishOfferDrawerProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  managed: any[];
  offerForm: OfferForm;
  setOfferForm: Dispatch<SetStateAction<OfferForm>>;
  busy: boolean;
  act: (action: string, payload?: any, close?: boolean) => Promise<any>;
};

/** Side drawer where a restaurant reviews and publishes a new offer. */
export function PublishOfferDrawer({
  open,
  onOpenChange,
  managed,
  offerForm,
  setOfferForm,
  busy,
  act,
}: PublishOfferDrawerProps) {
  const approvedRestaurants = managed.filter((restaurant: any) => restaurant.status === "approved");
  const currentOfferRestaurantId =
    offerForm.restaurantId || (approvedRestaurants.length === 1 ? approvedRestaurants[0].id : "");

  async function submitOffer(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      const payload = {
        ...offerForm,
        restaurantId: currentOfferRestaurantId,
        percent: Number(offerForm.percent),
        capacity: Number(offerForm.capacity),
        start: localDateTimeToUtcIso(offerForm.start),
        end: localDateTimeToUtcIso(offerForm.end),
      };
      const created = await act("createOffer", payload, false);
      if (!created) return;
      setOfferForm({
        ...offerForm,
        start: "",
        end: "",
        terms: DEFAULT_OFFER_TERMS,
        image: "",
      });
    } catch (caught) {
      toast.error((caught as Error).message);
    }
  }

  function offerInput(
    label: string,
    key: keyof typeof offerForm,
    type = "text",
    placeholder = "",
    required = true,
  ) {
    return (
      <label className="field">
        <span>{label}</span>
        <input
          type={type}
          step={type === "number" ? "any" : undefined}
          value={offerForm[key]}
          placeholder={placeholder}
          required={required}
          onChange={(event) => setOfferForm({ ...offerForm, [key]: event.target.value })}
        />
      </label>
    );
  }

  function offerDateTimeInput(label: string, key: "start" | "end", defaultTime: string) {
    const [date = "", selectedTime = defaultTime] = offerForm[key].split("T");
    const [hour = defaultTime.slice(0, 2), minute = defaultTime.slice(3, 5)] = selectedTime.split(":");
    const setDateTime = (nextDate: string, nextHour = hour, nextMinute = minute) => {
      setOfferForm({
        ...offerForm,
        [key]: nextDate ? `${nextDate}T${nextHour.padStart(2, "0")}:${nextMinute.padStart(2, "0")}` : "",
      });
    };

    return (
      <fieldset className="date-time-field" data-vaul-no-drag>
        <legend>{label}</legend>
        <div className="date-time-fields">
          <label>
            <span>Date</span>
            <input type="date" required value={date} onChange={(event) => setDateTime(event.target.value)} />
          </label>
          <label>
            <span>Hour</span>
            <select disabled={!date} value={hour} onChange={(event) => setDateTime(date, event.target.value)}>
              {Array.from({ length: 24 }, (_, value) => String(value).padStart(2, "0")).map((value) => (
                <option key={value} value={value}>{value}</option>
              ))}
            </select>
          </label>
          <label>
            <span>Minute</span>
            <select disabled={!date} value={minute} onChange={(event) => setDateTime(date, hour, event.target.value)}>
              {Array.from({ length: 60 }, (_, value) => String(value).padStart(2, "0")).map((value) => (
                <option key={value} value={value}>{value}</option>
              ))}
            </select>
          </label>
        </div>
        {!date ? <small className="field-note">Choose a date first to enable the hour and minute selectors.</small> : null}
      </fieldset>
    );
  }

  function attachOfferImage(file?: File) {
    if (!file) {
      setOfferForm({ ...offerForm, image: "" });
      return;
    }

    const permittedTypes = ["image/jpeg", "image/png", "image/webp"];
    if (!permittedTypes.includes(file.type)) {
      toast.error("Choose a JPEG, PNG or WebP image.");
      return;
    }
    if (file.size > 500 * 1024) {
      toast.error("Choose an image smaller than 500 KB.");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      if (typeof result !== "string") {
        toast.error("We could not read that image.");
        return;
      }
      setOfferForm((current) => ({ ...current, image: result }));
    };
    reader.onerror = () => toast.error("We could not read that image.");
    reader.readAsDataURL(file);
  }

  return (
    <Drawer direction="right" handleOnly open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="publish-drawer">
        <div className="publish-drawer-inner">
          <DrawerTitle>Publish offer</DrawerTitle>
          <DrawerDescription>
            Review the approved restaurant, dining window and terms before publishing. Prefill never publishes
            automatically.
          </DrawerDescription>
          <form id="publish-offer" onSubmit={submitOffer}>
            <label className="field">
              <span>Restaurant</span>
              <Select
                required
                value={currentOfferRestaurantId}
                onValueChange={(value) =>
                  setOfferForm({
                    ...offerForm,
                    restaurantId: value,
                  })
                }
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Choose an approved restaurant" />
                </SelectTrigger>
                <SelectContent>
                  {approvedRestaurants.map((restaurant: any) => (
                    <SelectItem key={restaurant.id} value={restaurant.id}>
                      {restaurant.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </label>
            {offerInput("Discount percent (1-80)", "percent", "number", "30")}
            {offerInput("Maximum claims", "capacity", "number", "20")}
            {offerDateTimeInput("Starts (device-local time)", "start", "18:00")}
            {offerDateTimeInput("Ends (device-local time)", "end", "21:00")}
            <label className="field">
              <span>Offer image <small className="field-note">Optional · JPEG, PNG or WebP · max 500 KB</small></span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(event) => attachOfferImage(event.target.files?.[0])}
              />
            </label>
            {offerForm.image ? (
              <div className="offer-image-preview">
                <img src={offerForm.image} alt="Selected offer preview" />
                <button type="button" className="secondary" onClick={() => attachOfferImage()}>
                  Remove image
                </button>
              </div>
            ) : null}
            <label className="field">
              <span>Offer terms</span>
              <Textarea
                value={offerForm.terms}
                onChange={(event) =>
                  setOfferForm({
                    ...offerForm,
                    terms: event.target.value,
                  })
                }
              />
            </label>
            <p className="notice">
              We convert your device-local times to UTC. Diners see them in Melbourne time. One claim maps to one
              diner in this prototype; it is not a reservation or party-size system.
            </p>
            <div className="drawer-actions">
              <button type="button" className="secondary" onClick={() => onOpenChange(false)}>
                Keep planning
              </button>
              <button className="primary" disabled={busy}>
                Publish offer
              </button>
            </div>
          </form>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
