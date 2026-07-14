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
import com.app.zingbiteutils.SanitizationUtils;
import com.google.gson.Gson;
import com.google.gson.JsonObject;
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
        boolean fetchAll = "true".equalsIgnoreCase(allParam) && "super_admin".equalsIgnoreCase(user.getRole());

        try (Session dbSession = DBUtils.openSession()) {
            List<EmailNotification> emails;
            if (fetchAll) {
                Query<EmailNotification> q = dbSession.createQuery(
                    "from EmailNotification order by id desc", EmailNotification.class
                );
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
            JsonObject requestBody = JsonParser.parseReader(req.getReader()).getAsJsonObject();
            String action = requestBody.has("action") ? requestBody.get("action").getAsString() : "";
            if (!"sendToAdmin".equals(action)) {
                writeError(resp, HttpServletResponse.SC_BAD_REQUEST, "Unsupported mailbox action.");
                return;
            }

            String subject = requestBody.has("subject") ? requestBody.get("subject").getAsString().trim() : "";
            String message = requestBody.has("message") ? requestBody.get("message").getAsString().trim() : "";
            if (subject.isEmpty() || message.isEmpty()) {
                writeError(resp, HttpServletResponse.SC_BAD_REQUEST, "Subject and message are required.");
                return;
            }
            if (subject.length() > 140 || message.length() > 3000) {
                writeError(resp, HttpServletResponse.SC_BAD_REQUEST, "Subject or message is too long.");
                return;
            }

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
        } catch (Exception e) {
            LOGGER.error("Failed to send mailbox message to admin", e);
            writeError(resp, HttpServletResponse.SC_BAD_REQUEST, "Could not send this message.");
        }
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

    private String buildAdminMailBody(User sender, String subject, String message) {
        String senderName = SanitizationUtils.escapeHtml(
            sender.getUserName() != null && !sender.getUserName().trim().isEmpty()
                ? sender.getUserName().trim()
                : "ZingBite user #" + sender.getUserID()
        );
        String senderEmail = SanitizationUtils.escapeHtml(sender.getEmail() == null ? "No email on account" : sender.getEmail());
        String safeSubject = SanitizationUtils.escapeHtml(subject);
        String safeMessage = SanitizationUtils.escapeHtml(message).replace("\n", "<br/>");

        return "<h2>Mailbox message for ZingBite admin</h2>"
            + "<p><b>From:</b> " + senderName + " (" + senderEmail + ")</p>"
            + "<p><b>Subject:</b> " + safeSubject + "</p>"
            + "<div style=\"margin-top:16px;padding:16px;border:1px solid #eee;border-radius:8px;line-height:1.6;\">"
            + safeMessage
            + "</div>";
    }

    private void writeError(HttpServletResponse resp, int status, String message) throws IOException {
        JsonObject error = new JsonObject();
        error.addProperty("error", message);
        resp.setStatus(status);
        resp.getWriter().write(error.toString());
    }
}
