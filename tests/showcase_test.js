// Tests for showcase.html - the practice sessions: every clip's pieces agree with each other, nothing comes from YouTube before
// a visitor presses play, and the rest of the site points at the page.
//   node tests/showcase_test.js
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

var page = read("showcase.html");
var clips = (page.match(/<article class="clip[\s\S]*?<\/article>/g) || []).map(function (a) {
  return {
    text: a,
    id: (/ id="([^"]*)"/.exec(a) || [])[1],
    flip: /^<article class="clip flip"/.test(a),
    video: (/data-video="([^"]*)"/.exec(a) || [])[1],
    title: (/data-title="([^"]*)"/.exec(a) || [])[1],
    links: (a.match(/href="https:\/\/www\.youtube\.com\/watch\?v=([^"]*)"/g) || []).map(function (h) { return h.slice(38, -1); }),
    img: /<img src="([^"]*)" width="(\d+)" height="(\d+)"/.exec(a),
    time: (/<span class="video-time"[^>]*>(\d+:\d\d)<\/span>/.exec(a) || [])[1],
    label: (/aria-label="Play ([^"]*)"/.exec(a) || [])[1]
  };
});

// A WebP's own width and height, from its header (lossy VP8, lossless VP8L or extended VP8X).
function webpSize(buf) {
  assert.strictEqual(buf.toString("ascii", 0, 4), "RIFF", "not a RIFF file");
  assert.strictEqual(buf.toString("ascii", 8, 12), "WEBP", "not a WebP");
  var kind = buf.toString("ascii", 12, 16);
  if (kind === "VP8X") return [1 + buf.readUIntLE(24, 3), 1 + buf.readUIntLE(27, 3)];
  if (kind === "VP8L") {
    var bits = buf.readUInt32LE(21);
    return [1 + (bits & 0x3fff), 1 + ((bits >> 14) & 0x3fff)];
  }
  if (kind === "VP8 ") return [buf.readUInt16LE(26) & 0x3fff, buf.readUInt16LE(28) & 0x3fff];
  throw new Error("unknown WebP kind " + kind);
}

test("there are clips, and each one has its pieces", function () {
  assert.ok(clips.length >= 1, "no clips on the page");
  clips.forEach(function (c) {
    assert.ok(c.id && /^[a-z0-9-]+$/.test(c.id), "a clip's id: " + c.id);
    assert.ok(/^[A-Za-z0-9_-]{11}$/.test(c.video || ""), c.id + ": data-video isn't a YouTube video id: " + c.video);
    assert.ok(c.title, c.id + " has no data-title (the player's title)");
    assert.ok(c.time, c.id + " has no length on its picture");
    assert.ok(/<p class="era-when">\d{1,2} [A-Z][a-z]+ \d{4} <span class="era-ver">V\d+\.\d+\.\d+<\/span><\/p>/.test(c.text),
              c.id + ": the date it was recorded and the app's version");
    assert.ok(/<h3>[^<]+/.test(c.text), c.id + " has no heading");
    assert.strictEqual((c.text.match(/<li><b>[A-D]<\/b>/g) || []).length, 2, c.id + ": two decks, A to D");
  });
});

test("each clip's links all lead to its own video", function () {
  clips.forEach(function (c) {
    assert.strictEqual(c.links.length, 2, c.id + ": the picture's link and Watch on YouTube");
    c.links.forEach(function (v) { assert.strictEqual(v, c.video, c.id + " links to another video: " + v); });
    assert.ok(c.label && c.label.indexOf(c.time) > 0 && /loads it from YouTube$/.test(c.label),
              c.id + ": the play link's label says what it plays, how long, and that it loads YouTube");
  });
  var ids = clips.map(function (c) { return c.video; });
  assert.strictEqual(new Set(ids).size, ids.length, "a video is on the page twice");
});

test("each clip's picture is the site's own WebP, the size its tag says", function () {
  clips.forEach(function (c) {
    assert.ok(c.img, c.id + " has no picture with a width and height");
    assert.ok(/^assets\/img\/showcase\/[a-z0-9-]+\.webp$/.test(c.img[1]), c.id + ": the picture isn't in assets/img/showcase: " + c.img[1]);
    var file = path.join(SITE, c.img[1]);
    assert.ok(fs.existsSync(file), c.img[1] + " is missing");
    var buf = fs.readFileSync(file);
    assert.ok(buf.length < 250000, c.img[1] + " is " + Math.round(buf.length / 1000) + " KB - make it smaller");
    var size = webpSize(buf);
    assert.deepStrictEqual(size, [parseInt(c.img[2], 10), parseInt(c.img[3], 10)], c.img[1] + " is really " + size.join(" x "));
  });
});

test("each clip says, before the press, that playing loads YouTube", function () {
  clips.forEach(function (c) {
    assert.ok(/<small>&middot; loads YouTube<\/small>/.test(c.text), c.id + ": the play button doesn't say it loads YouTube");
    assert.ok(/<p class="video-note">Pressing play loads the video from YouTube/.test(c.text), c.id + " has no note under it");
  });
  assert.ok(page.indexOf('href="privacy.html#videos"') > 0, "the page doesn't point at the privacy policy's videos section");
  assert.ok(read("privacy.html").indexOf('<h2 id="videos">') > 0, "privacy.html has no videos section");
});

test("the clips swap sides down the page", function () {
  clips.forEach(function (c, i) { assert.strictEqual(c.flip, i % 2 === 1, c.id + (c.flip ? " shouldn't" : " should") + " be a flip"); });
});

test("no page loads anything from YouTube, or from any other site, before a press", function () {
  fs.readdirSync(SITE).filter(function (f) { return /\.html$/.test(f); }).forEach(function (f) {
    var t = read(f);
    assert.ok(!/<iframe/i.test(t), f + " has an iframe");
    assert.ok(!/<(script|img|link|source|video|audio|embed|object)\b[^>]*\b(src|href|srcset|data)="(https?:)?\/\//i.test(t),
              f + " loads something from another site");
    // The page's words may name YouTube (the privacy policy does); its addresses may only be plain links to a video.
    (t.match(/\b(src|href|srcset|data-src|poster)="[^"]*(youtube|youtu\.be|ytimg)[^"]*"/gi) || []).forEach(function (u) {
      assert.ok(/^href="https:\/\/www\.youtube\.com\/watch\?v=[A-Za-z0-9_-]{11}"$/.test(u), f + ": a YouTube address that isn't a plain video link: " + u);
    });
  });
});

test("site.js loads only the pressed video, from the privacy-enhanced address", function () {
  var js = read("assets/js/site.js");
  assert.ok(js.indexOf('"https://www.youtube-nocookie.com/embed/" + id + "?') > 0, "site.js doesn't build the player from youtube-nocookie.com");
  assert.ok(js.indexOf("/^[A-Za-z0-9_-]{11}$/.test(id") > 0, "site.js doesn't check the video id");
  assert.strictEqual((js.match(/youtube/g) || []).length, 1, "site.js has another YouTube address than the player's");
});

test("every page's menu and footer lead to it", function () {
  fs.readdirSync(SITE).filter(function (f) { return /\.html$/.test(f); }).forEach(function (f) {
    var t = read(f);
    var menu = t.slice(t.indexOf('<nav class="nav"'), t.indexOf("</nav>"));
    var foot = t.slice(t.indexOf('<nav aria-label="Footer">'));
    assert.ok(menu.indexOf('href="showcase.html"') > 0 && foot.indexOf('href="showcase.html"') > 0, f);
  });
});

console.log("\n  " + passed + " passed, " + failed + " failed (" + clips.length + " clips)\n");
process.exit(failed ? 1 : 0);
