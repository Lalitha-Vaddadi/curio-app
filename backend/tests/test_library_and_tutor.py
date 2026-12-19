from tests.conftest import auth_headers, register_user


def test_save_lesson_and_standalone_concept_with_collections(client):
    user = register_user(client, "curator_u", "curator@example.com")
    hdrs = auth_headers(user["access_token"])

    search = client.get("/api/discover/search?q=Bayes", headers=hdrs).json()
    assert len(search["lessons"]) >= 1
    lesson = search["lessons"][0]
    concept_a = lesson["concepts"][0]
    concept_b = lesson["concepts"][1]

    # Create two collections
    col_a = client.post(
        "/api/library/collections",
        headers=hdrs,
        json={"name": "Probability", "description": "Math concepts", "visibility": "private"},
    ).json()
    col_b = client.post(
        "/api/library/collections",
        headers=hdrs,
        json={"name": "Favorites", "description": "Top picks", "visibility": "public"},
    ).json()

    # Save standalone concept A into col_a
    save_c1 = client.post(
        "/api/library/saved",
        headers=hdrs,
        json={"concept_id": concept_a["id"], "takeaway": "Anchor on base rates", "collection_id": col_a["id"]},
    )
    assert save_c1.status_code == 201
    saved_item_id = save_c1.json()["saved_item"]["id"]

    # Save related concept B -> should suggest concept A already in user's library!
    save_c2 = client.post(
        "/api/library/saved",
        headers=hdrs,
        json={"concept_id": concept_b["id"]},
    )
    assert save_c2.status_code == 201
    suggested_ids = {c["id"] for c in save_c2.json()["suggested_related_concepts"]}
    assert concept_a["id"] in suggested_ids

    # Move saved_item_id from col_a to col_b
    move_resp = client.post(
        f"/api/library/collections/{col_a['id']}/items/{saved_item_id}/move",
        headers=hdrs,
        json={"target_collection_id": col_b["id"]},
    )
    assert move_resp.status_code == 200
    assert move_resp.json()["item_count"] == 1

    # Like & share lesson
    like_resp = client.post(f"/api/lessons/{lesson['id']}/react", headers=hdrs)
    assert like_resp.status_code == 200
    assert like_resp.json()["liked"] is True

    share_resp = client.post(f"/api/lessons/{lesson['id']}/share", headers=hdrs)
    assert share_resp.status_code == 200
    assert share_resp.json()["share_count"] >= 1


def test_contextual_ai_tutor_and_focus_session(client):
    user = register_user(client, "tutor_u", "tutor@example.com")
    hdrs = auth_headers(user["access_token"])

    feed = client.get("/api/discover/feed?limit=2", headers=hdrs).json()
    lesson = next(i["lesson"] for i in feed["items"] if i["entry_type"] == "lesson")

    tutor_resp = client.post(
        "/api/tutor/ask",
        headers=hdrs,
        json={
            "question": "Can you explain this more simply?",
            "action": "simplify",
            "lesson_id": lesson["id"],
        },
    )
    assert tutor_resp.status_code == 200
    body = tutor_resp.json()
    assert body["answer"]
    assert len(body["source_supported_points"]) >= 1
    assert lesson["title"] in body["context_summary"]

    # Focus session start & completion
    fs = client.post(
        "/api/focus/sessions",
        headers=hdrs,
        json={"duration_target_minutes": 5, "no_swipe_mode": True, "lesson_count": 2},
    ).json()
    assert fs["status"] == "active"
    assert len(fs["items"]) == 2

    for item in fs["items"]:
        step = client.post(
            f"/api/focus/sessions/{fs['id']}/items/{item['id']}/complete",
            headers=hdrs,
        ).json()

    assert step["status"] == "completed"
    summary = client.get("/api/focus/summary", headers=hdrs).json()
    assert summary["completed_sessions"] == 1
    assert summary["total_focused_minutes"] == 5
