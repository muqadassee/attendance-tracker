// ============================================================
// admin.js  -  the admin dashboard
// Shows system-wide numbers and a table of every course.
// ============================================================

startPage("admin", function (user, data) {
  // Count classes and at-risk students over ALL courses
  var totalClasses = 0;
  var totalAtRisk = 0;
  var rows = "";

  for (var i = 0; i < data.courses.length; i++) {
    var course = data.courses[i];
    var summary = courseSummary(course);
    var lecturer = findLecturer(data, course.lecturer);
    var lecturerName = (lecturer !== null) ? lecturer.name : "(not assigned)";

    totalClasses += summary.classes;
    totalAtRisk += summary.atRisk;

    var riskBadge = (summary.atRisk > 0)
      ? '<span class="badge risk">' + summary.atRisk + " at risk</span>"
      : '<span class="badge ok">None</span>';

    rows += "<tr><td>" + escapeHtml(course.code) + "</td>" +
            "<td>" + escapeHtml(course.name) + "</td>" +
            "<td>" + escapeHtml(lecturerName) + "</td>" +
            "<td>" + summary.students + "</td>" +
            "<td>" + summary.classes + "</td>" +
            "<td>" + percentText(summary.average) + "</td>" +
            "<td>" + riskBadge + "</td></tr>";
  }

  document.getElementById("stats").innerHTML = statBoxes([
    ["Lecturers", data.lecturers.length],
    ["Students", data.students.length],
    ["Courses", data.courses.length],
    ["Classes recorded", totalClasses],
    ["At-risk students", totalAtRisk, "red"]
  ]);

  if (data.courses.length === 0) {
    document.getElementById("courseTable").innerHTML =
      "<p>No courses yet. Lecturers can add courses, or load the sample school in Settings.</p>";
  } else {
    document.getElementById("courseTable").innerHTML =
      "<table><tr><th>Code</th><th>Course</th><th>Lecturer</th><th>Students</th><th>Classes</th><th>Average</th><th>Risk</th></tr>" +
      rows + "</table>";
  }
});
