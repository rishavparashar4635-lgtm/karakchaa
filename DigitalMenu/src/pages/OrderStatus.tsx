import { useEffect, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import {
  Clock3,
  CheckCircle2,
  Loader2,
  Home,
  BellRing,
  Clock,
} from "lucide-react";
import { useAppDispatch } from "../store/hooks";
import { fetchOrderStatus } from "../features/DigitalOrderSlice";
import "../App.css";

type CartItem = {
  id: string;
  name: string;
  price: number;
  qty: number;
};

type OrderState = {
  orderNumber: string;
  items: CartItem[];
  subtotal: number;
  tax: number;
  discount: number;
  gstRate: number;
  total: number;
  backendOrderId?: string;
  paymentMethod?: string;
};

// Tracks which "terminal" UI state we're in (beyond the 4-step timeline)
type TerminalStatus = "none" | "ready" | "completed";

export default function OrderStatusPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const { orderId: orderIdParam } = useParams();
  const state = location.state as OrderState | null;

  const orderRef = orderIdParam || state?.backendOrderId;

  const [stepIndex, setStepIndex] = useState(0);
  const [terminalStatus, setTerminalStatus] = useState<TerminalStatus>("none");
  const [liveOrderNumber, setLiveOrderNumber] = useState<string>("");
  const [paymentStatusLive, setPaymentStatusLive] = useState<string | null>(null);
  const [paymentMethodLive, setPaymentMethodLive] = useState<string | null>(null);

  // Map backend status → timeline step index
  const statusToStepIndex = (status: string): number => {
    const statusMap: { [key: string]: number } = {
      pending: 0,
      accepted: 1,
      preparing: 2,
      ready: 3,
      completed: 3,
      cancelled: 0,
    };
    return statusMap[status.toLowerCase()] ?? 0;
  };

  // Poll backend every 5 seconds; stops when order is completed or cancelled (navigation unmounts)
  useEffect(() => {
    if (!orderRef) return;

    const pollStatus = async () => {
      try {
        const result = await dispatch(fetchOrderStatus(orderRef)).unwrap();

        const status = result.status.toLowerCase();
        if (result.orderNumber) {
          setLiveOrderNumber(result.orderNumber);
        }
        if (result.paymentStatus) {
          setPaymentStatusLive(result.paymentStatus);
        }
        if (result.paymentMethod) {
          setPaymentMethodLive(result.paymentMethod);
        }
        setStepIndex(statusToStepIndex(status));

        if (status === "cancelled") {
          navigate("/order-cancelled", { state: state ?? undefined });
          return;
        }

        if (status === "ready") {
          setTerminalStatus("ready");
          return;
        }

        if (status === "completed") {
          setTerminalStatus("completed");
          setTimeout(() => {
            navigate("/order-completed", { state: state ?? undefined });
          }, 1500);
        }
      } catch (error) {
        console.error("Failed to fetch order status:", error);
      }
    };

    pollStatus();
    const interval = setInterval(pollStatus, 5000);
    return () => clearInterval(interval);
  }, [orderRef, dispatch, navigate, state]);

  // Redirect if no way to resolve order
  useEffect(() => {
    if (!orderRef) {
      navigate("/");
    }
  }, [orderRef, navigate]);

  if (!orderRef) return null;

  const orderNumber = state?.orderNumber ?? "";
  const items = state?.items ?? [];
  const subtotal = state?.subtotal ?? 0;
  const tax = state?.tax ?? 0;
  const discount = state?.discount ?? 0;
  const gstRate = state?.gstRate ?? 0;
  const total = state?.total ?? 0;
  const displayOrderNumber = liveOrderNumber || orderNumber;
  const isReady = terminalStatus === "ready";

  const payStatus = paymentStatusLive || "pending";
  const payMethod = (
    paymentMethodLive ||
    state?.paymentMethod ||
    ""
  ).toLowerCase();

  const paymentHero = () => {
    if (payStatus === "failed") {
      return (
        <div
          style={{
            background: "#FEE2E2",
            border: "1px solid #FECACA",
            color: "#B91C1C",
            borderRadius: "16px",
            padding: "14px 16px",
            fontWeight: 600,
            fontSize: "14px",
          }}
        >
          Payment failed. Please speak to staff.
        </div>
      );
    }

    if (
      payMethod === "razorpay" &&
      (payStatus === "pending" || payStatus === "pending_verification")
    ) {
      return (
        <div
          style={{
            background: "linear-gradient(145deg, #eff6ff 0%, #dbeafe 100%)",
            border: "1px solid #bfdbfe",
            borderRadius: "20px",
            padding: "24px 20px",
            textAlign: "center",
          }}
        >
          <Clock size={36} color="#1d4ed8" style={{ marginBottom: "12px" }} aria-hidden />
          <h2 style={{ margin: "0 0 8px", fontSize: "20px", fontWeight: 800, color: "#1e3a8a" }}>
            Razorpay payment pending
          </h2>
          <p style={{ margin: "0 0 8px", fontSize: "15px", fontWeight: 600, color: "#1d4ed8" }}>
            Please complete payment to confirm instantly.
          </p>
          <p style={{ margin: 0, fontSize: "13px", color: "#6b7280" }}>
            Order #{displayOrderNumber}
          </p>
        </div>
      );
    }

    if (payStatus === "paid" && payMethod === "razorpay") {
      return (
        <div
          className="os-payHero os-payHero--paid"
          style={{
            background: "linear-gradient(145deg, #ecfdf5 0%, #d1fae5 100%)",
            border: "1px solid #a7f3d0",
            borderRadius: "20px",
            padding: "24px 20px",
            textAlign: "center",
          }}
        >
          <div className="os-checkRing" aria-hidden>
            <svg className="os-checkSvg" viewBox="0 0 64 64" width="64" height="64">
              <circle className="os-checkCircle" cx="32" cy="32" r="28" fill="none" stroke="#10b981" strokeWidth="3" />
              <path
                className="os-checkMark"
                d="M18 34 L28 44 L46 22"
                fill="none"
                stroke="#15803d"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <h2 style={{ margin: "12px 0 6px", fontSize: "22px", fontWeight: 800, color: "#14532d" }}>
            Razorpay payment completed
          </h2>
          <p style={{ margin: "0 0 8px", fontSize: "16px", fontWeight: 600, color: "#166534" }}>
            ₹{total} paid via Razorpay
          </p>
          <p style={{ margin: "0 0 6px", fontSize: "15px", color: "#15803d" }}>
            Your order is being prepared 🍳
          </p>
          <p style={{ margin: 0, fontSize: "13px", color: "#6b7280" }}>Ready in ~15 minutes</p>
        </div>
      );
    }

    if (payMethod === "cash" && payStatus === "pending") {
      return (
        <div
          style={{
            background: "linear-gradient(145deg, #fffbeb 0%, #fef3c7 100%)",
            border: "1px solid #fde68a",
            borderRadius: "20px",
            padding: "24px 20px",
            textAlign: "center",
          }}
        >
          <Clock size={36} color="#b45309" style={{ marginBottom: "12px" }} aria-hidden />
          <h2 style={{ margin: "0 0 8px", fontSize: "20px", fontWeight: 800, color: "#92400e" }}>
            Order Placed!
          </h2>
          <p style={{ margin: "0 0 16px", fontSize: "15px", fontWeight: 600, color: "#b45309" }}>
            Please pay ₹{total} at the counter
          </p>
          <p style={{ margin: "0 0 6px", fontSize: "12px", textTransform: "uppercase", letterSpacing: "0.08em", color: "#78716c" }}>
            Order number
          </p>
          <div style={{ fontSize: "32px", fontWeight: 800, color: "#78350f", letterSpacing: "-0.02em" }}>
            #{displayOrderNumber}
          </div>
        </div>
      );
    }

    if (payStatus === "paid" && payMethod !== "razorpay") {
      const methodLabel =
        payMethod === "cash"
          ? "Cash"
          : payMethod === "upi"
            ? "UPI"
            : payMethod === "phonepe"
              ? "PhonePe"
              : payMethod === "gpay"
                ? "GPay"
                : payMethod === "paytm"
                  ? "Paytm"
                  : payMethod === "card"
                    ? "Card"
                    : "Payment";
      return (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            background: "#DCFCE7",
            border: "1px solid #BBF7D0",
            color: "#15803D",
            borderRadius: "16px",
            padding: "14px 16px",
            fontWeight: 600,
            fontSize: "14px",
          }}
        >
          <CheckCircle2 size={22} />
          {methodLabel} payment completed at counter
        </div>
      );
    }

    return null;
  };

  const statusColorMap: Record<string, { bg: string, color: string, border: string }> = {
    pending: { bg: "#F3F4F6", color: "#374151", border: "#E5E7EB" },
    accepted: { bg: "#DBEAFE", color: "#1D4ED8", border: "#BFDBFE" },
    preparing: { bg: "#FEF3C7", color: "#B45309", border: "#FDE68A" },
    ready: { bg: "#DCFCE7", color: "#15803D", border: "#BBF7D0" },
    completed: { bg: "#DCFCE7", color: "#15803D", border: "#BBF7D0" },
    cancelled: { bg: "#FEE2E2", color: "#B91C1C", border: "#FECACA" },
  };

  const statusLower = liveOrderNumber ? Object.keys(statusColorMap)[stepIndex] || "pending" : "pending";
  // We infer the status from the stepIndex logic if needed, but since we don't store raw status, we'll map backwards
  let displayStatus = "Pending";
  if (stepIndex === 1) displayStatus = "Accepted";
  if (stepIndex === 2) displayStatus = "Preparing";
  if (isReady || stepIndex === 3) displayStatus = "Ready";

  const badgeTheme = statusColorMap[displayStatus.toLowerCase()] || statusColorMap.pending;

  return (
    <div style={{
      minHeight: "100vh",
      background: "#FAFAFA",
      padding: "20px 16px",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      fontFamily: "system-ui, sans-serif"
    }}>
      <div style={{
        width: "100%",
        maxWidth: "480px",
        display: "flex",
        flexDirection: "column",
        gap: "16px"
      }}>

        {/* Header Card */}
        <div style={{
          background: "white",
          borderRadius: "20px",
          padding: "24px",
          border: "1px solid #E5E7EB",
          boxShadow: "0 4px 20px rgba(0,0,0,0.03)",
          textAlign: "center",
          position: "relative",
          overflow: "hidden"
        }}>
          <div style={{
            position: "absolute",
            top: 0, left: 0, right: 0, height: "4px",
            background: "linear-gradient(90deg, #7c3aed, #4f46e5)"
          }} />
          <h2 style={{ fontSize: "14px", color: "#6B7280", margin: "0 0 8px 0", fontWeight: 500, textTransform: "uppercase", letterSpacing: "1px" }}>
            Order Number
          </h2>
          <div style={{ fontSize: "36px", fontWeight: 800, color: "#111827", margin: "0 0 16px 0", letterSpacing: "-1px" }}>
            #{displayOrderNumber}
          </div>

          <div style={{ display: "flex", justifyContent: "center" }}>
            <span style={{
              background: badgeTheme.bg,
              color: badgeTheme.color,
              border: `1px solid ${badgeTheme.border}`,
              padding: "6px 16px",
              borderRadius: "999px",
              fontSize: "14px",
              fontWeight: 700,
              display: "inline-flex",
              alignItems: "center",
              gap: "6px"
            }}>
              {isReady && <BellRing size={16} />}
              {displayStatus}
            </span>
          </div>
        </div>

        {paymentHero()}

        {isReady && (
          <div style={{
            background: "linear-gradient(135deg, #22C55E, #16A34A)",
            borderRadius: "20px",
            padding: "20px",
            color: "white",
            textAlign: "center",
            boxShadow: "0 10px 25px rgba(34, 197, 94, 0.25)",
            animation: "slideDown 0.4s cubic-bezier(0.16, 1, 0.3, 1)"
          }}>
            <BellRing size={32} style={{ marginBottom: "12px" }} />
            <h3 style={{ margin: "0 0 4px 0", fontSize: "20px", fontWeight: 700 }}>Order is Ready!</h3>
            <p style={{ margin: 0, fontSize: "14px", opacity: 0.9 }}>Head to the counter to collect your order.</p>
          </div>
        )}

        {/* Timeline */}
        <div style={{
          background: "white",
          borderRadius: "20px",
          padding: "24px",
          border: "1px solid #E5E7EB",
          boxShadow: "0 4px 20px rgba(0,0,0,0.03)"
        }}>
          <h3 style={{ margin: "0 0 20px 0", fontSize: "18px", color: "#111827", fontWeight: 700 }}>Track Order</h3>
          <div className="status-timeline">
            {/* Step 0 */}
            <div className={`status-step ${stepIndex >= 0 ? "active" : ""}`}>
              <div className={`status-icon-wrapper ${stepIndex === 0 ? "active" : stepIndex > 0 ? "completed" : ""}`}>
                <Clock3 size={12} className="status-icon" />
              </div>
              <div className="status-text">
                <p className="status-title" style={{ fontWeight: 600 }}>Order Placed</p>
                {stepIndex === 0 && <p className="status-subtitle" style={{ color: "#7c3aed" }}>Confirmed and waiting</p>}
              </div>
            </div>
            <div className="status-connector" />

            {/* Step 1 */}
            <div className={`status-step ${stepIndex >= 1 ? "active" : ""}`}>
              <div className={`status-icon-wrapper ${stepIndex === 1 ? "active" : stepIndex > 1 ? "completed" : ""}`}>
                <CheckCircle2 size={12} className="status-icon" />
              </div>
              <div className="status-text">
                <p className={`status-title ${stepIndex >= 1 ? "" : "muted"}`} style={{ fontWeight: stepIndex >= 1 ? 600 : 400 }}>Accepted</p>
              </div>
            </div>
            <div className="status-connector" />

            {/* Step 2 */}
            <div className={`status-step ${stepIndex >= 2 ? "active" : ""}`}>
              <div className={`status-icon-wrapper ${stepIndex === 2 ? "active" : stepIndex > 2 ? "completed" : ""}`}>
                <Loader2 size={12} className={`status-icon ${stepIndex === 2 ? 'spin' : ''}`} />
              </div>
              <div className="status-text">
                <p className={`status-title ${stepIndex >= 2 ? "" : "muted"}`} style={{ fontWeight: stepIndex >= 2 ? 600 : 400 }}>Preparing</p>
              </div>
            </div>
            <div className="status-connector" />

            {/* Step 3 */}
            <div className={`status-step ${stepIndex >= 3 ? "active" : ""}`}>
              <div className={`status-icon-wrapper ${stepIndex >= 3 ? "active" : ""}`}>
                <CheckCircle2 size={12} className="status-icon" />
              </div>
              <div className="status-text">
                <p className={`status-title ${stepIndex >= 3 ? "" : "muted"}`} style={{ fontWeight: stepIndex >= 3 ? 600 : 400 }}>Ready</p>
              </div>
            </div>
          </div>
        </div>

        {/* Order Details */}
        <div style={{
          background: "white",
          borderRadius: "20px",
          padding: "24px",
          border: "1px solid #E5E7EB",
          boxShadow: "0 4px 20px rgba(0,0,0,0.03)"
        }}>
          <h3 style={{ margin: "0 0 16px 0", fontSize: "18px", color: "#111827", fontWeight: 700 }}>Order Items</h3>
          <div style={{ display: "flex", flexDirection: "column", gap: "12px", marginBottom: "20px" }}>
            {items.length === 0 ? (
              <div style={{ fontSize: "14px", color: "#6B7280" }}>Order items will appear here when loaded.</div>
            ) : null}
            {items.map((item) => (
              <div key={item.id} style={{ display: "flex", justifyContent: "space-between", fontSize: "14px", fontWeight: 500, color: "#374151" }}>
                <span>{item.qty} × {item.name}</span>
                <span style={{ fontWeight: 600 }}>₹{item.price * item.qty}</span>
              </div>
            ))}
          </div>

          <div style={{ borderTop: "1px dashed #E5E7EB", paddingTop: "16px", display: "flex", flexDirection: "column", gap: "8px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "13px", color: "#6B7280" }}>
              <span>Subtotal</span>
              <span>₹{subtotal}</span>
            </div>
            
            {(discount > 0 || discount !== undefined) && discount > 0 ? (
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: "13px", color: "#10B981" }}>
                <span>Discount</span>
                <span>- ₹{discount}</span>
              </div>
            ) : null}

            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "13px", color: "#6B7280" }}>
              <span>GST ({gstRate || 0}%)</span>
              <span>₹{tax}</span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "18px", fontWeight: 700, color: "#111827", marginTop: "8px" }}>
              <span>Total</span>
              <span>₹{total}</span>
            </div>
          </div>
        </div>

        <button
          onClick={() => navigate("/")}
          style={{
            background: "linear-gradient(135deg, #7c3aed, #4f46e5)",
            color: "white",
            border: "none",
            borderRadius: "16px",
            padding: "16px",
            fontSize: "16px",
            fontWeight: 700,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: "8px",
            cursor: "pointer",
            boxShadow: "0 10px 25px rgba(124, 58, 237, 0.25)",
            marginTop: "8px"
          }}
        >
          <Home size={20} />
          Order More
        </button>

      </div>
      <style>
        {`
          @keyframes spin {
            100% { transform: rotate(360deg); }
          }
          .spin { animation: spin 2s linear infinite; }
          @keyframes slideDown {
            from { opacity: 0; transform: translateY(-10px); }
            to { opacity: 1; transform: translateY(0); }
          }
          @keyframes os-draw-circle {
            to { stroke-dashoffset: 0; }
          }
          @keyframes os-draw-check {
            to { stroke-dashoffset: 0; }
          }
          .os-checkCircle {
            stroke-dasharray: 180;
            stroke-dashoffset: 180;
            animation: os-draw-circle 0.6s ease forwards;
          }
          .os-checkMark {
            stroke-dasharray: 48;
            stroke-dashoffset: 48;
            animation: os-draw-check 0.45s 0.45s ease forwards;
          }
          .os-checkRing {
            display: flex;
            justify-content: center;
          }
          .status-step { display: flex; align-items: center; gap: 12px; margin: 4px 0; }
          .status-icon-wrapper { width: 28px; height: 28px; border-radius: 50%; border: 2px solid #E5E7EB; display: flex; align-items: center; justify-content: center; background: white; z-index: 2; transition: all 0.3s ease; }
          .status-icon-wrapper.active { border-color: #7c3aed; background: #ede9fe; color: #7c3aed; transform: scale(1.3); box-shadow: 0 4px 12px rgba(124, 58, 237, 0.25); }
          .status-icon-wrapper.completed { border-color: #10B981; background: #D1FAE5; color: #10B981; }
          .status-icon { color: inherit; }
          .status-icon-wrapper:not(.active):not(.completed) .status-icon { color: #9CA3AF; }
          .status-connector { height: 16px; border-left: 2px solid #E5E7EB; margin-left: 13px; z-index: 1; }
          .status-title { margin: 0; font-size: 14px; color: #111827; }
          .status-title.muted { color: #9CA3AF; }
          .status-subtitle { margin: 4px 0 0 0; font-size: 12px; }
        `}
      </style>
    </div>
  );
}
