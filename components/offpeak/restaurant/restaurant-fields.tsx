/* eslint-disable @typescript-eslint/no-explicit-any */
// Restaurant detail inputs, shared by the partner sign-up form and the edit form.
export function RestaurantFields({ modalInput }: any) {
  return (
    <>
      {modalInput("Restaurant name", "name")}
      {modalInput("Cuisine", "cuisine")}
      {modalInput("Suburb", "suburb")}
      {modalInput("Street address", "address")}
      {modalInput("Description", "description")}
    </>
  );
}
