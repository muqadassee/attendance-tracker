// ============================================================
// services/sample.js - the fictional sample school.
// The proposal says the system is tested with a fictional class.
// 2 lecturers, 8 students, 3 courses, 8 classes each.
// Daniyal (S004) and Farhan (S006) are below 75%.
// All passwords are 1234.
// ============================================================

function sampleSchool() {
  const names = ["Ayesha Khan", "Bilal Ahmed", "Chloe Smith", "Daniyal Raza",
    "Emma Wilson", "Farhan Ali", "Hina Malik", "Omar Sheikh"];

  const data = {
    settings: { passMark: 75, lateWeight: 0.5 },
    lecturers: [
      { username: "lecturer", name: "Dr. Sana Iqbal", password: "1234" },
      { username: "lecturer2", name: "Mr. Hamza Tariq", password: "1234" }
    ],
    students: names.map((name, i) => ({ id: "S00" + (i + 1), name, password: "1234" })),
    courses: []
  };

  // One letter per class: P = Present, L = Late, A = Absent
  const plan = [
    { code: "ICT101", name: "ICT Lab", lecturer: "lecturer",
      ids: ["S001", "S002", "S003", "S004", "S005", "S006", "S007", "S008"],
      history: ["PPPPPPPP", "PPPLPPPP", "PPLPPAPP", "PAPAAPLA", "PPPPLPPP", "PAAPPAPA", "PPPPPPAP", "LPPPPPLP"] },
    { code: "WEB201", name: "Web Basics", lecturer: "lecturer",
      ids: ["S001", "S004", "S005", "S008"],
      history: ["PPPPLPPP", "PPAPPPLP", "PPPPPPPP", "PLPPAPPP"] },
    { code: "MTH101", name: "Mathematics", lecturer: "lecturer2",
      ids: ["S001", "S002", "S003", "S004", "S006"],
      history: ["PPPPPAPP", "PPPPPPPP", "APPAPPAP", "PAAPAAPA", "PPLPPPPP"] }
  ];
  const dates = ["2026-09-07", "2026-09-14", "2026-09-21", "2026-09-28",
    "2026-10-05", "2026-10-12", "2026-10-19", "2026-10-26"];

  for (const p of plan) {
    data.courses.push({
      code: p.code, name: p.name, lecturer: p.lecturer, studentIds: p.ids,
      sessions: dates.map((date, d) => {
        const records = {};
        p.ids.forEach((id, s) => { records[id] = p.history[s].charAt(d); });
        return { date, records };
      })
    });
  }
  return data;
}

module.exports = { sampleSchool };
