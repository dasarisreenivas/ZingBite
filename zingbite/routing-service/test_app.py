import pytest

from app import app


BASE_PAYLOAD = {
    "riderLat": 12.9580,
    "riderLon": 77.5890,
    "restLat": 12.9716,
    "restLon": 77.5946,
    "custALat": 12.9821,
    "custALon": 77.6085,
    "custBLat": 12.9645,
    "custBLon": 77.6142,
    "prepTimeA": 10,
    "prepTimeB": 15,
    "weather": "Rainy",
    "perishableLifo": False,
    "useAStar": True,
}


@pytest.fixture()
def client():
    app.config.update(TESTING=True)
    with app.test_client() as test_client:
        yield test_client


def test_predict_route_contract(client):
    response = client.post("/api/predict-route", json=BASE_PAYLOAD)

    assert response.status_code == 200
    data = response.get_json()
    required_keys = {
        "weather",
        "perishableLifo",
        "useAStar",
        "costMatrix",
        "timeWindows",
        "nodes",
        "edges",
        "sequence",
        "pathFM",
        "pathLM1",
        "pathLM2",
        "logs",
        "surgeZones",
        "predictiveETAs",
    }
    assert required_keys <= data.keys()
    assert sorted(data["sequence"]) == ["Customer A", "Customer B"]
    assert len(data["nodes"]) == 15
    assert data["predictiveETAs"]["Customer A"]["total"] > 0
    assert data["predictiveETAs"]["Customer B"]["total"] > 0


def test_perishable_orders_use_lifo_sequence(client):
    payload = {**BASE_PAYLOAD, "perishableLifo": True}
    response = client.post("/api/predict-route", json=payload)

    assert response.status_code == 200
    assert response.get_json()["sequence"] == ["Customer B", "Customer A"]


def test_dijkstra_mode_returns_valid_response(client):
    """Verify the endpoint works when A* is disabled (Dijkstra fallback)."""
    payload = {**BASE_PAYLOAD, "useAStar": False}
    response = client.post("/api/predict-route", json=payload)

    assert response.status_code == 200
    data = response.get_json()
    assert data["useAStar"] is False
    assert data["predictiveETAs"]["Customer A"]["total"] > 0


def test_stormy_weather_increases_eta(client):
    """Stormy weather should produce higher ETAs than sunny."""
    sunny_resp = client.post("/api/predict-route", json={**BASE_PAYLOAD, "weather": "Sunny"})
    stormy_resp = client.post("/api/predict-route", json={**BASE_PAYLOAD, "weather": "Stormy"})

    sunny_eta = sunny_resp.get_json()["predictiveETAs"]["Customer A"]["total"]
    stormy_eta = stormy_resp.get_json()["predictiveETAs"]["Customer A"]["total"]
    assert stormy_eta > sunny_eta


def test_road_traffic_affects_response(client):
    """Heavy traffic on a road should produce a valid response."""
    payload = {
        **BASE_PAYLOAD,
        "roadTraffic": {"High Street": "Heavy", "Market Blvd": "Moderate"},
    }
    response = client.post("/api/predict-route", json=payload)

    assert response.status_code == 200
    data = response.get_json()
    assert len(data["pathFM"]) >= 2


def test_road_blockage_returns_valid_route(client):
    """Blocking a road should still return a valid route (via alternates)."""
    payload = {
        **BASE_PAYLOAD,
        "roadBlockages": {"High Street": True},
    }
    response = client.post("/api/predict-route", json=payload)

    assert response.status_code == 200
    data = response.get_json()
    assert len(data["pathFM"]) >= 2


def test_invalid_json_returns_400(client):
    """Sending invalid JSON should return a 400 error."""
    response = client.post(
        "/api/predict-route",
        data="not json",
        content_type="application/json",
    )
    assert response.status_code == 400


def test_invalid_latitude_returns_400(client):
    """Latitude out of range should return a 400 error."""
    payload = {**BASE_PAYLOAD, "riderLat": 999}
    response = client.post("/api/predict-route", json=payload)

    assert response.status_code == 400
    assert "riderLat" in response.get_json()["error"]


def test_invalid_weather_returns_400(client):
    """Invalid weather value should return a 400 error."""
    payload = {**BASE_PAYLOAD, "weather": "Tornado"}
    response = client.post("/api/predict-route", json=payload)

    assert response.status_code == 400


def test_non_numeric_coordinate_returns_400(client):
    """String coordinate should return a 400 error."""
    payload = {**BASE_PAYLOAD, "riderLat": "abc"}
    response = client.post("/api/predict-route", json=payload)

    assert response.status_code == 400


def test_is_high_rise_parameters_accepted(client):
    """Verify isHighRiseA/B parameters are accepted and affect navOffset."""
    payload_ground = {**BASE_PAYLOAD, "isHighRiseA": False, "isHighRiseB": False}
    payload_high = {**BASE_PAYLOAD, "isHighRiseA": True, "isHighRiseB": True}

    resp_ground = client.post("/api/predict-route", json=payload_ground)
    resp_high = client.post("/api/predict-route", json=payload_high)

    assert resp_ground.status_code == 200
    assert resp_high.status_code == 200

    ground_nav_a = resp_ground.get_json()["predictiveETAs"]["Customer A"]["navOffset"]
    high_nav_a = resp_high.get_json()["predictiveETAs"]["Customer A"]["navOffset"]
    assert ground_nav_a == 1.0
    assert high_nav_a == 4.5


def test_same_coordinates_does_not_crash(client):
    """Same coords for rider and restaurant should not crash."""
    payload = {
        **BASE_PAYLOAD,
        "riderLat": 12.9716,
        "riderLon": 77.5946,
        "restLat": 12.9716,
        "restLon": 77.5946,
    }
    response = client.post("/api/predict-route", json=payload)
    assert response.status_code == 200


def test_default_values_used_when_fields_omitted(client):
    """Sending an empty JSON body should use defaults and return 200."""
    response = client.post("/api/predict-route", json={})
    assert response.status_code == 200


def test_boolean_coordinate_and_non_object_json_return_400(client):
    """Boolean coordinates and non-object JSON payloads must be rejected with 400."""
    bool_resp = client.post("/api/predict-route", json={**BASE_PAYLOAD, "riderLat": True})
    assert bool_resp.status_code == 400

    list_resp = client.post("/api/predict-route", json=[1, 2, 3])
    assert list_resp.status_code == 400

    bad_traffic = client.post("/api/predict-route", json={**BASE_PAYLOAD, "roadTraffic": ["bad"]})
    assert bad_traffic.status_code == 400

    bad_prep = client.post("/api/predict-route", json={**BASE_PAYLOAD, "prepTimeA": -5})
    assert bad_prep.status_code == 400
