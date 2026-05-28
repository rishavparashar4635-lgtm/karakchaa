const crypto = require("crypto");
const mongoose = require("mongoose");
const QRCode = require("qrcode");
const Order = require("../models/Order/OrderSchema");
const cloudinary = require("../../config/cloudinary");
const getRazorpay = require("../../config/razorpay");

const KEY_SECRET = process.env.RAZORPAY_KEY_SECRET;
const WEBHOOK_SECRET = process.env.RAZORPAY_WEBHOOK_SECRET;

function verifyPaymentSignature(orderId, paymentId, signature) {
  const body = `${orderId}|${paymentId}`;
  const expected = crypto.createHmac("sha256", KEY_SECRET).update(body).digest("hex");
  return expected === signature;
}

function verifyWebhookSignature(rawBodyBuffer, signatureHeader) {
  if (!WEBHOOK_SECRET || !signatureHeader) return false;
  const expected = crypto
    .createHmac("sha256", WEBHOOK_SECRET)
    .update(rawBodyBuffer)
    .digest("hex");
  const a = String(signatureHeader);
  if (expected.length !== a.length) return false;
  return crypto.timingSafeEqual(Buffer.from(expected, "utf8"), Buffer.from(a, "utf8"));
}

async function findDigitalOrder(orderId) {
  if (!mongoose.Types.ObjectId.isValid(orderId)) return null;
  const order = await Order.findById(orderId);
  if (!order || order.orderSource !== "DIGITAL") return null;
  return order;
}

exports.createRazorpayOrder = async (req, res) => {
  try {
    const razorpayKeyId = process.env.RAZORPAY_KEY_ID;
    const razorpayKeySecret = process.env.RAZORPAY_KEY_SECRET;
    if (
      !razorpayKeyId ||
      !razorpayKeySecret ||
      String(razorpayKeyId).trim() === "" ||
      String(razorpayKeySecret).trim() === ""
    ) {
      return res.status(503).json({ success: false, message: "Razorpay not configured" });
    }

    const { orderId } = req.body;
    if (!orderId) {
      return res.status(400).json({ success: false, message: "orderId is required" });
    }

    const order = await findDigitalOrder(orderId);
    if (!order) {
      return res.status(404).json({ success: false, message: "Order not found" });
    }

    const expectedPaise = Math.round(Number(order.totalAmount) * 100);

    const razorpay = getRazorpay();
    const rpOrder = await razorpay.orders.create({
      amount: expectedPaise,
      currency: "INR",
      receipt: String(order.orderNumber).slice(0, 40),
      notes: {
        orderId: String(order._id),
        mongoOrderId: String(order._id),
      },
    });

    order.razorpayOrderId = rpOrder.id;
    order.paymentMethod = "razorpay";
    order.paymentStatus = "pending";
    await order.save();

    return res.json({
      success: true,
      razorpayOrderId: rpOrder.id,
      amount: rpOrder.amount,
      currency: rpOrder.currency,
      key: razorpayKeyId,
    });
  } catch (err) {
    console.error("createRazorpayOrder failed — full error:", err);
    const message = err?.message || "Razorpay order failed";
    return res.status(500).json({ success: false, message });
  }
};

exports.getUpiQr = async (req, res) => {
  try {
    const upiId = process.env.UPI_ID && String(process.env.UPI_ID).trim();
    if (!upiId) {
      return res.status(503).json({ message: "UPI not configured" });
    }

    const amountRaw = req.query.amount;
    let am = "";
    if (amountRaw != null && String(amountRaw).trim() !== "") {
      const n = Number(amountRaw);
      if (Number.isFinite(n) && n >= 0) {
        am = n.toFixed(2);
      }
    }

    const pn = "Karakchaa";
    const link = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(pn)}&cu=INR${
      am ? `&am=${encodeURIComponent(am)}` : ""
    }`;

    const qrDataUrl = await QRCode.toDataURL(link, {
      width: 200,
      margin: 2,
      errorCorrectionLevel: "M",
    });

    return res.json({
      qrDataUrl,
      upiId,
      amount: am || null,
    });
  } catch (err) {
    console.error("getUpiQr", err);
    return res.status(500).json({ message: err.message || "QR generation failed" });
  }
};

exports.verifyRazorpay = async (req, res) => {
  try {
    const { razorpayOrderId, razorpayPaymentId, razorpaySignature, orderId } = req.body;
    if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature || !orderId) {
      return res.status(400).json({ success: false, message: "Missing fields" });
    }

    if (!verifyPaymentSignature(razorpayOrderId, razorpayPaymentId, razorpaySignature)) {
      return res.status(400).json({ success: false, message: "Invalid signature" });
    }

    const order = await findDigitalOrder(orderId);
    if (!order) {
      return res.status(404).json({ success: false, message: "Order not found" });
    }

    if (order.razorpayOrderId && order.razorpayOrderId !== razorpayOrderId) {
      return res.status(400).json({ success: false, message: "Razorpay order mismatch" });
    }

    order.razorpayOrderId = razorpayOrderId;
    order.razorpayPaymentId = razorpayPaymentId;
    order.paymentMethod = "razorpay";
    order.paymentStatus = "paid";
    order.paidAt = new Date();
    order.paymentDetails = {
      ...(order.paymentDetails || {}),
      razorpayOrderId,
      razorpayPaymentId,
      verifiedAt: new Date().toISOString(),
    };
    await order.save();

    if (global.io) {
      global.io.emit("payment:confirmed", { orderId: String(order._id) });
    }

    return res.json({ success: true });
  } catch (err) {
    console.error("verifyRazorpay", err);
    return res.status(500).json({ success: false, message: err.message || "Verification failed" });
  }
};

exports.razorpayWebhook = async (req, res) => {
  try {
    const sig = req.get("x-razorpay-signature");
    const raw = req.body;
    if (!Buffer.isBuffer(raw)) {
      return res.status(400).json({ success: false, message: "Invalid body" });
    }

    if (!verifyWebhookSignature(raw, sig)) {
      return res.status(400).json({ success: false, message: "Invalid webhook signature" });
    }

    let payload;
    try {
      payload = JSON.parse(raw.toString("utf8"));
    } catch (e) {
      return res.status(400).json({ success: false, message: "Invalid JSON" });
    }

    const event = payload.event;
    const paymentEntity = payload.payload?.payment?.entity;

    if (event === "payment.captured" && paymentEntity) {
      const rpOrderId = paymentEntity.order_id;
      const rpPaymentId = paymentEntity.id;
      const notes = paymentEntity.notes || {};

      let order = await Order.findOne({
        orderSource: "DIGITAL",
        razorpayOrderId: rpOrderId,
      });

      if (!order) {
        const noteId = notes.orderId || notes.mongoOrderId;
        if (noteId && mongoose.Types.ObjectId.isValid(String(noteId))) {
          const byNote = await Order.findById(noteId);
          if (byNote && byNote.orderSource === "DIGITAL") {
            order = byNote;
          }
        }
      }

      if (order) {
        order.razorpayOrderId = order.razorpayOrderId || rpOrderId;
        order.razorpayPaymentId = rpPaymentId;
        order.paymentMethod = "razorpay";
        order.paymentStatus = "paid";
        order.paidAt = new Date();
        order.paymentDetails = {
          ...(order.paymentDetails || {}),
          razorpayOrderId: rpOrderId,
          razorpayPaymentId: rpPaymentId,
          webhookAt: new Date().toISOString(),
        };
        await order.save();

        if (global.io) {
          global.io.emit("payment:confirmed", { orderId: String(order._id) });
        }
      }
    }

    return res.json({ status: "ok", success: true });
  } catch (err) {
    console.error("razorpayWebhook", err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.upiSubmit = async (req, res) => {
  try {
    const { orderId, amount, utrNumber, screenshotBase64 } = req.body;

    if (!orderId) {
      return res.status(400).json({ success: false, message: "orderId is required" });
    }

    const order = await findDigitalOrder(orderId);
    if (!order) {
      return res.status(404).json({ success: false, message: "Order not found" });
    }

    let screenshotUrl = "";
    if (screenshotBase64 && String(screenshotBase64).length > 0) {
      const raw = String(screenshotBase64).trim();
      const dataUri = raw.startsWith("data:") ? raw : `data:image/jpeg;base64,${raw}`;
      const uploaded = await cloudinary.uploader.upload(dataUri, {
        folder: "restaurant/upi-receipts",
      });
      screenshotUrl = uploaded.secure_url;
    }

    const nextDetails = {
      ...(order.paymentDetails || {}),
      submittedAt: new Date().toISOString(),
    };

    if (utrNumber != null && String(utrNumber).trim() !== "") {
      const digits = String(utrNumber).replace(/\D/g, "");
      if (digits.length === 12) {
        nextDetails.utrNumber = digits;
      }
    }

    if (amount != null && amount !== "") {
      nextDetails.clientSubmittedAmount = Number(amount);
    }

    if (screenshotUrl) {
      nextDetails.screenshotUrl = screenshotUrl;
    }

    order.paymentMethod = "upi";
    order.paymentStatus = "pending_verification";
    order.paymentDetails = nextDetails;
    await order.save();

    return res.json({ success: true, order });
  } catch (err) {
    console.error("upiSubmit", err);
    return res.status(500).json({ success: false, message: err.message || "UPI submit failed" });
  }
};

exports.cashUpdate = async (req, res) => {
  try {
    const { orderId } = req.body;
    if (!orderId) {
      return res.status(400).json({ success: false, message: "orderId is required" });
    }

    const order = await findDigitalOrder(orderId);
    if (!order) {
      return res.status(404).json({ success: false, message: "Order not found" });
    }

    order.paymentMethod = "cash";
    order.paymentStatus = "pending";
    await order.save();

    return res.json({ success: true, order });
  } catch (err) {
    console.error("cashUpdate", err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.confirmPaymentStaff = async (req, res) => {
  try {
    const { orderId } = req.params;
    const { paymentMethod } = req.body || {};
    const order = await Order.findById(orderId);
    if (!order) {
      return res.status(404).json({ success: false, message: "Order not found" });
    }
    if (order.orderSource !== "DIGITAL") {
      return res.status(400).json({ success: false, message: "Not a digital menu order" });
    }

    const normalizedMethod =
      typeof paymentMethod === "string" ? paymentMethod.trim().toLowerCase() : "";
    const methodMap = {
      cash: "Cash",
      upi: "UPI",
      phonepe: "PhonePe",
      gpay: "GPay",
      paytm: "Paytm",
      card: "Card",
      other: "Other",
      razorpay: "razorpay",
    };
    if (normalizedMethod && methodMap[normalizedMethod]) {
      order.paymentMethod = methodMap[normalizedMethod];
    }

    order.paymentStatus = "paid";
    order.paidAt = new Date();
    await order.save();

    if (global.io) {
      global.io.emit("payment:confirmed", { orderId: String(order._id) });
    }

    return res.json({ success: true, data: order });
  } catch (err) {
    console.error("confirmPaymentStaff", err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports._verifyPaymentSignature = verifyPaymentSignature;
