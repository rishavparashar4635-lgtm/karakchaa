import { createSlice, PayloadAction } from "@reduxjs/toolkit";


export interface CartItem {
  productId: string;
  name: string;
  price: number;
  quantity: number;
  image?: string;
  category?: string;
  veg?: boolean;
}

interface CartState {
  items: CartItem[];
}


const initialState: CartState = {
  items: [],
};


const cartSlice = createSlice({
  name: "cart",
  initialState,

  reducers: {

    addToCart: (state, action: PayloadAction<Omit<CartItem, 'quantity'> & { quantity?: number }>) => {
      const existing = state.items.find(
        (item) => item.productId === action.payload.productId
      );

      if (existing) {
        existing.quantity += 1;
      } else {
        state.items.push({ 
          ...action.payload, 
          quantity: action.payload.quantity || 1 
        });
      }
    },

    decreaseQuantity: (state, action: PayloadAction<string>) => {
      const item = state.items.find(
        (i) => i.productId === action.payload
      );

      if (item && item.quantity > 1) {
        item.quantity -= 1;
      }
    },

    removeFromCart: (state, action: PayloadAction<string>) => {
      state.items = state.items.filter(
        (item) => item.productId !== action.payload
      );
    },

    clearCart: (state) => {
      state.items = [];
    },

    /** Replace cart contents (e.g. restore after returning from payment). */
    hydrateCart: (state, action: PayloadAction<CartItem[]>) => {
      state.items = action.payload.map((i) => ({ ...i }));
    },
  },
});


export const {
  addToCart,
  decreaseQuantity,
  removeFromCart,
  clearCart,
  hydrateCart,
} = cartSlice.actions;

export default cartSlice.reducer;