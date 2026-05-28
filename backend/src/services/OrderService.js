const Order = require("../models/Order/OrderSchema");
const SaleService = require("./SaleService");
const Counter = require("../models/System/CounterSchema");
const Settings = require("../models/Settings");
const { calculatePricing } = require("./PricingService");

async function generateOrderNumber() {
  const counterKey = "order_number";

  const latest = await Order.findOne({ orderNumber: /^ORD-\d+$/ })
    .sort({ orderNumber: -1 })
    .select("orderNumber")
    .lean();
  const latestSeq = latest
    ? Number(String(latest.orderNumber).replace("ORD-", "")) || 0
    : 0;

  await Counter.updateOne(
    { key: counterKey },
    { $max: { seq: latestSeq } },
    { upsert: true }
  );

  const counter = await Counter.findOneAndUpdate(
    { key: counterKey },
    { $inc: { seq: 1 } },
    { new: true, upsert: true }
  ).lean();

  return `ORD-${String(counter.seq).padStart(5, "0")}`;
}

async function createOrder(data) {
  const {
    items,
    customerName,
    phone,
    tableNumber,
    orderType,
    paymentMethod,
    notes,
  } = data;

  const [orderNumber, settingsDoc] = await Promise.all([
    generateOrderNumber(),
    Settings.findOne(),
  ]);

  let settings = settingsDoc;
  if (!settings) settings = { gstRate: 0, discountType: "percentage", discountValue: 0 };

  const gstRate = settings.gstRate || 0;
  let discount = 0;

  const subtotalRaw = items.reduce((sum, item) => sum + (Number(item.price) || 0) * (Number(item.quantity) || 0), 0);

  if (settings.discountType === "percentage") {
    discount = (subtotalRaw * (settings.discountValue || 0)) / 100;
  } else {
    discount = settings.discountValue || 0;
  }

  const formattedItems = items.map((item) => ({
    product: item.productId || item.product,
    name: item.name,
    price: item.price,
    quantity: item.quantity,
  }));

  const pricing = calculatePricing({
    items: formattedItems,
    discount,
    gstRate,
  });

  // Centralized orderSource assignment (single source of truth)
  const finalOrderType = orderType || "online";
  const orderSource = finalOrderType === "online" ? "DIGITAL" : "POS";

  const initialStatus = orderSource === "POS" ? "Completed" : "Pending";

  const isDigital = orderSource === "DIGITAL";
  const initialPaymentMethod = isDigital
    ? paymentMethod || "cash"
    : paymentMethod || "Cash";
  const initialPaymentStatus = isDigital ? "pending" : "paid";

  const order = await Order.create({
    orderNumber,
    items: formattedItems,
    customerName: customerName || "Walk-in",
    phone,
    tableNumber,
    orderType: finalOrderType,
    orderSource, 
    status: initialStatus, 
    paymentMethod: initialPaymentMethod,
    paymentStatus: initialPaymentStatus,
    discount: pricing.discount,
    subtotal: pricing.subtotal,
    gstRate: pricing.gstRate,
    gstAmount: pricing.gstAmount,
    taxableAmount: pricing.taxableAmount,
    totalAmount: pricing.totalAmount,
    notes,
  });

  if (orderSource === "POS" && initialStatus === "Completed") {
    await SaleService.createSaleFromOrder(order, order.paymentMethod);
    order.saleCreated = true;
  }

  return order;
}

async function deletePendingOrder(id) {
  const deleted = await Order.findOneAndDelete({
    _id: id,
    orderSource: "DIGITAL",
    paymentStatus: "pending",
    status: "Pending",
  });
  if (deleted) {
    return { success: true };
  }
  const exists = await Order.findById(id).lean();
  const err = new Error(
    exists ? "Order cannot be cancelled" : "Order not found"
  );
  err.statusCode = exists ? 400 : 404;
  throw err;
}

async function getOrders(options = {}) {
  const {
    page = 1,
    limit = 50, 
    status,
    orderSource,
    orderType,
    sortBy = "createdAt",
    sortOrder = "desc",
    paymentBucket,
  } = options;

  const query = {};
  if (paymentBucket && paymentBucket !== "all") {
    if (paymentBucket === "cash_pending") {
      query.paymentMethod = "cash";
      query.paymentStatus = "pending";
    } else if (paymentBucket === "online_pending" || paymentBucket === "upi_pending") {
      query.paymentMethod = "razorpay";
      query.paymentStatus = "pending";
    } else if (paymentBucket === "paid") {
      query.paymentStatus = "paid";
    }
  }
  if (status) {
    // Check if status is a comma-separated list
    if (status.includes(",")) {
      query.status = { $in: status.split(",").map(s => s.trim()) };
    } else {
      query.status = status;
    }
  }
  if (orderSource) query.orderSource = orderSource;
  if (orderType) query.orderType = orderType;

  const skip = (page - 1) * limit;
  const sort = { [sortBy]: sortOrder === "asc" ? 1 : -1 };

  const [orders, total] = await Promise.all([
    Order.find(query)
      .populate("items.product", "name sku") 
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(), 
    Order.countDocuments(query),
  ]);

  return {
    data: orders,
    pagination: {
      total,
      page: parseInt(page),
      limit: parseInt(limit),
      totalPages: Math.ceil(total / limit),
      hasMore: skip + orders.length < total,
    },
  };
}

async function updateOrderStatus(id, status, paymentMethod) {
  const allowedStatuses = [
    "Pending",
    "Accepted",
    "Preparing",
    "Ready",
    "Completed",
    "Cancelled",
  ];

  if (!allowedStatuses.includes(status)) {
    throw new Error("Invalid order status");
  }

  const orderBefore = await Order.findById(id);
  if (!orderBefore) throw new Error("Order not found");

  if (orderBefore.orderSource === "POS" && status === "Pending") {
    throw new Error("POS orders cannot be moved to Pending status");
  }

  const updateData = { status };
  
  if (paymentMethod) {
    updateData.paymentMethod = paymentMethod;
  }

  const order = await Order.findByIdAndUpdate(
    id,
    updateData,
    { new: true }
  ).populate("items.product");

  if (!order) throw new Error("Order not found");

  if (order.orderSource === "DIGITAL" && status === "Completed") {
    await SaleService.createSaleFromOrder(order, order.paymentMethod);
  }

  if (status === "Cancelled") {
    await SaleService.reverseSaleFromOrder(orderBefore);
  }

  return order;
}

module.exports = {
  createOrder,
  deletePendingOrder,
  getOrders,
  updateOrderStatus,
};
