import fs from "node:fs";
import { createRequire, registerHooks } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

// Load .env.local for CLI scripts (does not overwrite already-exported env vars)
const envLocalPath = path.resolve(process.cwd(), ".env.local");
if (fs.existsSync(envLocalPath) && typeof process.loadEnvFile === "function") {
  process.loadEnvFile(envLocalPath);
}

const require = createRequire(import.meta.url);
const serverOnlyPath = require.resolve("server-only");
const emptyPath = path.resolve(
  import.meta.dirname,
  "../../node_modules/server-only/empty.js"
);
const emptyUrl = pathToFileURL(emptyPath).href;

require.cache[serverOnlyPath] = {
  id: serverOnlyPath,
  filename: serverOnlyPath,
  loaded: true,
  exports: {},
};

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "server-only") {
      return { url: emptyUrl, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});
