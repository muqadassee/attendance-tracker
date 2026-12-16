// ============================================================
// users.js  -  the admin's "Manage Users" page
// Parts:  1. Tabs   2. Lecturers   3. Students   4. Courses
// Each list has Add / Edit / Delete.
// ============================================================

requireLogin("admin");
drawHeader();
var data = loadData();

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

// A small helper to show a green or red message
function showMessage(id, text, good) {
  var box = document.getElementById(id);
  box.className = good ? "message good" : "message bad";
  box.textContent = text;
}


// ---------- 2. LECTURERS ----------

// editingLecturer holds the INDEX of the lecturer being edited,
// or -1 when we are adding a new one.
var editingLecturer = -1;

function renderLecturers() {
  var html = "<table><tr><th>Username</th><th>Name</th><th>Password</th><th>Courses</th><th></th></tr>";
  for (var i = 0; i < data.lecturers.length; i++) {
    var lec = data.lecturers[i];
    html += "<tr><td>" + escapeHtml(lec.username) + "</td>" +
            "<td>" + escapeHtml(lec.name) + "</td>" +
            "<td>" + escapeHtml(lec.password) + "</td>" +
            "<td>" + getMyCourses(data, lec.username).length + "</td>" +
            '<td><button class="small" onclick="editLecturer(' + i + ')">Edit</button> ' +
            '<button class="small red" onclick="deleteLecturer(' + i + ')">Delete</button></td></tr>';
  }
  document.getElementById("lecturerTable").innerHTML = html + "</table>";
}

// Put the lecturer's details into the form so they can be changed
function editLecturer(index) {
  var lec = data.lecturers[index];
  editingLecturer = index;
  document.getElementById("lecUsername").value = lec.username;
  document.getElementById("lecUsername").disabled = true;    // the username can't change
  document.getElementById("lecName").value = lec.name;
  document.getElementById("lecPassword").value = lec.password;
  document.getElementById("lecturerFormTitle").textContent = "Edit Lecturer";
  document.getElementById("lecSaveBtn").textContent = "Save Changes";
  document.getElementById("lecCancelBtn").style.display = "inline-block";
}

function resetLecturerForm() {
  editingLecturer = -1;
  document.getElementById("lecturerForm").reset();
  document.getElementById("lecUsername").disabled = false;
  document.getElementById("lecturerFormTitle").textContent = "Add a Lecturer";
  document.getElementById("lecSaveBtn").textContent = "Add Lecturer";
  document.getElementById("lecCancelBtn").style.display = "none";
}

document.getElementById("lecCancelBtn").addEventListener("click", resetLecturerForm);

document.getElementById("lecturerForm").addEventListener("submit", function (event) {
  event.preventDefault();
  var name = document.getElementById("lecName").value.trim();
  var password = document.getElementById("lecPassword").value.trim();
  if (password === "") { password = "1234"; }

  if (editingLecturer >= 0) {
    // we are editing: just update name and password
    data.lecturers[editingLecturer].name = name;
    data.lecturers[editingLecturer].password = password;
    showMessage("lecMessage", "Lecturer updated.", true);
  } else {
    var username = document.getElementById("lecUsername").value.trim();
    if (findLecturer(data, username) !== null) {
      showMessage("lecMessage", "That username is already used.", false);
      return;
    }
    data.lecturers.push({ username: username, name: name, password: password });
    showMessage("lecMessage", "Lecturer added.", true);
  }

  saveData(data);
  resetLecturerForm();
  renderLecturers();
  renderCourses();
});

function deleteLecturer(index) {
  var lec = data.lecturers[index];

  // A lecturer who still owns courses can't be deleted (move the courses first)
  if (getMyCourses(data, lec.username).length > 0) {
    showMessage("lecMessage", lec.name + " still has courses. Move them to another lecturer first (Courses tab).", false);
    return;
  }
  if (!confirm("Delete lecturer " + lec.name + "?")) { return; }

  data.lecturers.splice(index, 1);
  saveData(data);
  showMessage("lecMessage", "Lecturer deleted.", true);
  renderLecturers();
  renderCourses();
}


// ---------- 3. STUDENTS ----------

var editingStudent = -1;   // index of the student being edited, or -1

function renderStudents() {
  var search = document.getElementById("stuSearch").value.trim().toLowerCase();
  var html = "<table><tr><th>ID</th><th>Name</th><th>Password</th><th>Courses</th><th></th></tr>";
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

    html += "<tr><td>" + escapeHtml(stu.id) + "</td>" +
            "<td>" + escapeHtml(stu.name) + "</td>" +
            "<td>" + escapeHtml(stu.password) + "</td>" +
            "<td>" + courseCount + "</td>" +
            '<td><button class="small" onclick="editStudent(' + i + ')">Edit</button> ' +
            '<button class="small red" onclick="deleteStudent(' + i + ')">Delete</button></td></tr>';
  }

  if (shown === 0) {
    document.getElementById("studentTable").innerHTML = "<p>No students found.</p>";
  } else {
    document.getElementById("studentTable").innerHTML = html + "</table>";
  }
}

document.getElementById("stuSearch").addEventListener("input", renderStudents);

function editStudent(index) {
  var stu = data.students[index];
  editingStudent = index;
  document.getElementById("stuId").value = stu.id;
  document.getElementById("stuId").disabled = true;
  document.getElementById("stuName").value = stu.name;
  document.getElementById("stuPassword").value = stu.password;
  document.getElementById("studentFormTitle").textContent = "Edit Student";
  document.getElementById("stuSaveBtn").textContent = "Save Changes";
  document.getElementById("stuCancelBtn").style.display = "inline-block";
}

function resetStudentForm() {
  editingStudent = -1;
  document.getElementById("studentForm").reset();
  document.getElementById("stuId").disabled = false;
  document.getElementById("studentFormTitle").textContent = "Add a Student";
  document.getElementById("stuSaveBtn").textContent = "Add Student";
  document.getElementById("stuCancelBtn").style.display = "none";
}

document.getElementById("stuCancelBtn").addEventListener("click", resetStudentForm);

document.getElementById("studentForm").addEventListener("submit", function (event) {
  event.preventDefault();
  var name = document.getElementById("stuName").value.trim();
  var password = document.getElementById("stuPassword").value.trim();
  if (password === "") { password = "1234"; }

  if (editingStudent >= 0) {
    data.students[editingStudent].name = name;
    data.students[editingStudent].password = password;
    showMessage("stuMessage", "Student updated.", true);
  } else {
    var id = document.getElementById("stuId").value.trim().toUpperCase();
    if (findStudent(data, id) !== null) {
      showMessage("stuMessage", "That Student ID already exists.", false);
      return;
    }
    data.students.push({ id: id, name: name, password: password });
    showMessage("stuMessage", "Student added. A lecturer can now add them to a course.", true);
  }

  saveData(data);
  resetStudentForm();
  renderStudents();
});

function deleteStudent(index) {
  var stu = data.students[index];
  if (!confirm("Delete " + stu.name + " and all their attendance records? This cannot be undone.")) { return; }

  // remove the student from every course and from every saved session
  for (var c = 0; c < data.courses.length; c++) {
    var course = data.courses[c];
    var pos = course.studentIds.indexOf(stu.id);
    if (pos !== -1) { course.studentIds.splice(pos, 1); }
    for (var s = 0; s < course.sessions.length; s++) {
      delete course.sessions[s].records[stu.id];
    }
  }

  data.students.splice(index, 1);
  saveData(data);
  showMessage("stuMessage", "Student deleted.", true);
  renderStudents();
  renderCourses();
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
            '<td><select onchange="changeLecturer(' + i + ', this.value)">' + options + "</select></td>" +
            "<td>" + course.studentIds.length + "</td>" +
            "<td>" + course.sessions.length + "</td>" +
            '<td><button class="small red" onclick="deleteCourse(' + i + ')">Delete</button></td></tr>';
  }
  document.getElementById("courseTable").innerHTML = html + "</table>";
}

function changeLecturer(courseIndex, username) {
  data.courses[courseIndex].lecturer = username;
  saveData(data);
  showMessage("courseMessage", "Course moved to " + findLecturer(data, username).name + ".", true);
  renderLecturers();
}

function deleteCourse(index) {
  var course = data.courses[index];
  if (!confirm("Delete " + course.name + " and all its attendance? This cannot be undone.")) { return; }
  data.courses.splice(index, 1);
  saveData(data);
  showMessage("courseMessage", "Course deleted.", true);
  renderCourses();
  renderLecturers();
  renderStudents();
}


// ---------- START THE PAGE ----------
renderLecturers();
renderStudents();
renderCourses();
showTab("lecturers");
