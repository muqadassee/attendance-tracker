// ============================================================
// logs.js  -  the admin's Activity Log page
// Shows the audit_log table from the server (GET /api/admin/logs).
// ============================================================

var logs = [];

// Readable names for the actions the server records
var ACTION_NAMES = {
  login: "Logged in",
  login_failed: "Failed login",
  password_changed: "Changed own password",
  lecturer_added: "Added lecturer",
  lecturer_updated: "Edited lecturer",
  lecturer_deleted: "Deleted lecturer",
  student_added: "Added student",
  student_updated: "Edited student",
  student_deleted: "Deleted student",
  course_added: "Added course",
  course_updated: "Changed course",
  course_deleted: "Deleted course",
  student_enrolled: "Added student to course",
  student_removed: "Removed student from course",
  attendance_saved: "Saved attendance",
  attendance_updated: "Changed attendance",
  attendance_deleted: "Deleted a class",
  settings_changed: "Changed settings",
  backup_downloaded: "Downloaded backup",
  backup_restored: "Restored backup",
  sample_loaded: "Loaded sample school",
  data_reset: "Deleted all data"
};

async function loadLogs() {
  try {
    var answer = await api("GET", "/api/admin/logs?limit=" + document.getElementById("logLimit").value);
    logs = answer.logs;
    renderLogs();
  } catch (error) {
    showMessage("logMessage", error.message, false);
  }
}

function renderLogs() {
  var search = document.getElementById("logSearch").value.trim().toLowerCase();
  var html = "<table><tr><th>When</th><th>User</th><th>Role</th><th>Action</th><th>Details</th></tr>";
  var shown = 0;

  for (var i = 0; i < logs.length; i++) {
    var entry = logs[i];
    var action = ACTION_NAMES[entry.action] || entry.action;
    var details = entry.details || "";
    var text = ((entry.username || "") + " " + action + " " + details).toLowerCase();
    if (search !== "" && text.indexOf(search) === -1) { continue; }
    shown++;

    var rowClass = (entry.action === "login_failed") ? ' class="at-risk"' : "";
    html += "<tr" + rowClass + "><td>" + escapeHtml(new Date(entry.created_at).toLocaleString()) + "</td>" +
            "<td>" + escapeHtml(entry.username || "-") + "</td>" +
            "<td>" + escapeHtml(entry.role || "-") + "</td>" +
            "<td>" + escapeHtml(action) + "</td>" +
            '<td class="hint">' + escapeHtml(details) + "</td></tr>";
  }

  document.getElementById("logTable").innerHTML = (shown === 0) ? "<p>Nothing to show.</p>" : html + "</table>";
}

document.getElementById("logSearch").addEventListener("input", renderLogs);
document.getElementById("logLimit").addEventListener("change", loadLogs);

startPage("admin", function () {
  loadLogs();
});
