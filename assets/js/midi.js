/* ==========================================================================
   AnimusMidi - what a controller's MIDI says, as plain functions (no browser needed: tests/midi_test.js runs them in Node)

   The capture page (capture.js) uses these to name each message, group them by the control they came from, read a controller's
   answer to the MIDI standard's "who are you?" (the Universal Device Inquiry), and write the file a tester sends in - with the two
   things Animus Engine Pro needs to play a board, ready to drop in: its entry in the controller database
   (Resources/backend/sysexdb.json, version 3) and a first draft of its board profile (Resources/controllers/<id>.txt).
   ========================================================================== */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.AnimusMidi = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // The Universal Device Inquiry: F0 7E 7F 06 01 F7 ("every device: identify yourself").
  var IDENTITY_REQUEST = [0xF0, 0x7E, 0x7F, 0x06, 0x01, 0xF7];

  function hex(bytes) {
    var out = [];
    for (var i = 0; i < bytes.length; i++) out.push((bytes[i] < 16 ? "0" : "") + bytes[i].toString(16).toUpperCase());
    return out.join(" ");
  }

  var REALTIME = { 0xF8: "Clock", 0xFA: "Start", 0xFB: "Continue", 0xFC: "Stop", 0xFE: "Active sensing", 0xFF: "Reset" };

  // One message, named: { kind, channel, number, value, text }.
  function describe(bytes) {
    var s = bytes[0];
    if (s === 0xF0) return { kind: "sysex", text: "SysEx, " + bytes.length + " bytes" };
    if (s >= 0xF8) return { kind: "realtime", text: REALTIME[s] || "System real-time " + hex([s]) };
    if (s >= 0xF0) return { kind: "system", text: "System message " + hex([s]) };
    var ch = (s & 0x0F) + 1, d1 = bytes[1], d2 = bytes[2];
    switch (s & 0xF0) {
      case 0x80: return { kind: "note", channel: ch, number: d1, value: 0, text: "Note off  ch " + ch + "  note " + d1 };
      case 0x90:
        return d2 === 0
          ? { kind: "note", channel: ch, number: d1, value: 0, text: "Note off  ch " + ch + "  note " + d1 }
          : { kind: "note", channel: ch, number: d1, value: d2, text: "Note on   ch " + ch + "  note " + d1 + "  vel " + d2 };
      case 0xA0: return { kind: "aftertouch", channel: ch, number: d1, value: d2, text: "Aftertouch ch " + ch + "  note " + d1 + "  " + d2 };
      case 0xB0: return { kind: "cc", channel: ch, number: d1, value: d2, text: "CC        ch " + ch + "  #" + d1 + "  = " + d2 };
      case 0xC0: return { kind: "program", channel: ch, number: d1, value: d1, text: "Program   ch " + ch + "  " + d1 };
      case 0xD0: return { kind: "pressure", channel: ch, value: d1, text: "Pressure  ch " + ch + "  " + d1 };
      case 0xE0: {
        var v = (d2 << 7) | d1;
        return { kind: "pitchbend", channel: ch, value: v, text: "Pitch bend ch " + ch + "  " + v };
      }
    }
    return { kind: "unknown", text: hex(bytes) };
  }

  // The control a message came from: a note's press and release are one control, a CC number another, and so on.
  function controlKey(bytes) {
    var d = describe(bytes);
    if (d.kind === "note" || d.kind === "aftertouch") return "note:" + d.channel + ":" + d.number;
    if (d.kind === "cc") return "cc:" + d.channel + ":" + d.number;
    if (d.kind === "pitchbend" || d.kind === "pressure" || d.kind === "program") return d.kind + ":" + d.channel;
    if (d.kind === "sysex") return "sysex";
    return d.kind;
  }

  // A reply to the inquiry: F0 7E <device> 06 02 <manufacturer: 1 byte, or 00 and 2 more> <family 2> <model 2> <revision 4> F7
  // (family and model are 14-bit numbers, low byte first). Hex as Animus Engine Pro writes them: upper case, space-separated.
  function parseIdentity(bytes) {
    if (!bytes || bytes.length < 13 || bytes[0] !== 0xF0 || bytes[1] !== 0x7E || bytes[3] !== 0x06 || bytes[4] !== 0x02) return null;
    var i = 5, manufacturer;
    if (bytes[i] === 0x00) { manufacturer = slice(bytes, i, 3); i += 3; }
    else { manufacturer = slice(bytes, i, 1); i += 1; }
    if (bytes.length < i + 9 || bytes[bytes.length - 1] !== 0xF7) return null;
    var family = slice(bytes, i, 2), member = slice(bytes, i + 2, 2), revision = slice(bytes, i + 4, 4);
    return {
      device: bytes[2],
      manufacturer: hex(manufacturer),
      family: hex(family), familyNumber: family[0] | (family[1] << 7),
      member: hex(member), memberNumber: member[0] | (member[1] << 7),
      revision: hex(revision),
      raw: hex(bytes)
    };
  }

  function slice(bytes, start, n) {
    var out = [];
    for (var k = 0; k < n; k++) out.push(bytes[start + k]);
    return out;
  }

  // A capture, summed up: every control seen, what it sent, how often, and under which label the tester gave it.
  // events: [{ t: ms since start, label: "..." or "", bytes: [..] }]
  function summarise(events) {
    var controls = {}, order = [];
    events.forEach(function (e) {
      var key = controlKey(e.bytes);
      if (key === "realtime" || key === "system") return;
      var d = describe(e.bytes);
      var c = controls[key];
      if (!c) {
        c = controls[key] = { control: key, kind: d.kind, channel: d.channel, number: d.number, status: hex([e.bytes[0] & 0xF0 | 0]),
                              labels: [], count: 0, min: null, max: null, first: hex(e.bytes) };
        if (d.kind === "sysex") c.status = "F0";
        if (d.kind === "cc") c.values = [];                  // every value it sent, once each, in order: an encoder or a fader?
        order.push(key);
      }
      c.count++;
      if (typeof d.value === "number") {
        c.min = c.min === null ? d.value : Math.min(c.min, d.value);
        c.max = c.max === null ? d.value : Math.max(c.max, d.value);
        if (c.values && c.values.indexOf(d.value) < 0) c.values.push(d.value);
      }
      if (e.label && c.labels.indexOf(e.label) < 0) c.labels.push(e.label);
    });
    return order.map(function (k) { return controls[k]; });
  }

  // How a CC reads, from the values it sent (a profile's own words): "relative" for an encoder that rests at 64 (65 is +1), "twos"
  // for one that sends 1 for +1 and 127 for -1, "" for a fader or knob (or too little to tell). The capture asks for every knob and
  // fader end to end, so a fader's values cross the middle and reach the ends; an encoder's never leave it, a "twos" one's never
  // touch it. Two values are enough - an encoder turned slowly both ways sends only 63 and 65, or 1 and 127 - but one is not.
  function readingOf(values) {
    if (!values || values.length < 2) return "";
    if (values.every(function (v) { return v >= 40 && v <= 88; }) && values.some(function (v) { return v !== 64; })) return "relative";
    var up = values.some(function (v) { return v >= 1 && v <= 31; }), down = values.some(function (v) { return v >= 97; });
    if (up && down && values.every(function (v) { return (v >= 1 && v <= 31) || v >= 97; })) return "twos";
    return "";
  }

  // The name a board goes by: its port's name without "MIDI 1", "USB" and the like - and nothing a profile line would cut short (a
  // "#" starts a note there; a "," separates its port names).
  function boardName(portName) {
    return (portName || "").replace(/\s*(midi|usb|audio)\s*\d*$/i, "").replace(/[#,]/g, " ").replace(/\s+/g, " ").trim() || "Unknown controller";
  }

  // A starting point for Animus Engine Pro's controller database (sysexdb.json, version 3), in its own shape: what the app knows a
  // board by (core/AnimusDeviceCore.h, matchProfile) - the family and member of its answer to "who are you?" name the model
  // exactly, with its maker; else its port's name. "probable" until the developer has seen it work with the hardware.
  function suggestProfile(portName, portManufacturer, identity, when) {
    var name = boardName(portName);
    var match = { namePatterns: [name.toLowerCase()], sysexManufacturer: identity ? identity.manufacturer : null };
    if (identity) { match.family = identity.family; match.member = identity.member; }
    return {
      id: name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "unknown-controller",
      name: name,
      vendor: portManufacturer || "",
      protocol: "midi",
      confidence: "probable",
      notes: "Captured by a tester with the Animus Music Tech controller capture, " + when + ". Check with the hardware, then mark verified." +
             (identity ? " Its identity reply: " + identity.raw + "." : " It did not answer the identity inquiry."),
      match: match,
      activation: { mode: "plug-and-play", driverRequiredOnWindows: false, initSysex: [], userSetupHint: null }
    };
  }

  var KIND_WORDS = { aftertouch: "aftertouch", pitchbend: "pitch bend", pressure: "channel pressure", program: "program change" };

  function pad(text, width) { text = String(text); while (text.length < width) text += " "; return text; }
  function hex2(n) { return (n < 16 ? "0" : "") + n.toString(16).toUpperCase(); }
  function oneLine(text) { return String(text).replace(/[\r\n]+/g, " ").trim(); }

  // A first draft of the board's profile (Resources/controllers/<id>.txt - the app's README says how one is written), as its lines:
  // one for every control the tester touched, in the order they touched them, in the profile's own terms - the channel counted from
  // 1, the number in hex - each "free" (nothing yet: a spare) with the tester's name for it as its note. Writing the profile is
  // then giving each line its name. A 14-bit control's second CC (the fine half, 32 above the first) is "ignore" already; an
  // encoder's reading is written after "free", so naming it ("jog") finishes the line. What a profile has no line for (pitch bend,
  // aftertouch...) is listed as a note. Every line is one the app reads, so the draft works as it is: the board is known by its
  // name, and its spare buttons are MIDI learn's on the board's own map.
  function draftBoardProfile(controls, profile, identity, when) {
    var lines = [
      "# A first draft of this board's profile, written by the Animus Music Tech controller capture (" + when + ") from what the",
      "# board sent. Each control the tester touched is a line, \"free\" (nothing yet), with their name for it after the #: give",
      "# each line its name from Resources/controllers/README.md (\"The names\") and check it against the maker's MIDI list.",
      "board   " + profile.name,
      "names   " + profile.match.namePatterns.join(", "),
      "decks   2                    # a guess: 4 if the board has four decks",
      identity ? "# Its answer to \"who are you?\": maker " + identity.manufacturer + ", family " + identity.family + ", member " + identity.member +
                 " (" + identity.raw + ")"
               : "# It did not answer \"who are you?\" (many boards don't): it is known by its port's name."
    ];
    var rows = [], notes = [], seen = {};
    (controls || []).forEach(function (c) { seen[c.control] = c; });
    (controls || []).forEach(function (c) {
      var said = c.labels && c.labels.length ? c.labels.map(oneLine).join(" / ") : "(not named)";
      if (c.kind === "note" || c.kind === "cc") {
        var what = "free", note = said;
        if (c.kind === "cc") {
          var coarse = c.number >= 32 && c.number < 64 ? seen["cc:" + c.channel + ":" + (c.number - 32)] : null;
          if (coarse) { what = "ignore"; note = said + " - the fine half of CC " + hex2(coarse.number) + " (a 14-bit control)"; }
          else {
            var reading = readingOf(c.values);
            if (reading) { what = "free " + reading; note = said + (reading === "relative" ? " - an encoder resting at 64" : " - an encoder: 1 up, 127 down"); }
          }
        }
        rows.push([c.kind, String(c.channel), hex2(c.number), what, note]);
      } else if (KIND_WORDS[c.kind]) {
        notes.push("# " + KIND_WORDS[c.kind] + " on channel " + c.channel + (c.number !== undefined && c.kind === "aftertouch" ? ", note " + hex2(c.number) : "") +
                   " - " + said + ": a profile has no line for " + KIND_WORDS[c.kind] + " yet");
      }
    });
    if (!rows.length && !notes.length) lines.push("", "# Nothing was recorded: no control to write down.");
    if (rows.length) {
      var w = [5, 3, 3, 14];
      rows.forEach(function (r) { for (var k = 0; k < 4; k++) w[k] = Math.max(w[k], r[k].length); });
      lines.push("");
      rows.forEach(function (r) { lines.push(pad(r[0], w[0] + 2) + pad(r[1], w[1] + 2) + pad(r[2], w[2] + 2) + pad(r[3], w[3] + 2) + "# " + r[4]); });
    }
    if (notes.length) { lines.push(""); Array.prototype.push.apply(lines, notes); }
    return lines;
  }

  // The file a tester sends in.
  function buildCapture(info) {
    var identity = info.identityBytes ? parseIdentity(info.identityBytes) : null;
    var controls = summarise(info.events);
    var suggested = suggestProfile(info.input && info.input.name, info.input && info.input.manufacturer, identity, info.when);
    return {
      format: "animus-controller-capture",
      version: 2,                                            // 2: the database's version 3 shape, and the board profile's draft
      captured: info.when,
      browser: info.userAgent,
      controller: {
        input: info.input || null,
        output: info.output || null,
        identityReply: identity,
        identityRaw: info.identityBytes ? hex(info.identityBytes) : null,
        answeredInquiry: !!identity
      },
      suggestedProfile: suggested,
      boardProfile: draftBoardProfile(controls, suggested, identity, info.when),
      controls: controls,
      sysexSeen: info.events.filter(function (e) { return e.bytes[0] === 0xF0; }).map(function (e) { return hex(e.bytes); }).slice(0, 50),
      events: info.events.slice(0, 5000).map(function (e) { return { t: Math.round(e.t), label: e.label || "", bytes: hex(e.bytes) }; }),
      truncated: info.events.length > 5000
    };
  }

  // ---- the upload (capture.html's "Upload to Animus") -----------------------------------------------------------------
  //  One request, straight to the capture database - a Firestore database in Frankfurt (window.ANIMUS.captureUpload) - with no
  //  Google script on the page. Its rules (Tools/Firebase/firestore.rules in the app's repo) let a page ADD a capture with exactly
  //  these fields and nothing else: nobody outside can read, change or delete one.

  var REFERENCE_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

  // A capture's reference: 20 letters and digits, made here - the database's id for it, and what the tester can quote back.
  // `randomBytes(n)` gives n random bytes (the page: crypto.getRandomValues).
  function newReference(randomBytes) {
    var bytes = randomBytes(20), out = "";
    for (var i = 0; i < 20; i++) out += REFERENCE_CHARS.charAt(bytes[i] % REFERENCE_CHARS.length);
    return out;
  }

  // The most one upload holds: a database document is at most 1 MiB, and the capture shares it with its few other fields.
  var UPLOAD_MAX_BYTES = 900000;

  function utf8Length(text) {
    var n = 0;
    for (var i = 0; i < text.length; i++) {
      var c = text.charCodeAt(i);
      if (c < 0x80) n += 1;
      else if (c < 0x800) n += 2;
      else if (c >= 0xD800 && c <= 0xDBFF) { n += 4; i++; }
      else n += 3;
    }
    return n;
  }

  // The capture as it is uploaded: whole - or, too big for one document, with its list of messages cut (halved until it fits;
  // the summary of every control and the draft profile stay whole). Null when even no messages at all will not fit.
  function uploadText(capture) {
    var text = JSON.stringify(capture);
    if (utf8Length(text) <= UPLOAD_MAX_BYTES) return { text: text, events: (capture.events || []).length };
    var keep = (capture.events || []).length;
    while (true) {
      keep = Math.floor(keep / 2);
      var cut = {};
      for (var k in capture) if (Object.prototype.hasOwnProperty.call(capture, k)) cut[k] = capture[k];
      cut.events = (capture.events || []).slice(0, keep);
      cut.truncated = true;
      text = JSON.stringify(cut);
      if (utf8Length(text) <= UPLOAD_MAX_BYTES) return { text: text, events: keep };
      if (keep === 0) return null;
    }
  }

  // The request that adds a capture as captures/<reference>: Firestore's REST "commit", the fields the rules allow and no others,
  // the time the server's own, and only if no capture has that reference yet. Null when the capture will not fit.
  function uploadRequest(capture, reference, settings) {
    var up = uploadText(capture);
    if (!up) return null;
    var c = capture.controller || {};
    function text(v, max) { return { stringValue: String(v === undefined || v === null ? "" : v).slice(0, max) }; }
    function count(v) { return { integerValue: String(Math.max(0, Math.floor(Number(v) || 0))) }; }
    var base = "projects/" + settings.projectId + "/databases/(default)/documents";
    return {
      url: "https://firestore.googleapis.com/v1/" + base + ":commit?key=" + encodeURIComponent(settings.apiKey),
      body: JSON.stringify({ writes: [{
        update: { name: base + "/captures/" + reference, fields: {
          format: text(capture.format, 40),
          version: count(capture.version),
          controller: text(c.input && c.input.name, 200),
          profileId: text(capture.suggestedProfile && capture.suggestedProfile.id, 100),
          identity: text(c.identityRaw, 120),
          controls: count((capture.controls || []).length),
          events: count(up.events),
          captured: text(capture.captured, 40),
          capture: { stringValue: up.text }
        } },
        updateTransforms: [{ fieldPath: "receivedAt", setToServerValue: "REQUEST_TIME" }],
        currentDocument: { exists: false }
      }] })
    };
  }

  return { IDENTITY_REQUEST: IDENTITY_REQUEST, hex: hex, describe: describe, controlKey: controlKey, parseIdentity: parseIdentity,
           summarise: summarise, readingOf: readingOf, suggestProfile: suggestProfile, draftBoardProfile: draftBoardProfile,
           buildCapture: buildCapture, newReference: newReference, utf8Length: utf8Length, uploadText: uploadText,
           uploadRequest: uploadRequest, UPLOAD_MAX_BYTES: UPLOAD_MAX_BYTES };
});
