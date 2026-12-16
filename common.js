// ============================================================
// common.js  -  code shared by ALL pages
// It handles: saving/loading data, login checks, the top menu
// bar, the attendance percentage calculation, and sample data.
// Every page loads this file FIRST.
// ============================================================

// ---------- Default settings (the Admin can change these on the Settings page) ----------
var PASS_MARK = 75;          // students below this % are "at risk"
var LATE_WEIGHT = 0.5;       // a "Late" counts as half a present

// The admin account is hardcoded (no real security needed for this project)
var ADMIN_USERNAME = "admin";
var ADMIN_PASSWORD = "admin@1";

// The names we use to store things in localStorage
var DATA_KEY = "attendanceData";           // all users, courses and attendance
var LOGIN_KEY = "attendanceLogin";         // who is logged in right now
var COURSE_KEY = "attendanceSelectedCourse"; // the course a lecturer last picked


// ============================================================
// SAVING AND LOADING DATA
// localStorage can only store text, so we convert our data to
// text with JSON.stringify and back again with JSON.parse.
//
// Our data looks like this:
// {
//   settings:  { passMark: 75, lateWeight: 0.5 },
//   lecturers: [ { username: "lecturer", name: "Dr. Sana", password: "1234" } ],
//   students:  [ { id: "S001", name: "Ali", password: "1234" } ],
//   courses:   [ {
//       id: 1700000000000,
//       code: "ICT101",
//       name: "ICT Lab",
//       lecturer: "lecturer",            <- username of the lecturer who owns it
//       studentIds: [ "S001" ],
//       sessions: [ { date: "2026-09-07", records: { S001: "P" } } ]
//   } ]
// }
// In records: P = Present, L = Late, A = Absent
// ============================================================

function loadData() {
  var text = localStorage.getItem(DATA_KEY);
  var data = {};
  if (text !== null) {
    data = JSON.parse(text);
  }

  // Fill in anything that is missing (so older saved data still works)
  if (!data.settings) { data.settings = { passMark: 75, lateWeight: 0.5 }; }
  if (!data.students) { data.students = []; }
  if (!data.courses) { data.courses = []; }
  if (!data.lecturers) {
    data.lecturers = [{ username: "lecturer", name: "Default Lecturer", password: "1234" }];
  }
  for (var i = 0; i < data.courses.length; i++) {
    if (!data.courses[i].lecturer) { data.courses[i].lecturer = "lecturer"; }
  }

  // Use the saved settings everywhere
  PASS_MARK = data.settings.passMark;
  LATE_WEIGHT = data.settings.lateWeight;
  return data;
}

function saveData(data) {
  localStorage.setItem(DATA_KEY, JSON.stringify(data));
}


// ============================================================
// LOGIN HELPERS
// ============================================================

// Remember who logged in. role is "admin", "lecturer" or "student".
function setLogin(role, id, name) {
  localStorage.setItem(LOGIN_KEY, JSON.stringify({ role: role, id: id, name: name }));
}

// Get the logged-in user (or null if nobody is logged in)
function getLogin() {
  var text = localStorage.getItem(LOGIN_KEY);
  if (text === null) {
    return null;
  }
  return JSON.parse(text);
}

// Call this at the top of a protected page.
// If the wrong person (or nobody) is logged in, go back to the login page.
function requireLogin(role) {
  var user = getLogin();
  if (user === null || user.role !== role) {
    window.location.href = "index.html";
    throw new Error("Not logged in");   // stops the rest of the page's script
  }
  return user;
}

function logout() {
  localStorage.removeItem(LOGIN_KEY);
  window.location.href = "index.html";
}

// Where each role's dashboard page lives
function homePageFor(role) {
  if (role === "admin") { return "admin.html"; }
  if (role === "lecturer") { return "lecturer.html"; }
  return "student.html";
}


// ============================================================
// THE TOP MENU BAR
// Each page has an empty <div id="header"></div>.
// This function fills it with the right menu for the logged-in role.
// ============================================================

function drawHeader() {
  var user = getLogin();
  var links = [];

  if (user.role === "admin") {
    links = [["admin.html", "Dashboard"], ["users.html", "Manage Users"], ["settings.html", "Settings"]];
  } else if (user.role === "lecturer") {
    links = [["lecturer.html", "Dashboard"], ["courses.html", "Courses & Students"],
             ["attendance.html", "Mark Attendance"], ["report.html", "Reports"]];
  } else {
    links = [["student.html", "My Attendance"]];
  }

  // Which page are we on? (so we can highlight its menu link)
  var thisPage = window.location.pathname.split("/").pop();

  var html = '<div class="header">' +
             "<h1>Attendance Tracker</h1>" +
             '<div class="user-info">' + escapeHtml(user.name) + " (" + user.role + ")" +
             ' <button class="small amber" onclick="logout()">Log Out</button></div>' +
             '<nav class="menu">';
  for (var i = 0; i < links.length; i++) {
    var active = (links[i][0] === thisPage) ? ' class="active"' : "";
    html += '<a href="' + links[i][0] + '"' + active + ">" + links[i][1] + "</a>";
  }
  html += "</nav></div>";

  document.getElementById("header").innerHTML = html;
}


// ============================================================
// CALCULATING ATTENDANCE
// Looks through every saved class session for one student and
// counts Present / Late / Absent, then works out the percentage.
// ============================================================

function calcStats(course, studentId) {
  var present = 0;
  var late = 0;
  var absent = 0;

  for (var i = 0; i < course.sessions.length; i++) {
    var status = course.sessions[i].records[studentId];
    if (status === "P") { present++; }
    if (status === "L") { late++; }
    if (status === "A") { absent++; }
  }

  var total = present + late + absent;   // classes this student was marked for
  var percent = null;                    // null means "no classes yet"
  var atRisk = false;

  if (total > 0) {
    var score = present + late * LATE_WEIGHT;
    percent = Math.round((score / total) * 1000) / 10;   // 1 decimal place, e.g. 83.3
    atRisk = percent < PASS_MARK;
  }

  return { present: present, late: late, absent: absent, total: total, percent: percent, atRisk: atRisk };
}

// A quick summary of a whole course: used on the dashboards
function courseSummary(course) {
  var atRisk = 0;
  var sum = 0;
  var counted = 0;

  for (var i = 0; i < course.studentIds.length; i++) {
    var stats = calcStats(course, course.studentIds[i]);
    if (stats.total > 0) {
      sum += stats.percent;
      counted++;
      if (stats.atRisk) { atRisk++; }
    }
  }

  var average = null;
  if (counted > 0) {
    average = Math.round((sum / counted) * 10) / 10;
  }
  return { students: course.studentIds.length, classes: course.sessions.length, average: average, atRisk: atRisk };
}


// ============================================================
// FINDING THINGS IN THE DATA
// ============================================================

function findStudent(data, id) {
  for (var i = 0; i < data.students.length; i++) {
    if (data.students[i].id === id) {
      return data.students[i];
    }
  }
  return null;
}

function findLecturer(data, username) {
  for (var i = 0; i < data.lecturers.length; i++) {
    if (data.lecturers[i].username === username) {
      return data.lecturers[i];
    }
  }
  return null;
}

// The courses that belong to one lecturer
function getMyCourses(data, username) {
  var mine = [];
  for (var i = 0; i < data.courses.length; i++) {
    if (data.courses[i].lecturer === username) {
      mine.push(data.courses[i]);
    }
  }
  return mine;
}

// Fills a <select> with courses and returns the id of the chosen one.
// It remembers the last course the lecturer picked, so the choice
// stays the same when moving between pages.
function fillCourseSelect(select, courses) {
  var remembered = Number(localStorage.getItem(COURSE_KEY));
  var chosen = null;

  for (var i = 0; i < courses.length; i++) {
    if (courses[i].id === remembered) { chosen = remembered; }
  }
  if (chosen === null && courses.length > 0) {
    chosen = courses[0].id;
  }

  var html = "";
  for (var j = 0; j < courses.length; j++) {
    var selected = (courses[j].id === chosen) ? " selected" : "";
    html += '<option value="' + courses[j].id + '"' + selected + ">" +
            escapeHtml(courses[j].code) + " - " + escapeHtml(courses[j].name) + "</option>";
  }
  select.innerHTML = html;
  return chosen;
}

function rememberCourse(id) {
  localStorage.setItem(COURSE_KEY, String(id));
}


// ============================================================
// SMALL HELPER FUNCTIONS
// ============================================================

// Stops text typed by a user from being treated as HTML
function escapeHtml(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Today's date as text like "2026-12-06" (the format a date input uses)
function todayText() {
  var d = new Date();
  var month = String(d.getMonth() + 1).padStart(2, "0");
  var day = String(d.getDate()).padStart(2, "0");
  return d.getFullYear() + "-" + month + "-" + day;
}

// Turns a percentage into text for display
function percentText(percent) {
  if (percent === null) {
    return "No classes yet";
  }
  return percent + "%";
}

// Makes the browser download a text file (used for CSV and backup)
function downloadFile(filename, text, type) {
  var blob = new Blob([text], { type: type });
  var link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
}

// A row of small "stat" boxes, e.g. [["Courses", 3], ["Students", 20]]
function statBoxes(list) {
  var html = '<div class="stats">';
  for (var i = 0; i < list.length; i++) {
    var extra = list[i][2] ? " " + list[i][2] : "";
    html += '<div class="stat' + extra + '"><div class="number">' + list[i][1] +
            '</div><div class="label">' + list[i][0] + "</div></div>";
  }
  return html + "</div>";
}


// ============================================================
// CHANGE PASSWORD CARD (used by the lecturer and student pages)
// Put <div id="passwordCard"></div> on a page and call this.
// ============================================================

function drawPasswordCard() {
  var user = getLogin();
  var box = document.getElementById("passwordCard");

  box.innerHTML =
    '<div class="card"><h2>Change My Password</h2>' +
    '<form id="passwordForm">' +
    '<div class="form-row">' +
    '<div><label for="oldPass">Current password</label><input type="password" id="oldPass" required></div>' +
    '<div><label for="newPass">New password</label><input type="password" id="newPass" required minlength="3"></div>' +
    "</div>" +
    '<button type="submit">Change Password</button>' +
    '<p id="passMessage" class="message"></p></form></div>';

  document.getElementById("passwordForm").addEventListener("submit", function (event) {
    event.preventDefault();
    var data = loadData();
    var message = document.getElementById("passMessage");

    // find the account in the saved data
    var account = null;
    if (user.role === "lecturer") { account = findLecturer(data, user.id); }
    if (user.role === "student") { account = findStudent(data, user.id); }

    if (account === null || account.password !== document.getElementById("oldPass").value) {
      message.className = "message bad";
      message.textContent = "Your current password is wrong.";
      return;
    }

    account.password = document.getElementById("newPass").value;
    saveData(data);
    message.className = "message good";
    message.textContent = "Password changed.";
    document.getElementById("passwordForm").reset();
  });
}


// ============================================================
// SAMPLE DATA
// The PPT says the system is tested with a fictional sample class.
// This builds a small fictional school so you can try everything.
// ============================================================

function loadSampleData() {
  var old = loadData();   // so we can keep the admin's settings

  var names = ["Ayesha Khan", "Bilal Ahmed", "Chloe Smith", "Daniyal Raza", "Emma Wilson", "Farhan Ali", "Hina Malik", "Omar Sheikh"];

  var data = {
    settings: old.settings,
    lecturers: [
      { username: "lecturer", name: "Dr. Sana Iqbal", password: "1234" },
      { username: "lecturer2", name: "Mr. Hamza Tariq", password: "1234" }
    ],
    students: [],
    courses: []
  };

  for (var i = 0; i < names.length; i++) {
    data.students.push({ id: "S00" + (i + 1), name: names[i], password: "1234" });
  }

  // For each course: the lecturer, the students in it, and one text string
  // per student with one letter per class (P / L / A)
  var plan = [
    { id: 1, code: "ICT101", name: "ICT Lab", lecturer: "lecturer",
      ids: ["S001", "S002", "S003", "S004", "S005", "S006", "S007", "S008"],
      history: ["PPPPPPPP", "PPPLPPPP", "PPLPPAPP", "PAPAAPLA", "PPPPLPPP", "PAAPPAPA", "PPPPPPAP", "LPPPPPLP"] },
    { id: 2, code: "WEB201", name: "Web Basics", lecturer: "lecturer",
      ids: ["S001", "S004", "S005", "S008"],
      history: ["PPPPLPPP", "PPAPPPLP", "PPPPPPPP", "PLPPAPPP"] },
    { id: 3, code: "MTH101", name: "Mathematics", lecturer: "lecturer2",
      ids: ["S001", "S002", "S003", "S004", "S006"],
      history: ["PPPPPAPP", "PPPPPPPP", "APPAPPAP", "PAAPAAPA", "PPLPPPPP"] }
  ];

  var dates = ["2026-09-07", "2026-09-14", "2026-09-21", "2026-09-28", "2026-10-05", "2026-10-12", "2026-10-19", "2026-10-26"];

  for (var p = 0; p < plan.length; p++) {
    var course = { id: plan[p].id, code: plan[p].code, name: plan[p].name,
                   lecturer: plan[p].lecturer, studentIds: plan[p].ids, sessions: [] };

    for (var d = 0; d < dates.length; d++) {
      var records = {};
      for (var s = 0; s < plan[p].ids.length; s++) {
        records[plan[p].ids[s]] = plan[p].history[s].charAt(d);
      }
      course.sessions.push({ date: dates[d], records: records });
    }
    data.courses.push(course);
  }

  saveData(data);
}
