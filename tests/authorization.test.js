// Authorization: each role only sees and changes what it is allowed to
const { request, makeApp, asAdmin, asLecturer, asStudent } = require("./helpers");

let app;
let db;
beforeEach(async () => { ({ app, db } = await makeApp()); });
afterEach(async () => { await db.close(); });

async function courseId(code) {
  return Number((await db.get("SELECT id FROM courses WHERE code = ?", [code])).id);
}

describe("not logged in", () => {
  test.each([
    ["get", "/api/data"],
    ["get", "/api/courses"],
    ["get", "/api/lecturers"],
    ["post", "/api/students"],
    ["put", "/api/settings"],
    ["get", "/api/admin/logs"]
  ])("%s %s answers 401", async (method, path) => {
    const res = await request(app)[method](path).send({});
    expect(res.status).toBe(401);
  });
});

describe("role checks", () => {
  test("students and lecturers cannot use admin-only endpoints", async () => {
    const student = await asStudent(app);
    const lecturer = await asLecturer(app);
    for (const agent of [student, lecturer]) {
      await agent.get("/api/lecturers").expect(403);
      await agent.post("/api/students").send({ id: "S100", name: "X" }).expect(403);
      await agent.put("/api/settings").send({ passMark: 50, lateWeight: 0.5 }).expect(403);
      await agent.get("/api/admin/backup").expect(403);
      await agent.post("/api/admin/reset").expect(403);
    }
  });

  test("a student cannot create courses or mark attendance", async () => {
    const student = await asStudent(app);
    await student.post("/api/courses").send({ code: "X1", name: "Hack" }).expect(403);
    const id = await courseId("ICT101");
    await student.put("/api/courses/" + id + "/sessions/2026-11-02").send({ records: {} }).expect(403);
  });
});

describe("course ownership", () => {
  test("a lecturer cannot change another lecturer's course", async () => {
    const lecturer = await asLecturer(app, "lecturer");
    const maths = await courseId("MTH101"); // belongs to lecturer2
    await lecturer.delete("/api/courses/" + maths).expect(403);
    await lecturer.patch("/api/courses/" + maths).send({ name: "Mine now" }).expect(403);
    await lecturer.get("/api/courses/" + maths + "/report").expect(403);
    await lecturer.post("/api/courses/" + maths + "/students").send({ id: "S005" }).expect(403);
  });

  test("a lecturer cannot move a course to another lecturer (admin only)", async () => {
    const lecturer = await asLecturer(app);
    const res = await lecturer.patch("/api/courses/" + (await courseId("ICT101"))).send({ lecturer: "lecturer2" });
    expect(res.status).toBe(403);
  });
});

describe("GET /api/data only returns what the user may see", () => {
  test("admin sees everything", async () => {
    const data = (await (await asAdmin(app)).get("/api/data")).body;
    expect(data.courses.map((c) => c.code).sort()).toEqual(["ICT101", "MTH101", "WEB201"]);
    expect(data.students).toHaveLength(8);
    expect(data.lecturers).toHaveLength(2);
  });

  test("a lecturer only sees their own courses and students", async () => {
    const data = (await (await asLecturer(app, "lecturer2")).get("/api/data")).body;
    expect(data.courses.map((c) => c.code)).toEqual(["MTH101"]);
    expect(data.students.map((s) => s.id)).toEqual(["S001", "S002", "S003", "S004", "S006"]);
    expect(data.lecturers).toEqual([{ username: "lecturer2", name: "Mr. Hamza Tariq" }]);
  });

  test("a student only sees their own attendance, never classmates'", async () => {
    const data = (await (await asStudent(app, "S004")).get("/api/data")).body;
    expect(data.courses.map((c) => c.code).sort()).toEqual(["ICT101", "MTH101", "WEB201"]);
    for (const course of data.courses) {
      expect(course.studentIds).toEqual(["S004"]);
      for (const session of course.sessions) {
        expect(Object.keys(session.records)).toEqual(["S004"]);
      }
    }
    expect(data.students).toEqual([{ id: "S004", name: "Daniyal Raza" }]);
  });

  test("no answer ever contains a password or hash", async () => {
    const res = await (await asAdmin(app)).get("/api/data");
    expect(JSON.stringify(res.body)).not.toMatch(/password|\$2[aby]\$/);
  });
});
