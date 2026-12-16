// ============================================================
// login.js  -  the code for the login page (index.html)
// ============================================================

// If someone is already logged in, skip the login page
var current = getLogin();
if (current !== null) {
  window.location.href = homePageFor(current.role);
}

// Get the page elements we need to work with
var loginForm = document.getElementById("loginForm");
var roleSelect = document.getElementById("role");
var usernameLabel = document.getElementById("usernameLabel");
var passwordBox = document.getElementById("password");
var loginMessage = document.getElementById("loginMessage");
var sampleMessage = document.getElementById("sampleMessage");

// Change the label depending on the role chosen
roleSelect.addEventListener("change", function () {
  if (roleSelect.value === "student") {
    usernameLabel.textContent = "Student ID (e.g. S001)";
  } else {
    usernameLabel.textContent = "Username";
  }
});

// "Show password" tick box
document.getElementById("showPassword").addEventListener("change", function () {
  if (this.checked) {
    passwordBox.type = "text";
  } else {
    passwordBox.type = "password";
  }
});

// When the form is submitted (button clicked or Enter pressed)
loginForm.addEventListener("submit", function (event) {
  event.preventDefault();   // stops the page from reloading

  var role = roleSelect.value;
  var username = document.getElementById("username").value.trim();
  var password = passwordBox.value;
  var data = loadData();

  if (role === "admin") {
    // Admin: compare with the hardcoded values from common.js
    if (username === ADMIN_USERNAME && password === ADMIN_PASSWORD) {
      setLogin("admin", username, "Admin");
      window.location.href = "admin.html";
      return;
    }
  }

  if (role === "lecturer") {
    // Lecturer: look in the saved list of lecturers
    var lecturer = findLecturer(data, username);
    if (lecturer !== null && lecturer.password === password) {
      setLogin("lecturer", lecturer.username, lecturer.name);
      window.location.href = "lecturer.html";
      return;
    }
  }

  if (role === "student") {
    // Student: look for the student ID (so "s001" and "S001" both work)
    var student = findStudent(data, username.toUpperCase());
    if (student !== null && student.password === password) {
      setLogin("student", student.id, student.name);
      window.location.href = "student.html";
      return;
    }
  }

  loginMessage.textContent = "Wrong username, password or role. Please try again.";
});

// The "Load a Sample School" button
document.getElementById("sampleButton").addEventListener("click", function () {
  var data = loadData();

  // Warn first, because sample data replaces everything saved
  if (data.courses.length > 0 || data.students.length > 0) {
    var ok = confirm("This will REPLACE all your saved courses and students. Continue?");
    if (!ok) {
      return;
    }
  }

  loadSampleData();
  sampleMessage.textContent = "Sample loaded! Try lecturer / 1234, or student S001 / 1234 (S004 is at risk).";
});
