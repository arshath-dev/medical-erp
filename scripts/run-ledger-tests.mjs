/**
 * Runs the ledger accounting tests.
 *
 * The domain and utility modules are pure (no Firestore, no React), so they
 * are bundled with the esbuild that ships inside Vite and executed directly
 * in Node — no test framework, and nothing to install.
 *
 *   npm test
 */
import { build } from "esbuild";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const outDir = mkdtempSync(join(tmpdir(), "ledger-tests-"));

try {
  const bundlePath = join(outDir, "suite.mjs");
  await build({
    entryPoints: [join(root, "src/app/domain/__tests__/ledger.test.ts")],
    bundle: true,
    format: "esm",
    platform: "node",
    outfile: bundlePath,
    logLevel: "error",
  });

  const { run } = await import(pathToFileURL(bundlePath).href);
  const failures = run();
  process.exit(failures === 0 ? 0 : 1);
} finally {
  rmSync(outDir, { recursive: true, force: true });
}
