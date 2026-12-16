// ============================================================
// services/stats.js - the attendance percentage rules.
//
//   percentage = (Present + LateWeight x Late) / classes x 100
//
// A student is AT RISK when the percentage is below the pass mark.
// (public/common.js has the same maths for drawing the pages.)
// ============================================================

// statuses: an array like ["P", "L", "A", undefined, ...]
function calcStats(statuses, settings) {
  let present = 0;
  let late = 0;
  let absent = 0;
  for (const status of statuses) {
    if (status === "P") present++;
    else if (status === "L") late++;
    else if (status === "A") absent++;
  }

  const total = present + late + absent;
  let percent = null; // null = no classes yet
  let atRisk = false;
  if (total > 0) {
    const score = present + late * settings.lateWeight;
    percent = Math.round((score / total) * 1000) / 10; // one decimal place
    atRisk = percent < settings.passMark;
  }
  return { present, late, absent, total, percent, atRisk };
}

// How many classes in a row a student must attend to reach the pass mark
function classesNeeded(stats, settings) {
  if (stats.percent === null || !stats.atRisk) return 0;
  if (settings.passMark >= 100 && stats.absent + stats.late > 0) return null; // can never reach 100% again
  let extra = 0;
  let percent = stats.percent;
  while (percent < settings.passMark && extra < 1000) {
    extra++;
    const score = stats.present + extra + stats.late * settings.lateWeight;
    percent = (score / (stats.total + extra)) * 100;
  }
  return extra;
}

// Builds the report rows for one course (used by the report and CSV endpoints)
// course: { studentIds, sessions: [{ date, records }] }, students: { S001: "Name" }
function courseReport(course, studentNames, settings) {
  return course.studentIds.map((id) => {
    const statuses = course.sessions.map((s) => s.records[id]);
    return { id, name: studentNames[id] || id, ...calcStats(statuses, settings) };
  });
}

// Turns report rows into CSV text that Excel can open
function reportToCsv(rows) {
  const quote = (value) => '"' + String(value).replace(/"/g, '""') + '"';
  const lines = ["Student ID,Name,Present,Late,Absent,Classes,Attendance %,Status"];
  for (const r of rows) {
    const status = r.total === 0 ? "No data" : r.atRisk ? "AT RISK" : "OK";
    lines.push([quote(r.id), quote(r.name), r.present, r.late, r.absent, r.total,
      r.percent === null ? "" : r.percent, status].join(","));
  }
  return lines.join("\n") + "\n";
}

module.exports = { calcStats, classesNeeded, courseReport, reportToCsv };
