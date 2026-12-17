package com.app.zingbiteutils;


import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Date;
import java.util.Properties;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import jakarta.mail.Authenticator;
import jakarta.mail.Message;
import jakarta.mail.PasswordAuthentication;
import jakarta.mail.Session;
import jakarta.mail.Transport;
import jakarta.mail.internet.InternetAddress;
import jakarta.mail.internet.MimeMessage;
import org.hibernate.Transaction;
import com.app.zingbitemodels.EmailNotification;
import com.google.gson.JsonObject;

public class EmailService {

    private static final Logger LOGGER = LoggerFactory.getLogger(EmailService.class);
    private static final DateTimeFormatter TIMESTAMP_FORMATTER = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");

    private static final ExecutorService executor = new ThreadPoolExecutor(
        2, 2, 0L, TimeUnit.MILLISECONDS,
        new LinkedBlockingQueue<>(1000),
        new ThreadPoolExecutor.CallerRunsPolicy()
    );

    private static final String SMTP_HOST = AppConfig.get("ZINGBITE_SMTP_HOST", "smtp.gmail.com");
    private static final String SMTP_PORT = AppConfig.get("ZINGBITE_SMTP_PORT", "587");
    private static final String SMTP_USER = AppConfig.get("ZINGBITE_SMTP_USER", "test.zingbite@gmail.com");
    private static final String SMTP_PASS = AppConfig.get("ZINGBITE_SMTP_PASS", "");
    private static final boolean SMTP_DISABLED = AppConfig.get("ZINGBITE_SMTP_DISABLE", "false").equalsIgnoreCase("true")
                                                  || SMTP_PASS.isEmpty();

    public static void shutdown() {
        LOGGER.info("[EmailService] Shutting down email executor pool...");
        executor.shutdown();
        try {
            if (!executor.awaitTermination(5, TimeUnit.SECONDS)) {
                executor.shutdownNow();
            }
            LOGGER.info("[EmailService] Email executor pool shut down successfully.");
        } catch (InterruptedException e) {
            executor.shutdownNow();
            Thread.currentThread().interrupt();
        }
    }

    public static void sendEmailAsync(final int userId, final String recipientEmail, final String subject, final String htmlBody) {
        if (SMTP_DISABLED) {
            LOGGER.info("[EmailService] SMTP disabled or password not configured. Skipping email to " + recipientEmail
                + " (subject: " + subject + "). Set ZINGBITE_SMTP_PASS env var to enable.");
            logNotification(userId, recipientEmail, subject, htmlBody, "DISABLED");
            return;
        }

        executor.submit(new Runnable() {
            @Override
            public void run() {
                int notificationId = 0;
                EmailNotification notification = new EmailNotification(userId, recipientEmail, subject, htmlBody, "PENDING");
                notification.setSentDate(currentTimestamp());

                try (org.hibernate.Session dbSession = DBUtils.openSession()) {
                    Transaction tx = dbSession.beginTransaction();
                    try {
                        dbSession.persist(notification);
                        tx.commit();
                        notificationId = notification.getId();
                        broadcastMailboxUpdate(notification, "email_created");
                    } catch (Exception e) {
                        if (tx != null && tx.isActive()) {
                            tx.rollback();
                        }
                        throw e;
                    }
                } catch (Exception e) {
                    LOGGER.warn("[EmailService] Failed to log initial EmailNotification in DB: " + e.getMessage());
                }

                try {
                    Properties props = new Properties();
                    props.put("mail.smtp.auth", "true");
                    props.put("mail.smtp.connectiontimeout", "5000");
                    props.put("mail.smtp.timeout", "10000");
                    props.put("mail.smtp.writetimeout", "10000");
                    props.put("mail.smtp.starttls.enable", "true");
                    props.put("mail.smtp.host", SMTP_HOST);
                    props.put("mail.smtp.port", SMTP_PORT);

                    Session mailSession = Session.getInstance(props, new Authenticator() {
                        @Override
                        protected PasswordAuthentication getPasswordAuthentication() {
                            return new PasswordAuthentication(SMTP_USER, SMTP_PASS);
                        }
                    });

                    MimeMessage message = new MimeMessage(mailSession);
                    message.setFrom(new InternetAddress(SMTP_USER, "ZingBite Operations"));
                    message.setRecipient(Message.RecipientType.TO, new InternetAddress(recipientEmail));
                    message.setSubject(subject);
                    message.setContent(htmlBody, "text/html; charset=utf-8");
                    message.setSentDate(new Date());

                    // Retry up to 3 times with 2-second delay
                    Exception lastException = null;
                    int maxRetries = 3;
                    for (int attempt = 1; attempt <= maxRetries; attempt++) {
                        try {
                            Transport.send(message);
                            String sentDateStr = currentTimestamp();
                            updateStatus(notificationId, "SENT", sentDateStr);
                            LOGGER.info("[EmailService] Email sent successfully to " + recipientEmail + " on attempt " + attempt);
                            lastException = null;
                            break;
                        } catch (Exception e) {
                            lastException = e;
                            LOGGER.warn("[EmailService] Attempt " + attempt + "/" + maxRetries + " failed for " + recipientEmail + ": " + e.getMessage());
                            if (attempt < maxRetries) {
                                LOGGER.info("[EmailService] Retrying in 2 seconds...");
                                try { Thread.sleep(2000); } catch (InterruptedException ie) { Thread.currentThread().interrupt(); }
                            }
                        }
                    }
                    if (lastException != null) {
                        LOGGER.warn("[EmailService] All " + maxRetries + " attempts failed for " + recipientEmail + ": " + lastException.getMessage());
                        updateStatus(notificationId, "FAILED", currentTimestamp());
                    }
                } catch (Exception e) {
                    LOGGER.warn("[EmailService] Failed to prepare email for " + recipientEmail + ": " + e.getMessage());
                    updateStatus(notificationId, "FAILED", currentTimestamp());
                }
            }
        });
    }

    private static void logNotification(int userId, String recipientEmail, String subject, String htmlBody, String status) {
        EmailNotification notification = new EmailNotification(userId, recipientEmail, subject, htmlBody, status);
        notification.setSentDate(currentTimestamp());
        try (org.hibernate.Session dbSession = DBUtils.openSession()) {
            Transaction tx = dbSession.beginTransaction();
            dbSession.persist(notification);
            tx.commit();
            broadcastMailboxUpdate(notification, "email_created");
        } catch (Exception e) {
            LOGGER.warn("[EmailService] Failed to log disabled notification: " + e.getMessage());
        }
    }

    private static void updateStatus(int notificationId, String status, String sentDate) {
        if (notificationId == 0) return;
        Transaction tx = null;
        try (org.hibernate.Session dbSession = DBUtils.openSession()) {
            tx = dbSession.beginTransaction();
            EmailNotification notif = dbSession.get(EmailNotification.class, notificationId);
            if (notif != null) {
                notif.setStatus(status);
                if (sentDate != null) notif.setSentDate(sentDate);
                dbSession.merge(notif);
            }
            tx.commit();
            if (notif != null) {
                broadcastMailboxUpdate(notif, "email_status_updated");
            }
        } catch (Exception e) {
            if (tx != null) tx.rollback();
            LOGGER.warn("[EmailService] Failed to update notification status: " + e.getMessage());
        }
    }

    private static String currentTimestamp() {
        return LocalDateTime.now().format(TIMESTAMP_FORMATTER);
    }

    private static void broadcastMailboxUpdate(EmailNotification notification, String eventType) {
        if (notification == null) {
            return;
        }

        try {
            JsonObject msg = new JsonObject();
            msg.addProperty("event", eventType);
            msg.addProperty("emailId", notification.getId());
            msg.addProperty("userId", notification.getUserId());
            msg.addProperty("recipientEmail", notification.getRecipientEmail());
            msg.addProperty("subject", notification.getSubject());
            msg.addProperty("status", notification.getStatus());
            msg.addProperty("sentDate", notification.getSentDate());
            msg.addProperty("timestamp", System.currentTimeMillis());

            String jsonMessage = msg.toString();
            OrderEventBroker.getInstance().broadcastTopicUpdate("topic:mailbox:" + notification.getUserId(), jsonMessage);
            OrderEventBroker.getInstance().broadcastTopicUpdate("topic:mailbox:all", jsonMessage);
        } catch (Exception ex) {
            LOGGER.warn("[EmailService] Failed to broadcast mailbox update: " + ex.getMessage());
        }
    }
}
