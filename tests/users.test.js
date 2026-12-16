// Managing lecturers and students (admin)
const { makeApp, loginAs, asAdmin, asLecturer } = require("./helpers");

let app;
let db;
let admin;
beforeEach(async () => {
  ({ app, db } = await makeApp());
  admin = await asAdmin(app);
});
afterEach(async () => { await db.close(); });

describe("lecturers", () => {
  test("list shows each lecturer with their number of courses", async () => {
    const res = await admin.get("/api/lecturers").expect(200);
    expect(res.body.lecturers).toEqual([
      { username: "lecturer", name: "Dr. Sana Iqbal", courses: 2 },
      { username: "lecturer2", name: "Mr. Hamza Tariq", courses: 1 }
    ]);
  });

  test("add, edit and delete a lecturer", async () => {
    await admin.post("/api/lecturers").send({ username: "drnew", name: "Dr. New", password: "pass1" }).expect(201);
    await loginAs(app, "lecturer", "drnew", "pass1");

    await admin.put("/api/lecturers/drnew").send({ name: "Dr. Renamed", password: "pass2" }).expect(200);
    await loginAs(app, "lecturer", "drnew", "pass2");

    await admin.delete("/api/lecturers/drnew").expect(200);
    await admin.put("/api/lecturers/drnew").send({ name: "X" }).expect(404);
  });

  test("a new account without a password gets the default 1234", async () => {
    await admin.post("/api/lecturers").send({ username: "nopass", name: "No Pass" }).expect(201);
    await loginAs(app, "lecturer", "nopass", "1234");
  });

  test("editing without a password keeps the old password", async () => {
    await admin.put("/api/lecturers/lecturer").send({ name: "Dr. S. Iqbal", password: "" }).expect(200);
    await asLecturer(app);
  });

  test("usernames must be unique (across all roles)", async () => {
    const res = await admin.post("/api/lecturers").send({ username: "lecturer", name: "Copy" });
    expect(res.status).toBe(409);
    expect(res.body.error).toBe("That username is already used.");
    await admin.post("/api/lecturers").send({ username: "S001", name: "Copy" }).expect(409);
  });

  test("bad usernames are refused", async () => {
    const res = await admin.post("/api/lecturers").send({ username: "has space", name: "X" });
    expect(res.status).toBe(400);
  });

  test("a lecturer who still owns courses cannot be deleted", async () => {
    const res = await admin.delete("/api/lecturers/lecturer2");
    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/still has courses/);
  });
});

describe("students", () => {
  test("list shows each student with their number of courses", async () => {
    const res = await admin.get("/api/students").expect(200);
    expect(res.body.students).toHaveLength(8);
    expect(res.body.students[0]).toEqual({ id: "S001", name: "Ayesha Khan", courses: 3 });
  });

  test("a lecturer may list only the students in their own courses", async () => {
    const lecturer = await asLecturer(app, "lecturer2");
    const res = await lecturer.get("/api/students").expect(200);
    expect(res.body.students.map((s) => s.id)).toEqual(["S001", "S002", "S003", "S004", "S006"]);
  });

  test("add a student (ID is turned into capitals), then edit them", async () => {
    const res = await admin.post("/api/students").send({ id: "s100", name: "Sara Noor" }).expect(201);
    expect(res.body.student).toEqual({ id: "S100", name: "Sara Noor" });
    await admin.put("/api/students/S100").send({ name: "Sara N." }).expect(200);
    const row = await db.get("SELECT name FROM users WHERE username = 'S100'");
    expect(row.name).toBe("Sara N.");
  });

  test("duplicate Student IDs are refused", async () => {
    const res = await admin.post("/api/students").send({ id: "S001", name: "Copy" });
    expect(res.status).toBe(409);
    expect(res.body.error).toBe("That Student ID already exists.");
  });

  test("deleting a student also deletes their enrollments and attendance", async () => {
    const before = await db.get("SELECT COUNT(*) AS n FROM attendance a JOIN users u ON u.id = a.student_id WHERE u.username = 'S004'");
    expect(Number(before.n)).toBeGreaterThan(0);

    await admin.delete("/api/students/S004").expect(200);
    const attendance = await db.get("SELECT COUNT(*) AS n FROM attendance");
    const enrollments = await db.get("SELECT COUNT(*) AS n FROM enrollments");
    // 8 + 4 + 5 enrollments in the sample; S004 was in all 3 courses
    expect(Number(enrollments.n)).toBe(17 - 3);
    expect(Number(attendance.n)).toBe((17 - 3) * 8);
  });

  test("a name is required", async () => {
    const res = await admin.post("/api/students").send({ id: "S200", name: "  " });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Name is required.");
  });
});
