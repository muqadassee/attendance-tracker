// ============================================================
// attendance.js  -  the "Mark Attendance" page
// The lecturer picks a course and a date, marks each student
// Present / Late / Absent, and saves.
// ============================================================

var user = null;
var data = null;
var myCourses = [];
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
    var id = course.studentIds[i];
    var saved = (session !== null) ? session.records[id] : "";

    // each student's radio buttons share the name "status0", "status1", ...
    var groupName = "status" + i;
    html += '<div class="mark-row">' +
            "<div><b>" + escapeHtml(studentName(data, id)) + "</b> <span class='hint'>(" + escapeHtml(id) + ")</span></div>" +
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
document.getElementById("saveAttendanceBtn").addEventListener("click", async function () {
  var button = this;
  var course = getCurrentCourse();

  if (course === null || course.studentIds.length === 0) {
    showMessage("saveMessage", "There are no students to mark.", false);
    return;
  }
  if (sessionDate.value === "") {
    showMessage("saveMessage", "Please choose a date.", false);
    return;
  }

  // Every student must be marked (the server checks this again)
  var choices = readChoices(course);
  var records = {};
  for (var i = 0; i < choices.length; i++) {
    if (choices[i] === "") {
      showMessage("saveMessage", "Please mark every student (student number " + (i + 1) + " is not marked).", false);
      return;
    }
    records[course.studentIds[i]] = choices[i];
  }

  // The server replaces the old record for this date, or adds a new one
  var date = sessionDate.value;
  try {
    await whileBusy(button, function () {
      return api("PUT", "/api/courses/" + course.id + "/sessions/" + date, { records: records });
    });
    data = await loadData();
    myCourses = getMyCourses(data, user.username);
    showMessage("saveMessage", "Attendance saved for " + date + ".", true);
    document.getElementById("savedNotice").textContent = "Attendance for this date was already saved. You can change it and save again.";
  } catch (error) {
    showMessage("saveMessage", error.message, false);
  }
});

// Changing the course or the date redraws the sheet
courseSelect.addEventListener("change", function () {
  selectedCourseId = Number(courseSelect.value);
  rememberCourse(selectedCourseId);
  renderMarkSheet();
});
sessionDate.addEventListener("change", renderMarkSheet);

// ---------- START THE PAGE ----------
startPage("lecturer", function (loggedIn, loaded) {
  user = loggedIn;
  data = loaded;
  myCourses = getMyCourses(data, user.username);
  selectedCourseId = fillCourseSelect(courseSelect, myCourses);
  renderMarkSheet();
});
