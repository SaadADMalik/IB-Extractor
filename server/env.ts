import { existsSync, readFileSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { parseEnv } from "node:util";

// Local developers may have a different Gemini account configured globally.
if (existsSync(".env")) {
  loadEnvFile(".env");
  if (process.env.NODE_ENV !== "production" && process.env.NODE_ENV !== "test") {
    const key = parseEnv(readFileSync(".env", "utf8")).GEMINI_API_KEY;
    if (key) process.env.GEMINI_API_KEY = key;
  }
}
