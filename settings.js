// ============================================================
// settings.js  -  the admin's Settings page
// Parts: attendance rules, backup/restore, sample data, reset
// ============================================================

requireLogin("admin");
drawHeader();
var data = loadData();

// Show the saved rules in the form
document.getElementById("passMark").value = data.settings.passMark;
document.getElementById("lateWeight").value = String(data.settings.lateWeight);

function showMessage(id, text, good) {
  var box = document.getElementById(id);
  box.className = good ? "message good" : "message bad";
  box.textContent = text;
}

// ---------- Attendance rules ----------
document.getElementById("rulesForm").addEventListener("submit", function (event) {
  event.preventDefault();
  data.settings.passMark = Number(document.getElementById("passMark").value);
  data.settings.lateWeight = Number(document.getElementById("lateWeight").value);
  saveData(data);
  showMessage("rulesMessage", "Rules saved. All reports now use these values.", true);
});

// ---------- Backup ----------
document.getElementById("backupBtn").addEventListener("click", function () {
  downloadFile("attendance_backup.json", JSON.stringify(data, null, 2), "application/json");
  showMessage("backupMessage", "Backup downloaded.", true);
});

// ---------- Restore ----------
// A FileReader reads the chosen file as text. When it finishes (onload), we use the text.
document.getElementById("restoreFile").addEventListener("change", function () {
  var file = this.files[0];
  if (!file) { return; }

  var reader = new FileReader();
  reader.onload = function () {
    try {
      var loaded = JSON.parse(reader.result);
      // a simple check that this really is one of our backup files
      if (!loaded.courses || !loaded.students) {
        showMessage("backupMessage", "That file is not a valid backup.", false);
        return;
      }
      if (!confirm("This will REPLACE all current data with the backup. Continue?")) { return; }
      saveData(loaded);
      showMessage("backupMessage", "Backup restored.", true);
      data = loadData();
      document.getElementById("passMark").value = data.settings.passMark;
      document.getElementById("lateWeight").value = String(data.settings.lateWeight);
    } catch (error) {
      showMessage("backupMessage", "Could not read that file.", false);
    }
  };
  reader.readAsText(file);
});

// ---------- Sample data and reset ----------
document.getElementById("sampleBtn").addEventListener("click", function () {
  if (!confirm("This will REPLACE all saved lecturers, students and courses with sample data. Continue?")) { return; }
  loadSampleData();
  data = loadData();
  showMessage("dangerMessage", "Sample school loaded.", true);
});

document.getElementById("resetBtn").addEventListener("click", function () {
  if (!confirm("Delete ALL data? This cannot be undone (download a backup first!).")) { return; }
  localStorage.removeItem(DATA_KEY);
  data = loadData();
  showMessage("dangerMessage", "Everything was deleted. Only the default lecturer (lecturer / 1234) remains.", true);
});
