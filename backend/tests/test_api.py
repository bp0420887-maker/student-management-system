from datetime import date, timedelta


def field_errors(response):
    return {e["field"]: e["message"] for e in response.json()["errors"]}


# ---------------------------------------------------------------- health / CORS
def test_health(client):
    r = client.get("/api/health")
    assert r.status_code == 200 and r.json() == {"status": "ok"}


def test_cors_allows_configured_origin_only(client):
    ok = client.get("/api/health", headers={"Origin": "http://localhost:5173"})
    assert ok.headers.get("access-control-allow-origin") == "http://localhost:5173"
    bad = client.get("/api/health", headers={"Origin": "http://evil.example.org"})
    assert "access-control-allow-origin" not in bad.headers


# ---------------------------------------------------------------- student CRUD
def test_add_student_and_view_it(client, student_payload):
    r = client.post("/api/students", json=student_payload(student_id="stu/2025-01", email="Mixed.Case@Example.com"))
    assert r.status_code == 201, r.text
    body = r.json()
    assert body["student_id"] == "STU/2025-01"  # normalised to upper case
    assert body["email"] == "mixed.case@example.com"  # normalised to lower case
    assert body["course"]["id"] == student_payload.course["id"]
    assert body["department"]["id"] == student_payload.course["department_id"]

    got = client.get(f"/api/students/{body['id']}")
    assert got.status_code == 200 and got.json()["full_name"] == "Test Student"

    listing = client.get("/api/students").json()
    assert listing["total"] == 1 and listing["items"][0]["id"] == body["id"]


def test_get_missing_student_is_404(client):
    r = client.get("/api/students/999")
    assert r.status_code == 404 and r.json()["detail"] == "Student not found."


def test_edit_student(client, student_payload):
    created = client.post("/api/students", json=student_payload()).json()
    r = client.put(
        f"/api/students/{created['id']}",
        json=student_payload(full_name="Renamed Student", status="inactive", phone="9876543210"),
    )
    assert r.status_code == 200, r.text
    assert r.json()["full_name"] == "Renamed Student" and r.json()["status"] == "inactive"
    assert client.get(f"/api/students/{created['id']}").json()["phone"] == "9876543210"


def test_edit_keeping_own_id_and_email_is_allowed(client, student_payload):
    created = client.post("/api/students", json=student_payload()).json()
    r = client.put(f"/api/students/{created['id']}", json=student_payload(address="New address line 1"))
    assert r.status_code == 200


def test_delete_student_updates_list_and_dashboard(client, student_payload):
    created = client.post("/api/students", json=student_payload()).json()
    assert client.get("/api/dashboard/stats").json()["total_students"] == 1
    assert client.delete(f"/api/students/{created['id']}").status_code == 204
    assert client.get(f"/api/students/{created['id']}").status_code == 404
    assert client.get("/api/students").json()["total"] == 0
    assert client.get("/api/dashboard/stats").json()["total_students"] == 0
    assert client.delete(f"/api/students/{created['id']}").status_code == 404


# ---------------------------------------------------------------- validation
def test_duplicate_student_id_rejected(client, student_payload):
    client.post("/api/students", json=student_payload())
    r = client.post("/api/students", json=student_payload(email="other@example.com", student_id="stu-001"))
    assert r.status_code == 409
    assert "student_id" in field_errors(r)


def test_duplicate_email_rejected(client, student_payload):
    client.post("/api/students", json=student_payload())
    r = client.post("/api/students", json=student_payload(student_id="STU-002", email="TEST.STUDENT@example.com"))
    assert r.status_code == 409
    assert "email" in field_errors(r)


def test_duplicate_on_update_rejected(client, student_payload):
    client.post("/api/students", json=student_payload())
    second = client.post("/api/students", json=student_payload(student_id="STU-002", email="b@example.com")).json()
    r = client.put(f"/api/students/{second['id']}", json=student_payload(student_id="STU-001", email="b@example.com"))
    assert r.status_code == 409 and "student_id" in field_errors(r)


def test_invalid_email_rejected(client, student_payload):
    r = client.post("/api/students", json=student_payload(email="not-an-email"))
    assert r.status_code == 422 and "email" in field_errors(r)
    assert client.get("/api/students").json()["total"] == 0


def test_invalid_phone_rejected(client, student_payload):
    for bad in ("abc", "12", "+91-ABCDE12345", "12345678901234567890123"):
        r = client.post("/api/students", json=student_payload(phone=bad))
        assert r.status_code == 422 and "phone" in field_errors(r), bad


def test_required_fields_cannot_be_empty(client, student_payload):
    r = client.post("/api/students", json=student_payload(full_name="   ", address="", student_id=""))
    assert r.status_code == 422
    errors = field_errors(r)
    assert {"full_name", "address", "student_id"} <= set(errors)
    missing = client.post("/api/students", json={})
    assert missing.status_code == 422 and "email" in field_errors(missing)


def test_invalid_dates_rejected(client, student_payload):
    future = (date.today() + timedelta(days=5)).isoformat()
    assert "date_of_birth" in field_errors(client.post("/api/students", json=student_payload(date_of_birth=future)))
    r = client.post("/api/students", json=student_payload(admission_date="2003-01-01"))
    assert "admission_date" in field_errors(r)
    r = client.post("/api/students", json=student_payload(date_of_birth="2004-02-30"))
    assert r.status_code == 422 and "date_of_birth" in field_errors(r)
    r = client.post("/api/students", json=student_payload(admission_date="not-a-date"))
    assert r.status_code == 422 and "admission_date" in field_errors(r)


def test_invalid_academic_year_gender_status_rejected(client, student_payload):
    assert "academic_year" in field_errors(client.post("/api/students", json=student_payload(academic_year="2025-2027")))
    assert "academic_year" in field_errors(client.post("/api/students", json=student_payload(academic_year="25-26")))
    assert "gender" in field_errors(client.post("/api/students", json=student_payload(gender="Robot")))
    assert "status" in field_errors(client.post("/api/students", json=student_payload(status="graduated")))


def test_course_and_department_references_must_be_valid(client, student_payload, make_course):
    r = client.post("/api/students", json=student_payload(department_id=9999))
    assert r.status_code == 422 and "department_id" in field_errors(r)
    r = client.post("/api/students", json=student_payload(course_id=9999))
    assert r.status_code == 422 and "course_id" in field_errors(r)
    other_course = make_course()  # belongs to a different department
    r = client.post("/api/students", json=student_payload(course_id=other_course["id"]))
    assert r.status_code == 422 and "does not belong" in field_errors(r)["course_id"]


def test_errors_do_not_leak_internals(client, student_payload):
    r = client.post("/api/students", json=student_payload(email="bad"))
    text = r.text.lower()
    assert "traceback" not in text and "sqlalchemy" not in text and "psycopg" not in text


# ---------------------------------------------------------------- search / filter / sort / paging
def _seed_three(client, student_payload, make_course):
    other = make_course()
    rows = [
        dict(student_id="A-100", full_name="Asha Rao", email="asha@example.com", admission_date="2024-07-01", status="active"),
        dict(student_id="B-200", full_name="Bala Krishnan", email="bala@example.com", admission_date="2025-07-01", status="inactive"),
        dict(
            student_id="C-300", full_name="Chitra Iyer", email="chitra@example.com", admission_date="2023-07-01",
            status="active", course_id=other["id"], department_id=other["department_id"],
        ),
    ]
    for row in rows:
        r = client.post("/api/students", json=student_payload(**row))
        assert r.status_code == 201, r.text
    return other


def names(response):
    return [s["full_name"] for s in response.json()["items"]]


def test_search_by_name_id_and_email(client, student_payload, make_course):
    _seed_three(client, student_payload, make_course)
    assert names(client.get("/api/students", params={"q": "bala"})) == ["Bala Krishnan"]
    assert names(client.get("/api/students", params={"q": "c-300"})) == ["Chitra Iyer"]
    assert names(client.get("/api/students", params={"q": "asha@EXAMPLE"})) == ["Asha Rao"]
    assert client.get("/api/students", params={"q": "zzz"}).json()["total"] == 0


def test_search_treats_wildcards_and_sql_literally(client, student_payload, make_course):
    _seed_three(client, student_payload, make_course)
    assert client.get("/api/students", params={"q": "%"}).json()["total"] == 0
    assert client.get("/api/students", params={"q": "_"}).json()["total"] == 0
    r = client.get("/api/students", params={"q": "'; DROP TABLE students; --"})
    assert r.status_code == 200 and r.json()["total"] == 0
    assert client.get("/api/students").json()["total"] == 3  # table still intact


def test_filters(client, student_payload, make_course):
    other = _seed_three(client, student_payload, make_course)
    assert client.get("/api/students", params={"status": "inactive"}).json()["total"] == 1
    assert client.get("/api/students", params={"status": "active"}).json()["total"] == 2
    assert names(client.get("/api/students", params={"course_id": other["id"]})) == ["Chitra Iyer"]
    assert names(client.get("/api/students", params={"department_id": other["department_id"]})) == ["Chitra Iyer"]
    combo = client.get("/api/students", params={"course_id": student_payload.course["id"], "status": "active"})
    assert names(combo) == ["Asha Rao"]
    assert client.get("/api/students", params={"status": "bogus"}).status_code == 422


def test_sorting(client, student_payload, make_course):
    _seed_three(client, student_payload, make_course)
    assert names(client.get("/api/students", params={"sort_by": "full_name", "order": "asc"})) == [
        "Asha Rao", "Bala Krishnan", "Chitra Iyer"]
    assert names(client.get("/api/students", params={"sort_by": "full_name", "order": "desc"})) == [
        "Chitra Iyer", "Bala Krishnan", "Asha Rao"]
    assert names(client.get("/api/students", params={"sort_by": "admission_date", "order": "asc"})) == [
        "Chitra Iyer", "Asha Rao", "Bala Krishnan"]
    assert names(client.get("/api/students", params={"sort_by": "admission_date", "order": "desc"})) == [
        "Bala Krishnan", "Asha Rao", "Chitra Iyer"]


def test_pagination(client, student_payload, make_course):
    _seed_three(client, student_payload, make_course)
    p1 = client.get("/api/students", params={"page_size": 2, "page": 1}).json()
    p2 = client.get("/api/students", params={"page_size": 2, "page": 2}).json()
    assert (p1["total"], p1["pages"], len(p1["items"])) == (3, 2, 2)
    assert len(p2["items"]) == 1
    assert {s["id"] for s in p1["items"]}.isdisjoint({s["id"] for s in p2["items"]})
    assert client.get("/api/students", params={"page": 0}).status_code == 422
    assert client.get("/api/students", params={"page_size": 1000}).status_code == 422


# ---------------------------------------------------------------- courses / departments
def test_department_crud_and_uniqueness(client, make_department):
    d = make_department(name="Computer Science", code="cs")
    assert d["code"] == "CS" and d["course_count"] == 0
    dup = client.post("/api/departments", json={"name": "computer science", "code": "CSE"})
    assert dup.status_code == 409 and "name" in field_errors(dup)
    dup = client.post("/api/departments", json={"name": "Other", "code": "cs"})
    assert dup.status_code == 409 and "code" in field_errors(dup)
    upd = client.put(f"/api/departments/{d['id']}", json={"name": "Computer Science & Eng", "code": "CS"})
    assert upd.status_code == 200 and upd.json()["name"] == "Computer Science & Eng"
    assert client.get("/api/departments", params={"q": "eng"}).json()[0]["id"] == d["id"]
    assert client.delete(f"/api/departments/{d['id']}").status_code == 204
    assert client.get(f"/api/departments/{d['id']}").status_code == 404


def test_course_crud_and_validation(client, make_department, make_course):
    dept = make_department()
    c = make_course(department_id=dept["id"], name="B.Tech CS", code="btcs")
    assert c["code"] == "BTCS" and c["department"]["id"] == dept["id"]
    assert client.post("/api/courses", json={**{k: c[k] for k in ("name", "duration_years")}, "code": "BTCS",
                                             "department_id": dept["id"]}).status_code == 409
    bad = client.post("/api/courses", json={"name": "X Course", "code": "XC", "department_id": 999, "duration_years": 3})
    assert bad.status_code == 422 and "department_id" in field_errors(bad)
    bad = client.post("/api/courses", json={"name": "X Course", "code": "XC", "department_id": dept["id"], "duration_years": 20})
    assert bad.status_code == 422 and "duration_years" in field_errors(bad)
    upd = client.put(f"/api/courses/{c['id']}", json={"name": "B.Tech Computer Science", "code": "BTCS",
                                                    "department_id": dept["id"], "duration_years": 4})
    assert upd.status_code == 200 and upd.json()["name"] == "B.Tech Computer Science"
    assert len(client.get("/api/courses", params={"department_id": dept["id"]}).json()) == 1
    assert client.delete(f"/api/courses/{c['id']}").status_code == 204


def test_course_with_students_cannot_be_deleted_or_moved(client, student_payload, make_department):
    client.post("/api/students", json=student_payload())
    course = student_payload.course
    r = client.delete(f"/api/courses/{course['id']}")
    assert r.status_code == 409 and "1 student" in r.json()["detail"]
    assert client.get(f"/api/courses/{course['id']}").json()["student_count"] == 1
    other = make_department()
    move = client.put(f"/api/courses/{course['id']}", json={
        "name": course["name"], "code": course["code"], "department_id": other["id"], "duration_years": 4})
    assert move.status_code == 409


def test_department_in_use_cannot_be_deleted(client, student_payload):
    dept_id = student_payload.course["department_id"]
    r = client.delete(f"/api/departments/{dept_id}")  # has a course
    assert r.status_code == 409
    client.post("/api/students", json=student_payload())
    dept = client.get(f"/api/departments/{dept_id}").json()
    assert dept["course_count"] == 1 and dept["student_count"] == 1
    client.delete(f"/api/students/{client.get('/api/students').json()['items'][0]['id']}")
    client.delete(f"/api/courses/{student_payload.course['id']}")
    assert client.delete(f"/api/departments/{dept_id}").status_code == 204


# ---------------------------------------------------------------- dashboard
def test_dashboard_is_zero_on_empty_database(client):
    s = client.get("/api/dashboard/stats").json()
    assert s["total_students"] == s["active_students"] == s["inactive_students"] == 0
    assert s["total_courses"] == s["total_departments"] == s["recently_added_count"] == 0
    assert s["recent_students"] == [] and s["students_by_department"] == []


def test_dashboard_statistics_match_database(client, student_payload, make_course):
    _seed_three(client, student_payload, make_course)
    s = client.get("/api/dashboard/stats").json()
    assert (s["total_students"], s["active_students"], s["inactive_students"]) == (3, 2, 1)
    assert s["total_courses"] == 2 and s["total_departments"] == 2
    assert s["recently_added_count"] == 3
    assert [x["full_name"] for x in s["recent_students"]] == ["Chitra Iyer", "Bala Krishnan", "Asha Rao"]
    assert sorted(d["count"] for d in s["students_by_department"]) == [1, 2]
    sid = client.get("/api/students", params={"q": "bala"}).json()["items"][0]["id"]
    client.put(f"/api/students/{sid}", json=student_payload(student_id="B-200", full_name="Bala Krishnan",
                                                           email="bala@example.com", status="active"))
    s = client.get("/api/dashboard/stats").json()
    assert (s["active_students"], s["inactive_students"]) == (3, 0)
