const Razorpay = require("razorpay");

let cached;

/**
 * Lazy singleton — Razorpay throws at construction if key_id is missing,
 * which would prevent the server from starting before .env is configured.
 */
module.exports = function getRazorpay() {
  if (cached) return cached;
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) {
    throw new Error("Missing RAZORPAY_KEY_ID or RAZORPAY_KEY_SECRET in environment");
  }
  cached = new Razorpay({
    key_id: keyId,
    key_secret: keySecret,
  });
  return cached;
};
