package com.app.zingbitedaoimpl;


import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import java.util.List;
import java.util.ArrayList;
import org.hibernate.Session;
import org.hibernate.Transaction;
import org.hibernate.query.Query;
import com.app.zingbitedao.NotificationDAO;
import com.app.zingbitemodels.Notification;
import com.app.zingbiteutils.DBUtils;

public class NotificationDAOImplementation implements NotificationDAO {

    private static final Logger LOGGER = LoggerFactory.getLogger(NotificationDAOImplementation.class);

    @Override
    public boolean addNotification(Notification notification) {
        Session session = null;
        Transaction tx = null;
        try {
            session = DBUtils.openSession();
            tx = session.beginTransaction();
            session.persist(notification);
            tx.commit();
            return true;
        } catch (Exception e) {
            if (tx != null && tx.isActive()) {
                try {
                    tx.rollback();
                } catch (Exception ignored) {}
            }
            LOGGER.error("Unexpected error", e);
        } finally {
            if (session != null && session.isOpen()) {
                session.close();
            }
        }
        return false;
    }

    @Override
    public List<Notification> getNotificationsByUser(int userId) {
        try (Session session = DBUtils.openSession()) {
            String hql = "FROM Notification WHERE userId = :userId ORDER BY createdAt DESC";
            Query<Notification> query = session.createQuery(hql, Notification.class);
            query.setParameter("userId", userId);
            // Limit to last 50 notifications to prevent payload bloating
            query.setMaxResults(50);
            return query.list();
        } catch (Exception e) {
            LOGGER.error("Unexpected error", e);
        }
        return new ArrayList<>();
    }

    @Override
    public boolean markAsRead(int notificationId) {
        Session session = null;
        Transaction tx = null;
        try {
            session = DBUtils.openSession();
            tx = session.beginTransaction();
            Notification n = session.get(Notification.class, notificationId);
            if (n != null) {
                n.setStatus("READ");
                session.merge(n);
                tx.commit();
                return true;
            }
            tx.commit();
        } catch (Exception e) {
            if (tx != null && tx.isActive()) {
                try {
                    tx.rollback();
                } catch (Exception ignored) {}
            }
            LOGGER.error("Unexpected error", e);
        } finally {
            if (session != null && session.isOpen()) {
                session.close();
            }
        }
        return false;
    }

    @Override
    public boolean markAsRead(int notificationId, int userId) {
        Transaction tx = null;
        try (Session session = DBUtils.openSession()) {
            tx = session.beginTransaction();
            int updated = session.createMutationQuery(
                    "UPDATE Notification SET status = 'READ' WHERE id = :id AND userId = :userId")
                    .setParameter("id", notificationId)
                    .setParameter("userId", userId)
                    .executeUpdate();
            tx.commit();
            return updated > 0;
        } catch (Exception e) {
            if (tx != null && tx.isActive()) {
                try {
                    tx.rollback();
                } catch (Exception ignored) {}
            }
            LOGGER.error("Unexpected error", e);
        }
        return false;
    }

    @Override
    public boolean markAllAsRead(int userId) {
        Session session = null;
        Transaction tx = null;
        try {
            session = DBUtils.openSession();
            tx = session.beginTransaction();
            String hql = "UPDATE Notification SET status = 'READ' WHERE userId = :userId AND status = 'UNREAD'";
            Query<?> query = session.createQuery(hql);
            query.setParameter("userId", userId);
            query.executeUpdate();
            tx.commit();
            return true;
        } catch (Exception e) {
            if (tx != null && tx.isActive()) {
                try {
                    tx.rollback();
                } catch (Exception ignored) {}
            }
            LOGGER.error("Unexpected error", e);
        } finally {
            if (session != null && session.isOpen()) {
                session.close();
            }
        }
        return false;
    }

    @Override
    public int getUnreadCount(int userId) {
        try (Session session = DBUtils.openSession()) {
            String hql = "SELECT count(n) FROM Notification n WHERE n.userId = :userId AND n.status = 'UNREAD'";
            Query<Long> query = session.createQuery(hql, Long.class);
            query.setParameter("userId", userId);
            Long count = query.uniqueResult();
            return count != null ? count.intValue() : 0;
        } catch (Exception e) {
            LOGGER.error("Unexpected error", e);
        }
        return 0;
    }
}
