package com.app.zingbiteutils;


import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.hibernate.Session;
import org.hibernate.Transaction;

public class DatabaseIndexInitializer {
    private static final Logger LOGGER = LoggerFactory.getLogger(DatabaseIndexInitializer.class);

    public static void initialize() {
        LOGGER.info("[DBIndex] Starting Database Index Initialization...");
        String[][] indexes = {
            {"idx_user_email", "user", "EMAIL"},
            {"idx_user_role_created", "user", "role, CREATEDON"},
            {"idx_orders_user", "orders", "userId"},
            {"idx_orders_rider", "orders", "riderId"},
            {"idx_orders_status", "orders", "orderStatus"},
            {"idx_orders_status_id", "orders", "orderStatus, orderId"},
            {"idx_orders_status_updated", "orders", "orderStatus, statusUpdatedAt"},
            {"idx_orders_restaurant_status", "orders", "restaurantRefId, orderStatus"},
            {"idx_orders_restaurant_status_updated", "orders", "restaurantRefId, orderStatus, statusUpdatedAt"},
            {"idx_orders_restaurant_ref", "orders", "restaurantRefId"},
            {"idx_orderhistory_user_history", "orderhistory", "userId, orderHistoryId"},
            {"idx_orderhistory_order", "orderhistory", "orderId"},
            {"idx_orderitem_order", "orderitem", "orderId"},
            {"idx_orderitem_menu", "orderitem", "menuId"},
            {"idx_payment_order", "payment", "orderId"},
            {"idx_payment_razorpay_order", "payment", "razorpayOrderId"},
            {"idx_menu_restaurant", "menu", "RESTAURANTID"},
            {"idx_menu_restaurant_available", "menu", "RESTAURANTID, ISAVAILABLE"},
            {"idx_menu_type", "menu", "ITEMTYPE"},
            {"idx_combo_mappings_combo", "combo_mappings", "COMBOMENUID"},
            {"idx_combo_mappings_constituent", "combo_mappings", "CONSTITUENTMENUID"},
            {"idx_restaurant_admin", "restaurant", "ADMINID"},
            {"idx_restaurant_active_open", "restaurant", "ISACTIVE, ISOPEN"},
            {"idx_reviews_restaurant_created", "reviews", "restaurantId, createdAt"},
            {"idx_reviews_user_restaurant", "reviews", "userId, restaurantId"},
            {"idx_wishlist_user", "wishlist", "userId"},
            {"idx_wishlist_user_menu", "wishlist", "userId, menuId"},
            {"idx_notifications_user_created", "notifications", "userId, createdAt"},
            {"idx_notifications_user_status", "notifications", "userId, status"},
            {"idx_email_notifications_user", "email_notifications", "userId, id"},
            {"idx_email_notifications_status", "email_notifications", "status"},
            {"idx_applications_user_id", "applications", "user_id, id"},
            {"idx_applications_user_job_status", "applications", "user_id, job_id, status"},
            {"idx_applications_job", "applications", "job_id"},
            {"idx_jobs_closed_id", "jobs", "closed, id"},
            {"idx_restaurant_requests_admin_id", "restaurant_requests", "adminId, id"},
            {"idx_restaurant_requests_admin_status", "restaurant_requests", "adminId, status"},
            {"idx_restaurant_requests_status_id", "restaurant_requests", "status, id"},
            {"idx_order_status_log_order_time", "order_status_log", "orderId, timestamp"},
            {"idx_analytics_event_type_query", "analytics_events", "eventType, searchQuery"},
            {"idx_chat_unread_receiver", "chat_messages", "receiver_id, is_read"}
        };

        try (Session session = DBUtils.openSession()) {
            for (String[] idx : indexes) {
                String idxName = idx[0], table = idx[1], column = idx[2];
                Transaction tx = null;
                try {
                    tx = session.beginTransaction();
                    Number count = (Number) session.createNativeQuery(
                        "SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = :tbl AND index_name = :idx"
                    ).setParameter("tbl", table).setParameter("idx", idxName).getSingleResult();
                    if (count.longValue() == 0) {
                        session.createNativeQuery("CREATE INDEX " + idxName + " ON " + table + " (" + column + ")").executeUpdate();
                        LOGGER.info("[DBIndex] Created index: " + idxName + " ON " + table + " (" + column + ")");
                    } else {
                        LOGGER.info("[DBIndex] Index already exists: " + idxName);
                    }
                    tx.commit();
                } catch (Exception e) {
                    if (tx != null) {
                        try { tx.rollback(); } catch (Exception ignored) {}
                    }
                    LOGGER.warn("[DBIndex] Failed to create index " + idxName + ": " + e.getMessage());
                }
            }

            // Ensure FOOD_TYPE column exists in menu table
            Transaction txCol = null;
            try {
                txCol = session.beginTransaction();
                Number colCount = (Number) session.createNativeQuery(
                    "SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'menu' AND column_name = 'FOOD_TYPE'"
                ).getSingleResult();
                if (colCount.longValue() == 0) {
                    session.createNativeQuery("ALTER TABLE menu ADD COLUMN FOOD_TYPE VARCHAR(50) DEFAULT 'veg'").executeUpdate();
                    LOGGER.info("[DBIndex] Added column FOOD_TYPE to menu table");
                }
                txCol.commit();
            } catch (Exception e) {
                if (txCol != null) {
                    try { txCol.rollback(); } catch (Exception ignored) {}
                }
                LOGGER.warn("[DBIndex] Column check for FOOD_TYPE: " + e.getMessage());
            }
        } catch (Exception e) {
            LOGGER.error("Unexpected error", e);
        }
        LOGGER.info("[DBIndex] Finished database index check/creation.");
    }

    public static void main(String[] args) {
        initialize();
        DBUtils.closeFactory();
    }
}
