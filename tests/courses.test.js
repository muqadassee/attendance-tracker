// Courses, enrolling students, marking attendance and reports
const { makeApp, loginAs, asAdmin, asLecturer, asStudent } = require("./helpers");

let app;
let db;
let lecturer;
beforeEach(async () => {
  ({ app, db } = await makeApp());
  lecturer = await asLecturer(app);
});
afterEach(async () => { await db.close(); });

async function courseId(code) {
  return Number((await db.get("SELECT id FROM courses WHERE code = ?", [code])).id);
}

describe("courses", () => {
  test("a lecturer creates a course that belongs to them", async () => {
    const res = await lecturer.post("/api/courses").send({ code: "AI301", name: "Intro to AI" }).expect(201);
    const courses = (await lecturer.get("/api/courses")).body.courses;
    expect(courses.find((c) => c.id === res.body.course.id)).toMatchObject({ code: "AI301", lecturer: "lecturer" });
  });

  test("course code and name are required", async () => {
    const res = await lecturer.post("/api/courses").send({ code: "", name: "X" });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Course code is required.");
  });

  test("the admin can create a course for a lecturer and move it", async () => {
    const admin = await asAdmin(app);
    const res = await admin.post("/api/courses").send({ code: "PHY1", name: "Physics", lecturer: "lecturer2" }).expect(201);
    await admin.patch("/api/courses/" + res.body.course.id).send({ lecturer: "lecturer" }).expect(200);
    const row = await db.get("SELECT u.username FROM courses c JOIN users u ON u.id = c.lecturer_id WHERE c.id = ?", [res.body.course.id]);
    expect(row.username).toBe("lecturer");
    await admin.patch("/api/courses/" + res.body.course.id).send({ lecturer: "nobody" }).expect(400);
  });

  test("deleting a course deletes its classes and attendance", async () => {
    await lecturer.delete("/api/courses/" + (await courseId("WEB201"))).expect(200);
    const sessions = await db.get("SELECT COUNT(*) AS n FROM class_sessions");
    expect(Number(sessions.n)).toBe(16); // ICT101 and MTH101 still have 8 classes each
  });

  test("an unknown course id answers 404, a bad one 400", async () => {
    await lecturer.delete("/api/courses/99999").expect(404);
    await lecturer.delete("/api/courses/abc").expect(400);
  });
});

describe("students in a course", () => {
  test("adding a new Student ID creates the student account", async () => {
    const id = await courseId("WEB201");
    const res = await lecturer.post("/api/courses/" + id + "/students").send({ id: "s050", name: "New Kid", password: "kid1" }).expect(201);
    expect(res.body).toEqual({ student: { id: "S050", name: "New Kid" }, created: true });
    const login = await loginAs(app, "student", "S050", "kid1");
    expect((await login.get("/api/data")).body.courses.map((c) => c.code)).toEqual(["WEB201"]);
  });

  test("adding an existing Student ID just enrolls them", async () => {
    const id = await courseId("WEB201");
    const res = await lecturer.post("/api/courses/" + id + "/students").send({ id: "S002" }).expect(201);
    expect(res.body.created).toBe(false);
    expect(res.body.student.name).toBe("Bilal Ahmed");
  });

  test("a student already in the course is refused", async () => {
    const res = await lecturer.post("/api/courses/" + (await courseId("WEB201")) + "/students").send({ id: "S001" });
    expect(res.status).toBe(409);
  });

  test("a new Student ID needs a name", async () => {
    const res = await lecturer.post("/api/courses/" + (await courseId("WEB201")) + "/students").send({ id: "S051" });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Name is required.");
  });

  test("a staff account cannot be enrolled as a student", async () => {
    const admin = await asAdmin(app);
    await admin.post("/api/lecturers").send({ username: "T100", name: "Teacher" }).expect(201);
    const res = await lecturer.post("/api/courses/" + (await courseId("WEB201")) + "/students").send({ id: "t100" });
    expect(res.status).toBe(409);
    expect(res.body.error).toBe("T100 is not a student account.");
  });

  test("removing a student from a course also removes their marks there", async () => {
    const id = await courseId("WEB201");
    await lecturer.delete("/api/courses/" + id + "/students/S004").expect(200);
    const left = await db.get(
      `SELECT COUNT(*) AS n FROM attendance a JOIN class_sessions s ON s.id = a.session_id
        JOIN users u ON u.id = a.student_id WHERE s.course_id = ? AND u.username = 'S004'`, [id]);
    expect(Number(left.n)).toBe(0);
    await lecturer.delete("/api/courses/" + id + "/students/S004").expect(404);
  });
});

describe("marking attendance", () => {
  const all = (status) => ({ S001: status, S004: status, S005: status, S008: status });

  test("saving a new class answers 201, saving the same date again replaces it (200)", async () => {
    const id = await courseId("WEB201");
    const first = await lecturer.put("/api/courses/" + id + "/sessions/2026-11-02").send({ records: all("P") });
    expect(first.status).toBe(201);
    const second = await lecturer.put("/api/courses/" + id + "/sessions/2026-11-02").send({ records: all("A") });
    expect(second.status).toBe(200);
    expect(second.body.updated).toBe(true);

    const rows = await db.all(
      "SELECT a.status FROM attendance a JOIN class_sessions s ON s.id = a.session_id WHERE s.course_id = ? AND s.date = '2026-11-02'", [id]);
    expect(rows.map((r) => r.status)).toEqual(["A", "A", "A", "A"]);
  });

  test("every student must be marked", async () => {
    const records = all("P");
    delete records.S008;
    const res = await lecturer.put("/api/courses/" + (await courseId("WEB201")) + "/sessions/2026-11-02").send({ records });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/S008 is not marked/);
  });

  test("only P, L and A are allowed", async () => {
    const res = await lecturer.put("/api/courses/" + (await courseId("WEB201")) + "/sessions/2026-11-02")
      .send({ records: { ...all("P"), S001: "X" } });
    expect(res.status).toBe(400);
  });

  test("students who are not in the course are refused", async () => {
    const res = await lecturer.put("/api/courses/" + (await courseId("WEB201")) + "/sessions/2026-11-02")
      .send({ records: { ...all("P"), S002: "P" } });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("S002 is not in this course.");
  });

  test("dates must be real dates", async () => {
    const id = await courseId("WEB201");
    await lecturer.put("/api/courses/" + id + "/sessions/2026-02-30").send({ records: all("P") }).expect(400);
    await lecturer.put("/api/courses/" + id + "/sessions/yesterday").send({ records: all("P") }).expect(400);
  });

  test("a saved class can be deleted", async () => {
    const id = await courseId("WEB201");
    await lecturer.delete("/api/courses/" + id + "/sessions/2026-09-07").expect(200);
    await lecturer.delete("/api/courses/" + id + "/sessions/2026-09-07").expect(404);
  });

  test("the student sees the new mark straight away", async () => {
    await lecturer.put("/api/courses/" + (await courseId("WEB201")) + "/sessions/2026-11-02").send({ records: all("L") });
    const data = (await (await asStudent(app, "S005")).get("/api/data")).body;
    const web = data.courses.find((c) => c.code === "WEB201");
    expect(web.sessions[web.sessions.length - 1]).toEqual({ date: "2026-11-02", records: { S005: "L" } });
  });
});

describe("reports", () => {
  test("the report works out percentages and flags students below 75%", async () => {
    const res = await lecturer.get("/api/courses/" + (await courseId("ICT101")) + "/report").expect(200);
    expect(res.body.summary).toMatchObject({ students: 8, classes: 8, atRisk: 2 });
    const daniyal = res.body.students.find((s) => s.id === "S004");
    expect(daniyal).toMatchObject({ present: 3, late: 1, absent: 4, total: 8, percent: 43.8, atRisk: true });
    const farhan = res.body.students.find((s) => s.id === "S006");
    expect(farhan).toMatchObject({ percent: 50, atRisk: true });
  });

  test("changing the at-risk limit changes the report", async () => {
    const admin = await asAdmin(app);
    await admin.put("/api/settings").send({ passMark: 90, lateWeight: 0.5 }).expect(200);
    const res = await lecturer.get("/api/courses/" + (await courseId("ICT101")) + "/report");
    // only S001 (100%), S002 and S005 (93.8%) stay at or above 90%
    expect(res.body.summary.atRisk).toBe(5);
  });

  test("the CSV download has a header and one line per student", async () => {
    const res = await lecturer.get("/api/courses/" + (await courseId("ICT101")) + "/report.csv").expect(200);
    expect(res.headers["content-type"]).toMatch(/text\/csv/);
    expect(res.headers["content-disposition"]).toMatch(/ICT101_attendance_report\.csv/);
    const lines = res.text.trim().split("\n");
    expect(lines).toHaveLength(9);
    expect(lines).toContain('"S004","Daniyal Raza",3,1,4,8,43.8,AT RISK');
  });
});
