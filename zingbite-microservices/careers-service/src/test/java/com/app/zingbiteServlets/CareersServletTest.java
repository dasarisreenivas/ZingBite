package com.app.zingbiteServlets;

import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.api.Test;

import com.app.zingbitemodels.Application;
import com.app.zingbitemodels.Job;
import com.google.gson.JsonObject;

class CareersServletTest {
    @Test
    void applicationJsonUsesBulkLoadedJobDetails() {
        Application app = new Application(4, "Asha Rao", "asha@example.com", "9876543210", "/resume.pdf", "Applied", "July 28, 2026", 7);
        app.setId(11);
        Job job = new Job(4, "Delivery Rider", "Operations", "Bengaluru", "Deliver orders", "July 20, 2026");

        JsonObject json = CareersServlet.toApplicationJson(app, job);

        assertEquals("Delivery Rider", json.get("jobTitle").getAsString());
        assertEquals("Operations", json.get("department").getAsString());
        assertEquals("Bengaluru", json.get("location").getAsString());
    }
}
