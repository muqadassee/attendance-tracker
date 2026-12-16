// ============================================================
// courses.js  -  the lecturer's "Courses & Students" page
// Parts:  1. Setup   2. Courses   3. Students
// ============================================================

// ---------- 1. SETUP ----------

var user = requireLogin("lecturer");
drawHeader();

var data = loadData();
var myCourses = getMyCourses(data, user.id);   // only this lecturer's courses
var selectedCourseId = null;                   // id of the course currently chosen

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

// (Re)build the drop-down and the student table
function refreshAll() {
  myCourses = getMyCourses(data, user.id);
  selectedCourseId = fillCourseSelect(courseSelect, myCourses);

  var hint = document.getElementById("noCourseHint");
  if (myCourses.length === 0) {
    hint.textContent = "You have no courses yet. Add one above.";
  } else {
    hint.textContent = "";
  }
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
document.getElementById("courseForm").addEventListener("submit", function (event) {
  event.preventDefault();

  var newCourse = {
    id: Date.now(),    // the current time in milliseconds makes a unique id
    code: document.getElementById("courseCode").value.trim(),
    name: document.getElementById("courseName").value.trim(),
    lecturer: user.id,           // this course belongs to the logged-in lecturer
    studentIds: [],
    sessions: []
  };

  data.courses.push(newCourse);
  saveData(data);
  rememberCourse(newCourse.id);   // switch to the new course
  document.getElementById("courseForm").reset();
  refreshAll();
});

// Delete course button
document.getElementById("deleteCourseBtn").addEventListener("click", function () {
  var course = getCurrentCourse();
  if (course === null) {
    alert("There is no course to delete.");
    return;
  }
  if (!confirm("Delete " + course.name + " and all its attendance? This cannot be undone.")) {
    return;
  }

  data.courses.splice(data.courses.indexOf(course), 1);   // remove it from the list
  saveData(data);
  refreshAll();
});


// ---------- 3. STUDENTS ----------

// Add student form
document.getElementById("studentForm").addEventListener("submit", function (event) {
  event.preventDefault();

  var message = document.getElementById("studentMessage");
  var course = getCurrentCourse();
  if (course === null) {
    message.className = "message bad";
    message.textContent = "Please add or choose a course first.";
    return;
  }

  var id = document.getElementById("studentId").value.trim().toUpperCase();
  var name = document.getElementById("studentName").value.trim();
  var password = document.getElementById("studentPassword").value.trim();
  if (password === "") {
    password = "1234";   // default password
  }

  // Is this student already in this course?
  if (course.studentIds.indexOf(id) !== -1) {
    message.className = "message bad";
    message.textContent = "Student " + id + " is already in this course.";
    return;
  }

  // If the student does not exist yet, create them.
  // If they already exist (from another course), just reuse them.
  if (findStudent(data, id) === null) {
    data.students.push({ id: id, name: name, password: password });
  }

  course.studentIds.push(id);
  saveData(data);

  message.className = "message good";
  message.textContent = findStudent(data, id).name + " was added.";
  document.getElementById("studentForm").reset();
  renderStudents();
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

  var html = "<table><tr><th>ID</th><th>Name</th><th>Password</th><th></th></tr>";
  for (var i = 0; i < course.studentIds.length; i++) {
    var student = findStudent(data, course.studentIds[i]);
    html += "<tr>" +
            "<td>" + escapeHtml(student.id) + "</td>" +
            "<td>" + escapeHtml(student.name) + "</td>" +
            "<td>" + escapeHtml(student.password) + "</td>" +
            '<td><button class="red small" onclick="removeStudent(' + i + ')">Remove</button></td>' +
            "</tr>";
  }
  html += "</table>";
  box.innerHTML = html;
}

// Remove the student at position "index" from the current course
function removeStudent(index) {
  var course = getCurrentCourse();
  var student = findStudent(data, course.studentIds[index]);

  if (!confirm("Remove " + student.name + " from this course?")) {
    return;
  }
  course.studentIds.splice(index, 1);
  saveData(data);
  renderStudents();
}


// ---------- START THE PAGE ----------
refreshAll();
