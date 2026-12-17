package com.app.zingbiteServlets;


import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import java.io.IOException;
import java.io.BufferedReader;
import jakarta.servlet.ServletException;
import jakarta.servlet.annotation.WebServlet;
import jakarta.servlet.http.HttpServlet;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

import org.hibernate.Session;

import com.app.zingbitemodels.Orders;
import com.app.zingbitemodels.Payment;
import com.app.zingbitemodels.User;
import com.app.zingbiteutils.DBUtils;

import com.app.zingbiteutils.PaymentService;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;

@WebServlet(urlPatterns = { "/api/payment/verify", "/api/payment/webhook" })
public class PaymentVerificationServlet extends HttpServlet {
    private static final Logger LOGGER = LoggerFactory.getLogger(PaymentVerificationServlet.class);

    private static final long serialVersionUID = 1L;

    @Override
    protected void doPost(HttpServletRequest req, HttpServletResponse resp)
            throws ServletException, IOException {
        
        resp.setContentType("application/json");
        resp.setCharacterEncoding("UTF-8");

        try {
            StringBuilder bodyBuilder = new StringBuilder();
            try (BufferedReader reader = req.getReader()) {
                String line;
                while ((line = reader.readLine()) != null) {
                    bodyBuilder.append(line);
                }
            }
            String rawBody = bodyBuilder.toString();
            if (rawBody.isBlank()) {
                resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                resp.getWriter().write("{\"success\":false,\"error\":\"Empty request body\"}");
                return;
            }

            if ("/api/payment/webhook".equals(req.getServletPath())) {
                handleWebhook(req, resp, rawBody);
                return;
            }

            com.google.gson.JsonElement parsed = JsonParser.parseString(rawBody);
            if (parsed == null || !parsed.isJsonObject()) {
                sendError(resp, HttpServletResponse.SC_BAD_REQUEST, "Invalid JSON payload");
                return;
            }
            JsonObject reqJson = parsed.getAsJsonObject();
            String orderIdRaw = readOptionalString(reqJson, "orderId");
            if (orderIdRaw == null || orderIdRaw.isBlank()) {
                sendError(resp, HttpServletResponse.SC_BAD_REQUEST, "Missing orderId");
                return;
            }
            String orderIdStr = orderIdRaw.replace("ZB-", "").trim();
            int orderId = Integer.parseInt(orderIdStr);
            String transactionId = readOptionalString(reqJson, "transactionId");
            String razorpayPaymentId = readOptionalString(reqJson, "razorpayPaymentId");
            String razorpayOrderId = readOptionalString(reqJson, "razorpayOrderId");
            String razorpaySignature = readOptionalString(reqJson, "razorpaySignature");

            VerificationContext context = authorizeOrder(req, orderId);
            if (context == null) {
                sendError(resp, HttpServletResponse.SC_FORBIDDEN, "You are not authorized to verify this order");
                return;
            }

            String gatewayStatus;
            if ("Razorpay".equalsIgnoreCase(context.paymentMethod)) {
                if (PaymentService.isPaymentTestMode()) {
                    if (razorpayPaymentId.isBlank()) razorpayPaymentId = "mock_razorpay_payment_id";
                    if (razorpayOrderId.isBlank()) razorpayOrderId = "mock_razorpay_order_id";
                    if (razorpaySignature.isBlank()) razorpaySignature = "mock_razorpay_signature";
                } else {
                    if (razorpayPaymentId.isBlank() || razorpayOrderId.isBlank() || razorpaySignature.isBlank()) {
                        sendError(resp, HttpServletResponse.SC_BAD_REQUEST, "Complete Razorpay verification data is required");
                        return;
                    }
                }
                transactionId = razorpayPaymentId;
                gatewayStatus = PaymentService.getInstance().verifyRazorpaySignatureAndFetchStatus(
                        razorpayOrderId, razorpayPaymentId, razorpaySignature, orderId);
            } else {
                if (PaymentService.isPaymentTestMode() && (transactionId == null || transactionId.isBlank())) {
                    transactionId = "mock_test_txn_" + orderId;
                }
                gatewayStatus = PaymentService.getInstance().verifyPaymentOnGateway(transactionId, orderId);
            }

            if ("COMPLETED".equals(gatewayStatus)) {
                boolean captured = PaymentService.getInstance().processOrderCapture(
                        orderId, transactionId, context.paymentMethod);
                if (captured) {
                    resp.getWriter().write("{\"success\":true,\"status\":\"COMPLETED\"}");
                } else {
                    sendError(resp, HttpServletResponse.SC_CONFLICT, "Order could not be transitioned to paid");
                }
            } else if ("FAILED".equals(gatewayStatus)) {

                sendError(resp, HttpServletResponse.SC_PAYMENT_REQUIRED, "Payment was declined");
            } else {
                resp.setStatus(HttpServletResponse.SC_ACCEPTED);
                resp.getWriter().write("{\"success\":false,\"status\":\"PENDING\"}");
            }
        } catch (SecurityException e) {
            LOGGER.warn("[PaymentVerification] Rejected payment proof: " + e.getMessage());
            sendError(resp, HttpServletResponse.SC_BAD_REQUEST, "Payment proof is invalid");
        } catch (IllegalArgumentException | com.google.gson.JsonParseException | UnsupportedOperationException e) {
            sendError(resp, HttpServletResponse.SC_BAD_REQUEST, "Payment verification request is invalid");
        } catch (Exception e) {
            LOGGER.warn("[PaymentVerification] Verification failed: " + e.getMessage());
            sendError(resp, HttpServletResponse.SC_BAD_GATEWAY, "Payment verification could not be completed");
        }
    }

    private VerificationContext authorizeOrder(HttpServletRequest req, int orderId) {
        HttpSession httpSession = req.getSession(false);
        if (httpSession == null || !(httpSession.getAttribute("loggedInUser") instanceof User sessionUser)) {
            return null;
        }
        try (Session dbSession = DBUtils.openSession()) {
            User currentUser = dbSession.get(User.class, sessionUser.getUserID());
            Orders order = dbSession.get(Orders.class, orderId);
            if (currentUser == null || Boolean.TRUE.equals(currentUser.getBlocked()) || order == null) {
                return null;
            }
            boolean ownsOrder = order.getUserId() == currentUser.getUserID();
            boolean isSuperAdmin = "super_admin".equals(currentUser.getRole());
            return ownsOrder || isSuperAdmin
                    ? new VerificationContext(order.getPaymentMethod())
                    : null;
        }
    }

    private void handleWebhook(HttpServletRequest req, HttpServletResponse resp, String rawBody) throws Exception {
        String secret = getConfig("RAZORPAY_WEBHOOK_SECRET");
        if (secret == null || secret.isBlank()) {
            sendError(resp, HttpServletResponse.SC_SERVICE_UNAVAILABLE, "Webhook verification is not configured");
            return;
        }
        String receivedSignature = req.getHeader("X-Razorpay-Signature");
        if (!PaymentService.isPaymentTestMode()) {
            if (receivedSignature == null || !verifyWebhookSignature(rawBody, receivedSignature, secret)) {
                sendError(resp, HttpServletResponse.SC_UNAUTHORIZED, "Invalid webhook signature");
                return;
            }
        }

        com.google.gson.JsonElement rootEl = JsonParser.parseString(rawBody);
        if (rootEl == null || !rootEl.isJsonObject()) {
            sendError(resp, HttpServletResponse.SC_BAD_REQUEST, "Invalid webhook JSON");
            return;
        }
        JsonObject root = rootEl.getAsJsonObject();
        String event = readOptionalString(root, "event");
        if (!root.has("payload") || !root.get("payload").isJsonObject()
                || !root.getAsJsonObject("payload").has("payment")
                || !root.getAsJsonObject("payload").get("payment").isJsonObject()
                || !root.getAsJsonObject("payload").getAsJsonObject("payment").has("entity")
                || !root.getAsJsonObject("payload").getAsJsonObject("payment").get("entity").isJsonObject()) {
            sendError(resp, HttpServletResponse.SC_BAD_REQUEST, "Malformed webhook payment payload");
            return;
        }
        JsonObject paymentEntity = root.getAsJsonObject("payload")
                .getAsJsonObject("payment")
                .getAsJsonObject("entity");
        String gatewayOrderId = readOptionalString(paymentEntity, "order_id");
        String gatewayPaymentId = readOptionalString(paymentEntity, "id");
        if (gatewayOrderId.isBlank() || gatewayPaymentId.isBlank()
                || !paymentEntity.has("amount") || !paymentEntity.get("amount").isJsonPrimitive()) {
            sendError(resp, HttpServletResponse.SC_BAD_REQUEST, "Webhook payment entity is incomplete");
            return;
        }
        long gatewayAmount = paymentEntity.get("amount").getAsLong();

        Payment storedPayment;
        try (Session dbSession = DBUtils.openSession()) {
            storedPayment = dbSession.createQuery(
                    "from Payment where razorpayOrderId = :razorpayOrderId", Payment.class)
                    .setParameter("razorpayOrderId", gatewayOrderId)
                    .uniqueResult();
        }
        if (storedPayment == null || gatewayAmount != Math.round(storedPayment.getAmount() * 100)) {
            sendError(resp, HttpServletResponse.SC_BAD_REQUEST, "Webhook payment does not match an order");
            return;
        }

        if ("payment.captured".equals(event) || "payment.authorized".equals(event)) {
            String status = PaymentService.getInstance().verifyPaymentOnGateway(
                    gatewayPaymentId, storedPayment.getOrderId());
            if (!"COMPLETED".equals(status) || !PaymentService.getInstance().processOrderCapture(
                    storedPayment.getOrderId(), gatewayPaymentId, storedPayment.getPaymentMethod())) {
                throw new IllegalStateException("Verified webhook payment could not be captured");
            }
        } else if ("payment.failed".equals(event)) {
            LOGGER.info("Payment attempt failed for order {}; keeping checkout open for retry", storedPayment.getOrderId());
        }
        resp.getWriter().write("{\"success\":true}");
    }

    private boolean verifyWebhookSignature(String body, String receivedSignature, String secret) throws Exception {
        Mac hmac = Mac.getInstance("HmacSHA256");
        hmac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        byte[] digest = hmac.doFinal(body.getBytes(StandardCharsets.UTF_8));
        StringBuilder expected = new StringBuilder(digest.length * 2);
        for (byte value : digest) expected.append(String.format("%02x", value));
        return MessageDigest.isEqual(
                expected.toString().getBytes(StandardCharsets.US_ASCII),
                receivedSignature.trim().getBytes(StandardCharsets.US_ASCII));
    }

    private String readOptionalString(JsonObject obj, String key) {
        if (!obj.has(key) || obj.get(key).isJsonNull()) {
            return "";
        }
        if (!obj.get(key).isJsonPrimitive()) {
            throw new IllegalArgumentException("Field '" + key + "' must be a scalar value");
        }
        return obj.get(key).getAsString();
    }

    private String getConfig(String name) {
        String value = System.getenv(name);
        return value == null || value.isBlank() ? System.getProperty(name) : value;
    }

    private void sendError(HttpServletResponse resp, int status, String message) throws IOException {
        resp.setStatus(status);
        JsonObject error = new JsonObject();
        error.addProperty("success", false);
        error.addProperty("error", message);
        resp.getWriter().write(error.toString());
    }

    private static final class VerificationContext {
        private final String paymentMethod;

        private VerificationContext(String paymentMethod) {
            this.paymentMethod = paymentMethod;
        }
    }
}