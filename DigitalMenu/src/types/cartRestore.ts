/** Form + cart snapshot when returning from /payment to reopen the cart prefilled. */
export type RestoreCartFormState = {
  name: string;
  phone: string;
  table: string;
  notes: string;
  orderType: "dinein" | "takeaway";
};

export type RestoreCartLineState = {
  id: string;
  name: string;
  price: number;
  qty: number;
  image?: string;
  category?: string;
  veg?: boolean;
};

export type MenuNavState = {
  openCart?: boolean;
  restoreCartForm?: RestoreCartFormState;
  restoreCartLines?: RestoreCartLineState[];
};
