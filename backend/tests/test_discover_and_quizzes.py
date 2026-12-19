from tests.conftest import auth_headers, register_user


def test_discover_pagination_search_and_dismiss(client):
    user = register_user(client, "reader_one", "reader@example.com")
    hdrs = auth_headers(user["access_token"])

    page1 = client.get("/api/discover/feed?mode=for_you&cursor=0&limit=4", headers=hdrs).json()
    assert len([i for i in page1["items"] if i["entry_type"] == "lesson"]) == 4
    assert page1["has_more"] is True
    assert page1["next_cursor"] == 4

    # Knowledge check should be injected in feed
    assert any(i["entry_type"] == "knowledge_check" for i in page1["items"])

    page2 = client.get(f"/api/discover/feed?mode=for_you&cursor={page1['next_cursor']}&limit=4", headers=hdrs).json()
    p1_ids = {i["lesson"]["id"] for i in page1["items"] if i["entry_type"] == "lesson"}
    p2_ids = {i["lesson"]["id"] for i in page2["items"] if i["entry_type"] == "lesson"}
    assert p1_ids.isdisjoint(p2_ids)

    # Dismiss first lesson -> excluded on subsequent feed requests
    first_lesson_id = next(i["lesson"]["id"] for i in page1["items"] if i["entry_type"] == "lesson")
    dismiss_resp = client.post(
        f"/api/lessons/{first_lesson_id}/dismiss",
        headers=hdrs,
        json={"reason": "not_relevant"},
    )
    assert dismiss_resp.status_code == 200

    refreshed = client.get("/api/discover/feed?mode=for_you&cursor=0&limit=20", headers=hdrs).json()
    refreshed_ids = {i["lesson"]["id"] for i in refreshed["items"] if i["entry_type"] == "lesson"}
    assert first_lesson_id not in refreshed_ids


def test_follow_creator_and_following_feed(client):
    user = register_user(client, "follower_u", "follower@example.com")
    hdrs = auth_headers(user["access_token"])

    # Empty following feed initially
    empty_following = client.get("/api/discover/feed?mode=following", headers=hdrs).json()
    assert empty_following["items"] == []

    creators = client.get("/api/creators", headers=hdrs).json()
    target = creators[0]

    follow_resp = client.post(f"/api/users/{target['id']}/follow", headers=hdrs)
    assert follow_resp.status_code == 200
    assert follow_resp.json()["following"] is True

    following_feed = client.get("/api/discover/feed?mode=following", headers=hdrs).json()
    lessons = [i["lesson"] for i in following_feed["items"] if i["entry_type"] == "lesson"]
    assert len(lessons) >= 1
    assert all(l["creator"]["id"] == target["id"] for l in lessons)


def test_knowledge_check_submission_and_search(client):
    user = register_user(client, "quiz_user", "quiz@example.com")
    hdrs = auth_headers(user["access_token"])

    search = client.get("/api/discover/search?q=GPS", headers=hdrs).json()
    assert len(search["lessons"]) >= 1
    gps_lesson = search["lessons"][0]
    assert len(gps_lesson["quizzes"]) == 1

    quiz = gps_lesson["quizzes"][0]
    quiz_detail = client.get(f"/api/quizzes/{quiz['id']}", headers=hdrs).json()
    answers = {q["id"]: q["options"][0] for q in quiz_detail["questions"]}

    attempt_resp = client.post(
        f"/api/quizzes/{quiz['id']}/attempt",
        headers=hdrs,
        json={"answers": answers, "response_time_ms": 4200},
    )
    assert attempt_resp.status_code == 200
    data = attempt_resp.json()
    assert data["total_count"] == 2
    assert len(data["feedback"]) == 2

    # Stats should reflect quiz completion
    stats = client.get("/api/users/me/stats", headers=hdrs).json()
    assert stats["knowledge"]["quizzes_completed"] == 1


def test_views_comments_and_user_create_post(client):
    alice = register_user(client, "creator_alice", "alicec@example.com")
    bob = register_user(client, "viewer_bob", "bobb@example.com")
    alice_hdrs = auth_headers(alice["access_token"])
    bob_hdrs = auth_headers(bob["access_token"])

    topics = client.get("/api/discover/topics").json()
    assert len(topics) >= 1

    # Alice creates and publishes a new reel post
    create_resp = client.post(
        "/api/lessons",
        headers=alice_hdrs,
        json={
            "title": "How Neural Pruning Saves Energy",
            "description": "Brains trim unused synapses during sleep.",
            "body_markdown": "During deep sleep, microglia prune weak synapses so strong pathways fire faster.",
            "topic_id": topics[0]["id"],
            "format": "short_video",
            "duration_seconds": 45,
            "difficulty": "beginner",
            "concept_title": "Synaptic Pruning",
        },
    )
    assert create_resp.status_code == 201
    created = create_resp.json()
    assert created["title"] == "How Neural Pruning Saves Energy"
    assert created["view_count"] >= 1

    # Alice's profile shows creations_count == 1
    me = client.get("/api/auth/me", headers=alice_hdrs).json()
    assert me["creations_count"] == 1
    assert me["is_creator"] is True

    # Bob views & comments on Alice's reel
    view_resp = client.post(f"/api/lessons/{created['id']}/view")
    assert view_resp.status_code == 200
    assert view_resp.json()["view_count"] == created["view_count"] + 1

    comment_resp = client.post(
        f"/api/lessons/{created['id']}/comments",
        headers=bob_hdrs,
        json={"body": "Super clear explanation!"},
    )
    assert comment_resp.status_code == 201
    comment_id = comment_resp.json()["id"]

    listed = client.get(f"/api/lessons/{created['id']}/comments").json()
    assert len(listed) == 1
    assert listed[0]["body"] == "Super clear explanation!"

    # Alice cannot delete Bob's comment
    assert (
        client.delete(
            f"/api/lessons/{created['id']}/comments/{comment_id}",
            headers=alice_hdrs,
        ).status_code
        == 403
    )

    # Bob deletes his own comment
    assert (
        client.delete(
            f"/api/lessons/{created['id']}/comments/{comment_id}",
            headers=bob_hdrs,
        ).status_code
        == 204
    )
