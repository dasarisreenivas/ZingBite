from __future__ import annotations

import pandas as pd
from urllib.error import URLError

from ml_platform.config import MlConfig
from ml_platform.data import DataRepository
from ml_platform.models import MODEL_NAMES, MlPredictor, MlTrainer


def test_route_samples_fallback_has_eta_features(tmp_path):
    config = MlConfig(
        root_dir=tmp_path,
        models_dir=tmp_path / 'models',
        imports_dir=tmp_path / 'imports',
        route_csv=tmp_path / 'missing.csv',
        db_url=None,
    )

    frame = DataRepository(config).load_route_samples()

    assert {'distance', 'traffic_level', 'weather', 'prep_time', 'is_high_rise', 'eta'}.issubset(frame.columns)
    assert len(frame) >= 3


def test_train_all_saves_manifest_and_artifacts(tmp_path):
    config = MlConfig(
        root_dir=tmp_path,
        models_dir=tmp_path / 'models',
        imports_dir=tmp_path / 'imports',
        route_csv=tmp_path / 'missing.csv',
        db_url=None,
    )

    result = MlTrainer(config).train_all()
    manifest = (tmp_path / 'models' / 'model_manifest.json').read_text(encoding='utf-8')

    assert set(result.keys()) == set(MODEL_NAMES)
    assert 'recommender' in manifest
    assert (tmp_path / 'models' / 'eta').exists()


def test_predictor_returns_core_model_outputs(tmp_path):
    config = MlConfig(
        root_dir=tmp_path,
        models_dir=tmp_path / 'models',
        imports_dir=tmp_path / 'imports',
        route_csv=tmp_path / 'missing.csv',
        db_url=None,
    )
    trainer = MlTrainer(config)
    trainer.train_all()
    predictor = MlPredictor(config)

    eta = predictor.predict('eta', {'distance': 4, 'trafficLevel': 'Heavy', 'weather': 'Rainy', 'prepTime': 18})
    nlp = predictor.predict('nlp', {'text': 'my order is late and cold'})
    cart = predictor.predict('cart_optimizer', {'cartItems': [{'name': 'French Fries', 'price': 99, 'quantity': 1}, {'name': 'Soft Drink', 'price': 69, 'quantity': 1}]})

    assert eta['etaMinutes'] > 0
    assert nlp['intent']
    assert cart['optimizationAvailable'] is True


def test_flask_predict_endpoint(tmp_path):
    config = MlConfig(
        root_dir=tmp_path,
        models_dir=tmp_path / 'models',
        imports_dir=tmp_path / 'imports',
        route_csv=tmp_path / 'missing.csv',
        db_url=None,
    )
    MlTrainer(config).train('search_rank')

    from ml_platform.service import create_app

    client = create_app(config).test_client()
    response = client.post('/predict/search_rank', json={'query': 'biryani'})

    assert response.status_code == 200
    assert response.get_json()['items']


def test_flask_route_prediction_endpoint_returns_path_geometry(tmp_path, monkeypatch):
    config = MlConfig(
        root_dir=tmp_path,
        models_dir=tmp_path / 'models',
        imports_dir=tmp_path / 'imports',
        route_csv=tmp_path / 'missing.csv',
        db_url=None,
    )

    import ml_platform.service as service

    def fake_fetch_osrm_leg(start_lat, start_lon, end_lat, end_lon, start_id, label_prefix):
        return [
            {
                'id': start_id,
                'label': f'{label_prefix} Road Point 1',
                'latitude': start_lat,
                'longitude': start_lon,
                'earliestTime': 0.0,
                'latestTime': 1.7976931348623157e308,
            },
            {
                'id': start_id + 1,
                'label': f'{label_prefix} Road Point 2',
                'latitude': end_lat,
                'longitude': end_lon,
                'earliestTime': 0.0,
                'latestTime': 1.7976931348623157e308,
            },
        ], 2.5

    monkeypatch.setattr(service, '_fetch_osrm_leg', fake_fetch_osrm_leg)

    client = service.create_app(config).test_client()
    response = client.post('/predict/route', json={
        'riderLat': 12.9580,
        'riderLon': 77.5890,
        'restLat': 12.9716,
        'restLon': 77.5946,
        'custLat': 12.9821,
        'custLon': 77.6085,
    })

    data = response.get_json()
    assert response.status_code == 200
    assert data['source'] == 'ml'
    assert data['routeSource'] == 'ml_osrm'
    assert len(data['pathFM']) == 2
    assert len(data['pathLM1']) == 2
    assert data['routeDistanceKm'] == 5.0
    assert data['estimatedEtaMinutes'] > 0


def test_route_prediction_uses_local_shortest_fallback_when_osrm_fails(tmp_path, monkeypatch):
    config = MlConfig(
        root_dir=tmp_path,
        models_dir=tmp_path / 'models',
        imports_dir=tmp_path / 'imports',
        route_csv=tmp_path / 'missing.csv',
        db_url=None,
    )

    import ml_platform.service as service

    def fail_osrm(*_args, **_kwargs):
        raise URLError('offline')

    monkeypatch.setattr(service, '_fetch_osrm_leg', fail_osrm)

    client = service.create_app(config).test_client()
    response = client.post('/predict/route', json={
        'riderLat': 12.9580,
        'riderLon': 77.5890,
        'restLat': 12.9716,
        'restLon': 77.5946,
        'custLat': 12.9821,
        'custLon': 77.6085,
    })

    data = response.get_json()
    assert response.status_code == 200
    assert data['routeSource'] == 'ml_local_shortest'
    assert data['routeStrategy'] == 'shortest'
    assert len(data['pathFM']) > 1
    assert len(data['pathLM1']) > 1
    assert data['routeDistanceKm'] > 0


def test_shortest_osrm_route_picks_lowest_distance():
    import ml_platform.service as service

    route = service._shortest_osrm_route([
        {'distance': 900.0},
        {'distance': 500.0},
        {'distance': 700.0},
    ])

    assert route['distance'] == 500.0


def test_search_rank_scores_live_candidate_items(tmp_path):
    config = MlConfig(
        root_dir=tmp_path,
        models_dir=tmp_path / 'models',
        imports_dir=tmp_path / 'imports',
        route_csv=tmp_path / 'missing.csv',
        db_url=None,
    )
    MlTrainer(config).train('search_rank')
    predictor = MlPredictor(config)

    result = predictor.predict('search_rank', {
        'query': 'sushi tokyo',
        'candidateItems': [
            {'menuId': 101, 'restaurantId': 101, 'menuName': 'Burger Barn', 'description': 'Fast Food burgers'},
            {'menuId': 102, 'restaurantId': 102, 'menuName': 'Tokyo Sushi House', 'description': 'Authentic Japanese sushi'},
        ],
    })

    assert len(result['items']) == 2
    assert result['items'][0]['menuId'] == 102


def test_predict_handles_null_cart_items_and_non_object_json(tmp_path):
    config = MlConfig(
        root_dir=tmp_path,
        models_dir=tmp_path / 'models',
        imports_dir=tmp_path / 'imports',
        route_csv=tmp_path / 'missing.csv',
        db_url=None,
    )
    trainer = MlTrainer(config)
    trainer.train('recommender')
    trainer.train('cart_optimizer')
    predictor = MlPredictor(config)

    rec = predictor.predict('recommender', {'restaurantId': 1, 'cartItems': None})
    cart = predictor.predict('cart_optimizer', {'cartItems': None})
    assert rec['items']
    assert cart['optimizationAvailable'] is False

    from ml_platform.service import create_app
    client = create_app(config).test_client()
    bad_resp = client.post('/predict/recommender', json=[1, 2, 3])
    assert bad_resp.status_code == 400


def test_fraud_features_do_not_cluster_missing_coordinates_or_empty_addresses():
    from ml_platform.models import _fraud_features

    users = pd.DataFrame([
        {'user_id': 1, 'address': '', 'latitude': None, 'longitude': None},
        {'user_id': 2, 'address': None, 'latitude': float('nan'), 'longitude': float('nan')},
    ])
    features = _fraud_features({'users': users})

    assert features['shared_address_count'].tolist() == [1, 1]
    assert features['shared_coordinate_count'].tolist() == [1, 1]
