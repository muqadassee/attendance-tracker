// ============================================================
// users.js  -  the admin's "Manage Users" page
// Parts:  1. Tabs   2. Lecturers   3. Students   4. Courses
// Each list has Add / Edit / Delete. Every change is sent to the
// server, then the page reloads the data and redraws the tables.
// Passwords are stored hashed on the server, so they are never shown.
// ============================================================

var data = null;   // filled in when the page starts

// Reload everything from the server and redraw all three tabs
async function refresh() {
  data = await loadData();
  renderLecturers();
  renderStudents();
  renderCourses();
}

// ---------- 1. TABS ----------
function showTab(name) {
  var names = ["lecturers", "students", "courses"];
  for (var i = 0; i < names.length; i++) {
    document.getElementById("tab-" + names[i]).classList.remove("show");
    document.getElementById("tabBtn-" + names[i]).classList.remove("active");
  }
  document.getElementById("tab-" + name).classList.add("show");
  document.getElementById("tabBtn-" + name).classList.add("active");
}


// ---------- 2. LECTURERS ----------

// editingLecturer holds the USERNAME of the lecturer being edited,
// or null when we are adding a new one.
var editingLecturer = null;

function renderLecturers() {
  var html = "<table><tr><th>Username</th><th>Name</th><th>Courses</th><th></th></tr>";
  for (var i = 0; i < data.lecturers.length; i++) {
    var lec = data.lecturers[i];
    var name = escapeHtml(lec.username);
    html += "<tr><td>" + name + "</td>" +
            "<td>" + escapeHtml(lec.name) + "</td>" +
            "<td>" + getMyCourses(data, lec.username).length + "</td>" +
            '<td><button class="small" onclick="editLecturer(\'' + name + '\')">Edit</button> ' +
            '<button class="small red" onclick="deleteLecturer(\'' + name + '\')">Delete</button></td></tr>';
  }
  if (data.lecturers.length === 0) {
    document.getElementById("lecturerTable").innerHTML = "<p>No lecturers yet.</p>";
    return;
  }
  document.getElementById("lecturerTable").innerHTML = html + "</table>";
}

// Put the lecturer's details into the form so they can be changed
function editLecturer(username) {
  var lec = findLecturer(data, username);
  editingLecturer = username;
  document.getElementById("lecUsername").value = lec.username;
  document.getElementById("lecUsername").disabled = true;    // the username can't change
  document.getElementById("lecName").value = lec.name;
  document.getElementById("lecPassword").value = "";
  document.getElementById("lecPassword").placeholder = "leave empty to keep it";
  document.getElementById("lecturerFormTitle").textContent = "Edit Lecturer";
  document.getElementById("lecSaveBtn").textContent = "Save Changes";
  document.getElementById("lecCancelBtn").style.display = "inline-block";
}

function resetLecturerForm() {
  editingLecturer = null;
  document.getElementById("lecturerForm").reset();
  document.getElementById("lecUsername").disabled = false;
  document.getElementById("lecPassword").placeholder = "default: 1234";
  document.getElementById("lecturerFormTitle").textContent = "Add a Lecturer";
  document.getElementById("lecSaveBtn").textContent = "Add Lecturer";
  document.getElementById("lecCancelBtn").style.display = "none";
}

document.getElementById("lecCancelBtn").addEventListener("click", resetLecturerForm);

document.getElementById("lecturerForm").addEventListener("submit", async function (event) {
  event.preventDefault();
  var body = {
    name: document.getElementById("lecName").value.trim(),
    password: document.getElementById("lecPassword").value
  };

  try {
    await whileBusy(document.getElementById("lecSaveBtn"), async function () {
      if (editingLecturer !== null) {
        await api("PUT", "/api/lecturers/" + encodeURIComponent(editingLecturer), body);
        showMessage("lecMessage", "Lecturer updated.", true);
      } else {
        body.username = document.getElementById("lecUsername").value.trim();
        await api("POST", "/api/lecturers", body);
        showMessage("lecMessage", "Lecturer added.", true);
      }
    });
    resetLecturerForm();
    await refresh();
  } catch (error) {
    showMessage("lecMessage", error.message, false);
  }
});

async function deleteLecturer(username) {
  var lec = findLecturer(data, username);
  if (!confirm("Delete lecturer " + lec.name + "?")) { return; }
  try {
    // The server refuses if the lecturer still owns courses
    await api("DELETE", "/api/lecturers/" + encodeURIComponent(username));
    showMessage("lecMessage", "Lecturer deleted.", true);
    await refresh();
  } catch (error) {
    showMessage("lecMessage", error.message, false);
  }
}


// ---------- 3. STUDENTS ----------

var editingStudent = null;   // ID of the student being edited, or null

function renderStudents() {
  var search = document.getElementById("stuSearch").value.trim().toLowerCase();
  var html = "<table><tr><th>ID</th><th>Name</th><th>Courses</th><th></th></tr>";
  var shown = 0;

  for (var i = 0; i < data.students.length; i++) {
    var stu = data.students[i];

    // skip students that don't match the search box
    if (search !== "" && (stu.name + " " + stu.id).toLowerCase().indexOf(search) === -1) {
      continue;
    }
    shown++;

    var courseCount = 0;
    for (var c = 0; c < data.courses.length; c++) {
      if (data.courses[c].studentIds.indexOf(stu.id) !== -1) { courseCount++; }
    }

    var id = escapeHtml(stu.id);
    html += "<tr><td>" + id + "</td>" +
            "<td>" + escapeHtml(stu.name) + "</td>" +
            "<td>" + courseCount + "</td>" +
            '<td><button class="small" onclick="editStudent(\'' + id + '\')">Edit</button> ' +
            '<button class="small red" onclick="deleteStudent(\'' + id + '\')">Delete</button></td></tr>';
  }

  if (shown === 0) {
    document.getElementById("studentTable").innerHTML = "<p>No students found.</p>";
  } else {
    document.getElementById("studentTable").innerHTML = html + "</table>";
  }
}

document.getElementById("stuSearch").addEventListener("input", renderStudents);

function editStudent(id) {
  var stu = findStudent(data, id);
  editingStudent = id;
  document.getElementById("stuId").value = stu.id;
  document.getElementById("stuId").disabled = true;
  document.getElementById("stuName").value = stu.name;
  document.getElementById("stuPassword").value = "";
  document.getElementById("stuPassword").placeholder = "leave empty to keep it";
  document.getElementById("studentFormTitle").textContent = "Edit Student";
  document.getElementById("stuSaveBtn").textContent = "Save Changes";
  document.getElementById("stuCancelBtn").style.display = "inline-block";
}

function resetStudentForm() {
  editingStudent = null;
  document.getElementById("studentForm").reset();
  document.getElementById("stuId").disabled = false;
  document.getElementById("stuPassword").placeholder = "default: 1234";
  document.getElementById("studentFormTitle").textContent = "Add a Student";
  document.getElementById("stuSaveBtn").textContent = "Add Student";
  document.getElementById("stuCancelBtn").style.display = "none";
}

document.getElementById("stuCancelBtn").addEventListener("click", resetStudentForm);

document.getElementById("studentForm").addEventListener("submit", async function (event) {
  event.preventDefault();
  var body = {
    name: document.getElementById("stuName").value.trim(),
    password: document.getElementById("stuPassword").value
  };

  try {
    await whileBusy(document.getElementById("stuSaveBtn"), async function () {
      if (editingStudent !== null) {
        await api("PUT", "/api/students/" + encodeURIComponent(editingStudent), body);
        showMessage("stuMessage", "Student updated.", true);
      } else {
        body.id = document.getElementById("stuId").value.trim().toUpperCase();
        await api("POST", "/api/students", body);
        showMessage("stuMessage", "Student added. A lecturer can now add them to a course.", true);
      }
    });
    resetStudentForm();
    await refresh();
  } catch (error) {
    showMessage("stuMessage", error.message, false);
  }
});

async function deleteStudent(id) {
  var stu = findStudent(data, id);
  if (!confirm("Delete " + stu.name + " and all their attendance records? This cannot be undone.")) { return; }
  try {
    await api("DELETE", "/api/students/" + encodeURIComponent(id));
    showMessage("stuMessage", "Student deleted.", true);
    await refresh();
  } catch (error) {
    showMessage("stuMessage", error.message, false);
  }
}


// ---------- 4. COURSES ----------

function renderCourses() {
  if (data.courses.length === 0) {
    document.getElementById("courseTable").innerHTML = "<p>There are no courses yet. Lecturers add their own courses.</p>";
    return;
  }

  var html = "<table><tr><th>Code</th><th>Course</th><th>Lecturer</th><th>Students</th><th>Classes</th><th></th></tr>";
  for (var i = 0; i < data.courses.length; i++) {
    var course = data.courses[i];

    // a drop-down list of lecturers, with the current one selected
    var options = "";
    for (var l = 0; l < data.lecturers.length; l++) {
      var lec = data.lecturers[l];
      var selected = (lec.username === course.lecturer) ? " selected" : "";
      options += '<option value="' + escapeHtml(lec.username) + '"' + selected + ">" + escapeHtml(lec.name) + "</option>";
    }

    html += "<tr><td>" + escapeHtml(course.code) + "</td>" +
            "<td>" + escapeHtml(course.name) + "</td>" +
            '<td><select aria-label="Lecturer for ' + escapeHtml(course.code) + '" onchange="changeLecturer(' + course.id + ', this.value)">' + options + "</select></td>" +
            "<td>" + course.studentIds.length + "</td>" +
            "<td>" + course.sessions.length + "</td>" +
            '<td><button class="small red" onclick="deleteCourse(' + course.id + ')">Delete</button></td></tr>';
  }
  document.getElementById("courseTable").innerHTML = html + "</table>";
}

async function changeLecturer(courseId, username) {
  try {
    await api("PATCH", "/api/courses/" + courseId, { lecturer: username });
    showMessage("courseMessage", "Course moved to " + findLecturer(data, username).name + ".", true);
    await refresh();
  } catch (error) {
    showMessage("courseMessage", error.message, false);
    renderCourses();   // put the drop-down back
  }
}

async function deleteCourse(courseId) {
  var course = findCourse(data, courseId);
  if (!confirm("Delete " + course.name + " and all its attendance? This cannot be undone.")) { return; }
  try {
    await api("DELETE", "/api/courses/" + courseId);
    showMessage("courseMessage", "Course deleted.", true);
    await refresh();
  } catch (error) {
    showMessage("courseMessage", error.message, false);
  }
}


// ---------- START THE PAGE ----------
startPage("admin", function (user, loaded) {
  data = loaded;
  renderLecturers();
  renderStudents();
  renderCourses();
  showTab("lecturers");
});
