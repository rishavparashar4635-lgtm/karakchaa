const orderService = require("../services/OrderService");

class OrderController {
    async createOrder(req, res, next) {
        try {
            const order = await orderService.createOrder(req.body);

            res.status(201).json({
                success: true,
                data: order,
            });
        } catch (err) {
            next(err);
        }
    }
    async getOrders(req, res, next) {
        try {
            const {
                page,
                limit,
                status,
                orderSource,
                orderType,
                sortBy,
                sortOrder,
                paymentBucket,
            } = req.query;

            const result = await orderService.getOrders({
                page: page ? parseInt(page) : undefined,
                limit: limit ? parseInt(limit) : undefined,
                status,
                orderSource,
                orderType,
                sortBy,
                sortOrder,
                paymentBucket,
            });

            res.json({
                success: true,
                ...result, 
            });
        } catch (err) {
            next(err);
        }
    }

    async updateStatus(req, res, next) {
        try {
            const order = await orderService.updateOrderStatus(
                req.params.id,
                req.body.status,
                req.body.paymentMethod
            );

            res.json({
                success: true,
                data: order,
            });
        } catch (err) {
            next(err);
        }
    }

    async deletePendingOrder(req, res) {
        try {
            const result = await orderService.deletePendingOrder(req.params.id);
            res.json(result);
        } catch (err) {
            const code = err.statusCode || 500;
            res.status(code).json({
                success: false,
                message: err.message || "Failed to delete order",
            });
        }
    }
}

module.exports = new OrderController();
