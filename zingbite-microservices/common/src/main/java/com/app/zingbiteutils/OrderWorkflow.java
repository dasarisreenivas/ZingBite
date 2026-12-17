package com.app.zingbiteutils;

import com.app.zingbitemodels.OrderStatus;

/**
 * Role-scoped order status transitions so fulfilment endpoints cannot bypass payment or refund workflows.
 */
public final class OrderWorkflow {

    private OrderWorkflow() {}

    public static boolean restaurantCanTransition(OrderStatus current, OrderStatus target) {
        if (current == null || target == null) {
            return false;
        }
        return switch (current) {
            case PLACED -> target == OrderStatus.ACCEPTED;
            case ACCEPTED -> target == OrderStatus.PREPARING;
            case PREPARING -> target == OrderStatus.READY_FOR_PICKUP;
            default -> false;
        };
    }

    public static boolean deliveryCanTransition(OrderStatus current, OrderStatus target) {
        if (current == null || target == null) {
            return false;
        }
        return switch (current) {
            case READY_FOR_PICKUP -> target == OrderStatus.PICKED_UP;
            case PICKED_UP -> target == OrderStatus.OUT_FOR_DELIVERY;
            case OUT_FOR_DELIVERY -> target == OrderStatus.DELIVERED;
            default -> false;
        };
    }
}
