package com.app.zingbiteutils;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.app.zingbitedaoimpl.NotificationDAOImplementation;
import com.app.zingbitemodels.Notification;
import com.app.zingbiteutils.GroupOrderManager.GroupRoom;
import java.util.HashMap;
import org.junit.jupiter.api.Test;

class CoreCommerceRegressionTest {

    @Test
    void couponValidationTrimsWhitespaceAndClampsSubUnitSurge() {
        String previousCoupons = System.getProperty("ZINGBITE_COUPONS");
        System.setProperty("ZINGBITE_COUPONS", " zing50 , FREEDEL , welcome20 ");
        try {
            assertTrue(CartPricingUtils.validateCoupon("freedel").valid);
            assertTrue(CartPricingUtils.validateCoupon("ZING50").valid);
        } finally {
            if (previousCoupons == null) {
                System.clearProperty("ZINGBITE_COUPONS");
            } else {
                System.setProperty("ZINGBITE_COUPONS", previousCoupons);
            }
        }

        CartPricingUtils.Totals totals = CartPricingUtils.calculateTotals(1200.0, "", 0.25);
        assertEquals(1.0, totals.surgeMultiplier);
        assertEquals(0.0, totals.surgeFee);
        assertEquals(0.0, totals.shipping);

        assertThrows(IllegalArgumentException.class,
                () -> CartPricingUtils.calculateTotals(100.0, "", Double.NaN));
    }

    @Test
    void groupOrderRoomPersistsAndDeserializesTypedParticipantsAndCarts() {
        GroupRoom created = GroupOrderManager.createRoom(15, 101);
        try {
            GroupOrderManager.update(created.roomId, room -> {
                room.participants.add(202);
                room.userCarts.computeIfAbsent(202, ignored -> new HashMap<>()).put(55, 3);
            });

            GroupRoom reloaded = GroupOrderManager.getRoomById(created.roomId);
            assertNotNull(reloaded);
            assertTrue(reloaded.participants.contains(101));
            assertTrue(reloaded.participants.contains(202));
            assertEquals(3, reloaded.userCarts.get(202).get(55));
        } finally {
            GroupOrderManager.removeRoom(created.roomId);
        }
    }

    @Test
    void markAsReadWithUserIdEnforcesOwnership() {
        NotificationDAOImplementation dao = new NotificationDAOImplementation();
        Notification notification = new Notification(501, "Order #9", "Placed");
        assertTrue(dao.addNotification(notification));

        assertFalse(dao.markAsRead(notification.getId(), 999));
        assertTrue(dao.markAsRead(notification.getId(), 501));
    }

    @Test
    void routeOptimizerComputesEndLegDistanceWithoutIndexErrors() {
        RouteOptimizer.RouteResult result = RouteOptimizer.findShortestPath(12.9784, 77.6385, 12.9884, 77.6485);
        assertNotNull(result);
        assertTrue(result.totalDistance > 0.0);
        assertFalse(result.directions.isEmpty());
    }
}
