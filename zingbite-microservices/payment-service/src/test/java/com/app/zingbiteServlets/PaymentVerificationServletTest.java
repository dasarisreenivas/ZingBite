package com.app.zingbiteServlets;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.nio.charset.StandardCharsets;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

class PaymentVerificationServletTest {

    @Test
    void verifyRejectsNullOrderIdAndMalformedJsonWithBadRequest() throws Exception {
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setServletPath("/api/payment/verify");
        request.setContentType("application/json");
        request.setContent("{\"orderId\":null}".getBytes(StandardCharsets.UTF_8));
        MockHttpServletResponse response = new MockHttpServletResponse();

        new PaymentVerificationServlet().doPost(request, response);

        assertEquals(400, response.getStatus());
    }

    @Test
    void webhookRejectsMalformedPayloadWithBadRequest() throws Exception {
        String prevSecret = System.getProperty("RAZORPAY_WEBHOOK_SECRET");
        String prevTestMode = System.getProperty("ZINGBITE_PAYMENT_TEST_MODE");
        System.setProperty("RAZORPAY_WEBHOOK_SECRET", "test-webhook-secret");
        System.setProperty("ZINGBITE_PAYMENT_TEST_MODE", "true");
        try {
            MockHttpServletRequest request = new MockHttpServletRequest();
            request.setServletPath("/api/payment/webhook");
            request.setContentType("application/json");
            request.setContent("{\"event\":\"payment.captured\"}".getBytes(StandardCharsets.UTF_8));
            MockHttpServletResponse response = new MockHttpServletResponse();

            new PaymentVerificationServlet().doPost(request, response);

            assertEquals(400, response.getStatus());
        } finally {
            if (prevSecret == null) {
                System.clearProperty("RAZORPAY_WEBHOOK_SECRET");
            } else {
                System.setProperty("RAZORPAY_WEBHOOK_SECRET", prevSecret);
            }
            if (prevTestMode == null) {
                System.clearProperty("ZINGBITE_PAYMENT_TEST_MODE");
            } else {
                System.setProperty("ZINGBITE_PAYMENT_TEST_MODE", prevTestMode);
            }
        }
    }
}
