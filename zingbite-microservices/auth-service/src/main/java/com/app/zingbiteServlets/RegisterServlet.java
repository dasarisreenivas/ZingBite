package com.app.zingbiteServlets;

import java.io.IOException;
import java.io.BufferedReader;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import com.app.zingbitedao.UserDAO;
import com.app.zingbitedaoimpl.UserDAOImplementation;
import com.app.zingbiteutils.PasswordUtils;
import com.app.zingbiteutils.SanitizationUtils;
import com.app.zingbiteutils.CsrfUtils;
import com.app.zingbiteutils.UserResponseUtils;
import com.app.zingbitemodels.User;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParseException;
import com.google.gson.JsonParser;

import jakarta.servlet.ServletException;
import jakarta.servlet.annotation.WebServlet;
import jakarta.servlet.http.HttpServlet;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;

@WebServlet("/api/register")
public class RegisterServlet extends HttpServlet {
    private static final Logger LOGGER = LoggerFactory.getLogger(RegisterServlet.class);

    @Override
    protected void doPost(HttpServletRequest req, HttpServletResponse resp) throws ServletException, IOException {
        
        resp.setContentType("application/json");
        resp.setCharacterEncoding("UTF-8");
        
        JsonObject jsonResponse = new JsonObject();
        
        try {
            JsonObject requestBody = parseJsonObject(req.getReader());
            if (requestBody == null) {
                jsonResponse.addProperty("error", "Invalid request payload");
                resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                resp.getWriter().write(jsonResponse.toString());
                return;
            }

            String rawUserName = getOptionalString(requestBody, "username");
            String rawEmail = getOptionalString(requestBody, "email");
            String rawMobile = getOptionalString(requestBody, "mobile");
            String password = getOptionalString(requestBody, "password");
            String confirmPassword = getOptionalString(requestBody, "confirmPassword");
            String rawAddress = getOptionalString(requestBody, "address");
            Double latitude = getOptionalDouble(requestBody, "latitude");
            Double longitude = getOptionalDouble(requestBody, "longitude");
            String rawCity = getOptionalString(requestBody, "city");

            String userName = rawUserName != null && !rawUserName.trim().isEmpty()
                    ? SanitizationUtils.escapeHtml(rawUserName.trim()) : null;
            String email = rawEmail != null ? rawEmail.trim().toLowerCase() : null;
            String mobile = rawMobile != null ? rawMobile.trim() : null;
            String address = rawAddress != null && !rawAddress.trim().isEmpty()
                    ? SanitizationUtils.escapeHtml(rawAddress.trim()) : null;
            String city = rawCity != null && !rawCity.trim().isEmpty()
                    ? SanitizationUtils.escapeHtml(rawCity.trim()) : null;

            if (email == null || email.isEmpty() || password == null || userName == null || mobile == null || address == null) {
                jsonResponse.addProperty("error", "All fields are required");
                resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                resp.getWriter().write(jsonResponse.toString());
                return;
            }

            if (!SanitizationUtils.isEmail(email)) {
                jsonResponse.addProperty("error", "Invalid email format");
                resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                resp.getWriter().write(jsonResponse.toString());
                return;
            }

            if ((latitude == null) != (longitude == null)
                    || (latitude != null && (!Double.isFinite(latitude)
                            || latitude < -90.0 || latitude > 90.0
                            || !Double.isFinite(longitude)
                            || longitude < -180.0 || longitude > 180.0))) {
                jsonResponse.addProperty("error", "Invalid location coordinates");
                resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                resp.getWriter().write(jsonResponse.toString());
                return;
            }

            String mobileDigits = mobile.replaceAll("\\D", "");
            long mobileNumber = 0;
            try {
                if (mobileDigits.length() < 10 || mobileDigits.length() > 15) {
                    throw new NumberFormatException("Invalid mobile length");
                }
                mobileNumber = Long.parseLong(mobileDigits);
            } catch (NumberFormatException e) {
                jsonResponse.addProperty("error", "Invalid mobile number");
                resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                resp.getWriter().write(jsonResponse.toString());
                return;
            }

            if (!password.equals(confirmPassword)) {
                jsonResponse.addProperty("error", "Passwords do not match");
                resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                resp.getWriter().write(jsonResponse.toString());
                return;
            }

            if (password.length() < 8) {
                jsonResponse.addProperty("error", "Password must be at least 8 characters long");
                resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                resp.getWriter().write(jsonResponse.toString());
                return;
            }

            boolean hasUppercase = false;
            boolean hasLowercase = false;
            boolean hasDigit = false;
            boolean hasSpecial = false;
            for (char c : password.toCharArray()) {
                if (Character.isUpperCase(c)) hasUppercase = true;
                else if (Character.isLowerCase(c)) hasLowercase = true;
                else if (Character.isDigit(c)) hasDigit = true;
                else if ("!@#$%^&*()_+-=[]{}|;':\",./<>?".indexOf(c) >= 0) hasSpecial = true;
            }

            if (!hasUppercase || !hasLowercase || !hasDigit || !hasSpecial) {
                jsonResponse.addProperty("error", "Password must contain at least one uppercase letter, one lowercase letter, one digit, and one special character");
                resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                resp.getWriter().write(jsonResponse.toString());
                return;
            }
            
            UserDAO userDAO = new UserDAOImplementation();
            User existingUser = userDAO.getUserById(email);
            if(existingUser != null) {
                jsonResponse.addProperty("error", "Email already registered");
                resp.setStatus(HttpServletResponse.SC_CONFLICT);
                resp.getWriter().write(jsonResponse.toString());
                return;
            }

            String hashedPassword = PasswordUtils.hashPassword(password);
            User user = new User(userName, email, hashedPassword, mobileNumber, address);
            user.setRole("customer");
            user.setCreatedOn(new java.util.Date());
            if (latitude != null) user.setLatitude(latitude);
            if (longitude != null) user.setLongitude(longitude);
            if (city != null) user.setCity(city);
            int added = userDAO.addUser(user);

            if (added > 0) {
                User registeredUser = userDAO.getUserById(email);
                if (registeredUser != null) {
                    com.app.zingbiteutils.EmailService.sendEmailAsync(
                        registeredUser.getUserID(),
                        registeredUser.getEmail(),
                        "Welcome to ZingBite!",
                        com.app.zingbiteutils.EmailTemplates.welcome(registeredUser.getUserName())
                    );
                    HttpSession session = req.getSession();
                    req.changeSessionId();
                    session.setAttribute("loggedInUser", registeredUser);
                    String csrfToken = CsrfUtils.generateToken(session);
                    jsonResponse.addProperty("csrfToken", csrfToken);
                    jsonResponse.add("user", UserResponseUtils.toJson(registeredUser));
                }
                jsonResponse.addProperty("success", true);
            } else {
                jsonResponse.addProperty("error", "Registration failed");
                resp.setStatus(HttpServletResponse.SC_INTERNAL_SERVER_ERROR);
            }
        } catch (IllegalArgumentException e) {
            jsonResponse.addProperty("error", e.getMessage());
            resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
        } catch (Exception e) {
            LOGGER.error("Unexpected registration error", e);
            jsonResponse.addProperty("error", "An error occurred during registration");
            resp.setStatus(HttpServletResponse.SC_INTERNAL_SERVER_ERROR);
        }

        resp.getWriter().write(jsonResponse.toString());
    }

    private static JsonObject parseJsonObject(BufferedReader reader) {
        try {
            JsonElement parsed = JsonParser.parseReader(reader);
            return parsed != null && parsed.isJsonObject() ? parsed.getAsJsonObject() : null;
        } catch (JsonParseException | IllegalStateException e) {
            return null;
        }
    }

    private static String getOptionalString(JsonObject body, String field) {
        if (!body.has(field) || body.get(field).isJsonNull()) {
            return null;
        }
        JsonElement value = body.get(field);
        if (!value.isJsonPrimitive()) {
            throw new IllegalArgumentException("Invalid field type: " + field);
        }
        return value.getAsString();
    }

    private static Double getOptionalDouble(JsonObject body, String field) {
        if (!body.has(field) || body.get(field).isJsonNull()) {
            return null;
        }
        JsonElement value = body.get(field);
        if (!value.isJsonPrimitive()) {
            throw new IllegalArgumentException("Invalid field type: " + field);
        }
        try {
            return value.getAsDouble();
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException("Invalid numeric field: " + field);
        }
    }
}
