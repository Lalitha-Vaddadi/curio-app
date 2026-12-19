from tests.conftest import auth_headers, register_user


def test_register_login_and_edit_profile(client):
    reg = register_user(client, "alice_study", "alice@example.com", "Pass@1234", "Alice")
    token = reg["access_token"]
    assert reg["user"]["username"] == "alice_study"
    assert reg["user"]["email_verified"] is False
    assert reg["dev_verification_code"]

    # Verify email with wrong code -> 400
    bad_verify = client.post(
        "/api/auth/verify-email",
        json={"email": "alice@example.com", "code": "000000"},
    )
    assert bad_verify.status_code == 400

    # Verify email with issued code -> 200
    good_verify = client.post(
        "/api/auth/verify-email",
        json={"email": "alice@example.com", "code": reg["dev_verification_code"]},
    )
    assert good_verify.status_code == 200
    assert good_verify.json()["user"]["email_verified"] is True

    # Login via email
    login_resp = client.post(
        "/api/auth/login",
        json={"identifier": "alice@example.com", "password": "Pass@1234"},
    )
    assert login_resp.status_code == 200
    assert login_resp.json()["user"]["id"] == reg["user"]["id"]

    # Edit profile + interests
    cats = client.get("/api/discover/categories").json()
    assert len(cats) >= 7

    patch_resp = client.patch(
        "/api/users/me",
        headers=auth_headers(token),
        json={
            "display_name": "Alice Updated",
            "bio": "Curious about physics.",
            "difficulty_preference": "advanced",
            "privacy_settings": {"profile_public": False, "show_learning_activity": False, "public_collections": False},
        },
    )
    assert patch_resp.status_code == 200
    assert patch_resp.json()["display_name"] == "Alice Updated"
    assert patch_resp.json()["difficulty_preference"] == "advanced"

    int_resp = client.put(
        "/api/users/me/interests",
        headers=auth_headers(token),
        json={"category_ids": [cats[0]["id"], cats[1]["id"]]},
    )
    assert int_resp.status_code == 200
    assert len(int_resp.json()["interest_category_ids"]) == 2


def test_private_data_authorization_boundaries(client):
    alice = register_user(client, "alice_priv", "alicep@example.com")
    bob = register_user(client, "bob_priv", "bobp@example.com")
    alice_hdrs = auth_headers(alice["access_token"])
    bob_hdrs = auth_headers(bob["access_token"])

    # Alice creates a private collection and saves a lesson + note
    feed = client.get("/api/discover/feed?limit=3").json()
    lesson_id = next(item["lesson"]["id"] for item in feed["items"] if item["entry_type"] == "lesson")

    col = client.post(
        "/api/library/collections",
        headers=alice_hdrs,
        json={"name": "Alice Secret Notes", "description": "Private", "visibility": "private"},
    ).json()

    client.post(
        "/api/library/saved",
        headers=alice_hdrs,
        json={"lesson_id": lesson_id, "note_body": "Private insight", "collection_id": col["id"]},
    )

    # Bob CANNOT read, edit, or delete Alice's private collection
    assert client.get(f"/api/library/collections/{col['id']}", headers=bob_hdrs).status_code == 403
    assert client.get(f"/api/library/collections/{col['id']}").status_code == 403
    assert (
        client.patch(
            f"/api/library/collections/{col['id']}",
            headers=bob_hdrs,
            json={"name": "Hijacked"},
        ).status_code
        == 403
    )
    assert client.delete(f"/api/library/collections/{col['id']}", headers=bob_hdrs).status_code == 403

    # Bob's search must not return Alice's private collection
    search_resp = client.get("/api/discover/search?q=Alice Secret").json()
    assert len(search_resp["collections"]) == 0

    # Alice opens lesson (creates learning history), Bob cannot delete it
    client.get(f"/api/lessons/{lesson_id}", headers=alice_hdrs)
    alice_lib = client.get("/api/library/overview", headers=alice_hdrs).json()
    assert len(alice_lib["history"]) == 1
    hist_id = alice_lib["history"][0]["id"]
    assert client.delete(f"/api/library/history/{hist_id}", headers=bob_hdrs).status_code == 403

    # Bob's library remains completely isolated
    bob_lib = client.get("/api/library/overview", headers=bob_hdrs).json()
    assert len(bob_lib["collections"]) == 0
    assert len(bob_lib["saved_items"]) == 0
    assert len(bob_lib["notes"]) == 0
    assert len(bob_lib["history"]) == 0


def test_security_constraints_headers_and_readiness(client):
    # Weak password rejected
    weak_pw = client.post(
        "/api/auth/register",
        json={"username": "valid_user", "email": "v@example.com", "password": "password", "display_name": "Val"},
    )
    assert weak_pw.status_code == 422

    # Reserved username rejected
    reserved = client.post(
        "/api/auth/register",
        json={"username": "curio", "email": "c@example.com", "password": "Strong@123", "display_name": "Curio"},
    )
    assert reserved.status_code == 422

    # Invalid username starting with digit rejected
    bad_uname = client.post(
        "/api/auth/register",
        json={"username": "1baduser", "email": "b@example.com", "password": "Strong@123", "display_name": "Bad"},
    )
    assert bad_uname.status_code == 422

    # Security headers & readiness probe
    ready = client.get("/api/ready")
    assert ready.status_code == 200
    assert ready.json()["status"] == "ready"
    assert ready.headers["X-Content-Type-Options"] == "nosniff"
    assert ready.headers["X-Frame-Options"] == "DENY"
    assert ready.headers["Referrer-Policy"] == "strict-origin-when-cross-origin"
