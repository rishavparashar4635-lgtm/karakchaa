import axios from "axios";
import { API_PAYMENT } from "../../config/Api";
import { paymentConfig } from "../../config/paymentConfig";

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

/** Singleton: one script tag, shared by PaymentPage preload and checkout open. */
let razorpayScriptPromise: Promise<void> | null = null;

export function ensureRazorpayScriptAttached(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (window.Razorpay) return Promise.resolve();

  if (!razorpayScriptPromise) {
    razorpayScriptPromise = new Promise((resolve, reject) => {
      const existing = document.querySelector<HTMLScriptElement>(
        'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
      );
      if (existing) {
        if (window.Razorpay) {
          resolve();
          return;
        }
        const onLoad = () => {
          existing.removeEventListener("load", onLoad);
          resolve();
        };
        const onErr = () => {
          existing.removeEventListener("error", onErr);
          reject(new Error("Failed to load payment gateway"));
        };
        existing.addEventListener("load", onLoad);
        existing.addEventListener("error", onErr);
        queueMicrotask(() => {
          if (window.Razorpay) {
            existing.removeEventListener("load", onLoad);
            existing.removeEventListener("error", onErr);
            resolve();
          }
        });
        return;
      }

      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error("Failed to load payment gateway"));
      document.body.appendChild(script);
    });
  }

  return razorpayScriptPromise;
}

function getPaymentErrorMessage(e: unknown): string {
  if (axios.isAxiosError(e)) {
    const d = e.response?.data;
    if (d && typeof d === "object" && "message" in d) {
      const m = (d as { message?: string }).message;
      if (m) return String(m);
    }
    return e.message || "Request failed";
  }
  if (e instanceof Error) return e.message;
  return "Payment setup failed";
}

export type OpenRazorpayParams = {
  orderId: string;
  amountPaise: number;
  totalAmount: number;
  /** e.g. "Table 12 · Order #ORD-00001" */
  descriptionLine: string;
  onPaid: () => void;
  onDismiss?: () => void;
  onError?: (message: string) => void;
};

/**
 * Waits for checkout.js AND Razorpay order id from the server, then opens the default Razorpay modal
 * (all payment methods — no custom config.display).
 */
export async function openRazorpayCheckout(params: OpenRazorpayParams): Promise<void> {
  const { orderId, amountPaise, totalAmount, descriptionLine, onPaid, onDismiss, onError } =
    params;

  const [, orderRes] = await Promise.all([
    ensureRazorpayScriptAttached(),
    axios.post(`${API_PAYMENT}/create-razorpay-order`, {
      orderId,
      amount: amountPaise,
    }),
  ]);

  const { data } = orderRes;

  if (!data?.success || !data.razorpayOrderId || !data.key) {
    const msg =
      data && typeof data === "object" && "message" in data
        ? String((data as { message?: string }).message || "")
        : "";
    throw new Error(msg || "Could not create payment");
  }

  if (!window.Razorpay) {
    throw new Error("Razorpay failed to load");
  }

  const options: Record<string, unknown> = {
    key: data.key,
    amount: amountPaise,
    currency: "INR",
    name: paymentConfig.restaurantName || "Karakchaa",
    description: descriptionLine,
    order_id: data.razorpayOrderId,
    prefill: {
      name: "",
      email: "",
      contact: "",
    },
    theme: {
      color: "#2D6A4F",
    },
    modal: {
      ondismiss: () => {
        onDismiss?.();
      },
    },
    handler: async (response: {
      razorpay_payment_id: string;
      razorpay_order_id: string;
      razorpay_signature: string;
    }) => {
      try {
        await axios.post(`${API_PAYMENT}/verify-razorpay`, {
          razorpayOrderId: response.razorpay_order_id,
          razorpayPaymentId: response.razorpay_payment_id,
          razorpaySignature: response.razorpay_signature,
          orderId,
        });
        onPaid();
      } catch (e) {
        console.error(e);
        const msg = "Payment verification failed. Please contact staff.";
        onError?.(msg);
        alert(msg);
        onDismiss?.();
      }
    },
  };

  const rzp = new window.Razorpay(options);
  rzp.open();
}

export async function runPayNowFlow(params: OpenRazorpayParams): Promise<void> {
  try {
    await openRazorpayCheckout(params);
  } catch (e: unknown) {
    const msg = getPaymentErrorMessage(e);
    params.onError?.(msg);
    throw e;
  }
}
