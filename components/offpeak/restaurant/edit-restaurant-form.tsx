/* eslint-disable @typescript-eslint/no-explicit-any */
import type { ModalInput } from "../modal-input";
import { RestaurantFields } from "./restaurant-fields";

type EditRestaurantFormProps = {
  modalForm: Record<string, string>;
  modalInput: ModalInput;
  busy: boolean;
  act: (action: string, payload?: any, close?: boolean) => Promise<any>;
};

/** Edit a restaurant's details. Used by restaurant owners and admins. */
export function EditRestaurantForm({ modalForm, modalInput, busy, act }: EditRestaurantFormProps) {
  return (
      <form
        onSubmit={(event) => {
          event.preventDefault();
          act("editRestaurant", modalForm);
        }}
      >
        <RestaurantFields modalInput={modalInput} />
        <button className="primary full" disabled={busy}>
          Save changes
        </button>
      </form>
  );
}
