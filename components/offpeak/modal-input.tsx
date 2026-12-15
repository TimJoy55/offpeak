import type { ReactNode } from "react";

export type ModalInput = (
  label: string,
  key: string,
  type?: string,
  placeholder?: string,
  required?: boolean,
) => ReactNode;

/** Returns a helper that renders one labelled text input bound to the dialog's form state. */
export function createModalInput(
  modalForm: Record<string, string>,
  setModalForm: (form: Record<string, string>) => void,
): ModalInput {
  return function modalInput(label, key, type = "text", placeholder = "", required = true) {
    return (
      <label className="field">
        <span>{label}</span>
        <input
          type={type}
          step={type === "number" ? "any" : undefined}
          value={modalForm[key] ?? ""}
          placeholder={placeholder}
          required={required}
          onChange={(event) =>
            setModalForm({
              ...modalForm,
              [key]: event.target.value,
            })
          }
        />
      </label>
    );
  };
}
