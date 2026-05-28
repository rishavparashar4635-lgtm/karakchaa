const express = require("express");
const router = express.Router();
const PaymentController = require("../controllers/PaymentController");
const { AuthMiddleware } = require("../middleware/AuthMiddleware");

router.post("/create-razorpay-order", PaymentController.createRazorpayOrder);
router.post("/verify-razorpay", PaymentController.verifyRazorpay);
router.post("/cash-update", PaymentController.cashUpdate);
router.patch("/cash-confirm/:orderId", AuthMiddleware, PaymentController.confirmPaymentStaff);
router.patch("/upi-confirm/:orderId", AuthMiddleware, PaymentController.confirmPaymentStaff);

module.exports = router;
