import assert from "node:assert/strict";
import test from "node:test";
import { foldable, syntaxTree } from "@codemirror/language";
import { EditorState } from "@codemirror/state";
import { languageExtension, languageLabel } from "../src/lib/languages.ts";

const rainmeterSource = [
  "; Rainmeter skin",
  "[Rainmeter]",
  "Update=1000",
  "Background=#@#Background.png",
  "",
  "[Metadata] ; details",
  "Name=Clock",
  "Author=poiru",
  "[Variables]",
  "FontFace=Segoe UI",
].join("\n");

test("INI files use Rainmeter labels, highlighting, and semicolon comments", () => {
  assert.equal(languageLabel("Rainmeter.ini"), "INI / Rainmeter");
  assert.equal(languageLabel("Includes\\Styles.inc"), "INI / Rainmeter");

  const state = EditorState.create({
    doc: rainmeterSource,
    extensions: languageExtension("Rainmeter.ini"),
  });
  const tokenNames: string[] = [];
  syntaxTree(state).iterate({
    enter(node) {
      tokenNames.push(node.name);
    },
  });

  assert.ok(tokenNames.includes("comment"));
  assert.ok(tokenNames.includes("heading"));
  assert.deepEqual(
    state.languageDataAt("commentTokens", state.doc.line(3).from, 1),
    [{ line: ";" }],
  );
});

test("INI sections fold to the next section", () => {
  const state = EditorState.create({
    doc: rainmeterSource,
    extensions: languageExtension("Rainmeter.ini"),
  });
  const rainmeter = state.doc.line(2);
  const metadata = state.doc.line(6);

  assert.deepEqual(foldable(state, rainmeter.from, rainmeter.to), {
    from: rainmeter.to,
    to: state.doc.line(5).to,
  });
  assert.deepEqual(foldable(state, metadata.from, metadata.to), {
    from: metadata.to,
    to: state.doc.line(8).to,
  });
});

test("INI section folding ignores section headers without a body", () => {
  const state = EditorState.create({
    doc: "[Rainmeter]\n[Metadata]\nName=Clock",
    extensions: languageExtension("Rainmeter.ini"),
  });
  const rainmeter = state.doc.line(1);

  assert.equal(foldable(state, rainmeter.from, rainmeter.to), null);
});
