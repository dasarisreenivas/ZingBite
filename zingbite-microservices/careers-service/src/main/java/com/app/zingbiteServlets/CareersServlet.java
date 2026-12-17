package com.app.zingbiteServlets;


import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

import jakarta.servlet.ServletException;
import jakarta.servlet.annotation.MultipartConfig;
import jakarta.servlet.annotation.WebServlet;
import jakarta.servlet.http.HttpServlet;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import jakarta.servlet.http.Part;

import org.hibernate.Session;
import org.hibernate.Transaction;
import org.hibernate.query.Query;

import com.app.zingbitemodels.User;
import com.app.zingbitemodels.Job;
import com.app.zingbitemodels.Application;
import com.app.zingbitemodels.EmailNotification;
import com.app.zingbiteutils.AuthorizationUtils;
import com.app.zingbiteutils.DBUtils;
import com.app.zingbiteutils.LRUCache;
import com.app.zingbiteutils.SanitizationUtils;
import com.google.gson.Gson;
import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParseException;
import com.google.gson.JsonParser;

@WebServlet("/api/careers")
@MultipartConfig(maxFileSize = 5 * 1024 * 1024, maxRequestSize = 6 * 1024 * 1024)
public class CareersServlet extends HttpServlet {
    private static final Logger LOGGER = LoggerFactory.getLogger(CareersServlet.class);

    private static final long serialVersionUID = 1L;
    private static final long MAX_RESUME_BYTES = 5 * 1024 * 1024;

    // Global jobs list cache: 5 minutes fresh (TTL), 15 minutes stale (SWR)
    public static final LRUCache<String, List<Job>> jobsCache = new LRUCache<>(1, 5 * 60 * 1000, 15 * 60 * 1000);

    @Override
    protected void doGet(HttpServletRequest req, HttpServletResponse resp)
            throws ServletException, IOException {
        
        resp.setContentType("application/json");
        resp.setCharacterEncoding("UTF-8");

        String action = req.getParameter("action");
        if (action == null) action = "jobs";

        Gson gson = new Gson();

        if ("resume".equals(action)) {
            serveResume(req, resp);
            return;
        }

        if ("jobs".equals(action)) {
            try {
                List<Job> jobsList = jobsCache.get("all", key -> {
                    LOGGER.info("[CareersServlet] Cache miss/revalidate: Loading jobs from DB");
                    try (Session hibernateSession = DBUtils.openSession()) {
                        String hql = "from Job order by id desc";
                        Query<Job> query = hibernateSession.createQuery(hql, Job.class);
                        List<Job> list = query.list();

                        // Auto-populate default job listings for demo if empty
                        if (list.isEmpty()) {
                            Transaction tx = null;
                            try {
                                tx = hibernateSession.beginTransaction();
                                Job j1 = new Job("Delivery Rider", "Operations", "Anantapur, AP", "Deliver orders safely and swiftly to customer locations. Flexible hours, attractive incentives, and instant payout.", "June 01, 2026");
                                Job j2 = new Job("Kitchen Supervisor", "Culinary", "Bangalore, KA", "Supervise preparing food orders, maintain kitchen safety hygiene standards, and manage supply items.", "May 30, 2026");
                                Job j3 = new Job("Frontend React Developer", "Engineering", "Remote", "Build high-performance web components, optimize webapp loading times, and design clean aesthetics.", "May 28, 2026");
                                
                                hibernateSession.persist(j1);
                                hibernateSession.persist(j2);
                                hibernateSession.persist(j3);
                                tx.commit();
                                
                                list = hibernateSession.createQuery("from Job order by id desc", Job.class).list();
                            } catch (Exception ex) {
                                if (tx != null) tx.rollback();
                                LOGGER.error("Unexpected servlet error", ex);
                            }
                        }
                        return list;
                    }
                });

                resp.getWriter().write(gson.toJson(jobsList));
            } catch (Exception e) {
                LOGGER.error("Unexpected servlet error", e);
                resp.setStatus(HttpServletResponse.SC_INTERNAL_SERVER_ERROR);
                resp.getWriter().write("{\"error\":\"Failed to load jobs\"}");
            }

        } else if ("applications".equals(action)) {
            User user = AuthorizationUtils.requireAuthenticated(req);
            if (user == null) {
                resp.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
                resp.getWriter().write("{\"error\":\"Please log in to view applications\"}");
                return;
            }
            JsonArray responseArray = new JsonArray();

            try (Session hibernateSession = DBUtils.openSession()) {
                String hql = "from Application where userId = :userId order by id desc";
                Query<Application> query = hibernateSession.createQuery(hql, Application.class);
                query.setParameter("userId", user.getUserID());
                List<Application> appList = query.list();
                Set<Integer> jobIds = new HashSet<>();
                for (Application app : appList) {
                    jobIds.add(app.getJobId());
                }
                Map<Integer, Job> jobsById = new HashMap<>();
                if (!jobIds.isEmpty()) {
                    List<Job> jobs = hibernateSession.createQuery("from Job where id in :jobIds", Job.class)
                        .setParameter("jobIds", jobIds)
                        .list();
                    for (Job job : jobs) {
                        jobsById.put(job.getId(), job);
                    }
                }

                for (Application app : appList) {
                    responseArray.add(toApplicationJson(app, jobsById.get(app.getJobId())));
                }

                resp.getWriter().write(responseArray.toString());
            } catch (Exception e) {
                LOGGER.error("Unexpected servlet error", e);
                resp.setStatus(HttpServletResponse.SC_INTERNAL_SERVER_ERROR);
                resp.getWriter().write("{\"error\":\"Failed to load applications\"}");
            }
        } else if ("notifications".equals(action)) {
            User user = AuthorizationUtils.requireAuthenticated(req);
            if (user == null) {
                resp.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
                resp.getWriter().write("{\"error\":\"Please log in to view notifications\"}");
                return;
            }
            try (Session hibernateSession = DBUtils.openSession()) {
                String hql = "from EmailNotification where userId = :userId order by id desc";
                Query<EmailNotification> query = hibernateSession.createQuery(hql, EmailNotification.class);
                query.setParameter("userId", user.getUserID());
                List<EmailNotification> notesList = query.list();
                resp.getWriter().write(gson.toJson(notesList));
            } catch (Exception e) {
                LOGGER.error("Unexpected servlet error", e);
                resp.setStatus(HttpServletResponse.SC_INTERNAL_SERVER_ERROR);
                resp.getWriter().write("{\"error\":\"Failed to load notifications\"}");
            }
        } else {
            resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
            resp.getWriter().write("{\"error\":\"Invalid action\"}");
        }
    }

    @Override
    protected void doPost(HttpServletRequest req, HttpServletResponse resp)
            throws ServletException, IOException {

        resp.setContentType("application/json");
        resp.setCharacterEncoding("UTF-8");

        User user = AuthorizationUtils.requireAuthenticated(req);
        if (user == null) {
            resp.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
            resp.getWriter().write("{\"error\":\"Please log in to apply\"}");
            return;
        }
        HttpSession session = req.getSession(false);

        try {
            boolean multipart = isMultipart(req);
            JsonObject requestBody = null;
            if (!multipart) {
                BufferedReader reader = req.getReader();
                JsonElement parsed = JsonParser.parseReader(reader);
                if (parsed == null || !parsed.isJsonObject()) {
                    resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                    resp.getWriter().write("{\"error\":\"Invalid JSON request body\"}");
                    return;
                }
                requestBody = parsed.getAsJsonObject();
            }

            String action = multipart
                    ? getFormValue(req, "action")
                    : getJsonString(requestBody, "action");
            if ("clearCache".equals(action)) {
                if (!"super_admin".equals(user.getRole())) {
                    resp.setStatus(HttpServletResponse.SC_FORBIDDEN);
                    resp.getWriter().write("{\"error\":\"Forbidden\"}");
                    return;
                }
                jobsCache.clear();
                resp.getWriter().write("{\"success\":true}");
                return;
            }

            String rawJobId = multipart ? getFormValue(req, "jobId") : getJsonString(requestBody, "jobId");
            if (rawJobId.isEmpty()) {
                resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                resp.getWriter().write("{\"error\":\"Missing jobId\"}");
                return;
            }
            int jobId = Integer.parseInt(rawJobId);
            if (jobId <= 0) {
                resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                resp.getWriter().write("{\"error\":\"Invalid jobId\"}");
                return;
            }
            String rawName = multipart ? getFormValue(req, "name") : getJsonString(requestBody, "name");
            if (rawName.isEmpty()) {
                resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                resp.getWriter().write("{\"error\":\"Candidate name is required\"}");
                return;
            }
            String name = SanitizationUtils.escapeHtml(rawName);
            String email = (multipart ? getFormValue(req, "email") : getJsonString(requestBody, "email")).toLowerCase(Locale.ROOT);
            if (!SanitizationUtils.isEmail(email)) {
                resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                resp.getWriter().write("{\"error\":\"Please provide a valid email address\"}");
                return;
            }
            String phone = multipart ? getFormValue(req, "phone") : getJsonString(requestBody, "phone");
            if (!SanitizationUtils.isTenDigitMobile(phone)) {
                resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                resp.getWriter().write("{\"error\":\"Mobile number must be exactly 10 digits\"}");
                return;
            }
            Part resumePart = multipart ? req.getPart("resume") : null;
            if (multipart && !isValidResumePart(resumePart)) {
                resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                resp.getWriter().write("{\"error\":\"Upload a PDF, DOC, or DOCX resume under 5 MB\"}");
                return;
            }
            String resumeUrl = "";
            if (!multipart && requestBody.has("resumeUrl") && !requestBody.get("resumeUrl").isJsonNull()) {
                resumeUrl = SanitizationUtils.requireHttpsUrl(requestBody.get("resumeUrl").getAsString());
            }
            String city = !multipart && requestBody.has("city") && !requestBody.get("city").isJsonNull() ? SanitizationUtils.escapeHtml(requestBody.get("city").getAsString()) : null;
            String vehicleType = !multipart && requestBody.has("vehicle") && !requestBody.get("vehicle").isJsonNull() ? SanitizationUtils.escapeHtml(requestBody.get("vehicle").getAsString()) : null;

            // Validate that the Job exists and is open, and rate limit: check if already applied
            try (Session checkSession = DBUtils.openSession()) {
                Job checkJob = checkSession.get(Job.class, jobId);
                if (checkJob == null) {
                    resp.setStatus(HttpServletResponse.SC_NOT_FOUND);
                    resp.getWriter().write("{\"error\":\"Job position not found\"}");
                    return;
                }
                if (checkJob.isClosed()) {
                    resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                    resp.getWriter().write("{\"error\":\"This position has been closed and is no longer accepting applications\"}");
                    return;
                }

                String countHql = "select count(a) from Application a where a.userId = :userId and a.jobId = :jobId and a.status = :status";
                Query<Long> countQuery = checkSession.createQuery(countHql, Long.class);
                countQuery.setParameter("userId", user.getUserID());
                countQuery.setParameter("jobId", jobId);
                countQuery.setParameter("status", "Applied");
                Long pendingCount = countQuery.uniqueResult();
                if (pendingCount != null && pendingCount > 0) {
                    resp.setStatus(HttpServletResponse.SC_CONFLICT);
                    resp.getWriter().write("{\"error\":\"You have already applied for this position. Please wait for a response.\"}");
                    return;
                }
            } catch (Exception rateEx) {
                LOGGER.error("Unexpected servlet error", rateEx);
                resp.setStatus(HttpServletResponse.SC_INTERNAL_SERVER_ERROR);
                resp.getWriter().write("{\"error\":\"Failed to verify job application eligibility\"}");
                return;
            }

            Application app = new Application();
            app.setJobId(jobId);
            app.setCandidateName(name);
            app.setEmail(email);
            app.setPhone(phone);
            app.setResumeUrl(resumeUrl);
            app.setStatus("Applied");
            app.setAppliedDate(new SimpleDateFormat("MMMM dd, yyyy").format(new Date()));
            app.setUserId(user.getUserID());

            Transaction tx = null;
            try (Session hibernateSession = DBUtils.openSession()) {
                tx = hibernateSession.beginTransaction();
                hibernateSession.persist(app);
                hibernateSession.flush();

                if (resumePart != null) {
                    app.setResumeFileName("application-" + app.getId() + getResumeExtension(resumePart));
                    app.setResumeContentType(getResumeContentType(resumePart));
                    try (InputStream input = resumePart.getInputStream()) {
                        app.setResumeData(input.readAllBytes());
                    }
                    app.setResumeUrl("/zingbite/api/careers?action=resume&id=" + app.getId());
                    hibernateSession.merge(app);
                }

                // Update User details if it is a rider application
                Job job = hibernateSession.get(Job.class, jobId);
                if (job != null && "Delivery Rider".equalsIgnoreCase(job.getTitle())) {
                    User u = hibernateSession.get(User.class, user.getUserID());
                    if (u != null) {
                        if (city != null) u.setCity(city);
                        if (vehicleType != null) u.setVehicleType(vehicleType);
                        u.setRiderStatus("Pending");
                        hibernateSession.merge(u);
                        
                        // Update the session user
                        session.setAttribute("loggedInUser", u);
                    }
                }

                tx.commit();
                
                resp.getWriter().write("{\"success\":true}");
            } catch (Exception e) {
                if (tx != null && tx.isActive()) tx.rollback();
                throw e;
            }

        } catch (JsonParseException | IllegalStateException | UnsupportedOperationException | IllegalArgumentException e) {
            resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
            resp.getWriter().write("{\"error\":\"Invalid application request\"}");
        } catch (Exception e) {
            LOGGER.error("Unexpected servlet error", e);
            resp.setStatus(HttpServletResponse.SC_INTERNAL_SERVER_ERROR);
            resp.getWriter().write("{\"error\":\"Failed to submit application\"}");
        }
    }

    private static String getJsonString(JsonObject obj, String key) {
        if (obj == null || !obj.has(key) || obj.get(key).isJsonNull()) {
            return "";
        }
        return obj.get(key).getAsString().trim();
    }

    private static boolean isMultipart(HttpServletRequest req) {
        String contentType = req.getContentType();
        return contentType != null && contentType.toLowerCase(Locale.ROOT).startsWith("multipart/");
    }

    static JsonObject toApplicationJson(Application app, Job job) {
        JsonObject aJson = new JsonObject();
        aJson.addProperty("id", app.getId());
        aJson.addProperty("candidateName", app.getCandidateName());
        aJson.addProperty("status", app.getStatus());
        aJson.addProperty("appliedDate", app.getAppliedDate());
        aJson.addProperty("resumeUrl", app.getResumeUrl());
        aJson.addProperty("jobTitle", job != null ? job.getTitle() : "Position");
        aJson.addProperty("department", job != null ? job.getDepartment() : "");
        aJson.addProperty("location", job != null ? job.getLocation() : "");
        return aJson;
    }

    private static String getFormValue(HttpServletRequest req, String name) {
        String value = req.getParameter(name);
        return value == null ? "" : value.trim();
    }

    private static boolean isValidResumePart(Part part) {
        if (part == null || part.getSize() <= 0 || part.getSize() > MAX_RESUME_BYTES) return false;
        return getResumeExtension(part).length() > 0;
    }

    private static String getResumeExtension(Part part) {
        String submitted = part.getSubmittedFileName();
        if (submitted == null) return "";
        String lower = submitted.toLowerCase(Locale.ROOT);
        if (lower.endsWith(".pdf")) return ".pdf";
        if (lower.endsWith(".doc")) return ".doc";
        if (lower.endsWith(".docx")) return ".docx";
        return "";
    }

    private static String getResumeContentType(Part part) {
        String extension = getResumeExtension(part);
        if (".pdf".equals(extension)) return "application/pdf";
        if (".doc".equals(extension)) return "application/msword";
        if (".docx".equals(extension)) return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
        return "application/octet-stream";
    }

    private void serveResume(HttpServletRequest req, HttpServletResponse resp) throws IOException {
        User user = AuthorizationUtils.requireAuthenticated(req);
        if (user == null) {
            resp.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
            return;
        }
        int appId;
        try {
            appId = Integer.parseInt(req.getParameter("id"));
        } catch (RuntimeException error) {
            resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
            return;
        }

        byte[] resumeData;
        String fileName;
        String contentType;
        try (Session hibernateSession = DBUtils.openSession()) {
            Application app = hibernateSession.get(Application.class, appId);
            if (app == null) {
                resp.setStatus(HttpServletResponse.SC_NOT_FOUND);
                return;
            }
            if (!"super_admin".equals(user.getRole()) && app.getUserId() != user.getUserID()) {
                resp.setStatus(HttpServletResponse.SC_FORBIDDEN);
                return;
            }
            resumeData = app.getResumeData();
            fileName = app.getResumeFileName() != null ? app.getResumeFileName() : "application-" + appId + ".pdf";
            contentType = app.getResumeContentType() != null ? app.getResumeContentType() : "application/octet-stream";
        }

        if (resumeData == null || resumeData.length == 0) {
            resp.setStatus(HttpServletResponse.SC_NOT_FOUND);
            return;
        }

        resp.setContentType(contentType);
        resp.setHeader("X-Content-Type-Options", "nosniff");
        resp.setHeader("Content-Disposition", "inline; filename=\"" + fileName.replace("\"", "") + "\"");
        resp.setContentLengthLong(resumeData.length);
        try (OutputStream output = resp.getOutputStream()) {
            output.write(resumeData);
        }
    }

    @Override
    public void destroy() {
        jobsCache.shutdown();
        super.destroy();
    }
}
