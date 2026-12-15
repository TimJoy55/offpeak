/* eslint-disable @typescript-eslint/no-explicit-any */
// Sign-in and sign-up forms shown in the app dialog.
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { RestaurantFields } from "../restaurant/restaurant-fields";
import type { ModalInput } from "../modal-input";

type Act = (action: string, payload?: any, close?: boolean) => Promise<any>;

type DinerLoginFormProps = {
  modal: any;
  modalForm: Record<string, string>;
  modalInput: ModalInput;
  challenge: any;
  setChallenge: (challenge: any) => void;
  code: string;
  setCode: (code: string) => void;
  busy: boolean;
  act: Act;
  navigate: (view: string) => void;
};

/** Diner sign-up or log-in with a phone number and a demo one-time code. */
export function DinerLoginForm({
  modal,
  modalForm,
  modalInput,
  challenge,
  setChallenge,
  code,
  setCode,
  busy,
  act,
  navigate,
}: DinerLoginFormProps) {
  return (
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          if (challenge) {
            if (await act("verifyCode", { challenge: challenge.challenge, code })) {
              navigate("discover");
            }
            return;
          }
          await act("sendCode", { ...modalForm, intent: modal.mode ?? "login" }, false);
        }}
      >
        {!challenge ? (
          <>
            {modal?.mode === "signup" ? modalInput("Your name", "name", "text", "Vikas") : null}
            {modalInput("Phone number", "phone", "tel", "+61 400 000 001")}
            <p className="notice">Demo verification: your code is shown here; no SMS is sent.</p>
          </>
        ) : (
          <>
            <p className="notice">
              Your demo code: <strong>{challenge.demoCode}</strong> · expires in 5 minutes
            </p>
            <InputOTP maxLength={6} value={code} onChange={setCode}>
              <InputOTPGroup>
                {[0, 1, 2, 3, 4, 5].map((index) => (
                  <InputOTPSlot key={index} index={index} />
                ))}
              </InputOTPGroup>
            </InputOTP>
            <button type="button" className="text-button" onClick={() => setChallenge(null)}>
              Use another number or request a new code
            </button>
          </>
        )}
        <button className="primary full" disabled={busy || (!!challenge && code.length !== 6)}>
          {challenge ? "Verify & continue" : modal?.mode === "signup" ? "Get sign-up code" : "Get login code"}
        </button>
      </form>
  );
}

type PortalLoginFormProps = {
  modal: any;
  modalForm: Record<string, string>;
  modalInput: ModalInput;
  busy: boolean;
  act: Act;
  navigate: (view: string, replace?: boolean, accessRole?: string) => void;
  open: (modal: any) => void;
};

/** Email and password sign-in for restaurant partners and admins. */
export function PortalLoginForm({ modal, modalForm, modalInput, busy, act, navigate, open }: PortalLoginFormProps) {
  return (
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          if (await act("portalLogin", { ...modalForm, role: modal.role })) {
            navigate(modal.role, false, modal.role);
          }
        }}
      >
        {modalInput("Email", "email", "email")}
        {modalInput("Password", "password", "password")}
        <button className="primary full" disabled={busy}>
          Sign in
        </button>
        {modal.role === "restaurant" ? (
          <button type="button" className="text-button" onClick={() => open({ type: "register" })}>
            New partner? Apply to join
          </button>
        ) : null}
        <p className="notice">Dedicated judge accounts are listed in the project&apos;s demo guide.</p>
      </form>
  );
}

type RestaurantApplicationFormProps = {
  modalForm: Record<string, string>;
  modalInput: ModalInput;
  busy: boolean;
  act: Act;
  navigate: (view: string, replace?: boolean, accessRole?: string) => void;
};

/** A new restaurant partner's account and venue application. */
export function RestaurantApplicationForm({ modalForm, modalInput, busy, act, navigate }: RestaurantApplicationFormProps) {
  return (
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          if (await act("registerRestaurant", modalForm)) {
            navigate("restaurant", false, "restaurant");
          }
        }}
      >
        {modalInput("Your name", "owner")}
        {modalInput("Email", "email", "email")}
        {modalInput("Password (10+ characters)", "password", "password")}
        <RestaurantFields modalInput={modalInput} />
        <button className="primary full" disabled={busy}>
          Submit restaurant application
        </button>
        <p className="muted">An administrator must approve your restaurant before you can publish offers.</p>
      </form>
  );
}
