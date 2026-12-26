const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

const catalogs = {
  "lib/seo/routes.ts": ["title", "fullTitle", "description"],
  "lib/game/gameModes.ts": ["titleKey", "descriptionKey"],
  "components-new/PlayOnlineGuide/index.tsx": ["title", "body"]
};

// Parse actual expressions, including multiline calls, JSX and parameters.
// Runtime keys are not guessed from translated text.
function collectKeys(file, source) {
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  const used = new Set();
  const literals = new Set();
  function record(node) {
    if (!node) return;
    if (ts.isStringLiteralLike(node)) used.add(node.text);
    else if (ts.isConditionalExpression(node)) {
      record(node.whenTrue);
      record(node.whenFalse);
    } else if (
      ts.isBinaryExpression(node) &&
      node.operatorToken.kind === ts.SyntaxKind.BarBarToken
    ) {
      record(node.left);
      record(node.right);
    }
  }
  function visit(node) {
    if (ts.isStringLiteralLike(node)) literals.add(node.text);
    if (
      ts.isCallExpression(node) &&
      ["t", "translate", "i18n.t"].includes(node.expression.getText(tree))
    )
      record(node.arguments[0]);
    if (
      ts.isJsxAttribute(node) &&
      ["i18nKey", "loadingText"].includes(node.name.getText(tree)) &&
      node.initializer
    ) {
      record(
        ts.isJsxExpression(node.initializer)
          ? node.initializer.expression
          : node.initializer
      );
    }
    if (ts.isPropertyAssignment(node)) {
      if (catalogs[file]?.includes(node.name.getText(tree)))
        record(node.initializer);
      if (
        file === "resources/constants.ts" &&
        ts.isVariableDeclaration(node.parent.parent) &&
        node.parent.parent.name.getText(tree) === "RATING"
      )
        record(node.initializer);
    }
    if (file === "lib/game/gameModes.ts" && ts.isReturnStatement(node)) {
      const label = ts.findAncestor(node, ts.isVariableDeclaration);
      if (label?.name.getText(tree) === "getGameModeLabelKey")
        record(node.expression);
    }
    ts.forEachChild(node, visit);
  }
  visit(tree);
  return {used, literals};
}

function placeholders(text) {
  return [...text.matchAll(/{{\s*-?\s*([\w.-]+)(?:\s*,[^}]+)?\s*}}/g)]
    .map((match) => match[1])
    .sort()
    .join(",");
}

function validate(keys, locales) {
  const errors = [];
  const all = new Set([
    ...keys,
    ...Object.values(locales).flatMap(Object.keys)
  ]);
  for (const key of all) {
    // English literal keys also serve as the fallback copy.
    const english = Object.hasOwn(locales.en, key) ? locales.en[key] : key;
    for (const [locale, values] of Object.entries(locales)) {
      if (locale === "en" && !Object.hasOwn(values, key)) continue;
      if (
        !Object.hasOwn(values, key) ||
        typeof values[key] !== "string" ||
        !values[key].trim()
      ) {
        errors.push(locale + " missing " + JSON.stringify(key));
      } else if (
        typeof english === "string" &&
        placeholders(values[key]) !== placeholders(english)
      ) {
        errors.push(locale + " variables differ for " + JSON.stringify(key));
      }
    }
  }
  return errors;
}

function run() {
  const languages = ["en", "es", "pr"];
  const locales = Object.fromEntries(
    languages.map((c) => [
      c,
      JSON.parse(
        fs.readFileSync(
          path.join(__dirname, "i18n", "locales", c, "translation.json"),
          "utf8"
        )
      )
    ])
  );
  const keys = new Set(),
    quoted = new Set();
  function walk(folder) {
    for (const item of fs.readdirSync(path.join(__dirname, folder), {
      withFileTypes: true
    })) {
      if (
        item.name.startsWith(".") ||
        ["node_modules", "tests", "test-results", "playwright-report"].includes(
          item.name
        )
      )
        continue;
      const file = path.posix.join(folder, item.name);
      if (item.isDirectory()) {
        walk(file);
        continue;
      }
      if (!item.isFile() || !file.match(/\.tsx?$/) || file.endsWith(".d.ts"))
        continue;
      const {used, literals} = collectKeys(
        file,
        fs.readFileSync(path.join(__dirname, file), "utf8")
      );
      for (const key of used) keys.add(key);
      for (const text of literals) quoted.add(text);
    }
  }
  walk("");
  const errors = validate(keys, locales);
  for (const message of errors) console.error(message);
  if (process.argv.includes("--unused")) {
    const review = Object.keys(locales.es).filter((key) => !quoted.has(key));
    console.log("Review these keys for dynamic usage before removal", review);
  }
  console.log(
    keys.size + " translation keys in code, " + errors.length + " errors."
  );
  if (errors.length) process.exitCode = 1;
}

if (require.main === module) run();
module.exports = {collectKeys, validate};
