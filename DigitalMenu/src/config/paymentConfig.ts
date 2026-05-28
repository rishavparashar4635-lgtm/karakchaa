/** Client-side labels for Razorpay checkout (key always comes from create-order API). */
export const paymentConfig = {
  restaurantName: (import.meta.env.VITE_RESTAURANT_NAME as string | undefined) || "Karakchaa",
};
