import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import axios from "axios";
import {
  ArrowLeft,
  Banknote,
  ChevronRight,
  CreditCard,
  Loader2,
  ShoppingBag,
  UtensilsCrossed,
} from "lucide-react";
import { API_ORDERS, API_PAYMENT } from "../config/Api";
import { useCart } from "../context/CartContext";
import { ensureRazorpayScriptAttached, runPayNowFlow } from "../components/payment/RazorpayCheckout";
import "../styles/payment.css";

type CartLine = {
  id: string;
  name: string;
  price: number;
  qty: number;
  image?: string;
  category?: string;
  veg?: boolean;
};

export type PaymentLocationState = {
  mongoOrderId: string;
  totalAmount: number;
  orderNumber: string;
  items: CartLine[];
  subtotal: number;
  tax: number;
  discount: number;
  gstRate: number;
  /** "dinein" | "takeaway" for display; legacy navigations may send "online" */
  orderType: string;
  name: string;
  phone: string;
  table: string;
  notes: string;
  backendOrderId: string;
};

type MethodKey = "cash" | "razorpay";

function resolveCustomerOrderType(s: PaymentLocationState): "dinein" | "takeaway" {
  if (s.orderType === "dinein" || s.orderType === "takeaway") {
    return s.orderType;
  }
  return s.table?.trim() ? "dinein" : "takeaway";
}

export default function PaymentPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const state = location.state as PaymentLocationState | null;
  const { clear: clearCart } = useCart();

  const [cashLoading, setCashLoading] = useState(false);
  const [payNowLoading, setPayNowLoading] = useState(false);
  const [selectedMethod, setSelectedMethod] = useState<MethodKey | null>(null);
  const [razorpayScriptError, setRazorpayScriptError] = useState<string | null>(null);

  useEffect(() => {
    if (!state?.mongoOrderId) {
      navigate("/", { replace: true });
    }
  }, [state, navigate]);

  useEffect(() => {
    let cancelled = false;
    ensureRazorpayScriptAttached().catch((e: unknown) => {
      if (!cancelled) {
        setRazorpayScriptError(
          e instanceof Error ? e.message : "Failed to load payment gateway"
        );
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!state?.mongoOrderId) return null;

  const amountPaise = Math.round(Number(state.totalAmount) * 100);

  const goBackToCart = async () => {
    try {
      await axios.delete(`${API_ORDERS}/${encodeURIComponent(state.mongoOrderId)}`);
    } catch (e) {
      console.error(e);
    }
    navigate("/", {
      state: {
        openCart: true,
        restoreCartForm: {
          name: state.name,
          phone: state.phone,
          table: state.table,
          notes: state.notes,
          orderType: resolveCustomerOrderType(state),
        },
        restoreCartLines: state.items,
      },
    });
  };

  const goOrderStatus = (paymentMethodOverride?: "cash" | "razorpay") => {
    clearCart();
    const pm = paymentMethodOverride ?? selectedMethod;
    navigate(`/order-status/${encodeURIComponent(state.mongoOrderId)}`, {
      state: {
        orderNumber: state.orderNumber,
        items: state.items,
        subtotal: state.subtotal,
        tax: state.tax,
        discount: state.discount,
        gstRate: state.gstRate,
        total: state.totalAmount,
        orderType: state.orderType,
        name: state.name,
        phone: state.phone,
        table: state.table,
        notes: state.notes,
        backendOrderId: state.mongoOrderId,
        paymentMethod: pm === "cash" ? "cash" : "razorpay",
      },
    });
  };

  const handleCash = async () => {
    setCashLoading(true);
    setSelectedMethod("cash");
    try {
      await axios.post(`${API_PAYMENT}/cash-update`, {
        orderId: state.mongoOrderId,
      });
      goOrderStatus("cash");
    } catch (e) {
      console.error(e);
      alert("Could not save payment choice. Please try again.");
    } finally {
      setCashLoading(false);
    }
  };

  const handlePayNow = async () => {
    setPayNowLoading(true);
    setSelectedMethod("razorpay");
    const tableLabel = state.table?.trim() ? state.table.trim() : "—";
    const customerOrderType = resolveCustomerOrderType(state);
    const descriptionLine =
      customerOrderType === "takeaway"
        ? `Takeaway · Order #${state.orderNumber}`
        : `Table ${tableLabel} · Order #${state.orderNumber}`;

    try {
      await runPayNowFlow({
        orderId: state.mongoOrderId,
        amountPaise,
        totalAmount: state.totalAmount,
        descriptionLine,
        onPaid: () => {
          goOrderStatus("razorpay");
        },
        onDismiss: () => setPayNowLoading(false),
        onError: (msg) => alert(msg),
      });
    } catch {
      setPayNowLoading(false);
    }
  };

  const payNowDisabled =
    cashLoading || payNowLoading || Boolean(razorpayScriptError);

  const tableLabel = state.table?.trim() ? state.table.trim() : "—";
  const customerOrderType = resolveCustomerOrderType(state);

  return (
    <div className="pm-root">
      <div className="pm-shell">
        <header className="pm-topbar">
          <button
            type="button"
            className="pm-iconBtn"
            onClick={goBackToCart}
            aria-label="Back to cart"
          >
            <ArrowLeft size={22} strokeWidth={2.25} />
          </button>
          <h1 className="pm-topbarTitle">Payment</h1>
          <div className="pm-topbarSpacer" aria-hidden />
        </header>

        <section className="pm-summary">
          <p className="pm-summaryBrand">Karakchaa</p>
          {customerOrderType === "takeaway" ? (
            <p className="pm-summaryMeta">
              <span className="pm-orderTypeBadge pm-orderTypeBadge--takeaway">
                <ShoppingBag size={14} strokeWidth={2} aria-hidden />
                Takeaway
              </span>
            </p>
          ) : (
            <p className="pm-summaryMeta">
              <span className="pm-summaryTableText">Table {tableLabel}</span>
              <span className="pm-summaryDot" aria-hidden>
                ·
              </span>
              <span className="pm-orderTypeBadge pm-orderTypeBadge--dinein">
                <UtensilsCrossed size={14} strokeWidth={2} aria-hidden />
                Dine In
              </span>
            </p>
          )}
          <p className="pm-summaryTotal">₹{state.totalAmount}</p>
          <hr className="pm-summaryDivider" />
        </section>

        <div className="pm-methods">
          <button
            type="button"
            className={`pm-methodCard ${selectedMethod === "cash" ? "pm-methodCard--selected" : ""}`}
            onClick={() => void handleCash()}
            disabled={cashLoading || payNowLoading}
          >
            <div className="pm-methodIcon pm-methodIcon--cash">
              <Banknote size={22} strokeWidth={2} />
            </div>
            <div className="pm-methodText">
              <p className="pm-methodName">Pay at Counter</p>
              <p className="pm-methodDesc">Pay at the counter when your food arrives</p>
              {cashLoading ? <p className="pm-cashNote">Saving…</p> : null}
            </div>
            <ChevronRight className="pm-methodChevron" size={22} />
          </button>

          <button
            type="button"
            className={`pm-methodCard pm-methodCard--payNow ${selectedMethod === "razorpay" ? "pm-methodCard--selected" : ""}`}
            onClick={() => void handlePayNow()}
            disabled={payNowDisabled}
          >
            <div className="pm-methodIcon pm-methodIcon--razorpay">
              <CreditCard size={22} strokeWidth={2} />
            </div>
            <div className="pm-methodText">
              <p className="pm-methodName">Pay Now</p>
              <p className="pm-methodDesc">UPI · GPay · PhonePe · Cards · NetBanking</p>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                  marginTop: "8px",
                  flexWrap: "wrap",
                }}
              >
                {/* GPay */}
                <span
                  style={{
                    fontSize: "12px",
                    fontWeight: "800",
                    letterSpacing: "-0.5px",
                    fontFamily: "system-ui",
                  }}
                >
                  <span style={{ color: "#4285F4" }}>G</span>
                  <span style={{ color: "#EA4335" }}>p</span>
                  <span style={{ color: "#FBBC04" }}>a</span>
                  <span style={{ color: "#34A853" }}>y</span>
                </span>

                <span style={{ color: "#D1D5DB", fontSize: "10px" }}>·</span>

                {/* PhonePe */}
                <span
                  style={{
                    background: "#6739B7",
                    color: "white",
                    borderRadius: "4px",
                    padding: "1px 5px",
                    fontSize: "10px",
                    fontWeight: "700",
                  }}
                >
                 Phone Pe
                </span>

                <span style={{ color: "#D1D5DB", fontSize: "10px" }}>·</span>

                {/* Paytm */}
                <span style={{ fontSize: "11px", fontWeight: "800" }}>
                  <span style={{ color: "#002970" }}>Pay</span>
                  <span style={{ color: "#00BAF2" }}>tm</span>
                </span>

                <span style={{ color: "#D1D5DB", fontSize: "10px" }}>·</span>

                {/* Visa */}
                <span
                  style={{
                    background: "#1A1F71",
                    color: "white",
                    borderRadius: "3px",
                    padding: "1px 4px",
                    fontSize: "9px",
                    fontWeight: "900",
                    fontStyle: "italic",
                    letterSpacing: "0.5px",
                  }}
                >
                  VISA
                </span>

                <span style={{ color: "#D1D5DB", fontSize: "10px" }}>·</span>

                {/* Mastercard */}
                <span
                  style={{
                    position: "relative",
                    display: "inline-flex",
                    alignItems: "center",
                    width: "24px",
                    height: "14px",
                  }}
                >
                  <span
                    style={{
                      position: "absolute",
                      left: "0",
                      width: "14px",
                      height: "14px",
                      borderRadius: "50%",
                      background: "#EB001B",
                    }}
                  />
                  <span
                    style={{
                      position: "absolute",
                      left: "10px",
                      width: "14px",
                      height: "14px",
                      borderRadius: "50%",
                      background: "#F79E1B",
                      opacity: "0.85",
                    }}
                  />
                </span>

                <span style={{ color: "#D1D5DB", fontSize: "10px" }}>·</span>

                {/* UPI */}
                <span
                  style={{
                    border: "1px solid #6B7280",
                    borderRadius: "3px",
                    padding: "1px 4px",
                    fontSize: "9px",
                    fontWeight: "700",
                    color: "#374151",
                    letterSpacing: "0.3px",
                  }}
                >
                  UPI
                </span>
              </div>
              {razorpayScriptError ? (
                <p className="pm-cashNote" style={{ color: "#dc2626" }}>
                  {razorpayScriptError}
                </p>
              ) : null}
              {payNowLoading ? (
                <p
                  className="pm-cashNote"
                  style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 8 }}
                >
                  <Loader2 size={16} className="pm-spin" />
                  Opening payment…
                </p>
              ) : null}
            </div>
            <ChevronRight className="pm-methodChevron" size={22} />
          </button>
        </div>
      </div>
    </div>
  );
}
