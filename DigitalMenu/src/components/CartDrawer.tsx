import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import { createDigitalOrder } from "../features/DigitalOrderSlice";
import { hydrateCart, type CartItem as ReduxCartLine } from "../features/CartSlice";
import { useCart } from "../context/CartContext";
import type { RestoreCartFormState, RestoreCartLineState } from "../types/cartRestore";
import {
  X,
  ShoppingBag,
  User,
  Phone,
  Hash,
  UtensilsCrossed,
  Package,
  Trash2,
  Minus,
  Plus,
  Loader2,
} from "lucide-react";

type Props = {
  open: boolean;
  onClose: () => void;
  /** Prefill form + cart when user returns from the payment page */
  restore?: {
    form: RestoreCartFormState;
    lines: RestoreCartLineState[];
  } | null;
  onRestoreConsumed?: () => void;
};

type OrderType = "dinein" | "takeaway";

const round2 = (value: number) => Math.round((Number(value) || 0) * 100) / 100;

export default function CartDrawer({
  open,
  onClose,
  restore,
  onRestoreConsumed,
}: Props) {
  const { items, subtotal, totalQty, discountAmount, taxAmount, total, inc, dec, remove, clear } = useCart();
  const navigate = useNavigate();
const dispatch = useAppDispatch();
  const gstRate = useAppSelector((s) => s.settings.gstRate);
  const list = Object.values(items);

  const [orderType, setOrderType] = useState<OrderType>("dinein");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [table, setTable] = useState("");
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState<{ name?: string; phone?: string; table?: string }>({});
  const [placing, setPlacing] = useState(false);
  const [orderSlow, setOrderSlow] = useState(false);
  const [placeError, setPlaceError] = useState<string | null>(null);
  const slowTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (open) {
      document.body.classList.add("cart-open");
    } else {
      document.body.classList.remove("cart-open");
    }

    return () => document.body.classList.remove("cart-open");
  }, [open]);

  useEffect(() => {
    return () => {
      if (slowTimerRef.current) clearTimeout(slowTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!open || !restore) return;

    setOrderType(restore.form.orderType);
    setName(restore.form.name);
    setPhone(restore.form.phone);
    setTable(restore.form.table);
    setNotes(restore.form.notes);
    setErrors({});

    if (restore.lines.length > 0) {
      const payload: ReduxCartLine[] = restore.lines.map((line) => ({
        productId: line.id,
        name: line.name,
        price: line.price,
        quantity: line.qty,
        image: line.image,
        category: line.category,
        veg: line.veg,
      }));
      dispatch(hydrateCart(payload));
    }

    onRestoreConsumed?.();
  }, [open, restore, dispatch, onRestoreConsumed]);

  const currencySubtotal = useMemo(() => `₹${Math.round(subtotal)}`, [subtotal]);

  const handlePlaceOrder = async () => {
  if (!list.length || placing) return;

  // Validate required fields
  const newErrors: { name?: string; phone?: string; table?: string } = {};
  if (!name.trim()) newErrors.name = "Name is required.";
  if (!phone.trim()) {
    newErrors.phone = "Phone number is required.";
  } else if (!/^\d{10}$/.test(phone.trim())) {
    newErrors.phone = "Please enter a valid 10-digit phone number.";
  }
  if (orderType === "dinein" && !table.trim()) {
    newErrors.table = "Table number is required for Dine In.";
  }
  if (Object.keys(newErrors).length > 0) {
    setErrors(newErrors);
    return;
  }
  setErrors({});
  setPlaceError(null);
  setPlacing(true);
  setOrderSlow(false);
  if (slowTimerRef.current) clearTimeout(slowTimerRef.current);
  slowTimerRef.current = setTimeout(() => setOrderSlow(true), 8000);

  try {
    const orderPayload = {
      items: list.map(({ item, qty }: any) => ({
        productId: item.id,
        name: item.name,
        price: item.price,
        quantity: qty,
      })),
      customerName: name || "Guest",
      phone: phone || "",
      tableNumber: orderType === "dinein" ? (table || "").trim() : "",
      orderType: "online",
      notes: notes || "",
    };

    const result = await dispatch(createDigitalOrder(orderPayload)).unwrap();

    const orderItems = list.map(({ item, qty }: any) => ({
      id: item.id,
      name: item.name,
      price: item.price,
      qty,
      image: item.image ?? "",
      category: item.category ?? "",
      veg: item.veg ?? true,
    }));

    if (slowTimerRef.current) clearTimeout(slowTimerRef.current);
    onClose();

    navigate("/payment", {
      state: {
        mongoOrderId: String(result._id),
        totalAmount: round2(Number(result.totalAmount ?? total)),
        orderNumber: String(result.orderNumber || result._id),
        items: orderItems,
        subtotal: round2(Number((result as any).subtotal ?? subtotal)),
        tax: round2(Number((result as any).gstAmount ?? taxAmount)),
        discount: round2(Number((result as any).discount ?? discountAmount)),
        gstRate: round2(Number((result as any).gstRate ?? gstRate)),
        orderType,
        name,
        phone,
        table: orderType === "dinein" ? (table || "").trim() : "",
        notes,
        backendOrderId: String(result._id),
      },
    });
    
  } catch (error: unknown) {
    if (slowTimerRef.current) clearTimeout(slowTimerRef.current);
    setPlacing(false);
    setOrderSlow(false);
    console.error("Place order error:", error);
    const msg =
      typeof error === "string"
        ? error
        : error && typeof error === "object" && "message" in error
          ? String((error as { message: string }).message)
          : "Failed to place order. Please try again.";
    const isTimeout =
      (typeof error === "object" &&
        error !== null &&
        "code" in error &&
        (error as { code?: string }).code === "ECONNABORTED") ||
      /timeout/i.test(msg);
    setPlaceError(
      isTimeout
        ? "Request timed out. Check your connection and tap Retry."
        : msg
    );
  }
};

  return (
    <>
      <div
        className={`cartBackdrop ${open ? "cartBackdropOpen" : ""}`}
        onClick={onClose}
      />

      <aside
        className={`cartDrawer ${open ? "cartDrawerOpen" : ""}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="cartHeader">
          <div>
            <div className="cartTitle">Your Order</div>
            <div className="cartSub">{totalQty} item(s)</div>
          </div>

          <button className="iconBtn" onClick={onClose} title="Close cart">
            <X size={20} />
          </button>
        </div>

        <div className="cartBodyPro">
          <div className="cartSection">
            {list.length === 0 ? (
              <div className="emptyCartPro">
                <ShoppingBag size={40} />
                <div>Your cart is empty</div>
              </div>
            ) : (
              <div className="orderList">
                {list.map(({ item, qty }: any) => (
                  <div className="orderRow" key={item.id}>
                    {/* IMAGE */}
                    <div className="orderThumb">
                      {item.image ? (
                        <img src={item.image} alt={item.name} />
                      ) : (
                        <ShoppingBag size={18} />
                      )}
                    </div>

                    <div className="orderInfo">
                      <div className="orderName">{item.name}</div>
                      <div className="orderPrice">₹{item.price}</div>
                    </div>

                    <div className="orderRight">
                      <div className="qtyPillCart">
                        <button
                          className="qtyPillBtn"
                          onClick={() => dec(item.id)}
                          title="Decrease quantity"
                        >
                          <Minus size={16} />
                        </button>

                        <div className="qtyPillValue">{qty}</div>

                        <button
                          className="qtyPillBtn qtyPillBtnPrimary"
                          onClick={() => inc(item.id)}
                          title="Increase quantity"
                        >
                          <Plus size={16} />
                        </button>
                      </div>

                      <button
                        className="trashBtn"
                        onClick={() => remove(item.id)}
                        title="Remove item"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="cartSection">
            <div className="cartSectionTitle">Order Type</div>

            <div className="orderTypeGrid">
              <button
                className={`orderTypeCard ${
                  orderType === "dinein" ? "orderTypeCardActive" : ""
                }`}
                onClick={() => { setOrderType("dinein"); setErrors(p => ({ ...p, table: undefined })); }}
              >
                <UtensilsCrossed size={22} />
                <div>Dine In</div>
              </button>

              <button
                className={`orderTypeCard ${
                  orderType === "takeaway" ? "orderTypeCardActive" : ""
                }`}
                onClick={() => setOrderType("takeaway")}
              >
                <Package size={22} />
                <div>Takeaway</div>
              </button>
            </div>
          </div>

          <div className="cartSection">
            <div className="cartSectionTitle">Your Details</div>

            <div className="formStack">
              <div className="inputWrap" style={{ borderColor: errors.name ? "#dc2626" : undefined }}>
                <User className="inputIcon" size={18} />
                <input
                  className="textInput"
                  placeholder="Your Name *"
                  value={name}
                  onChange={(e) => { setName(e.target.value); setErrors(p => ({ ...p, name: undefined })); }}
                />
              </div>
              {errors.name && <div style={{ color: "#dc2626", fontSize: 12, marginTop: -4 }}>{errors.name}</div>}

              <div className="inputWrap" style={{ borderColor: errors.phone ? "#dc2626" : undefined }}>
                <Phone className="inputIcon" size={18} />
                <input
                  className="textInput"
                  placeholder="Phone Number * (10 digits)"
                  value={phone}
                  maxLength={10}
                  onChange={(e) => { setPhone(e.target.value); setErrors(p => ({ ...p, phone: undefined })); }}
                />
              </div>
              {errors.phone && <div style={{ color: "#dc2626", fontSize: 12, marginTop: -4 }}>{errors.phone}</div>}

              <div className="inputWrap" style={{ borderColor: errors.table ? "#dc2626" : undefined }}>
                <Hash className="inputIcon" size={18} />
                <input
                  className="textInput"
                  placeholder={orderType === "dinein" ? "Table Number *" : "Table Number (optional)"}
                  value={table}
                  onChange={(e) => { setTable(e.target.value); setErrors(p => ({ ...p, table: undefined })); }}
                />
              </div>
              {errors.table && <div style={{ color: "#dc2626", fontSize: 12, marginTop: -4 }}>{errors.table}</div>}
            </div>
          </div>

          <div className="cartSection">
            <div className="cartSectionTitle">Special Instructions</div>

            <textarea
              className="textArea"
              placeholder="Any special requests..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          {list.length > 0 && (
            <div className="cartSection clearCartWrap">
              <button className="secondaryBtnPro clearCartBtn" onClick={clear}>
                <Trash2 size={16} />
                Clear Cart
              </button>
            </div>
          )}
        </div>

        <div className="cartFooterPro">
          <div className="orderSummaryCard">
            <div className="summaryTitle">Order Summary</div>

            <div className="summaryRow">
              <span>Subtotal</span>
              <span>{currencySubtotal}</span>
            </div>

            {discountAmount > 0 && (
              <div className="summaryRow" style={{ color: "#10B981" }}>
                <span>Discount</span>
                <span>- ₹{Math.round(discountAmount)}</span>
              </div>
            )}

            <div className="summaryRow">
              <span>GST/Taxes</span>
              <span>+ ₹{Math.round(taxAmount)}</span>
            </div>

            <div className="summaryDivider"></div>

            <div className="summaryRow totalRow">
              <span>Total</span>
              <span>₹{Math.round(total)}</span>
            </div>
          </div>

          {placeError ? (
            <div style={{ marginBottom: 10 }}>
              <p style={{ fontSize: 13, color: "#dc2626", margin: "0 0 8px", textAlign: "center" }}>
                {placeError}
              </p>
              <button
                type="button"
                className="checkoutBtnPro"
                onClick={() => void handlePlaceOrder()}
              >
                Retry
              </button>
            </div>
          ) : (
            <>
              {orderSlow && placing ? (
                <p style={{ fontSize: 12, color: "#92400e", margin: "0 0 8px", textAlign: "center" }}>
                  Taking longer than usual… please wait
                </p>
              ) : null}
              <button
                className="checkoutBtnPro"
                disabled={list.length === 0 || placing}
                style={
                  placing
                    ? { display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8 }
                    : undefined
                }
                onClick={() => void handlePlaceOrder()}
              >
                {placing ? (
                  <>
                    <Loader2 size={18} className="cartPlaceOrderSpin" />
                    Placing order…
                  </>
                ) : (
                  <>Place Order — ₹{Math.round(total)}</>
                )}
              </button>
            </>
          )}
        </div>
      </aside>
    </>
  );
}