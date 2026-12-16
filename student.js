// ============================================================
// student.js  -  the code for the student page
// A student can only see their OWN attendance, because we only
// look up the student who is logged in.
// ============================================================

var user = requireLogin("student");   // user.id is the logged-in Student ID
drawHeader();
drawPasswordCard();

var data = loadData();
var me = findStudent(data, user.id);

// If the admin deleted this student, log out and stop here
if (me === null) {
  logout();
  throw new Error("Student no longer exists");   // stops the rest of this file from running
}

document.getElementById("welcome").textContent = "Hello, " + me.name + "!";

var html = "";
var courseCount = 0;
var atRiskCount = 0;
var percentSum = 0;
var percentCount = 0;

// Go through every course and show a card for each one this student is in
for (var c = 0; c < data.courses.length; c++) {
  var course = data.courses[c];

  if (course.studentIds.indexOf(me.id) === -1) {
    continue;   // this student is not in this course, skip it
  }
  courseCount++;

  var stats = calcStats(course, me.id);
  var lecturer = findLecturer(data, course.lecturer);

  html += '<div class="card">';
  html += "<h2>" + escapeHtml(course.code) + " - " + escapeHtml(course.name) + "</h2>";
  if (lecturer !== null) {
    html += '<p class="hint">Lecturer: ' + escapeHtml(lecturer.name) + "</p>";
  }

  if (stats.total === 0) {
    html += "<p>No classes have been recorded for you yet.</p>";
  } else {
    var colour = stats.atRisk ? "risk" : "ok";
    var width = Math.min(stats.percent, 100);   // bar can't be wider than 100%
    percentSum += stats.percent;
    percentCount++;
    if (stats.atRisk) { atRiskCount++; }

    html += '<div class="big-percent ' + colour + '">' + stats.percent + "%</div>";
    html += '<div class="bar"><div class="fill ' + colour + '" style="width:' + width + '%"></div>' +
            '<div class="marker" style="left:' + PASS_MARK + '%"></div></div>';
    html += '<p class="hint">The dark line marks the ' + PASS_MARK + '% minimum.</p>';

    html += "<p>Present: <b>" + stats.present + "</b> &nbsp; Late: <b>" + stats.late +
            "</b> &nbsp; Absent: <b>" + stats.absent + "</b> &nbsp; Total classes: <b>" + stats.total + "</b></p>";

    if (stats.atRisk) {
      // How many classes in a row would they need to attend to get back to the limit?
      var needed = classesNeeded(stats);
      html += '<div class="warning-box"><b>Warning:</b> your attendance is below ' + PASS_MARK +
              '%. If you attend the next <b>' + needed + '</b> class(es) in a row, you will be back on track. ' +
              'Please talk to your lecturer.</div>';
    } else {
      html += '<p><span class="badge ok">You are on track</span></p>';
    }

    // Class-by-class history (newest first)
    html += "<h3>Your class history</h3>";
    html += '<div class="table-wrap"><table><tr><th>Date</th><th>Status</th></tr>';
    for (var s = course.sessions.length - 1; s >= 0; s--) {
      var code = course.sessions[s].records[me.id];
      if (code === undefined) { continue; }   // student was not in the course on that day

      var label = "Absent";
      var badge = "risk";
      if (code === "P") { label = "Present"; badge = "ok"; }
      if (code === "L") { label = "Late"; badge = "late"; }

      html += "<tr><td>" + course.sessions[s].date + '</td><td><span class="badge ' + badge + '">' + label + "</span></td></tr>";
    }
    html += "</table></div>";
  }

  html += "</div>";
}

if (courseCount === 0) {
  html = '<div class="card"><p>You have not been added to any course yet. Please ask your lecturer.</p></div>';
}

// Counts how many extra Present classes are needed to reach the pass mark.
// We simply try 1, 2, 3 ... until the percentage is high enough.
function classesNeeded(stats) {
  var extra = 0;
  var percent = stats.percent;
  while (percent < PASS_MARK && extra < 100) {
    extra++;
    var score = stats.present + extra + stats.late * LATE_WEIGHT;
    percent = (score / (stats.total + extra)) * 100;
  }
  return extra;
}

// The big numbers at the top
var overall = (percentCount === 0) ? "-" : (Math.round((percentSum / percentCount) * 10) / 10) + "%";
document.getElementById("stats").innerHTML = statBoxes([
  ["My courses", courseCount],
  ["Average attendance", overall],
  ["Courses at risk", atRiskCount, "red"]
]);

document.getElementById("courses").innerHTML = html;
