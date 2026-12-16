// Authentication: logging in, sessions, passwords
const { request, makeApp, loginAs, asAdmin, asLecturer, asStudent } = require("./helpers");

let app;
let db;
beforeEach(async () => { ({ app, db } = await makeApp()); });
afterEach(async () => { await db.close(); });

describe("POST /api/auth/login", () => {
  test.each([
    ["admin", "admin", "admin@1"],
    ["lecturer", "lecturer", "1234"],
    ["student", "S001", "1234"]
  ])("a %s can log in and gets an httpOnly cookie", async (role, username, password) => {
    const res = await request(app).post("/api/auth/login").send({ role, username, password });
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ username, role });
    expect(res.body.user.password_hash).toBeUndefined();
    const cookie = res.headers["set-cookie"].join(";");
    expect(cookie).toMatch(/token=/);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
  });

  test("student IDs are not case sensitive", async () => {
    const res = await request(app).post("/api/auth/login").send({ role: "student", username: "s001", password: "1234" });
    expect(res.status).toBe(200);
  });

  test("a wrong password is refused", async () => {
    const res = await request(app).post("/api/auth/login").send({ role: "lecturer", username: "lecturer", password: "nope" });
    expect(res.status).toBe(401);
    expect(res.body.error).toMatch(/Wrong username, password or role/);
  });

  test("the right password with the wrong role is refused", async () => {
    const res = await request(app).post("/api/auth/login").send({ role: "admin", username: "lecturer", password: "1234" });
    expect(res.status).toBe(401);
  });

  test("an unknown user is refused", async () => {
    const res = await request(app).post("/api/auth/login").send({ role: "student", username: "S999", password: "1234" });
    expect(res.status).toBe(401);
  });

  test("missing fields give a clear 400 error", async () => {
    const res = await request(app).post("/api/auth/login").send({ role: "lecturer" });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Username is required.");
  });

  test("failed and successful logins are written to the activity log", async () => {
    await request(app).post("/api/auth/login").send({ role: "lecturer", username: "lecturer", password: "bad" });
    await asLecturer(app);
    const rows = await db.all("SELECT username, action FROM audit_log ORDER BY id");
    expect(rows).toEqual(expect.arrayContaining([
      { username: "lecturer", action: "login_failed" },
      { username: "lecturer", action: "login" }
    ]));
  });

  test("passwords are stored as bcrypt hashes, never as plain text", async () => {
    const row = await db.get("SELECT password_hash FROM users WHERE username = 'S001'");
    expect(row.password_hash).not.toBe("1234");
    expect(row.password_hash).toMatch(/^\$2[aby]\$10\$/);
  });
});

describe("sessions", () => {
  test("GET /api/auth/me needs a login", async () => {
    const res = await request(app).get("/api/auth/me");
    expect(res.status).toBe(401);
  });

  test("GET /api/auth/me returns the logged-in user", async () => {
    const agent = await asStudent(app, "S004");
    const res = await agent.get("/api/auth/me");
    expect(res.body.user).toMatchObject({ username: "S004", name: "Daniyal Raza", role: "student" });
  });

  test("a Bearer token works as well as the cookie", async () => {
    const login = await request(app).post("/api/auth/login").send({ role: "lecturer", username: "lecturer", password: "1234" });
    const token = login.headers["set-cookie"][0].match(/token=([^;]+)/)[1];
    const res = await request(app).get("/api/auth/me").set("Authorization", "Bearer " + token);
    expect(res.status).toBe(200);
  });

  test("a forged token is refused", async () => {
    const res = await request(app).get("/api/auth/me").set("Authorization", "Bearer abc.def.ghi");
    expect(res.status).toBe(401);
  });

  test("logging out clears the cookie", async () => {
    const agent = await asLecturer(app);
    await agent.post("/api/auth/logout").expect(200);
    await agent.get("/api/auth/me").expect(401);
  });

  test("a deleted user is locked out straight away", async () => {
    const student = await asStudent(app, "S008");
    const admin = await asAdmin(app);
    await admin.delete("/api/students/S008").expect(200);
    await student.get("/api/data").expect(401);
  });
});

describe("PUT /api/auth/password", () => {
  test("changes the password after checking the current one", async () => {
    const agent = await asStudent(app);
    await agent.put("/api/auth/password").send({ currentPassword: "1234", newPassword: "secret99" }).expect(200);
    await loginAs(app, "student", "S001", "secret99");
    const old = await request(app).post("/api/auth/login").send({ role: "student", username: "S001", password: "1234" });
    expect(old.status).toBe(401);
  });

  test("refuses a wrong current password", async () => {
    const agent = await asStudent(app);
    const res = await agent.put("/api/auth/password").send({ currentPassword: "wrong", newPassword: "secret99" });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Your current password is wrong.");
  });

  test("refuses a password that is too short", async () => {
    const agent = await asStudent(app);
    const res = await agent.put("/api/auth/password").send({ currentPassword: "1234", newPassword: "ab" });
    expect(res.status).toBe(400);
  });
});
