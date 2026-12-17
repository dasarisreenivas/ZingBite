package com.app.zingbiteutils;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.app.zingbitemodels.OrderStatus;
import org.junit.jupiter.api.Test;

class OrderWorkflowTest {

    @Test
    void restaurantCannotBypassPaymentOrCancelDirectly() {
        assertFalse(OrderWorkflow.restaurantCanTransition(OrderStatus.PENDING_PAYMENT, OrderStatus.PLACED));
        assertFalse(OrderWorkflow.restaurantCanTransition(OrderStatus.PENDING_PAYMENT, OrderStatus.ACCEPTED));
        assertFalse(OrderWorkflow.restaurantCanTransition(OrderStatus.PLACED, OrderStatus.CANCELLED));
        assertFalse(OrderWorkflow.restaurantCanTransition(OrderStatus.PREPARING, OrderStatus.CANCELLED));
        assertFalse(OrderWorkflow.restaurantCanTransition(OrderStatus.READY_FOR_PICKUP, OrderStatus.PICKED_UP));
        assertFalse(OrderWorkflow.restaurantCanTransition(OrderStatus.OUT_FOR_DELIVERY, OrderStatus.DELIVERED));
    }

    @Test
    void restaurantCanAdvancePermittedFulfilmentSteps() {
        assertTrue(OrderWorkflow.restaurantCanTransition(OrderStatus.PLACED, OrderStatus.ACCEPTED));
        assertTrue(OrderWorkflow.restaurantCanTransition(OrderStatus.ACCEPTED, OrderStatus.PREPARING));
        assertTrue(OrderWorkflow.restaurantCanTransition(OrderStatus.PREPARING, OrderStatus.READY_FOR_PICKUP));
    }

    @Test
    void deliveryTransitionsRestrictToRiderSteps() {
        assertFalse(OrderWorkflow.deliveryCanTransition(OrderStatus.PENDING_PAYMENT, OrderStatus.PLACED));
        assertFalse(OrderWorkflow.deliveryCanTransition(OrderStatus.PLACED, OrderStatus.CANCELLED));
        assertTrue(OrderWorkflow.deliveryCanTransition(OrderStatus.READY_FOR_PICKUP, OrderStatus.PICKED_UP));
        assertTrue(OrderWorkflow.deliveryCanTransition(OrderStatus.PICKED_UP, OrderStatus.OUT_FOR_DELIVERY));
        assertTrue(OrderWorkflow.deliveryCanTransition(OrderStatus.OUT_FOR_DELIVERY, OrderStatus.DELIVERED));
    }
}
