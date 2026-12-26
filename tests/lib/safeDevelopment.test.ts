import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {existsSync, readFileSync} from "node:fs";
import test from "node:test";

test("development starts clean and cannot remove or download a production backup", () => {
  const manifest = JSON.parse(readFileSync("package.json", "utf8"));
  assert.match(manifest.scripts.emulators, /--project demo-/);
  assert.doesNotMatch(manifest.scripts.emulators, /--import/);
  assert.doesNotMatch(
    JSON.stringify(manifest.scripts),
    /gsutil|gcloud firestore export/
  );
  assert.ok(
    JSON.parse(readFileSync("firebase.json", "utf8")).hosting.ignore.includes(
      "backups/**"
    )
  );
  assert.match(readFileSync(".vercelignore", "utf8"), /^backups\//m);
  if (existsSync(".git")) {
    const tracked = execFileSync(
      "git",
      ["ls-files", "--", "backups", "firebase-export-*"],
      {encoding: "utf8"}
    );
    assert.equal(
      tracked,
      "",
      "Firebase exports must stay out of source control"
    );
    execFileSync("git", [
      "check-ignore",
      "-q",
      "backups/local.export_metadata"
    ]);
  }
});
