// Tests for compatibility.html - the list of controllers: each board's pieces agree with each other, and the rest of the site
// points at it.
//   node tests/compatibility_test.js
"use strict";
var assert = require("assert");
var fs = require("fs");
var path = require("path");
var SITE = path.join(__dirname, "..");
var read = function (name) { return fs.readFileSync(path.join(SITE, name), "utf8"); };

var passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log("  ok    " + name); }
  catch (e) { failed++; console.log("  FAIL  " + name + "\n        " + (e && e.message)); }
}

var page = read("compatibility.html");
var WORDS = { works: ["live", "Works"], try: ["try", "Ready to test"], map: ["map", "Yours to map"] };

// The boards, as the page has them: [{ group, id, status, name, pill: [class, words], kind, parts: [[state, name]], text }]
var groups = page.split(/<h2 class="boards-head">/).slice(1);
var boards = [];
groups.forEach(function (g) {
  var group = g.slice(0, g.indexOf("<"));
  (g.match(/<article class="board[\s\S]*?<\/article>/g) || []).forEach(function (a) {
    var pill = /<span class="pill ([a-z]+)">([^<]*)<\/span>/.exec(a) || [];
    boards.push({
      group: group,
      id: (/ id="([^"]*)"/.exec(a) || [])[1],
      status: (/data-status="([^"]*)"/.exec(a) || [])[1],
      name: (/<h3>([^<]*)<\/h3>/.exec(a) || [])[1],
      pill: [pill[1], pill[2]],
      kind: (/<p class="board-kind">([\s\S]*?)<\/p>/.exec(a) || [])[1],
      parts: (a.match(/<li class="[a-z]+">[^<]*<\/li>/g) || []).map(function (li) { return /class="([a-z]+)">([^<]*)</.exec(li).slice(1, 3); }),
      items: (a.match(/<li\b/g) || []).length,
      text: a
    });
  });
});

test("the list is there: the boards Animus has a profile for, and any other", function () {
  var names = boards.map(function (b) { return b.name; });
  ["Numark NS4FX", "Pioneer DJ DDJ-400", "Pioneer DJ DDJ-FLX4", "Pioneer DJ DDJ-FLX10", "Pioneer DJ XDJ-RX3", "Any other MIDI controller"]
    .forEach(function (n) { assert.ok(names.indexOf(n) >= 0, n + " isn't on it: " + names.join(", ")); });
});

test("every board has a name, a link of its own, a status, what it is, and what works", function () {
  var ids = {};
  boards.forEach(function (b) {
    assert.ok(b.id && !ids[b.id], b.name + ": its id is missing or another's: " + b.id);
    ids[b.id] = true;
    assert.ok(WORDS[b.status], b.name + ": no such status: " + b.status);
    assert.ok(b.kind && b.parts.length >= 2, b.name + ": what it is, and at least two parts");
    assert.strictEqual(b.parts.length, b.items, b.name + ": a part with no state");
    b.parts.forEach(function (p) { assert.ok(["ok", "try", "no"].indexOf(p[0]) >= 0, b.name + ": " + p[1] + " is " + p[0]); });
  });
});

test("its pill says what its status is", function () {
  boards.forEach(function (b) { assert.deepStrictEqual(b.pill, WORDS[b.status], b.name); });
});

test("nothing on a board nobody has played says it works - and something does on one that does", function () {
  boards.forEach(function (b) {
    var ok = b.parts.filter(function (p) { return p[0] === "ok"; }).length;
    if (b.status === "try") assert.strictEqual(ok, 0, b.name);
    if (b.status === "works") assert.ok(ok > 0, b.name);
  });
});

test("in each group the ones that work come first, then the ones to test, then the ones to map", function () {
  var order = ["works", "try", "map"], last = {};
  boards.forEach(function (b) {
    var n = order.indexOf(b.status);
    assert.ok(n >= (last[b.group] || 0), b.name + " is below a board that has got less far");
    last[b.group] = n;
  });
});

test("the version at the top is no older than any on the list", function () {
  var top = /As of <b>Animus V(\d+\.\d+\.\d+)<\/b>, \d{1,2} [A-Z][a-z]+ \d{4}/.exec(page);
  assert.ok(top, "the line at the top: As of <b>Animus V0.2.026</b>, 17 December 2026");
  var value = function (v) { return v.split(".").reduce(function (sum, n) { return sum * 1000 + parseInt(n, 10); }, 0); };
  (page.match(/V\d+\.\d+\.\d+/g) || []).forEach(function (v) { assert.ok(value(v.slice(1)) <= value(top[1]), v + " is newer than " + top[1]); });
});

test("every page's menu and footer lead to it", function () {
  fs.readdirSync(SITE).filter(function (f) { return /\.html$/.test(f); }).forEach(function (f) {
    var t = read(f);
    var menu = t.slice(t.indexOf('<nav class="nav"'), t.indexOf("</nav>"));
    var foot = t.slice(t.indexOf('<nav aria-label="Footer">'));
    assert.ok(menu.indexOf('href="compatibility.html"') > 0 && foot.indexOf('href="compatibility.html"') > 0, f);
  });
});

test("the Engine Pro page names every controller the list says Animus knows", function () {
  var pro = read("pro.html");
  boards.filter(function (b) { return b.group === "DJ controllers" && b.status !== "map"; }).forEach(function (b) {
    var model = b.name.split(" ").pop();
    assert.ok(pro.indexOf(model) > 0, model + " isn't on pro.html");
  });
});

console.log("\n  " + passed + " passed, " + failed + " failed (" + boards.length + " on the list)\n");
process.exit(failed ? 1 : 0);
