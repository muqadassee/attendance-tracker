// Unit tests for the attendance percentage rules (server/services/stats.js)
const { calcStats, classesNeeded, courseReport, reportToCsv } = require("../server/services/stats");

const rules = { passMark: 75, lateWeight: 0.5 };

describe("calcStats", () => {
  test("counts present, late and absent and works out the percentage", () => {
    // P A P A A P L A  ->  (3 + 0.5) / 8 = 43.75%  -> 43.8 (one decimal place)
    const stats = calcStats("PAPAAPLA".split(""), rules);
    expect(stats).toEqual({ present: 3, late: 1, absent: 4, total: 8, percent: 43.8, atRisk: true });
  });

  test("100% attendance is not at risk", () => {
    expect(calcStats("PPPP".split(""), rules)).toMatchObject({ percent: 100, atRisk: false });
  });

  test("no classes yet gives a null percentage and is not at risk", () => {
    expect(calcStats([], rules)).toMatchObject({ total: 0, percent: null, atRisk: false });
  });

  test("ignores classes the student was not marked for", () => {
    expect(calcStats(["P", undefined, "A"], rules)).toMatchObject({ total: 2, percent: 50 });
  });

  test("the Late weight setting changes the result", () => {
    const statuses = ["P", "L"];
    expect(calcStats(statuses, { passMark: 75, lateWeight: 0 }).percent).toBe(50);
    expect(calcStats(statuses, { passMark: 75, lateWeight: 0.5 }).percent).toBe(75);
    expect(calcStats(statuses, { passMark: 75, lateWeight: 1 }).percent).toBe(100);
  });

  test("exactly on the pass mark is NOT at risk; just below is", () => {
    expect(calcStats("PPPA".split(""), rules)).toMatchObject({ percent: 75, atRisk: false });
    expect(calcStats("PPPA".split(""), { passMark: 76, lateWeight: 0.5 }).atRisk).toBe(true);
  });
});

describe("classesNeeded", () => {
  test("says how many classes in a row bring a student back to the pass mark", () => {
    // 1 of 2 = 50%. One more present: 2 of 3 = 66.7%. Two more: 3 of 4 = 75% -> back on track
    const stats = calcStats(["P", "A"], rules);
    expect(classesNeeded(stats, rules)).toBe(2);
  });

  test("is 0 for a student who is not at risk", () => {
    expect(classesNeeded(calcStats(["P"], rules), rules)).toBe(0);
  });

  test("is null when the pass mark is 100% and a class was already missed", () => {
    expect(classesNeeded(calcStats(["P", "A"], rules), { passMark: 100, lateWeight: 0.5 })).toBeNull();
  });
});

describe("course reports and CSV", () => {
  const course = {
    studentIds: ["S001", "S002"],
    sessions: [{ date: "2026-09-07", records: { S001: "P", S002: "A" } }]
  };

  test("courseReport builds one row per student", () => {
    const rows = courseReport(course, { S001: "Ayesha", S002: "Bilal" }, rules);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ id: "S001", name: "Ayesha", percent: 100, atRisk: false });
    expect(rows[1]).toMatchObject({ id: "S002", name: "Bilal", percent: 0, atRisk: true });
  });

  test("reportToCsv quotes names so commas and quotes are safe", () => {
    const csv = reportToCsv(courseReport(course, { S001: 'Khan, "Ayesha"', S002: "Bilal" }, rules));
    const lines = csv.trim().split("\n");
    expect(lines[0]).toBe("Student ID,Name,Present,Late,Absent,Classes,Attendance %,Status");
    expect(lines[1]).toBe('"S001","Khan, ""Ayesha""",1,0,0,1,100,OK');
    expect(lines[2]).toBe('"S002","Bilal",0,0,1,1,0,AT RISK');
  });
});
