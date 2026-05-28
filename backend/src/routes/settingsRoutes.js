const express = require("express");
const router = express.Router();
const { getSettings, updateSettings, getUpiQrPublic } = require("../controllers/SettingsController");

router.get("/upi-qr", getUpiQrPublic);
router.get("/", getSettings);
router.put("/", updateSettings);

module.exports = router;
