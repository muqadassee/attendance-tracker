// ============================================================
// common.js  -  code shared by ALL pages
// It handles: talking to the server (API), login checks, the top
// menu bar, the attendance percentage calculation and helpers.
// Every page loads this file FIRST.
//
// Version 3: all data now lives in a database on the server.
// The pages ask for it through the REST API (/api/...), and the
// server only sends what the logged-in user is allowed to see.
// ============================================================

// ---------- Settings (filled in from the server when the page loads) ----------
var PASS_MARK = 75;          // students below this % are "at risk"
var LATE_WEIGHT = 0.5;       // a "Late" counts as half a present

// The course a lecturer last picked (only a display preference, so it stays in the browser)
var COURSE_KEY = "attendanceSelectedCourse";

// The logged-in user: { id, username, name, role }. Filled in by startPage().
var currentUser = null;


// ============================================================
// TALKING TO THE SERVER
// api("GET", "/api/data") returns the JSON answer.
// If the server says something went wrong, it throws an Error
// with the server's message, e.g. "That username is already used."
// The login cookie is sent automatically by the browser.
// ============================================================

async function api(method, path, body) {
  var options = { method: method, credentials: "same-origin", headers: {} };
  if (body !== undefined) {
    options.headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(body);
  }

  var response;
  try {
    response = await fetch(path, options);
  } catch (networkError) {
    throw new Error("Cannot reach the server. Check your internet connection and try again.");
  }

  var answer = {};
  var text = await response.text();
  if (text !== "") {
    try { answer = JSON.parse(text); } catch (e) { answer = { error: text }; }
  }

  // Not logged in (or the session expired): back to the login page
  // (unless we are already on it, or that would reload it forever)
  var onLoginPage = document.getElementById("loginForm") !== null;
  if (response.status === 401 && !onLoginPage) {
    window.location.href = "index.html";
    throw new Error(answer.error || "Please log in.");
  }
  if (!response.ok) {
    throw new Error(answer.error || ("The server answered with error " + response.status + "."));
  }
  return answer;
}

// Loads everything this user may see:
// { settings, lecturers:[{username,name}], students:[{id,name}],
//   courses:[{ id, code, name, lecturer, studentIds:[...], sessions:[{date, records:{S001:"P"}}] }] }
// In records: P = Present, L = Late, A = Absent
async function loadData() {
  var data = await api("GET", "/api/data");
  PASS_MARK = data.settings.passMark;
  LATE_WEIGHT = data.settings.lateWeight;
  return data;
}


// ============================================================
// STARTING A PROTECTED PAGE
// startPage("lecturer", function (user, data) { ...draw the page... })
// 1. asks the server who is logged in (wrong role or nobody -> login page)
// 2. draws the menu bar
// 3. loads the data and calls the page's own start function
// ============================================================

function startPage(role, start) {
  showLoading(true);
  api("GET", "/api/auth/me")
    .then(function (answer) {
      if (answer.user.role !== role) {
        window.location.href = homePageFor(answer.user.role);
        throw new Error("Wrong page for this role");
      }
      currentUser = answer.user;
      drawHeader();
      return loadData();
    })
    .then(function (data) {
      showLoading(false);
      start(currentUser, data);
    })
    .catch(function (error) {
      showLoading(false);
      showPageError(error.message);
    });
}

async function logout() {
  try { await api("POST", "/api/auth/logout"); } catch (e) { /* go to the login page anyway */ }
  window.location.href = "index.html";
}

// Where each role's dashboard page lives
function homePageFor(role) {
  if (role === "admin") { return "admin.html"; }
  if (role === "lecturer") { return "lecturer.html"; }
  return "student.html";
}

// A "Loading..." note while the page waits for the server
function showLoading(on) {
  var box = document.getElementById("loading");
  if (on && box === null) {
    box = document.createElement("p");
    box.id = "loading";
    box.className = "hint loading";
    box.textContent = "Loading...";
    var container = document.querySelector(".container");
    if (container) { container.insertBefore(box, container.firstChild); }
  } else if (!on && box !== null) {
    box.remove();
  }
}

function showPageError(text) {
  if (text === "Wrong page for this role") { return; }
  var container = document.querySelector(".container") || document.body;
  var box = document.createElement("div");
  box.className = "warning-box";
  box.textContent = "Sorry, something went wrong: " + text;
  container.insertBefore(box, container.firstChild);
}

// A small helper to show a green or red message in a <p class="message">
function showMessage(id, text, good) {
  var box = document.getElementById(id);
  box.className = good ? "message good" : "message bad";
  box.textContent = text;
}


// ============================================================
// THE TOP MENU BAR
// Each page has an empty <div id="header"></div>.
// This function fills it with the right menu for the logged-in role.
// ============================================================

function drawHeader() {
  var user = currentUser;
  var links = [];

  if (user.role === "admin") {
    links = [["admin.html", "Dashboard"], ["users.html", "Manage Users"],
             ["settings.html", "Settings"], ["logs.html", "Activity Log"]];
  } else if (user.role === "lecturer") {
    links = [["lecturer.html", "Dashboard"], ["courses.html", "Courses & Students"],
             ["attendance.html", "Mark Attendance"], ["report.html", "Reports"]];
  } else {
    links = [["student.html", "My Attendance"]];
  }

  // Which page are we on? (so we can highlight its menu link)
  var thisPage = window.location.pathname.split("/").pop();
  if (thisPage.indexOf(".") === -1) { thisPage += ".html"; }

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
// CALCULATING ATTENDANCE (for drawing the pages)
// The server uses the same rules in server/services/stats.js.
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

// The name to show for a student (falls back to the ID)
function studentName(data, id) {
  var student = findStudent(data, id);
  return (student !== null) ? student.name : id;
}

function findLecturer(data, username) {
  for (var i = 0; i < data.lecturers.length; i++) {
    if (data.lecturers[i].username === username) {
      return data.lecturers[i];
    }
  }
  return null;
}

function findCourse(data, id) {
  for (var i = 0; i < data.courses.length; i++) {
    if (data.courses[i].id === id) {
      return data.courses[i];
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
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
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

// Makes the browser download a text file (used for the backup)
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

// Turns a button off while the server is working, so it can't be clicked twice
async function whileBusy(button, work) {
  if (button) { button.disabled = true; }
  try {
    return await work();
  } finally {
    if (button) { button.disabled = false; }
  }
}


// ============================================================
// CHANGE PASSWORD CARD (used by the lecturer and student pages)
// Put <div id="passwordCard"></div> on a page and call this.
// ============================================================

function drawPasswordCard() {
  var box = document.getElementById("passwordCard");

  box.innerHTML =
    '<div class="card"><h2>Change My Password</h2>' +
    '<form id="passwordForm">' +
    '<div class="form-row">' +
    '<div><label for="oldPass">Current password</label><input type="password" id="oldPass" required autocomplete="current-password"></div>' +
    '<div><label for="newPass">New password</label><input type="password" id="newPass" required minlength="4" autocomplete="new-password"></div>' +
    "</div>" +
    '<button type="submit">Change Password</button>' +
    '<p id="passMessage" class="message"></p></form></div>';

  document.getElementById("passwordForm").addEventListener("submit", async function (event) {
    event.preventDefault();
    var button = this.querySelector("button");
    try {
      await whileBusy(button, function () {
        return api("PUT", "/api/auth/password", {
          currentPassword: document.getElementById("oldPass").value,
          newPassword: document.getElementById("newPass").value
        });
      });
      showMessage("passMessage", "Password changed.", true);
      document.getElementById("passwordForm").reset();
    } catch (error) {
      showMessage("passMessage", error.message, false);
    }
  });
}
