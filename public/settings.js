// ============================================================
// settings.js  -  the admin's Settings page
// Parts: attendance rules, backup/restore, sample data, reset
// ============================================================

function showRules(settings) {
  document.getElementById("passMark").value = settings.passMark;
  document.getElementById("lateWeight").value = String(settings.lateWeight);
}

// ---------- Attendance rules ----------
document.getElementById("rulesForm").addEventListener("submit", async function (event) {
  event.preventDefault();
  try {
    await whileBusy(this.querySelector("button"), function () {
      return api("PUT", "/api/settings", {
        passMark: Number(document.getElementById("passMark").value),
        lateWeight: Number(document.getElementById("lateWeight").value)
      });
    });
    showMessage("rulesMessage", "Rules saved. All reports now use these values.", true);
  } catch (error) {
    showMessage("rulesMessage", error.message, false);
  }
});

// ---------- Backup ----------
document.getElementById("backupBtn").addEventListener("click", async function () {
  try {
    var backup = await whileBusy(this, function () { return api("GET", "/api/admin/backup"); });
    downloadFile("attendance_backup.json", JSON.stringify(backup, null, 2), "application/json");
    showMessage("backupMessage", "Backup downloaded. Passwords in it are stored as secure hashes.", true);
  } catch (error) {
    showMessage("backupMessage", error.message, false);
  }
});

// ---------- Restore ----------
// A FileReader reads the chosen file as text. When it finishes (onload), we send it to the server.
// Backups from Version 2 (the browser-only version) work too.
document.getElementById("restoreFile").addEventListener("change", function () {
  var input = this;
  var file = input.files[0];
  if (!file) { return; }

  var reader = new FileReader();
  reader.onload = async function () {
    var loaded;
    try {
      loaded = JSON.parse(reader.result);
    } catch (error) {
      showMessage("backupMessage", "Could not read that file.", false);
      input.value = "";
      return;
    }
    if (!loaded.courses || !loaded.students) {
      showMessage("backupMessage", "That file is not a valid backup.", false);
      input.value = "";
      return;
    }
    if (!confirm("This will REPLACE all current data with the backup. Continue?")) { input.value = ""; return; }

    try {
      await api("POST", "/api/admin/restore", loaded);
      showMessage("backupMessage", "Backup restored.", true);
      showRules((await loadData()).settings);
    } catch (error) {
      showMessage("backupMessage", error.message, false);
    }
    input.value = "";
  };
  reader.readAsText(file);
});

// ---------- Sample data and reset ----------
document.getElementById("sampleBtn").addEventListener("click", async function () {
  if (!confirm("This will REPLACE all saved lecturers, students and courses with sample data. Continue?")) { return; }
  try {
    await whileBusy(this, function () { return api("POST", "/api/admin/sample"); });
    showMessage("dangerMessage", "Sample school loaded. Lecturers: lecturer / 1234 and lecturer2 / 1234. Students: S001-S008 / 1234.", true);
  } catch (error) {
    showMessage("dangerMessage", error.message, false);
  }
});

document.getElementById("resetBtn").addEventListener("click", async function () {
  if (!confirm("Delete ALL data? This cannot be undone (download a backup first!).")) { return; }
  try {
    await whileBusy(this, function () { return api("POST", "/api/admin/reset"); });
    showMessage("dangerMessage", "Everything was deleted. Only the admin account remains.", true);
  } catch (error) {
    showMessage("dangerMessage", error.message, false);
  }
});

// ---------- START THE PAGE ----------
startPage("admin", function (user, data) {
  showRules(data.settings);
});
