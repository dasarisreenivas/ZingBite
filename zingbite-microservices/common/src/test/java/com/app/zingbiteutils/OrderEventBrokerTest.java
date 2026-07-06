package com.app.zingbiteutils;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.google.gson.JsonObject;
import java.lang.reflect.Method;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;

class OrderEventBrokerTest {

    @Test
    void remoteBridgeDeliversMailboxUserAndAdminTopics() throws Exception {
        OrderEventBroker broker = OrderEventBroker.getInstance();
        String userTopic = "topic:mailbox:123";
        String adminTopic = "topic:mailbox:all";
        String otherUserTopic = "topic:mailbox:456";
        String userPayload = "{\"event\":\"email_status_updated\",\"emailId\":42}";
        String adminPayload = "{\"event\":\"email_created\",\"emailId\":43}";
        CountDownLatch userReceived = new CountDownLatch(1);
        CountDownLatch adminReceived = new CountDownLatch(1);
        CountDownLatch otherUserReceived = new CountDownLatch(1);
        AtomicReference<String> userDelivered = new AtomicReference<>();
        AtomicReference<String> adminDelivered = new AtomicReference<>();

        OrderEventBroker.SSEListener userListener = data -> {
            userDelivered.set(data);
            userReceived.countDown();
        };
        OrderEventBroker.SSEListener adminListener = data -> {
            adminDelivered.set(data);
            adminReceived.countDown();
        };
        OrderEventBroker.SSEListener otherUserListener = data -> otherUserReceived.countDown();

        broker.addTopicListener(userTopic, userListener);
        broker.addTopicListener(adminTopic, adminListener);
        broker.addTopicListener(otherUserTopic, otherUserListener);
        try {
            receiveRemoteBridgeEvent(broker, userTopic, userPayload);
            receiveRemoteBridgeEvent(broker, adminTopic, adminPayload);

            assertTrue(userReceived.await(1, TimeUnit.SECONDS));
            assertTrue(adminReceived.await(1, TimeUnit.SECONDS));
            assertEquals(userPayload, userDelivered.get());
            assertEquals(adminPayload, adminDelivered.get());
            assertEquals(1L, otherUserReceived.getCount());
        } finally {
            broker.removeTopicListener(userTopic, userListener);
            broker.removeTopicListener(adminTopic, adminListener);
            broker.removeTopicListener(otherUserTopic, otherUserListener);
        }
    }

    private static void receiveRemoteBridgeEvent(OrderEventBroker broker, String topic, String payload) throws Exception {
        JsonObject envelope = new JsonObject();
        envelope.addProperty("source", UUID.randomUUID().toString());
        envelope.addProperty("kind", "topic");
        envelope.addProperty("target", topic);
        envelope.addProperty("data", payload);

        Method receiveBridgeEvent = OrderEventBroker.class.getDeclaredMethod("receiveBridgeEvent", String.class);
        receiveBridgeEvent.setAccessible(true);
        receiveBridgeEvent.invoke(broker, envelope.toString());
    }
}
