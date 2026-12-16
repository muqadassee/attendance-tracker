// ============================================================
// attendance.js  -  the "Mark Attendance" page
// The lecturer picks a course and a date, marks each student
// Present / Late / Absent, and saves.
// ============================================================

var user = requireLogin("lecturer");
drawHeader();

var data = loadData();
var myCourses = getMyCourses(data, user.id);
var selectedCourseId = null;

var courseSelect = document.getElementById("courseSelect");
var sessionDate = document.getElementById("sessionDate");
sessionDate.value = todayText();   // start with today's date

function getCurrentCourse() {
  for (var i = 0; i < myCourses.length; i++) {
    if (myCourses[i].id === selectedCourseId) {
      return myCourses[i];
    }
  }
  return null;
}

// Find the saved session for a date (or null if that date was never saved)
function findSession(course, date) {
  for (var i = 0; i < course.sessions.length; i++) {
    if (course.sessions[i].date === date) {
      return course.sessions[i];
    }
  }
  return null;
}

// Draw one row per student with Present / Late / Absent choices
function renderMarkSheet() {
  var box = document.getElementById("markSheet");
  var course = getCurrentCourse();
  document.getElementById("saveMessage").textContent = "";
  document.getElementById("savedNotice").textContent = "";

  if (course === null) {
    box.innerHTML = "<p>You have no courses yet. Add one on the Courses &amp; Students page.</p>";
    updateCounter();
    return;
  }
  if (course.studentIds.length === 0) {
    box.innerHTML = "<p>This course has no students yet. Add some on the Courses &amp; Students page.</p>";
    updateCounter();
    return;
  }

  // If this date was saved before, we pre-select the saved answers
  var session = findSession(course, sessionDate.value);
  if (session !== null) {
    document.getElementById("savedNotice").textContent =
      "Attendance for this date was already saved. You can change it and save again.";
  }

  var html = "";
  for (var i = 0; i < course.studentIds.length; i++) {
    var student = findStudent(data, course.studentIds[i]);
    var saved = (session !== null) ? session.records[student.id] : "";

    // each student's radio buttons share the name "status0", "status1", ...
    var groupName = "status" + i;
    html += '<div class="mark-row">' +
            "<div><b>" + escapeHtml(student.name) + "</b> <span class='hint'>(" + escapeHtml(student.id) + ")</span></div>" +
            '<div class="choices">' +
              '<label class="p"><input type="radio" name="' + groupName + '" value="P"' + (saved === "P" ? " checked" : "") + "> Present</label>" +
              '<label class="l"><input type="radio" name="' + groupName + '" value="L"' + (saved === "L" ? " checked" : "") + "> Late</label>" +
              '<label class="a"><input type="radio" name="' + groupName + '" value="A"' + (saved === "A" ? " checked" : "") + "> Absent</label>" +
            "</div></div>";
  }
  box.innerHTML = html;
  updateCounter();
}

// Reads the radio buttons and returns the chosen letter for each student
// (an empty text "" means not marked yet)
function readChoices(course) {
  var choices = [];
  for (var i = 0; i < course.studentIds.length; i++) {
    var radios = document.getElementsByName("status" + i);
    var chosen = "";
    for (var j = 0; j < radios.length; j++) {
      if (radios[j].checked) { chosen = radios[j].value; }
    }
    choices.push(chosen);
  }
  return choices;
}

// Shows e.g. "Present 5 | Late 1 | Absent 2 | Not marked 0"
function updateCounter() {
  var course = getCurrentCourse();
  var p = 0, l = 0, a = 0, notMarked = 0;

  if (course !== null) {
    var choices = readChoices(course);
    for (var i = 0; i < choices.length; i++) {
      if (choices[i] === "P") { p++; }
      else if (choices[i] === "L") { l++; }
      else if (choices[i] === "A") { a++; }
      else { notMarked++; }
    }
  }

  document.getElementById("counter").innerHTML =
    '<span class="badge ok">Present ' + p + "</span>" +
    '<span class="badge late">Late ' + l + "</span>" +
    '<span class="badge risk">Absent ' + a + "</span>" +
    '<span class="badge none">Not marked ' + notMarked + "</span>";
}

// Update the counter whenever any radio button is clicked
document.getElementById("markSheet").addEventListener("change", updateCounter);

// "Mark All Present": tick the Present radio for every student
document.getElementById("markAllBtn").addEventListener("click", function () {
  var course = getCurrentCourse();
  if (course === null) { return; }

  for (var i = 0; i < course.studentIds.length; i++) {
    var radios = document.getElementsByName("status" + i);
    for (var j = 0; j < radios.length; j++) {
      if (radios[j].value === "P") { radios[j].checked = true; }
    }
  }
  updateCounter();
});

// "Clear All": untick everything
document.getElementById("clearBtn").addEventListener("click", function () {
  var radios = document.querySelectorAll("#markSheet input");
  for (var i = 0; i < radios.length; i++) {
    radios[i].checked = false;
  }
  updateCounter();
});

// "Save Attendance" button
document.getElementById("saveAttendanceBtn").addEventListener("click", function () {
  var message = document.getElementById("saveMessage");
  var course = getCurrentCourse();

  if (course === null || course.studentIds.length === 0) {
    message.className = "message bad";
    message.textContent = "There are no students to mark.";
    return;
  }
  if (sessionDate.value === "") {
    message.className = "message bad";
    message.textContent = "Please choose a date.";
    return;
  }

  // Every student must be marked
  var choices = readChoices(course);
  var records = {};
  for (var i = 0; i < choices.length; i++) {
    if (choices[i] === "") {
      message.className = "message bad";
      message.textContent = "Please mark every student (student number " + (i + 1) + " is not marked).";
      return;
    }
    records[course.studentIds[i]] = choices[i];
  }

  // Replace the old session for this date, or add a new one
  var session = findSession(course, sessionDate.value);
  if (session !== null) {
    session.records = records;
  } else {
    course.sessions.push({ date: sessionDate.value, records: records });
    // keep sessions in date order (text dates like 2026-09-07 sort correctly)
    course.sessions.sort(function (a, b) {
      if (a.date < b.date) { return -1; }
      if (a.date > b.date) { return 1; }
      return 0;
    });
  }

  saveData(data);
  message.className = "message good";
  message.textContent = "Attendance saved for " + sessionDate.value + ".";
  document.getElementById("savedNotice").textContent = "Attendance for this date was already saved. You can change it and save again.";
});

// Changing the course or the date redraws the sheet
courseSelect.addEventListener("change", function () {
  selectedCourseId = Number(courseSelect.value);
  rememberCourse(selectedCourseId);
  renderMarkSheet();
});
sessionDate.addEventListener("change", renderMarkSheet);

// ---------- START THE PAGE ----------
selectedCourseId = fillCourseSelect(courseSelect, myCourses);
renderMarkSheet();
