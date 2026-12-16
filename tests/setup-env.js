// Runs before every test file: quiet logs and a fixed secret.
process.env.NODE_ENV = "test";
process.env.REQUEST_LOGS = "false";
process.env.JWT_SECRET = "test-secret";
