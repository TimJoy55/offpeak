/* eslint-disable @typescript-eslint/no-explicit-any */
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { DinerLoginForm, PortalLoginForm, RestaurantApplicationForm } from "./auth/auth-forms";
import { OfferDetails } from "./diner/offer-details";
import { PayBill } from "./diner/pay-bill";
import { EditRestaurantForm } from "./restaurant/edit-restaurant-form";
import { createModalInput } from "./modal-input";

type OffpeakDialogProps = {
  modal: any;
  setModal: (modal: any) => void;
  modalForm: Record<string, string>;
  setModalForm: (form: Record<string, string>) => void;
  challenge: any;
  setChallenge: (challenge: any) => void;
  code: string;
  setCode: (code: string) => void;
  credit: boolean;
  setCredit: (credit: boolean) => void;
  claimSuccessOfferId: string;
  setClaimSuccessOfferId: (id: string) => void;
  user: any;
  role?: string;
  availableCredit: number;
  nowMs: number;
  dinerClaimsByOfferId: Map<any, any>;
  busy: boolean;
  act: (action: string, payload?: any, close?: boolean) => Promise<any>;
  open: (modal: any) => void;
  navigate: (view: string, replace?: boolean, accessRole?: string) => void;
};

/** The single app dialog. Which form or detail view it shows depends on `modal.type`. */
export function OffpeakDialog({
  modal,
  setModal,
  modalForm,
  setModalForm,
  challenge,
  setChallenge,
  code,
  setCode,
  credit,
  setCredit,
  claimSuccessOfferId,
  setClaimSuccessOfferId,
  user,
  role,
  availableCredit,
  nowMs,
  dinerClaimsByOfferId,
  busy,
  act,
  open,
  navigate,
}: OffpeakDialogProps) {
  const modalInput = createModalInput(modalForm, setModalForm);

  return (
    <Dialog
      open={!!modal}
      onOpenChange={(openState) => {
        if (!openState) {
          setModal(null);
          setClaimSuccessOfferId("");
        }
      }}
    >
      <DialogContent className="offpeak-dialog">
        <DialogTitle>
          {modal?.type === "login"
            ? modal.mode === "signup"
              ? "Create your diner account"
              : "Welcome back"
            : modal?.type === "portal"
              ? modal.role === "admin"
                ? "Admin sign in"
                : "Restaurant sign in"
              : modal?.type === "register"
                ? "Join Offpeak as a restaurant"
                : modal?.type === "offer"
                  ? modal.offer.name
                  : modal?.type === "pay"
                    ? "Review your bill"
                    : "Edit restaurant"}
        </DialogTitle>
        <DialogDescription>
          {modal?.type === "login"
            ? modal.mode === "signup"
              ? "Sign up with your phone number to start claiming dining offers."
              : "Log in with the phone number linked to your diner account."
            : modal?.type === "pay"
              ? "Check the amount with restaurant staff before paying."
              : modal?.type === "offer"
                ? `${modal.offer.cuisine} · ${modal.offer.suburb}`
                : "Manage your Offpeak experience."}
        </DialogDescription>

        {modal?.type === "login" ? (
          <DinerLoginForm
            modal={modal}
            modalForm={modalForm}
            modalInput={modalInput}
            challenge={challenge}
            setChallenge={setChallenge}
            code={code}
            setCode={setCode}
            busy={busy}
            act={act}
            navigate={navigate}
          />
        ) : null}

        {modal?.type === "portal" ? (
          <PortalLoginForm
            modal={modal}
            modalForm={modalForm}
            modalInput={modalInput}
            busy={busy}
            act={act}
            navigate={navigate}
            open={open}
          />
        ) : null}

        {modal?.type === "register" ? (
          <RestaurantApplicationForm
            modalForm={modalForm}
            modalInput={modalInput}
            busy={busy}
            act={act}
            navigate={navigate}
          />
        ) : null}

        {modal?.type === "editRestaurant" ? (
          <EditRestaurantForm modalForm={modalForm} modalInput={modalInput} busy={busy} act={act} />
        ) : null}

        {modal?.type === "offer" ? (
          <OfferDetails
            offer={modal.offer}
            user={user}
            role={role}
            nowMs={nowMs}
            dinerClaimsByOfferId={dinerClaimsByOfferId}
            claimSuccessOfferId={claimSuccessOfferId}
            setClaimSuccessOfferId={setClaimSuccessOfferId}
            busy={busy}
            act={act}
            open={open}
            closeModal={() => setModal(null)}
            navigate={navigate}
          />
        ) : null}

        {modal?.type === "pay" ? (
          <PayBill
            claim={modal.claim}
            availableCredit={availableCredit}
            credit={credit}
            setCredit={setCredit}
            busy={busy}
            act={act}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
