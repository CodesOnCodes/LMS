try { process.loadEnvFile(".env"); } catch { /* CI sets the variables itself */ }
const url = process.env.TEST_DATABASE_URL;
if (!url || !new URL(url).pathname.endsWith("_test")) throw new Error("TEST_DATABASE_URL must name a database ending in _test, because tests wipe it.");
process.env.DATABASE_URL = url;
