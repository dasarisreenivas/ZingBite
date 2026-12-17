package com.app.zingbiteutils;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

class EmailTemplatesTest {
    @Test
    void mailboxMessageUsesBrandedTemplateAndEscapesContent() {
        String html = EmailTemplates.mailboxMessage(
            "Message",
            "Message from ZingBite admin",
            "Admin <script>",
            "Payout",
            "Hello <b>there</b>"
        );

        assertTrue(html.contains("<h1>ZingBite</h1>"));
        assertTrue(html.contains("support@zingbite.com"));
        assertTrue(html.contains("Open Mailbox"));
        assertTrue(html.contains("Admin &lt;script&gt;"));
        assertTrue(html.contains("Hello &lt;b&gt;there&lt;&#x2F;b&gt;"));
        assertFalse(html.contains("Hello <b>there</b>"));
    }

    @Test
    void orderAndApplicationTemplatesEscapeDynamicFieldsAndHandleNulls() {
        String orderHtml = EmailTemplates.orderStatusUpdate("Asha", 12, "<img src=x>");
        assertTrue(orderHtml.contains("&lt;img src=x&gt;"));
        assertFalse(orderHtml.contains("<img src=x>"));

        String placedHtml = EmailTemplates.orderPlaced("Asha", 12, 100.0f, "<script>alert(1)</script>");
        assertTrue(placedHtml.contains("&lt;script&gt;"));
        assertFalse(placedHtml.contains("<script>alert(1)</script>"));

        String appHtml = EmailTemplates.applicationStatusUpdate("Asha", "Chef <b>Lead</b>", null);
        assertTrue(appHtml.contains("Chef &lt;b&gt;Lead&lt;&#x2F;b&gt;"));
        assertFalse(appHtml.contains("Chef <b>Lead</b>"));
    }
}
