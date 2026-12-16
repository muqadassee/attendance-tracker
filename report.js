// ============================================================
// report.js  -  the lecturer's "Reports" page
// Parts:  1. Setup   2. Report table (search/sort/filter)
//         3. Chart   4. Daily summary   5. CSV export
// ============================================================

// ---------- 1. SETUP ----------

var user = requireLogin("lecturer");
drawHeader();

var data = loadData();
var myCourses = getMyCourses(data, user.id);
var selectedCourseId = null;

var courseSelect = document.getElementById("courseSelect");

function getCurrentCourse() {
  for (var i = 0; i < myCourses.length; i++) {
    if (myCourses[i].id === selectedCourseId) {
      return myCourses[i];
    }
  }
  return null;
}

// Show one tab and hide the others
function showTab(name) {
  var names = ["table", "chart", "day"];
  for (var i = 0; i < names.length; i++) {
    document.getElementById("tab-" + names[i]).classList.remove("show");
    document.getElementById("tabBtn-" + names[i]).classList.remove("active");
  }
  document.getElementById("tab-" + name).classList.add("show");
  document.getElementById("tabBtn-" + name).classList.add("active");
}

// Builds a list of rows (one per student) with their stats.
// Every part of this page uses this list.
function getRows(course) {
  var rows = [];
  for (var i = 0; i < course.studentIds.length; i++) {
    var student = findStudent(data, course.studentIds[i]);
    rows.push({ student: student, stats: calcStats(course, student.id) });
  }
  return rows;
}

function refreshAll() {
  var course = getCurrentCourse();
  document.getElementById("lateText").textContent = (LATE_WEIGHT * 100) + "%";

  if (course === null) {
    document.getElementById("stats").innerHTML = "";
    document.getElementById("reportTable").innerHTML = "<p>You have no courses yet. Add one on the Courses &amp; Students page.</p>";
    document.getElementById("chartBox").innerHTML = "";
    document.getElementById("daySelect").innerHTML = "";
    document.getElementById("dayBox").innerHTML = "";
    return;
  }

  var summary = courseSummary(course);
  document.getElementById("stats").innerHTML = statBoxes([
    ["Students", summary.students],
    ["Classes recorded", summary.classes],
    ["Average attendance", percentText(summary.average)],
    ["At risk (below " + PASS_MARK + "%)", summary.atRisk, "red"]
  ]);

  renderTable();
  renderChart();
  renderDayList();
}


// ---------- 2. REPORT TABLE ----------

function renderTable() {
  var box = document.getElementById("reportTable");
  var course = getCurrentCourse();
  var rows = getRows(course);

  if (rows.length === 0) {
    box.innerHTML = "<p>This course has no students yet.</p>";
    return;
  }

  // --- search ---
  var search = document.getElementById("searchBox").value.trim().toLowerCase();
  var filtered = [];
  for (var i = 0; i < rows.length; i++) {
    var text = (rows[i].student.name + " " + rows[i].student.id).toLowerCase();
    if (search !== "" && text.indexOf(search) === -1) { continue; }
    if (document.getElementById("riskOnly").checked && !rows[i].stats.atRisk) { continue; }
    filtered.push(rows[i]);
  }

  // --- sort ---
  var sortBy = document.getElementById("sortSelect").value;
  filtered.sort(function (a, b) {
    // students with no classes yet (percent null) count as 0 when sorting
    var pa = (a.stats.percent === null) ? 0 : a.stats.percent;
    var pb = (b.stats.percent === null) ? 0 : b.stats.percent;
    if (sortBy === "low") { return pa - pb; }
    if (sortBy === "high") { return pb - pa; }
    return a.student.name.localeCompare(b.student.name);   // default: by name
  });

  if (filtered.length === 0) {
    box.innerHTML = "<p>No students match.</p>";
    return;
  }

  var html = "<table><tr><th>ID</th><th>Name</th><th>Present</th><th>Late</th><th>Absent</th><th>Classes</th><th>Attendance</th><th>Status</th></tr>";
  for (var r = 0; r < filtered.length; r++) {
    var stats = filtered[r].stats;
    var rowClass = "";
    var status = '<span class="badge none">No data</span>';

    if (stats.total > 0) {
      if (stats.atRisk) {
        rowClass = ' class="at-risk"';                 // red row!
        status = '<span class="badge risk">AT RISK</span>';
      } else {
        status = '<span class="badge ok">OK</span>';
      }
    }

    html += "<tr" + rowClass + ">" +
            "<td>" + escapeHtml(filtered[r].student.id) + "</td>" +
            "<td>" + escapeHtml(filtered[r].student.name) + "</td>" +
            "<td>" + stats.present + "</td>" +
            "<td>" + stats.late + "</td>" +
            "<td>" + stats.absent + "</td>" +
            "<td>" + stats.total + "</td>" +
            "<td>" + percentText(stats.percent) + "</td>" +
            "<td>" + status + "</td></tr>";
  }
  box.innerHTML = html + "</table>";
}

// Redraw the table when the search / sort / filter changes
document.getElementById("searchBox").addEventListener("input", renderTable);
document.getElementById("sortSelect").addEventListener("change", renderTable);
document.getElementById("riskOnly").addEventListener("change", renderTable);


// ---------- 3. CHART ----------
// A bar chart made from plain <div> boxes. Each bar's width is its percentage.

function renderChart() {
  var course = getCurrentCourse();
  var rows = getRows(course);
  var html = "";

  for (var i = 0; i < rows.length; i++) {
    var percent = rows[i].stats.percent;
    var width = (percent === null) ? 0 : percent;
    var colour = rows[i].stats.atRisk ? " risk" : "";

    html += '<div class="chart-row">' +
            '<div class="chart-label">' + escapeHtml(rows[i].student.name) + "</div>" +
            '<div class="chart-track"><div class="chart-bar' + colour + '" style="width:' + width + '%"></div>' +
            '<div class="chart-line" style="left:' + PASS_MARK + '%"></div></div>' +
            '<div class="chart-value">' + (percent === null ? "-" : percent + "%") + "</div></div>";
  }

  if (html === "") { html = "<p>This course has no students yet.</p>"; }
  document.getElementById("chartBox").innerHTML = html;
}


// ---------- 4. DAILY SUMMARY ----------
// Pick a saved date and see who was present, late and absent.

var daySelect = document.getElementById("daySelect");

function renderDayList() {
  var course = getCurrentCourse();
  var html = "";

  // newest date first
  for (var i = course.sessions.length - 1; i >= 0; i--) {
    html += '<option value="' + i + '">' + course.sessions[i].date + "</option>";
  }
  daySelect.innerHTML = html;
  renderDay();
}

function renderDay() {
  var box = document.getElementById("dayBox");
  var course = getCurrentCourse();

  if (course.sessions.length === 0) {
    box.innerHTML = "<p>No classes have been saved yet.</p>";
    return;
  }

  var session = course.sessions[Number(daySelect.value)];
  var present = [], late = [], absent = [];

  for (var i = 0; i < course.studentIds.length; i++) {
    var id = course.studentIds[i];
    var code = session.records[id];
    var name = escapeHtml(findStudent(data, id).name);
    if (code === "P") { present.push(name); }
    if (code === "L") { late.push(name); }
    if (code === "A") { absent.push(name); }
  }

  function listText(list) {
    return (list.length === 0) ? "<i>nobody</i>" : list.join(", ");
  }

  box.innerHTML = statBoxes([["Present", present.length], ["Late", late.length, "amber"], ["Absent", absent.length, "red"]]) +
    '<div class="warning-box"><b>Absent:</b> ' + listText(absent) + "</div>" +
    '<div class="info-box"><b>Late:</b> ' + listText(late) + "</div>" +
    '<div class="info-box"><b>Present:</b> ' + listText(present) + "</div>";
}

daySelect.addEventListener("change", renderDay);


// ---------- 5. CSV EXPORT ----------
// A CSV file is just text: one row per line, values separated by commas.
// Excel can open it.

document.getElementById("exportBtn").addEventListener("click", function () {
  var course = getCurrentCourse();
  if (course === null || course.studentIds.length === 0) {
    alert("There is nothing to export yet.");
    return;
  }

  // First line = column titles
  var csv = "Student ID,Name,Present,Late,Absent,Classes,Attendance %,Status\n";
  var rows = getRows(course);

  for (var i = 0; i < rows.length; i++) {
    var stats = rows[i].stats;
    var status = "No data";
    if (stats.total > 0) {
      status = stats.atRisk ? "AT RISK" : "OK";
    }
    var percent = (stats.percent === null) ? "" : stats.percent;

    // Names go inside quotes in case they contain a comma
    csv += rows[i].student.id + ',"' + rows[i].student.name + '",' + stats.present + "," + stats.late + "," +
           stats.absent + "," + stats.total + "," + percent + "," + status + "\n";
  }

  downloadFile(course.code + "_attendance_report.csv", csv, "text/csv");
});


// ---------- 6. START THE PAGE ----------
courseSelect.addEventListener("change", function () {
  selectedCourseId = Number(courseSelect.value);
  rememberCourse(selectedCourseId);
  refreshAll();
});

selectedCourseId = fillCourseSelect(courseSelect, myCourses);
refreshAll();
showTab("table");
