// ============================================================
// lecturer.js  -  the lecturer DASHBOARD (lecturer.html)
// Shows numbers for the lecturer's own courses and a list of
// at-risk students. Other lecturer pages have their own files.
// ============================================================

startPage("lecturer", function (user, data) {
  drawPasswordCard();

  // The server only sends this lecturer's own courses
  var myCourses = getMyCourses(data, user.username);
  document.getElementById("welcome").textContent = "Welcome, " + user.name + "!";

  var totalClasses = 0;
  var totalAtRisk = 0;
  var uniqueStudents = [];   // a student in two courses should only be counted once
  var courseRows = "";
  var watchRows = "";

  for (var i = 0; i < myCourses.length; i++) {
    var course = myCourses[i];
    var summary = courseSummary(course);
    totalClasses += summary.classes;
    totalAtRisk += summary.atRisk;

    for (var s = 0; s < course.studentIds.length; s++) {
      var id = course.studentIds[s];
      if (uniqueStudents.indexOf(id) === -1) { uniqueStudents.push(id); }

      // Is this student at risk in this course? Add them to the watch list
      var stats = calcStats(course, id);
      if (stats.atRisk) {
        watchRows += "<tr class='at-risk'><td>" + escapeHtml(studentName(data, id)) + "</td>" +
                     "<td>" + escapeHtml(course.code) + "</td>" +
                     "<td>" + stats.percent + "%</td></tr>";
      }
    }

    var riskBadge = (summary.atRisk > 0)
      ? '<span class="badge risk">' + summary.atRisk + " at risk</span>"
      : '<span class="badge ok">None</span>';

    courseRows += "<tr><td>" + escapeHtml(course.code) + "</td>" +
                  "<td>" + escapeHtml(course.name) + "</td>" +
                  "<td>" + summary.students + "</td>" +
                  "<td>" + summary.classes + "</td>" +
                  "<td>" + percentText(summary.average) + "</td>" +
                  "<td>" + riskBadge + "</td>" +
                  '<td><button class="small" onclick="openPage(' + course.id + ", 'report.html')\">Report</button> " +
                  '<button class="small amber" onclick="openPage(' + course.id + ", 'attendance.html')\">Mark</button></td></tr>";
  }

  document.getElementById("stats").innerHTML = statBoxes([
    ["My courses", myCourses.length],
    ["My students", uniqueStudents.length],
    ["Classes taken", totalClasses],
    ["At-risk students", totalAtRisk, "red"]
  ]);

  if (myCourses.length === 0) {
    document.getElementById("courseTable").innerHTML = "<p>You have no courses yet. Go to <a href='courses.html'>Courses &amp; Students</a> to add one.</p>";
    document.getElementById("watchList").innerHTML = "<p>Nothing to show yet.</p>";
  } else {
    document.getElementById("courseTable").innerHTML =
      "<table><tr><th>Code</th><th>Course</th><th>Students</th><th>Classes</th><th>Average</th><th>Risk</th><th></th></tr>" +
      courseRows + "</table>";

    if (watchRows === "") {
      document.getElementById("watchList").innerHTML = "<p>Great news: nobody is below " + PASS_MARK + "%.</p>";
    } else {
      document.getElementById("watchList").innerHTML =
        "<table><tr><th>Student</th><th>Course</th><th>Attendance</th></tr>" + watchRows + "</table>";
    }
  }
});

// Remember the chosen course, then open another page
function openPage(courseId, page) {
  rememberCourse(courseId);
  window.location.href = page;
}
