// Tests for assets/js/midi.js - how the controller capture names MIDI messages, reads a controller's identity reply and writes
// the file a tester sends in: the app's controller database entry and a first draft of the board's profile.
//                                    node tests/midi_test.js
"use strict";
var assert = require("assert");
var path = require("path");
var M = require(path.join(__dirname, "..", "assets", "js", "midi.js"));

var passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log("  ok    " + name); }
  catch (e) { failed++; console.log("  FAIL  " + name + "\n        " + (e && e.message)); }
}

// Identity replies laid out as the MIDI spec has them: F0 7E <device> 06 02 <maker ID> <family 2> <model 2> <revision 4> F7.
var oneByteId = [0xF0, 0x7E, 0x00, 0x06, 0x02, 0x47, 0x25, 0x00, 0x19, 0x00, 0x01, 0x02, 0x03, 0x04, 0xF7];
var threeByteId = [0xF0, 0x7E, 0x7F, 0x06, 0x02, 0x00, 0x20, 0x7F, 0x7F, 0x01, 0x02, 0x00, 0x00, 0x00, 0x01, 0x00, 0xF7];

test("hex: upper case, two digits, space-separated", function () {
  assert.strictEqual(M.hex([0, 15, 16, 127, 255]), "00 0F 10 7F FF");
  assert.strictEqual(M.hex([]), "");
});

test("the question asked is the Universal Device Inquiry", function () {
  assert.strictEqual(M.hex(M.IDENTITY_REQUEST), "F0 7E 7F 06 01 F7");
});

test("describe: notes - and a note-on at velocity 0 is a release", function () {
  var on = M.describe([0x91, 60, 100]);
  assert.deepStrictEqual([on.kind, on.channel, on.number, on.value], ["note", 2, 60, 100]);
  assert.strictEqual(M.describe([0x91, 60, 0]).value, 0);
  assert.ok(/Note off/.test(M.describe([0x91, 60, 0]).text));
  assert.ok(/Note off/.test(M.describe([0x81, 60, 64]).text));
});

test("describe: CC, pitch bend (14-bit, low byte first), program, pressure", function () {
  var cc = M.describe([0xB0, 7, 127]);
  assert.deepStrictEqual([cc.kind, cc.channel, cc.number, cc.value], ["cc", 1, 7, 127]);
  assert.strictEqual(M.describe([0xE0, 0x00, 0x40]).value, 8192);
  assert.strictEqual(M.describe([0xE0, 0x7F, 0x7F]).value, 16383);
  assert.deepStrictEqual([M.describe([0xCF, 5]).kind, M.describe([0xCF, 5]).channel], ["program", 16]);
  assert.strictEqual(M.describe([0xD3, 90]).value, 90);
});

test("describe: SysEx and real-time messages", function () {
  assert.strictEqual(M.describe(M.IDENTITY_REQUEST).kind, "sysex");
  assert.strictEqual(M.describe([0xF8]).text, "Clock");
  assert.strictEqual(M.describe([0xFE]).kind, "realtime");
});

test("controlKey: a note's press and release are one control, channels apart", function () {
  assert.strictEqual(M.controlKey([0x90, 11, 127]), M.controlKey([0x80, 11, 0]));
  assert.strictEqual(M.controlKey([0x90, 11, 127]), M.controlKey([0x90, 11, 0]));
  assert.notStrictEqual(M.controlKey([0x90, 11, 127]), M.controlKey([0x91, 11, 127]));
  assert.strictEqual(M.controlKey([0xB2, 33, 65]), "cc:3:33");
});

test("parseIdentity: a one-byte maker ID", function () {
  var id = M.parseIdentity(oneByteId);
  assert.strictEqual(id.manufacturer, "47");
  assert.deepStrictEqual([id.family, id.familyNumber], ["25 00", 0x25]);
  assert.deepStrictEqual([id.member, id.memberNumber], ["19 00", 0x19]);
  assert.strictEqual(id.revision, "01 02 03 04");
  assert.strictEqual(id.device, 0);
  assert.strictEqual(id.raw, M.hex(oneByteId));
});

test("parseIdentity: a three-byte maker ID, written as the controller database writes it", function () {
  var id = M.parseIdentity(threeByteId);
  assert.strictEqual(id.manufacturer, "00 20 7F");
  assert.strictEqual(id.familyNumber, 0x7F | (0x01 << 7));
  assert.strictEqual(id.member, "02 00");
  assert.strictEqual(id.revision, "00 00 01 00");
});

test("parseIdentity: anything that isn't a whole reply is turned away", function () {
  assert.strictEqual(M.parseIdentity(M.IDENTITY_REQUEST), null);                       // the question, not an answer
  assert.strictEqual(M.parseIdentity(null), null);
  assert.strictEqual(M.parseIdentity([0x90, 1, 2]), null);
  assert.strictEqual(M.parseIdentity(oneByteId.slice(0, -1)), null);                   // cut short
  var noEnd = oneByteId.slice(); noEnd[noEnd.length - 1] = 0x00;
  assert.strictEqual(M.parseIdentity(noEnd), null);                                    // no F7
  var inquiry = oneByteId.slice(); inquiry[4] = 0x01;
  assert.strictEqual(M.parseIdentity(inquiry), null);                                  // 06 01 is the inquiry itself
  assert.strictEqual(M.parseIdentity(threeByteId.slice(0, 15).concat([0xF7])), null);  // a three-byte ID, too short for the rest
});

test("summarise: by control, with its labels, value range and count; clock ignored", function () {
  var s = M.summarise([
    { t: 0, label: "Left PLAY", bytes: [0x90, 11, 127] },
    { t: 5, label: "Left PLAY", bytes: [0x90, 11, 0] },
    { t: 6, label: "", bytes: [0xF8] },
    { t: 9, label: "Left volume", bytes: [0xB0, 19, 0] },
    { t: 10, label: "Left volume", bytes: [0xB0, 19, 127] },
    { t: 11, label: "Left PLAY again", bytes: [0x90, 11, 127] },
    { t: 12, label: "", bytes: [0xF0, 0x00, 0x20, 0x7F, 0x01, 0xF7] }
  ]);
  assert.deepStrictEqual(s.map(function (c) { return c.control; }), ["note:1:11", "cc:1:19", "sysex"]);
  assert.strictEqual(s[0].count, 3);
  assert.deepStrictEqual(s[0].labels, ["Left PLAY", "Left PLAY again"]);
  assert.deepStrictEqual([s[0].min, s[0].max, s[0].status, s[0].first], [0, 127, "90", "90 0B 7F"]);
  assert.strictEqual(s[1].status, "B0");
  assert.strictEqual(s[2].status, "F0");
});

test("suggestProfile: the controller database's version 3 shape, the port name tidied", function () {
  var p = M.suggestProfile("DDJ-400 MIDI 1", "Pioneer DJ", M.parseIdentity(threeByteId), "2026-11-25T12:00:00.000Z");
  assert.deepStrictEqual([p.id, p.name, p.vendor, p.protocol, p.confidence], ["ddj-400", "DDJ-400", "Pioneer DJ", "midi", "probable"]);
  assert.deepStrictEqual(p.match.namePatterns, ["ddj-400"]);
  assert.strictEqual(p.match.sysexManufacturer, "00 20 7F");
  assert.deepStrictEqual(p.activation, { mode: "plug-and-play", driverRequiredOnWindows: false, initSysex: [], userSetupHint: null });
  assert.strictEqual(M.suggestProfile("Numark NS4FX", "", null, "x").id, "numark-ns4fx");    // the database's own id for it
  assert.strictEqual(M.suggestProfile("Numark NS4FX", "", null, "x").match.sysexManufacturer, null);   // as the database has an unknown maker
  assert.strictEqual(M.suggestProfile("", "", null, "x").name, "Unknown controller");
  assert.strictEqual(M.suggestProfile("", "", null, "x").id, "unknown-controller");
});

test("suggestProfile: the identity reply's family and member go where the app matches them (match.family / match.member)", function () {
  // core/AnimusDeviceCore.h reads a profile's family and member from its "match" - the first shape put them beside it, where the
  // app never looked, so a tester's capture could only ever be matched by name.
  var p = M.suggestProfile("DDJ-400", "", M.parseIdentity(oneByteId), "x");
  assert.deepStrictEqual([p.match.sysexManufacturer, p.match.family, p.match.member], ["47", "25 00", "19 00"]);
  assert.strictEqual(p.identity, undefined);
  assert.ok(p.notes.indexOf(M.hex(oneByteId)) >= 0);                                     // the whole reply, for the developer
  var none = M.suggestProfile("DDJ-400", "", null, "x");
  assert.ok(!("family" in none.match) && !("member" in none.match));                      // no reply: nothing to match exactly
  assert.ok(/did not answer/.test(none.notes));
});

test("suggestProfile: nothing a profile line would cut short - a # or a comma in a port name", function () {
  var p = M.suggestProfile("Deck #1, Left MIDI 2", "", null, "x");
  assert.strictEqual(p.name, "Deck 1 Left");
  assert.deepStrictEqual(p.match.namePatterns, ["deck 1 left"]);
});

test("readingOf: an encoder at rest on 64, a two's-complement one, a fader - and too little to tell", function () {
  assert.strictEqual(M.readingOf([63, 65, 62, 66, 61]), "relative");
  assert.strictEqual(M.readingOf([65, 66, 67]), "relative");                    // turned one way only
  assert.strictEqual(M.readingOf([1, 127, 2, 126]), "twos");
  assert.strictEqual(M.readingOf([0, 17, 40, 64, 90, 127]), "");                // a fader, end to end
  assert.strictEqual(M.readingOf([0, 127, 1]), "");                             // a crossfader slammed: 0 is a fader's end, never a turn
  assert.strictEqual(M.readingOf([64, 64, 64]), "");
  assert.strictEqual(M.readingOf([63, 65]), "relative");                        // turned slowly, both ways
  assert.strictEqual(M.readingOf([127, 1]), "twos");
  assert.strictEqual(M.readingOf([65]), "");                                    // one value says nothing
  assert.strictEqual(M.readingOf([0, 127]), "");                                // a button sent as a CC
  assert.strictEqual(M.readingOf(undefined), "");
});

// A DDJ-style capture: buttons, a 14-bit fader (MSB 13, LSB 33), a relative jog, pads, a pitch bend and an unnamed button.
function ddjCapture() {
  var ev = [], t = 0;
  function e(label, bytes) { ev.push({ t: t++, label: label, bytes: bytes }); }
  e("Left deck PLAY", [0x90, 0x0B, 0x7F]); e("Left deck PLAY", [0x90, 0x0B, 0x00]);
  e("Left deck PLAY + shift", [0x90, 0x47, 0x7F]);
  [0, 30, 64, 100, 127].forEach(function (v) { e("Left channel fader", [0xB0, 0x13, v]); e("Left channel fader", [0xB0, 0x33, v ? 5 : 0]); });
  [65, 66, 63, 62, 65].forEach(function (v) { e("Left jog, on top", [0xB0, 0x22, v]); });
  for (var k = 0; k < 8; k++) e("Left pad " + (k + 1), [0x97, k, 0x7F]);
  e("Right tempo", [0xE1, 0x00, 0x40]);
  e("", [0x91, 0x0C, 0x7F]);
  e("Left deck\nCUE", [0x90, 0x0C, 0x7F]);
  return ev;
}

test("draftBoardProfile: a line for every control, in the profile's own terms, each free with the tester's name for it", function () {
  var id = M.parseIdentity(threeByteId);
  var controls = M.summarise(ddjCapture());
  var lines = M.draftBoardProfile(controls, M.suggestProfile("DDJ-400", "", id, "x"), id, "2026-12-12T10:00:00.000Z");
  function line(re) { return lines.filter(function (l) { return re.test(l); }); }
  assert.deepStrictEqual(line(/^board /), ["board   DDJ-400"]);
  assert.deepStrictEqual(line(/^names /), ["names   ddj-400"]);
  assert.strictEqual(line(/^decks\s+2\s+#/).length, 1);
  assert.strictEqual(line(/^# Its answer.*maker 00 20 7F, family 7F 01, member 02 00/).length, 1);
  assert.ok(/^note\s+1\s+0B\s+free\s+# Left deck PLAY$/.test(line(/ 0B /)[0]));                 // channel from 1, number in hex
  assert.ok(/^note\s+1\s+47\s+free\s+# Left deck PLAY \+ shift$/.test(line(/ 47 /)[0]));
  assert.ok(/^cc\s+1\s+13\s+free\s+# Left channel fader$/.test(line(/ 13 /)[0]));               // a fader: no reading
  assert.ok(/^cc\s+1\s+33\s+ignore\s+# Left channel fader - the fine half of CC 13/.test(line(/ 33 /)[0]));
  assert.ok(/^cc\s+1\s+22\s+free relative\s+# Left jog, on top - an encoder resting at 64$/.test(line(/ 22 /)[0]));
  assert.strictEqual(line(/^note\s+8\s+0[0-7]\s+free\s+# Left pad [1-8]$/).length, 8);
  assert.ok(/^note\s+2\s+0C\s+free\s+# \(not named\)$/.test(line(/^note\s+2\s+0C/)[0]));
  assert.ok(/^note\s+1\s+0C\s+free\s+# Left deck CUE$/.test(line(/^note\s+1\s+0C/)[0]));      // a label's line break is a space
  assert.strictEqual(line(/^# pitch bend on channel 2 - Right tempo: a profile has no line for pitch bend yet$/).length, 1);
  // The order the tester touched them in, and the columns lined up.
  var rows = line(/^(note|cc) /);
  assert.strictEqual(rows.length, 15);
  assert.ok(rows[0].indexOf(" 0B ") > 0 && rows[1].indexOf(" 47 ") > 0);
  var hash = rows.map(function (r) { return r.indexOf("#"); });
  assert.ok(hash.every(function (h) { return h === hash[0]; }), "the notes start in one column");
});

test("draftBoardProfile: nothing recorded, no answer - still a profile the app reads, saying so", function () {
  var lines = M.draftBoardProfile([], M.suggestProfile("", "", null, "x"), null, "x");
  assert.ok(lines.indexOf("board   Unknown controller") >= 0);
  assert.ok(lines.some(function (l) { return /did not answer/.test(l); }));
  assert.ok(lines.some(function (l) { return /Nothing was recorded/.test(l); }));
  assert.ok(lines.every(function (l) { return l.indexOf("\n") < 0; }));
});

test("buildCapture: the file a tester sends in", function () {
  var events = [];
  for (var k = 0; k < 5003; k++) events.push({ t: k * 1.4, label: "Left jog", bytes: [0xB0, 6, k % 2 ? 1 : 127] });
  for (var j = 0; j < 60; j++) events.push({ t: 8000 + j, label: "", bytes: [0xF0, 0x7E, 0x00, j, 0xF7] });
  var port = { name: "DDJ-400 MIDI 1", manufacturer: "Pioneer DJ", version: "" };
  var c = M.buildCapture({ when: "2026-11-25T12:00:00.000Z", userAgent: "test", input: port, output: port,
                           identityBytes: threeByteId, events: events });
  assert.deepStrictEqual([c.format, c.version, c.captured], ["animus-controller-capture", 2, "2026-11-25T12:00:00.000Z"]);
  assert.strictEqual(c.controller.answeredInquiry, true);
  assert.strictEqual(c.controller.identityRaw, M.hex(threeByteId));
  assert.strictEqual(c.controller.input.name, "DDJ-400 MIDI 1");          // what the feedback page shows
  assert.strictEqual(c.events.length, 5000);
  assert.strictEqual(c.truncated, true);
  assert.deepStrictEqual(c.events[1], { t: 1, label: "Left jog", bytes: "B0 06 01" });   // whole milliseconds, hex bytes
  assert.strictEqual(c.sysexSeen.length, 50);
  assert.strictEqual(c.controls[0].count, 5003);                           // the summary counts all of it, past the cap
  assert.strictEqual(c.suggestedProfile.id, "ddj-400");
  assert.strictEqual(c.suggestedProfile.match.family, "7F 01");
  assert.ok(Array.isArray(c.boardProfile) && c.boardProfile.indexOf("board   DDJ-400") >= 0);
  assert.ok(c.boardProfile.some(function (l) { return /^cc\s+1\s+06\s+free twos\s+# Left jog - an encoder: 1 up, 127 down$/.test(l); }));
  assert.deepStrictEqual(c.controls[0].values, [127, 1]);                  // a CC's values, once each

  var empty = M.buildCapture({ when: "x", userAgent: "", input: null, output: null, identityBytes: null, events: [] });
  assert.deepStrictEqual([empty.controller.answeredInquiry, empty.truncated, empty.sysexSeen.length, empty.controls.length],
                         [false, false, 0, 0]);
  assert.strictEqual(empty.suggestedProfile.name, "Unknown controller");
  assert.ok(empty.boardProfile.some(function (l) { return /Nothing was recorded/.test(l); }));
});

// ---- the upload ----------------------------------------------------------------------------------------------------------
var SETTINGS = { projectId: "animus-sysexdb", apiKey: "TEST-KEY" };
function counting(n) { var b = []; for (var i = 0; i < n; i++) b.push(i * 13 + 7); return b; }
function sampleCapture() {
  var port = { name: "DDJ-400 MIDI 1", manufacturer: "Pioneer DJ", version: "" };
  return M.buildCapture({ when: "2026-12-12T10:00:00.000Z", userAgent: "test", input: port, output: port, identityBytes: threeByteId,
                          events: [{ t: 0, label: "Left PLAY", bytes: [0x90, 0x0B, 0x7F] }, { t: 3, label: "Left jog", bytes: [0xB0, 0x22, 65] }] });
}

test("newReference: 20 letters and digits, from the bytes it is given", function () {
  var r = M.newReference(counting);
  assert.ok(/^[A-Za-z0-9]{20}$/.test(r), r);
  assert.strictEqual(M.newReference(counting), r);                                       // the same bytes, the same reference
  assert.notStrictEqual(M.newReference(function (n) { return counting(n).map(function (x) { return x + 1; }); }), r);
});

test("uploadRequest: Firestore's commit, to captures/<reference>, the server's time, only if it is new", function () {
  var req = M.uploadRequest(sampleCapture(), "ABCDEFGHIJ0123456789", SETTINGS);
  assert.strictEqual(req.url, "https://firestore.googleapis.com/v1/projects/animus-sysexdb/databases/(default)/documents:commit?key=TEST-KEY");
  var body = JSON.parse(req.body);
  assert.strictEqual(body.writes.length, 1);
  var w = body.writes[0];
  assert.strictEqual(w.update.name, "projects/animus-sysexdb/databases/(default)/documents/captures/ABCDEFGHIJ0123456789");
  assert.deepStrictEqual(w.updateTransforms, [{ fieldPath: "receivedAt", setToServerValue: "REQUEST_TIME" }]);
  assert.deepStrictEqual(w.currentDocument, { exists: false });
});

test("uploadRequest: exactly the fields the database's rules allow, each the type they check", function () {
  var c = sampleCapture();
  var f = JSON.parse(M.uploadRequest(c, "ABCDEFGHIJ0123456789", SETTINGS).body).writes[0].update.fields;
  // Tools/Firebase/firestore.rules: format, version, controller, profileId, identity, controls, events, captured, receivedAt (the
  // transform), capture - and no others.
  assert.deepStrictEqual(Object.keys(f).sort(), ["capture", "captured", "controller", "controls", "events", "format", "identity", "profileId", "version"]);
  assert.deepStrictEqual(f.format, { stringValue: "animus-controller-capture" });
  assert.deepStrictEqual(f.version, { integerValue: "2" });
  assert.deepStrictEqual(f.controller, { stringValue: "DDJ-400 MIDI 1" });
  assert.deepStrictEqual(f.profileId, { stringValue: "ddj-400" });
  assert.deepStrictEqual(f.identity, { stringValue: M.hex(threeByteId) });
  assert.deepStrictEqual(f.controls, { integerValue: "2" });
  assert.deepStrictEqual(f.events, { integerValue: "2" });
  assert.deepStrictEqual(f.captured, { stringValue: "2026-12-12T10:00:00.000Z" });
  assert.deepStrictEqual(JSON.parse(f.capture.stringValue), c);                          // the capture itself, whole
});

test("uploadRequest: the short fields cut to the rules' lengths; no reply, no identity", function () {
  var c = sampleCapture();
  c.controller.input.name = new Array(300).join("x");
  c.controller.identityRaw = null;
  var f = JSON.parse(M.uploadRequest(c, "ABCDEFGHIJ0123456789", SETTINGS).body).writes[0].update.fields;
  assert.strictEqual(f.controller.stringValue.length, 200);
  assert.strictEqual(f.identity.stringValue, "");
});

test("uploadText: too big for one document - the messages cut until it fits, the summary kept; impossible - nothing", function () {
  var c = sampleCapture();
  assert.strictEqual(M.utf8Length("aé€😀"), 1 + 2 + 3 + 4);
  var long = new Array(400).join("Ā");                                                  // 399 two-byte characters
  c.events = []; for (var i = 0; i < 5000; i++) c.events.push({ t: i, label: long, bytes: "90 0B 7F" });
  var up = M.uploadText(c);
  assert.ok(up && M.utf8Length(up.text) <= M.UPLOAD_MAX_BYTES, "fits");
  var back = JSON.parse(up.text);
  assert.strictEqual(back.truncated, true);
  assert.ok(back.events.length === up.events && up.events < 5000 && up.events > 0, String(up.events));
  assert.deepStrictEqual(back.controls, c.controls);
  assert.deepStrictEqual(back.boardProfile, c.boardProfile);
  var f = JSON.parse(M.uploadRequest(c, "ABCDEFGHIJ0123456789", SETTINGS).body).writes[0].update.fields;
  assert.strictEqual(f.events.integerValue, String(up.events));                          // the count is of what went up
  c.boardProfile = [new Array(1000000).join("x")];                                        // the summary alone too big
  assert.strictEqual(M.uploadText(c), null);
  assert.strictEqual(M.uploadRequest(c, "ABCDEFGHIJ0123456789", SETTINGS), null);
});

console.log("\n" + passed + " passed, " + failed + " failed");
process.exit(failed ? 1 : 0);
