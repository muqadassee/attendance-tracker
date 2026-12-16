// ============================================================
// courses.js  -  the lecturer's "Courses & Students" page
// Parts:  1. Setup   2. Courses   3. Students
// ============================================================

// ---------- 1. SETUP ----------

var user = null;
var data = null;
var myCourses = [];               // only this lecturer's courses
var selectedCourseId = null;      // id of the course currently chosen

var courseSelect = document.getElementById("courseSelect");

// Returns the course object that is currently chosen (or null if none)
function getCurrentCourse() {
  for (var i = 0; i < myCourses.length; i++) {
    if (myCourses[i].id === selectedCourseId) {
      return myCourses[i];
    }
  }
  return null;
}

// Load the data again from the server, then rebuild the drop-down and the student table
async function reload() {
  data = await loadData();
  refreshAll();
}

function refreshAll() {
  myCourses = getMyCourses(data, user.username);
  selectedCourseId = fillCourseSelect(courseSelect, myCourses);

  var hint = document.getElementById("noCourseHint");
  hint.textContent = (myCourses.length === 0) ? "You have no courses yet. Add one above." : "";
  renderStudents();
}


// ---------- 2. COURSES ----------

// When the lecturer picks a different course in the drop-down
courseSelect.addEventListener("change", function () {
  selectedCourseId = Number(courseSelect.value);
  rememberCourse(selectedCourseId);
  renderStudents();
});

// Add course form
document.getElementById("courseForm").addEventListener("submit", async function (event) {
  event.preventDefault();
  var form = this;
  try {
    var answer = await whileBusy(form.querySelector("button"), function () {
      return api("POST", "/api/courses", {
        code: document.getElementById("courseCode").value.trim(),
        name: document.getElementById("courseName").value.trim()
      });
    });
    rememberCourse(answer.course.id);   // switch to the new course
    form.reset();
    await reload();
  } catch (error) {
    alert(error.message);
  }
});

// Delete course button
document.getElementById("deleteCourseBtn").addEventListener("click", async function () {
  var course = getCurrentCourse();
  if (course === null) {
    alert("There is no course to delete.");
    return;
  }
  if (!confirm("Delete " + course.name + " and all its attendance? This cannot be undone.")) {
    return;
  }
  try {
    await api("DELETE", "/api/courses/" + course.id);
    await reload();
  } catch (error) {
    alert(error.message);
  }
});


// ---------- 3. STUDENTS ----------

// Add student form. If the Student ID already exists (the student is in
// another course), the server simply adds them to this course too.
document.getElementById("studentForm").addEventListener("submit", async function (event) {
  event.preventDefault();
  var form = this;
  var course = getCurrentCourse();
  if (course === null) {
    showMessage("studentMessage", "Please add or choose a course first.", false);
    return;
  }

  try {
    var answer = await whileBusy(form.querySelector("button"), function () {
      return api("POST", "/api/courses/" + course.id + "/students", {
        id: document.getElementById("studentId").value.trim().toUpperCase(),
        name: document.getElementById("studentName").value.trim(),
        password: document.getElementById("studentPassword").value
      });
    });
    var note = answer.created ? " (new student account, default password 1234 unless you set one)" : " (existing student)";
    showMessage("studentMessage", answer.student.name + " was added" + note + ".", true);
    form.reset();
    await reload();
  } catch (error) {
    showMessage("studentMessage", error.message, false);
  }
});

// Draw the table of students in the current course
function renderStudents() {
  var box = document.getElementById("studentList");
  var course = getCurrentCourse();

  if (course === null) {
    box.innerHTML = "<p>No course selected.</p>";
    return;
  }
  if (course.studentIds.length === 0) {
    box.innerHTML = "<p>No students yet. Add some using the form above.</p>";
    return;
  }

  var html = "<table><tr><th>ID</th><th>Name</th><th></th></tr>";
  for (var i = 0; i < course.studentIds.length; i++) {
    var id = course.studentIds[i];
    html += "<tr>" +
            "<td>" + escapeHtml(id) + "</td>" +
            "<td>" + escapeHtml(studentName(data, id)) + "</td>" +
            '<td><button class="red small" onclick="removeStudent(\'' + escapeHtml(id) + '\')">Remove</button></td>' +
            "</tr>";
  }
  html += "</table>";
  box.innerHTML = html;
}

// Remove one student from the current course (their account stays)
async function removeStudent(id) {
  var course = getCurrentCourse();
  if (!confirm("Remove " + studentName(data, id) + " from this course? Their attendance in this course is deleted too.")) {
    return;
  }
  try {
    await api("DELETE", "/api/courses/" + course.id + "/students/" + encodeURIComponent(id));
    showMessage("studentMessage", studentName(data, id) + " was removed.", true);
    await reload();
  } catch (error) {
    showMessage("studentMessage", error.message, false);
  }
}


// ---------- START THE PAGE ----------
startPage("lecturer", function (loggedIn, loaded) {
  user = loggedIn;
  data = loaded;
  refreshAll();
});
