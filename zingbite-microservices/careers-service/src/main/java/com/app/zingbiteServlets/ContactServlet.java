package com.app.zingbiteServlets;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import java.io.IOException;
import java.io.BufferedReader;
import java.text.SimpleDateFormat;
import java.util.Date;

import jakarta.servlet.ServletException;
import jakarta.servlet.annotation.WebServlet;
import jakarta.servlet.http.HttpServlet;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.hibernate.Session;
import org.hibernate.Transaction;
import org.hibernate.query.Query;

import com.app.zingbitemodels.ContactMessage;
import com.app.zingbitemodels.User;
import com.app.zingbiteutils.DBUtils;
import com.app.zingbiteutils.EmailService;
import com.app.zingbiteutils.EmailTemplates;
import com.app.zingbiteutils.SanitizationUtils;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParseException;
import com.google.gson.JsonParser;

@WebServlet("/api/contact")
public class ContactServlet extends HttpServlet {
    private static final Logger LOGGER = LoggerFactory.getLogger(ContactServlet.class);

    private static final long serialVersionUID = 1L;

    @Override
    protected void doPost(HttpServletRequest req, HttpServletResponse resp)
            throws ServletException, IOException {

        resp.setContentType("application/json");
        resp.setCharacterEncoding("UTF-8");

        try {
            BufferedReader reader = req.getReader();
            JsonElement parsed = JsonParser.parseReader(reader);
            if (parsed == null || !parsed.isJsonObject()) {
                resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                resp.getWriter().write("{\"error\":\"Invalid JSON request body\"}");
                return;
            }
            JsonObject requestBody = parsed.getAsJsonObject();

            String rawName = getJsonString(requestBody, "name");
            String email = getJsonString(requestBody, "email").toLowerCase();
            String rawSubject = getJsonString(requestBody, "subject");
            String rawMessage = getJsonString(requestBody, "message");

            if (rawName.isEmpty() || email.isEmpty() || rawSubject.isEmpty() || rawMessage.isEmpty()) {
                resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                resp.getWriter().write("{\"error\":\"All fields (name, email, subject, message) are required.\"}");
                return;
            }
            if (!SanitizationUtils.isEmail(email)) {
                resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                resp.getWriter().write("{\"error\":\"Please provide a valid email address.\"}");
                return;
            }
            if (rawName.length() > 120 || rawSubject.length() > 200 || rawMessage.length() > 4000) {
                resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                resp.getWriter().write("{\"error\":\"Contact fields exceed allowed length.\"}");
                return;
            }

            String name = SanitizationUtils.escapeHtml(rawName);
            String subject = SanitizationUtils.escapeHtml(rawSubject);
            String message = SanitizationUtils.escapeHtml(rawMessage);

            String dateStr = new SimpleDateFormat("MMMM dd, yyyy HH:mm").format(new Date());
            ContactMessage contactMsg = new ContactMessage(name, email, subject, message, dateStr);

            Transaction tx = null;
            try (Session hibernateSession = DBUtils.openSession()) {
                tx = hibernateSession.beginTransaction();
                hibernateSession.persist(contactMsg);
                tx.commit();
                sendToAdminMailbox(rawName, email, rawSubject, rawMessage);
                resp.getWriter().write("{\"success\":true}");
            } catch (Exception e) {
                if (tx != null && tx.isActive()) tx.rollback();
                throw e;
            }

        } catch (JsonParseException | IllegalStateException | UnsupportedOperationException e) {
            resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
            resp.getWriter().write("{\"error\":\"Invalid contact request payload\"}");
        } catch (Exception e) {
            LOGGER.error("Unexpected servlet error", e);
            resp.setStatus(HttpServletResponse.SC_INTERNAL_SERVER_ERROR);
            resp.getWriter().write("{\"error\":\"Failed to save contact message\"}");
        }
    }

    private static String getJsonString(JsonObject obj, String key) {
        if (obj == null || !obj.has(key) || obj.get(key).isJsonNull()) {
            return "";
        }
        return obj.get(key).getAsString().trim();
    }

    private void sendToAdminMailbox(String name, String email, String subject, String message) {
        try {
            User admin = findZingBiteAdmin();
            if (admin == null || admin.getEmail() == null || admin.getEmail().trim().isEmpty()) {
                LOGGER.warn("Contact message saved but no super admin mailbox is configured");
                return;
            }

            EmailService.sendEmailAsync(
                admin.getUserID(),
                admin.getEmail().trim(),
                "[Contact] " + subject,
                EmailTemplates.mailboxMessage(
                    "New contact message",
                    "New contact message",
                    name + " (" + email + ")",
                    subject,
                    message
                )
            );
        } catch (Exception e) {
            LOGGER.warn("Contact message saved but admin mailbox dispatch failed: " + e.getMessage());
        }
    }

    private User findZingBiteAdmin() {
        try (Session dbSession = DBUtils.openSession()) {
            Query<User> q = dbSession.createQuery(
                "from User where role = :role and email is not null", User.class
            );
            q.setParameter("role", "super_admin");
            q.setMaxResults(1);
            return q.uniqueResult();
        }
    }
}
