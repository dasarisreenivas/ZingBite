package com.app.zingbiteServlets;


import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import java.io.IOException;
import java.util.List;
import jakarta.servlet.ServletException;
import jakarta.servlet.annotation.WebServlet;
import jakarta.servlet.http.HttpServlet;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.hibernate.Session;
import org.hibernate.query.Query;
import com.app.zingbitemodels.EmailNotification;
import com.app.zingbitemodels.User;
import com.app.zingbiteutils.DBUtils;
import com.app.zingbiteutils.AuthorizationUtils;
import com.app.zingbiteutils.EmailService;
import com.app.zingbiteutils.EmailTemplates;
import com.google.gson.Gson;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParseException;
import com.google.gson.JsonParser;

@WebServlet("/api/emails")
public class EmailServlet extends HttpServlet {
    private static final Logger LOGGER = LoggerFactory.getLogger(EmailServlet.class);

    private static final long serialVersionUID = 1L;
    private static final Gson gson = new Gson();

    @Override
    protected void doGet(HttpServletRequest req, HttpServletResponse resp)
            throws ServletException, IOException {
        
        resp.setContentType("application/json");
        resp.setCharacterEncoding("UTF-8");
        resp.setHeader("Cache-Control", "no-store");

        User user = AuthorizationUtils.requireAuthenticated(req);
        if (user == null) {
            writeError(resp, HttpServletResponse.SC_UNAUTHORIZED, "Please log in to view your mailbox.");
            return;
        }

        String allParam = req.getParameter("all");
        boolean isSuperAdmin = "super_admin".equalsIgnoreCase(user.getRole());
        boolean fetchAll = "true".equalsIgnoreCase(allParam) && isSuperAdmin;

        try (Session dbSession = DBUtils.openSession()) {
            List<EmailNotification> emails;
            if (fetchAll) {
                Query<EmailNotification> q = dbSession.createQuery(
                    "from EmailNotification order by id desc", EmailNotification.class
                );
                q.setMaxResults(100);
                emails = q.list();
            } else if (isSuperAdmin) {
                Query<EmailNotification> q = dbSession.createQuery(
                    "from EmailNotification e "
                        + "where e.userId = :userId "
                        + "or e.recipientEmail in ("
                        + "select u.email from User u where u.role = :role and u.email is not null"
                        + ") order by e.id desc",
                    EmailNotification.class
                );
                q.setParameter("userId", user.getUserID());
                q.setParameter("role", "super_admin");
                q.setMaxResults(100);
                emails = q.list();
            } else {
                Query<EmailNotification> q = dbSession.createQuery(
                    "from EmailNotification where userId = :userId order by id desc", EmailNotification.class
                );
                q.setParameter("userId", user.getUserID());
                q.setMaxResults(50);
                emails = q.list();
            }

            resp.getWriter().write(gson.toJson(emails));
        } catch (Exception e) {
            LOGGER.error("Failed to retrieve mailbox emails", e);
            writeError(resp, HttpServletResponse.SC_INTERNAL_SERVER_ERROR, "Mailbox is temporarily unavailable.");
        }
    }

    @Override
    protected void doPost(HttpServletRequest req, HttpServletResponse resp)
            throws ServletException, IOException {

        resp.setContentType("application/json");
        resp.setCharacterEncoding("UTF-8");
        resp.setHeader("Cache-Control", "no-store");

        User user = AuthorizationUtils.requireAuthenticated(req);
        if (user == null) {
            writeError(resp, HttpServletResponse.SC_UNAUTHORIZED, "Please log in to send mail.");
            return;
        }

        try {
            JsonElement parsed = JsonParser.parseReader(req.getReader());
            if (parsed == null || !parsed.isJsonObject()) {
                writeError(resp, HttpServletResponse.SC_BAD_REQUEST, "Invalid JSON request body.");
                return;
            }
            JsonObject requestBody = parsed.getAsJsonObject();
            String action = getJsonString(requestBody, "action");
            boolean sendToAdmin = "sendToAdmin".equals(action);
            boolean sendToUser = "sendToUser".equals(action);
            if (!sendToAdmin && !sendToUser) {
                writeError(resp, HttpServletResponse.SC_BAD_REQUEST, "Unsupported mailbox action.");
                return;
            }

            String subject = getJsonString(requestBody, "subject");
            String message = getJsonString(requestBody, "message");
            if (subject.isEmpty() || message.isEmpty()) {
                writeError(resp, HttpServletResponse.SC_BAD_REQUEST, "Subject and message are required.");
                return;
            }
            if (subject.length() > 140 || message.length() > 3000) {
                writeError(resp, HttpServletResponse.SC_BAD_REQUEST, "Subject or message is too long.");
                return;
            }

            if (sendToAdmin) {
                User admin = findZingBiteAdmin();
                if (admin == null || admin.getEmail() == null || admin.getEmail().trim().isEmpty()) {
                    writeError(resp, HttpServletResponse.SC_SERVICE_UNAVAILABLE, "ZingBite admin mailbox is not configured.");
                    return;
                }

                EmailService.sendEmailAsync(
                    admin.getUserID(),
                    admin.getEmail().trim(),
                    "[Mailbox] " + subject,
                    buildAdminMailBody(user, subject, message)
                );

                JsonObject response = new JsonObject();
                response.addProperty("success", true);
                response.addProperty("message", "Sent to ZingBite admin.");
                resp.setStatus(HttpServletResponse.SC_ACCEPTED);
                resp.getWriter().write(response.toString());
                return;
            }

            if (!"super_admin".equals(user.getRole())) {
                writeError(resp, HttpServletResponse.SC_FORBIDDEN, "Only super admins can send mailbox replies.");
                return;
            }
            String recipient = getJsonString(requestBody, "recipient");
            User recipientUser = findUserByRecipient(recipient);
            if (recipientUser == null || recipientUser.getEmail() == null || recipientUser.getEmail().trim().isEmpty()) {
                writeError(resp, HttpServletResponse.SC_BAD_REQUEST, "Recipient user was not found or has no email.");
                return;
            }
            EmailService.sendEmailAsync(
                recipientUser.getUserID(),
                recipientUser.getEmail().trim(),
                "[ZingBite Admin] " + subject,
                buildUserMailBody(user, subject, message)
            );

            JsonObject response = new JsonObject();
            response.addProperty("success", true);
            response.addProperty("message", "Sent to user.");
            resp.setStatus(HttpServletResponse.SC_ACCEPTED);
            resp.getWriter().write(response.toString());
        } catch (JsonParseException | IllegalStateException | UnsupportedOperationException e) {
            writeError(resp, HttpServletResponse.SC_BAD_REQUEST, "Invalid mailbox request payload.");
        } catch (Exception e) {
            LOGGER.error("Failed to send mailbox message", e);
            writeError(resp, HttpServletResponse.SC_INTERNAL_SERVER_ERROR, "Could not send this message.");
        }
    }

    private static String getJsonString(JsonObject obj, String key) {
        if (obj == null || !obj.has(key) || obj.get(key).isJsonNull()) {
            return "";
        }
        return obj.get(key).getAsString().trim();
    }

    private User findZingBiteAdmin() {
        try (Session dbSession = DBUtils.openSession()) {
            Query<User> q = dbSession.createQuery(
                "from User where role = :role and email is not null", User.class
            );
            q.setParameter("role", "super_admin");
            q.setMaxResults(10);
            List<User> admins = q.list();
            for (User admin : admins) {
                if (admin.getEmail() != null && !admin.getEmail().trim().isEmpty()) {
                    return admin;
                }
            }
        }
        return null;
    }

    private User findUserByRecipient(String recipient) {
        if (recipient == null || recipient.trim().isEmpty()) {
            return null;
        }

        try (Session dbSession = DBUtils.openSession()) {
            String value = recipient.trim();
            if (value.matches("\\d+")) {
                return dbSession.get(User.class, Integer.parseInt(value));
            }

            Query<User> q = dbSession.createQuery(
                "from User where lower(email) = :email", User.class
            );
            q.setParameter("email", value.toLowerCase());
            q.setMaxResults(1);
            return q.uniqueResult();
        }
    }

    private String buildAdminMailBody(User sender, String subject, String message) {
        String senderName = sender.getUserName() != null && !sender.getUserName().trim().isEmpty()
            ? sender.getUserName().trim()
            : "ZingBite user #" + sender.getUserID();
        String senderEmail = sender.getEmail() == null ? "No email on account" : sender.getEmail();

        return EmailTemplates.mailboxMessage(
            "Mailbox message for ZingBite admin",
            "Mailbox message for ZingBite admin",
            senderName + " (" + senderEmail + ")",
            subject,
            message
        );
    }

    private String buildUserMailBody(User admin, String subject, String message) {
        String senderName = admin.getUserName() != null && !admin.getUserName().trim().isEmpty()
            ? admin.getUserName().trim()
            : "ZingBite admin";

        return EmailTemplates.mailboxMessage(
            "Message from ZingBite admin",
            "Message from ZingBite admin",
            senderName,
            subject,
            message
        );
    }

    private void writeError(HttpServletResponse resp, int status, String message) throws IOException {
        JsonObject error = new JsonObject();
        error.addProperty("error", message);
        resp.setStatus(status);
        resp.getWriter().write(error.toString());
    }
}
