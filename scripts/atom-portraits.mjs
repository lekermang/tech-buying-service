// Dry run by default. Rewrite only unambiguous, non-interactive JSX image nodes.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

export function migrate(filename, code) {
  const src = ts.createSourceFile(filename, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  if (src.parseDiagnostics.length) throw Error("JSX: " + filename);
  const changes = [],
    review = [];
  const attr = (node, name) =>
    node.attributes.properties.find((x) => ts.isJsxAttribute(x) && x.name.getText(src) === name);
  function nested(node) {
    for (let p = node.parent; p; p = p.parent) {
      if (!ts.isJsxElement(p)) continue;
      const e = p.openingElement;
      if (e.tagName.getText(src) === "AtomPortrait") return "done";
      if (
        /^(?:button|label|picture|a|link|dialog|[a-z]*button|[a-z]*link)$/i.test(e.tagName.getText(src)) ||
        attr(e, "onClick") ||
        attr(e, "role")
      )
        return "review";
    }
    return "ok";
  }
  function visit(n) {
    if (ts.isJsxSelfClosingElement(n) && n.tagName.getText(src) === "img") {
      const alt = attr(n, "alt")?.initializer;
      const text = alt && ts.isStringLiteral(alt) ? alt.text.trim() : "";
      const marked = attr(n, "data-atom-portrait");
      const found = /(?:^|\s)(?:атом|atom)(?:$|[\s—-])/iu.test(text) || marked;
      const placement = nested(n);
      if (!found || placement === "done" || attr(n, "data-atom-skip")) return;
      const dynamic = n.attributes.properties.some(
        (a) =>
          !ts.isJsxAttribute(a) ||
          !["src", "alt", "className", "decoding", "loading", "data-atom-portrait"].includes(
            a.name.getText(src),
          ),
      );
      const cls = attr(n, "className")?.initializer;
      if (
        placement === "review" ||
        dynamic ||
        (cls && !ts.isStringLiteral(cls)) ||
        (!marked && !/^(?:атом|atom)$/iu.test(text)) ||
        /\bpointer-events-none\b/.test(cls?.text || "")
      ) {
        review.push(src.getLineAndCharacterOfPosition(n.getStart(src)).line + 1);
        return;
      }
      const size = marked?.initializer?.getText(src).replace(/['"]/g, "") === "hero" ? "hero" : "inline";
      const classes = cls ? " className=" + cls.getText(src) : "";
      changes.push({
        start: n.getStart(src),
        end: n.end,
        value: '<AtomPortrait size="' + size + '"' + classes + ">" + n.getText(src) + "</AtomPortrait>",
      });
    }
    ts.forEachChild(n, visit);
  }
  visit(src);
  if (changes.length) {
    for (const edit of changes.reverse())
      code = code.slice(0, edit.start) + edit.value + code.slice(edit.end);
    if (!/import\s*\{\s*AtomPortrait\s*\}\s*from/.test(code)) {
      const at = code.match(/^\s*['"]use client['"];?\s*/)?.[0].length ?? 0;
      code = code.slice(0, at) + 'import { AtomPortrait } from "@/atom/Orb";\n' + code.slice(at);
    }
  }
  return { code, count: changes.length, review };
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const apply = process.argv.includes("--apply");
  let total = 0;
  function walk(folder) {
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
      const name = path.join(folder, entry.name);
      if (entry.isDirectory() && name !== path.join("src", "atom")) walk(name);
      if (!entry.isFile() || !/\.[jt]sx$/.test(name)) continue;
      const code = fs.readFileSync(name, "utf8");
      if (!/(?:атом|atom)/iu.test(code)) continue;
      const result = migrate(name, code);
      if (result.review.length) console.log("Проверить вручную", name, result.review);
      if (!result.count) continue;
      if (apply) fs.writeFileSync(name, result.code);
      total += result.count;
      console.log(name, result.count);
    }
  }
  walk("src");
  console.log(apply ? "Обновлено" : "Готово к замене", total);
}
