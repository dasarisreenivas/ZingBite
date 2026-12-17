package com.app.zingbiteutils;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

class VRPRouteOptimizerTest {

    @Test
    void parseMlRouteResponseBuildsPathNodesFromRoutePayload() {
        String mlResponse = """
                {
                  "source": "ml",
                  "pathFM": [
                    {"id": 0, "label": "First Mile Road Point 1", "latitude": 12.958000, "longitude": 77.589000},
                    {"id": 1, "label": "First Mile Road Point 2", "latitude": 12.971600, "longitude": 77.594600}
                  ],
                  "pathLM1": [
                    {"id": 100, "label": "Last Mile Road Point 1", "latitude": 12.971600, "longitude": 77.594600},
                    {"id": 101, "label": "Last Mile Road Point 2", "latitude": 12.982100, "longitude": 77.608500}
                  ]
                }
                """;

        Map<String, List<VRPRouteOptimizer.Node>> paths = VRPRouteOptimizer.parseMlRouteResponse(mlResponse);

        List<VRPRouteOptimizer.Node> firstMile = paths.get("pathFM");
        List<VRPRouteOptimizer.Node> lastMile = paths.get("pathLM1");
        assertEquals(2, firstMile.size());
        assertEquals(0, firstMile.get(0).id);
        assertEquals("First Mile Road Point 1", firstMile.get(0).label);
        assertEquals(12.958000, firstMile.get(0).latitude, 0.000001);
        assertEquals(77.589000, firstMile.get(0).longitude, 0.000001);
        assertEquals(2, lastMile.size());
        assertEquals(101, lastMile.get(1).id);
        assertEquals(12.982100, lastMile.get(1).latitude, 0.000001);
        assertEquals(77.608500, lastMile.get(1).longitude, 0.000001);
    }

    @Test
    void parseMlRouteResponseReturnsEmptyMapForInvalidResponses() {
        Map<String, List<VRPRouteOptimizer.Node>> paths = VRPRouteOptimizer.parseMlRouteResponse("{\"error\":\"unavailable\"}");

        assertTrue(paths.isEmpty());
    }

    @Test
    void roadGeometryPreservesTurnsAndConvertsLongitudeLatitude() {
        var route = VRPRouteOptimizer.parseRoadRouteResponse(roadResponse());
        assertEquals(3, route.size());
        assertEquals(12.96, route.get(1).latitude);
        assertEquals(77.59, route.get(1).longitude);
    }

    @Test
    void roadGeometryRejectsUnavailableAndMalformedRoutes() {
        for (String body : List.of("{}", "{\"code\":\"NoRoute\"}", "invalid",
                roadResponse().replace("77.59,12.96", "77.59,96.0"))) {
            assertTrue(VRPRouteOptimizer.parseRoadRouteResponse(body).isEmpty());
        }
    }

    @Test
    void liveRoutesUseRoadProviderCacheBothLegsAndNeverFallBackToSyntheticGraph() throws Exception {
        var server = com.sun.net.httpserver.HttpServer.create(new java.net.InetSocketAddress("127.0.0.1", 0), 0);
        var requests = new java.util.ArrayList<String>();
        server.createContext("/", exchange -> {
            requests.add(exchange.getRequestURI().toString());
            byte[] body = roadResponse().getBytes(java.nio.charset.StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(200, body.length);
            try (var out = exchange.getResponseBody()) { out.write(body); }
        });
        server.start();
        String previous = System.getProperty("zingbite.osrm.url");
        System.setProperty("zingbite.osrm.url", "http://127.0.0.1:" + server.getAddress().getPort());
        try {
            var paths = VRPRouteOptimizer.getVRPPathsForOrder(12.95, 77.58, 12.97, 77.60, 12.98, 77.61);
            assertEquals(3, paths.get("pathFM").size());
            assertEquals(3, paths.get("pathLM1").size());
            assertTrue(requests.get(0).contains("/77.580000,12.950000;77.600000,12.970000?"));
            assertTrue(requests.get(1).contains("/77.600000,12.970000;77.610000,12.980000?"));
            assertTrue(requests.get(0).contains("overview=full&geometries=geojson"));
            paths.get("pathFM").clear();
            assertEquals(3, VRPRouteOptimizer.getVRPPathsForOrder(12.95, 77.58, 12.97, 77.60, 12.98, 77.61)
                    .get("pathFM").size());
            assertEquals(2, requests.size());
            server.removeContext("/");
            server.createContext("/", exchange -> {
                exchange.sendResponseHeaders(503, -1);
                exchange.close();
            });
            var unavailable = VRPRouteOptimizer.getVRPPathsForOrder(13.0, 77.0, 13.1, 77.1, 13.2, 77.2);
            assertTrue(unavailable.get("pathFM").isEmpty());
            assertTrue(unavailable.get("pathLM1").isEmpty());
        } finally {
            server.stop(0);
            if (previous == null) System.clearProperty("zingbite.osrm.url");
            else System.setProperty("zingbite.osrm.url", previous);
        }
    }

    private static String roadResponse() {
        return """
                {"code":"Ok","routes":[{"geometry":{"type":"LineString",
                "coordinates":[[77.58,12.95],[77.59,12.96],[77.60,12.97]]}}]}
                """;
    }
}
