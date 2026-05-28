const express = require("express");
const router = express.Router();
const OrderController = require("../controllers/OrderController");

router.post("/", OrderController.createOrder);
router.get("/", OrderController.getOrders);
router.delete("/:id", OrderController.deletePendingOrder);
router.put("/:id/status", OrderController.updateStatus);

module.exports = router;
