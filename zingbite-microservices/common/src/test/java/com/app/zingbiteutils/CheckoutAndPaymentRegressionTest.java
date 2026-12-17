package com.app.zingbiteutils;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.app.zingbitemodels.ComboMapping;
import com.app.zingbitemodels.Menu;
import com.app.zingbitemodels.OrderItem;
import com.app.zingbitemodels.OrderStatus;
import com.app.zingbitemodels.Orders;
import com.app.zingbitemodels.Payment;
import com.app.zingbitemodels.Restaurant;
import com.app.zingbitemodels.User;
import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import java.util.Date;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.hibernate.Session;
import org.hibernate.Transaction;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

class CheckoutAndPaymentRegressionTest {

    @BeforeAll
    static void enableTestMode() {
        System.setProperty("zingbite.test", "true");
        System.setProperty("ZINGBITE_PAYMENT_TEST_MODE", "true");
        System.setProperty("ZINGBITE_COUPONS", "ZING50,FREEDEL,WELCOME20");
    }

    private SeedFixture seedFixture(int itemStock, int ingredientStock, int comboStock) {
        try (Session session = DBUtils.openSession()) {
            Transaction tx = session.beginTransaction();
            String suffix = UUID.randomUUID().toString().substring(0, 8);
            User user = new User("Buyer " + suffix, "buyer_" + suffix + "@example.com", "hash", 9876543210L, "Old Address");
            user.setLatitude(12.91);
            user.setLongitude(77.61);
            session.persist(user);

            Restaurant restaurant = new Restaurant("Test Rest " + suffix, "25 mins", "Indian", "Street 1", 4.5f, true, 1, "img.png");
            restaurant.setOpen(true);
            restaurant.setActive(true);
            session.persist(restaurant);

            Menu item = new Menu(restaurant, "Biryani " + suffix, 250.0, "Spicy biryani", true, "biryani.png", itemStock);
            session.persist(item);

            Menu ingredient = new Menu(restaurant, "Raita " + suffix, 40.0, "Cool raita", true, "raita.png", ingredientStock);
            session.persist(ingredient);

            Menu combo = new Menu(restaurant, "Combo " + suffix, 280.0, "Biryani + Raita", true, "combo.png", comboStock);
            combo.setType("COMBO");
            session.persist(combo);
            session.flush();

            session.persist(new ComboMapping(combo.getMenuId(), ingredient.getMenuId()));
            tx.commit();
            return new SeedFixture(user.getUserID(), restaurant.getRestaurantId(), item.getMenuId(), ingredient.getMenuId(), combo.getMenuId());
        }
    }

    private JsonObject buildOrderInput(int restaurantId, String paymentMethod, String requestId, int[]... idQtyPairs) {
        JsonObject input = new JsonObject();
        input.addProperty("action", "createOrder");
        input.addProperty("paymentMethod", paymentMethod);
        input.addProperty("restaurantId", restaurantId);
        input.addProperty("deliveryAddress", "42 Market Road");
        input.addProperty("deliveryPhone", "9123456789");
        input.addProperty("latitude", 12.95);
        input.addProperty("longitude", 77.65);
        if (requestId != null) {
            input.addProperty("requestId", requestId);
        }
        JsonArray items = new JsonArray();
        for (int[] pair : idQtyPairs) {
            JsonObject row = new JsonObject();
            row.addProperty("id", pair[0]);
            row.addProperty("qty", pair[1]);
            items.add(row);
        }
        input.add("items", items);
        return input;
    }

    @Test
    void rejectsDuplicateLineItemsThatCollectivelyExceedStock() {
        SeedFixture seed = seedFixture(4, 10, 5);
        JsonObject input = buildOrderInput(seed.restaurantId, "COD", "dup-" + UUID.randomUUID(),
                new int[]{seed.itemId, 3}, new int[]{seed.itemId, 3});

        assertThrows(IllegalArgumentException.class, () -> CheckoutService.create(seed.userId, input));

        try (Session session = DBUtils.openSession()) {
            assertEquals(4, session.get(Menu.class, seed.itemId).getQuantity());
        }
    }

    @Test
    void rejectsComboWhenConstituentIngredientStockIsInsufficient() {
        SeedFixture seed = seedFixture(10, 1, 5);
        JsonObject input = buildOrderInput(seed.restaurantId, "COD", "combo-" + UUID.randomUUID(),
                new int[]{seed.comboId, 2});

        assertThrows(IllegalArgumentException.class, () -> CheckoutService.create(seed.userId, input));

        try (Session session = DBUtils.openSession()) {
            assertEquals(5, session.get(Menu.class, seed.comboId).getQuantity());
            assertEquals(1, session.get(Menu.class, seed.ingredientId).getQuantity());
        }
    }

    @Test
    void concurrentCheckoutsForLastStockUnitAllowOnlyOneWinner() throws Exception {
        SeedFixture seed = seedFixture(1, 5, 5);
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch go = new CountDownLatch(1);
        ExecutorService pool = Executors.newFixedThreadPool(2);

        Callable<Boolean> task = () -> {
            ready.countDown();
            go.await();
            try {
                CheckoutService.create(seed.userId, buildOrderInput(
                        seed.restaurantId, "COD", "race-" + UUID.randomUUID(), new int[]{seed.itemId, 1}));
                return true;
            } catch (IllegalArgumentException e) {
                return false;
            }
        };

        Future<Boolean> f1 = pool.submit(task);
        Future<Boolean> f2 = pool.submit(task);
        ready.await();
        go.countDown();
        int winners = (f1.get() ? 1 : 0) + (f2.get() ? 1 : 0);
        pool.shutdown();

        assertEquals(1, winners);
        try (Session session = DBUtils.openSession()) {
            assertEquals(0, session.get(Menu.class, seed.itemId).getQuantity());
        }
    }

    @Test
    void cancellingPendingPaymentReleasesReservedStockExactlyOnce() throws Exception {
        SeedFixture seed = seedFixture(5, 4, 3);
        JsonObject created = CheckoutService.create(seed.userId, buildOrderInput(
                seed.restaurantId, "Razorpay", "cancel-" + UUID.randomUUID(), new int[]{seed.comboId, 2}));
        int orderId = Integer.parseInt(created.get("orderId").getAsString().replace("ZB-", ""));

        try (Session session = DBUtils.openSession()) {
            assertEquals(1, session.get(Menu.class, seed.comboId).getQuantity());
            assertEquals(2, session.get(Menu.class, seed.ingredientId).getQuantity());
        }

        assertTrue(PaymentService.getInstance().processOrderCancellation(orderId, "Aborted"));
        assertFalse(PaymentService.getInstance().processOrderCancellation(orderId, "Aborted again"));

        try (Session session = DBUtils.openSession()) {
            assertEquals(3, session.get(Menu.class, seed.comboId).getQuantity());
            assertEquals(4, session.get(Menu.class, seed.ingredientId).getQuantity());
            List<OrderItem> orderItems = session.createQuery("from OrderItem where orderId = :oid", OrderItem.class)
                    .setParameter("oid", orderId).list();
            for (OrderItem oi : orderItems) {
                assertEquals(0, oi.getReservedQuantity());
            }
        }
    }

    @Test
    void reconciliationDoesNotCancelBeforeExpiryAndRefundsLateCaptureOnCancelledOrder() throws Exception {
        SeedFixture seed = seedFixture(5, 5, 5);
        JsonObject created = CheckoutService.create(seed.userId, buildOrderInput(
                seed.restaurantId, "Razorpay", "recon-" + UUID.randomUUID(), new int[]{seed.itemId, 1}));
        int orderId = Integer.parseInt(created.get("orderId").getAsString().replace("ZB-", ""));

        try (Session session = DBUtils.openSession()) {
            Transaction tx = session.beginTransaction();
            Orders o = session.get(Orders.class, orderId);
            o.setStatusUpdatedAt(new Date(System.currentTimeMillis() - 180_000L)); // 3 minutes old, < 30 min expiry
            Payment p = session.createQuery("from Payment where orderId = :oid", Payment.class)
                    .setParameter("oid", orderId).uniqueResult();
            p.setCreatedAt(new Date(System.currentTimeMillis() - 180_000L));
            tx.commit();
        }

        PaymentService.getInstance().reconcileOrder(orderId);
        try (Session session = DBUtils.openSession()) {
            assertEquals(OrderStatus.PENDING_PAYMENT, session.get(Orders.class, orderId).getOrderStatus());
        }

        assertTrue(PaymentService.getInstance().processOrderCancellation(orderId, "Expired"));
        assertFalse(PaymentService.getInstance().processOrderCapture(orderId, "txn_late_123", "Razorpay"));

        try (Session session = DBUtils.openSession()) {
            Payment p = session.createQuery("from Payment where orderId = :oid", Payment.class)
                    .setParameter("oid", orderId).uniqueResult();
            assertEquals("REFUNDED", p.getStatus());
            assertEquals("txn_late_123", p.getTransactionId());
        }
    }

    @Test
    void orderPreservesCheckoutDestinationWhenCustomerUpdatesProfile() throws Exception {
        SeedFixture seed = seedFixture(5, 5, 5);
        JsonObject created = CheckoutService.create(seed.userId, buildOrderInput(
                seed.restaurantId, "COD", "dest-" + UUID.randomUUID(), new int[]{seed.itemId, 1}));
        int orderId = Integer.parseInt(created.get("orderId").getAsString().replace("ZB-", ""));

        try (Session session = DBUtils.openSession()) {
            Transaction tx = session.beginTransaction();
            User user = session.get(User.class, seed.userId);
            user.setAddress("New Profile Address");
            user.setPhoneNumber(9000000001L);
            user.setLatitude(13.5);
            user.setLongitude(78.5);
            tx.commit();
        }

        try (Session session = DBUtils.openSession()) {
            Orders order = session.get(Orders.class, orderId);
            assertEquals("42 Market Road", order.getDeliveryAddress());
            assertEquals("9123456789", order.getDeliveryPhone());
            assertEquals(12.95, order.getDeliveryLatitude(), 0.0001);
            assertEquals(77.65, order.getDeliveryLongitude(), 0.0001);
        }
    }

    @Test
    void checkoutRequestKeyReplaysOriginalOrderWithoutDoubleReservingStock() throws Exception {
        SeedFixture seed = seedFixture(5, 5, 5);
        String key = "idem-" + UUID.randomUUID();
        JsonObject payload = buildOrderInput(seed.restaurantId, "COD", key, new int[]{seed.itemId, 2});

        JsonObject first = CheckoutService.create(seed.userId, payload);
        JsonObject second = CheckoutService.create(seed.userId, payload);

        assertEquals(first.get("orderId").getAsString(), second.get("orderId").getAsString());
        assertTrue(second.get("replayed").getAsBoolean());
        try (Session session = DBUtils.openSession()) {
            assertEquals(3, session.get(Menu.class, seed.itemId).getQuantity());
        }

        JsonObject conflictingPayload = buildOrderInput(seed.restaurantId, "COD", key, new int[]{seed.itemId, 3});
        assertThrows(IllegalStateException.class, () -> CheckoutService.create(seed.userId, conflictingPayload));

        JsonObject secondKeyPayload = buildOrderInput(seed.restaurantId, "COD", "other-" + UUID.randomUUID(), new int[]{seed.itemId, 1});
        JsonObject third = CheckoutService.create(seed.userId, secondKeyPayload);
        assertNotEquals(first.get("orderId").getAsString(), third.get("orderId").getAsString());
    }

    private record SeedFixture(int userId, int restaurantId, int itemId, int ingredientId, int comboId) {}
}
