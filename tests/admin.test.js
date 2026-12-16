// Settings, backup/restore, sample data, reset, activity log, health check, pages
const { request, makeApp, loginAs, asAdmin, asLecturer } = require("./helpers");

let app;
let db;
let admin;
beforeEach(async () => {
  ({ app, db } = await makeApp());
  admin = await asAdmin(app);
});
afterEach(async () => { await db.close(); });

const count = async (sql) => Number((await db.get(sql)).n);

describe("settings", () => {
  test("everyone can read the rules, only the admin can change them", async () => {
    const lecturer = await asLecturer(app);
    expect((await lecturer.get("/api/settings")).body.settings).toEqual({ passMark: 75, lateWeight: 0.5 });
    await admin.put("/api/settings").send({ passMark: 80, lateWeight: 1 }).expect(200);
    expect((await lecturer.get("/api/data")).body.settings).toEqual({ passMark: 80, lateWeight: 1 });
  });

  test.each([
    [{ passMark: 0, lateWeight: 0.5 }],
    [{ passMark: 101, lateWeight: 0.5 }],
    [{ passMark: "abc", lateWeight: 0.5 }],
    [{ passMark: 75, lateWeight: 0.3 }]
  ])("refuses bad values %j", async (body) => {
    await admin.put("/api/settings").send(body).expect(400);
  });
});

describe("backup and restore", () => {
  test("a backup can be restored after everything is deleted", async () => {
    const backup = (await admin.get("/api/admin/backup").expect(200)).body;
    expect(backup.version).toBe(3);
    expect(backup.courses).toHaveLength(3);
    expect(backup.students[0].passwordHash).toMatch(/^\$2/);

    await admin.post("/api/admin/reset").expect(200);
    expect(await count("SELECT COUNT(*) AS n FROM users WHERE role <> 'admin'")).toBe(0);

    await admin.post("/api/admin/restore").send(backup).expect(200);
    expect(await count("SELECT COUNT(*) AS n FROM attendance")).toBe(17 * 8);
    await asLecturer(app); // the old passwords still work
  });

  test("a Version 2 browser backup (plain passwords) can be imported", async () => {
    const v2 = {
      settings: { passMark: 70, lateWeight: 0.5 },
      lecturers: [{ username: "oldlec", name: "Old Lecturer", password: "oldpass" }],
      students: [{ id: "s900", name: "Old Student", password: "abcd" }],
      courses: [{ id: 1, code: "OLD1", name: "Old Course", lecturer: "oldlec", studentIds: ["S900"],
        sessions: [{ date: "2025-01-06", records: { S900: "L" } }] }]
    };
    await admin.post("/api/admin/restore").send(v2).expect(200);
    const student = await loginAs(app, "student", "S900", "abcd");
    const data = (await student.get("/api/data")).body;
    expect(data.settings.passMark).toBe(70);
    expect(data.courses[0].sessions).toEqual([{ date: "2025-01-06", records: { S900: "L" } }]);
    // the admin account is never touched by a restore
    await asAdmin(app);
  });

  test("an invalid backup is refused and nothing is deleted", async () => {
    const res = await admin.post("/api/admin/restore").send({ hello: "world" });
    expect(res.status).toBe(400);
    expect(await count("SELECT COUNT(*) AS n FROM courses")).toBe(3);
  });

  test("broken JSON gives a clear error", async () => {
    const res = await admin.post("/api/admin/restore").set("Content-Type", "application/json").send("{not json");
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("The request body is not valid JSON.");
  });
});

describe("sample school and reset", () => {
  test("reset keeps only the admin, sample brings the school back", async () => {
    await admin.post("/api/admin/reset").expect(200);
    expect(await count("SELECT COUNT(*) AS n FROM courses")).toBe(0);
    await admin.post("/api/admin/sample").expect(200);
    expect(await count("SELECT COUNT(*) AS n FROM courses")).toBe(3);
    expect(await count("SELECT COUNT(*) AS n FROM users WHERE role = 'student'")).toBe(8);
  });

  test("loading the sample keeps the admin's rules", async () => {
    await admin.put("/api/settings").send({ passMark: 60, lateWeight: 1 });
    await admin.post("/api/admin/sample").expect(200);
    expect((await admin.get("/api/settings")).body.settings).toEqual({ passMark: 60, lateWeight: 1 });
  });
});

describe("activity log", () => {
  test("changes are recorded with who did them", async () => {
    await admin.post("/api/students").send({ id: "S300", name: "Logged" });
    const logs = (await admin.get("/api/admin/logs?limit=5").expect(200)).body.logs;
    expect(logs[0]).toMatchObject({ username: "admin", role: "admin", action: "student_added" });
    expect(JSON.parse(logs[0].details)).toEqual({ id: "S300" });
    expect(logs.length).toBeLessThanOrEqual(5);
  });
});

describe("server basics", () => {
  test("GET /api/health reports the database is working", async () => {
    const res = await request(app).get("/api/health").expect(200);
    expect(res.body).toMatchObject({ status: "ok", database: "sqlite" });
  });

  test("unknown API paths answer 404 JSON", async () => {
    const res = await request(app).get("/api/nothing-here");
    expect(res.status).toBe(404);
    expect(res.body.error).toMatch(/Not found/);
  });

  test("the web pages are served with security headers", async () => {
    const res = await request(app).get("/").expect(200);
    expect(res.text).toMatch(/Student Attendance Tracker/);
    expect(res.headers["content-security-policy"]).toBeDefined();
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    await request(app).get("/report.html").expect(200);
    await request(app).get("/logs").expect(200);
  });

  test("every response has a request id for tracing", async () => {
    const res = await request(app).get("/api/health");
    expect(res.headers["x-request-id"]).toMatch(/^[0-9a-f-]{36}$/);
  });
});
