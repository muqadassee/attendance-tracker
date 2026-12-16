// ============================================================
// login.js  -  the code for the login page (index.html)
// The username and password are checked by the SERVER, which
// answers with a secure login cookie if they are right.
// ============================================================

// If someone is already logged in, skip the login page
api("GET", "/api/auth/me")
  .then(function (answer) { window.location.href = homePageFor(answer.user.role); })
  .catch(function () { /* not logged in: stay here */ });

// Get the page elements we need to work with
var loginForm = document.getElementById("loginForm");
var roleSelect = document.getElementById("role");
var usernameLabel = document.getElementById("usernameLabel");
var passwordBox = document.getElementById("password");
var loginMessage = document.getElementById("loginMessage");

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
  passwordBox.type = this.checked ? "text" : "password";
});

// When the form is submitted (button clicked or Enter pressed)
loginForm.addEventListener("submit", async function (event) {
  event.preventDefault();   // stops the page from reloading
  loginMessage.textContent = "";
  var button = loginForm.querySelector("button[type=submit]");

  try {
    var answer = await whileBusy(button, function () {
      return api("POST", "/api/auth/login", {
        role: roleSelect.value,
        username: document.getElementById("username").value.trim(),
        password: passwordBox.value
      });
    });
    window.location.href = homePageFor(answer.user.role);
  } catch (error) {
    loginMessage.textContent = error.message;
  }
});
