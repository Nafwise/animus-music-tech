/* ==========================================================================
   AnimusReleases - what the site reads from Animus Engine Pro's GitHub releases, as plain functions (tests/releases_test.js
   runs them in Node): the newest installer of each edition (Engine Pro, and Pro Lite since V0.2.024), for the download
   buttons, the Legends count on the home page, and the authenticity check on the Engine Pro page.
   ========================================================================== */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.AnimusReleases = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // The installers, as release.py names them: Engine Pro's, and Pro Lite's (release.py --lite: the same app without the stems).
  // App updates fetch other files (manifest.txt / manifest-lite.txt, their .sig and the .bin pieces), so updating never counts
  // as a download here.
  var INSTALLER = /^AnimusPro-Setup-(\d+)\.(\d+)\.(\d+)\.exe$/;
  var LITE_INSTALLER = /^AnimusProLite-Setup-(\d+)\.(\d+)\.(\d+)\.exe$/;
  var EDITION_NAMES = { pro: "Animus Engine Pro", lite: "Animus Pro Lite" };

  // Which edition's installer a file is ("pro", "lite") and its version ("V0.2.024"), or null.
  function installerOf(name) {
    var m = INSTALLER.exec(name), edition = "pro";
    if (!m) { m = LITE_INSTALLER.exec(name); edition = "lite"; }
    return m ? { edition: edition, version: "V" + m[1] + "." + m[2] + "." + m[3] } : null;
  }

  // The newest release with an installer of that edition (GitHub lists the newest first; Engine Pro's unless edition is
  // "lite"): { url, size, version, published, page, name, edition }, or null. name passed INSTALLER or LITE_INSTALLER, so it
  // is only letters, digits, dots and dashes - safe inside the PowerShell line the page shows.
  function newestInstaller(releases, edition) {
    edition = edition === "lite" ? "lite" : "pro";
    for (var i = 0; i < releases.length; i++) {
      var rel = releases[i];
      if (rel.draft) continue;
      var assets = rel.assets || [];
      for (var j = 0; j < assets.length; j++) {
        var it = installerOf(assets[j].name);
        if (it && it.edition === edition) {
          return { url: assets[j].browser_download_url, size: assets[j].size, version: it.version,
                   published: rel.published_at, page: rel.html_url, name: assets[j].name, edition: edition };
        }
      }
    }
    return null;
  }

  // The newest release of an edition, installer or not - most are updates, which an installed copy fetches by itself (a release
  // has an edition when it has its manifest): { version, published, page }, or null.
  function newestRelease(releases, edition) {
    var manifest = edition === "lite" ? "manifest-lite.txt" : "manifest.txt";
    for (var i = 0; i < releases.length; i++) {
      var rel = releases[i];
      var m = /^v(\d+\.\d+\.\d+)$/i.exec(rel.tag_name || "");
      if (rel.draft || !m) continue;
      if ((rel.assets || []).some(function (a) { return a.name === manifest; }))
        return { version: "V" + m[1], published: rel.published_at, page: rel.html_url };
    }
    return null;
  }

  // Every download of every installer still in the releases, either edition, as GitHub counts them.
  function installerDownloads(releases) {
    var total = 0;
    releases.forEach(function (rel) {
      if (rel.draft) return;
      (rel.assets || []).forEach(function (a) { if (installerOf(a.name)) total += a.download_count || 0; });
    });
    return total;
  }

  // The Legends count: those downloads, plus any from installers deleted since (GitHub forgets them - settings.carried), less
  // the developer's own tests from before the count started (settings.notCounted). Never below 0.
  function legends(releases, settings) {
    settings = settings || {};
    return Math.max(0, installerDownloads(releases) + (settings.carried || 0) - (settings.notCounted || 0));
  }

  // ---- the authenticity check ------------------------------------------------------------------------------------------
  // Every installer still in the releases that GitHub gives a fingerprint for, either edition, newest first:
  // [{ version, sha256, edition }]. GitHub measures every file uploaded to a release itself (the asset's digest), so these are
  // the published files, not anyone's word.
  function installerDigests(releases) {
    var out = [];
    releases.forEach(function (rel) {
      if (rel.draft) return;
      (rel.assets || []).forEach(function (a) {
        var it = installerOf(a.name), d = /^sha256:([0-9a-f]{64})$/i.exec(a.digest || "");
        if (it && d) out.push({ version: it.version, sha256: d[1].toLowerCase(), edition: it.edition });
      });
    });
    return out;
  }

  // The fingerprint in what was pasted, lower-case, or "". PowerShell gives the Hash on its own in capitals; a whole
  // Get-FileHash table has it between spaces; certutil may space out its pairs. So: 64 hex digits with none either side -
  // never a slice of a longer run - or else the whole text, once spaces, colons and dashes are taken out, if that is 64.
  function fingerprintIn(text) {
    text = String(text || "");
    var alone = /(?:^|[^0-9a-f])([0-9a-f]{64})(?![0-9a-f])/i.exec(text);
    if (alone) return alone[1].toLowerCase();
    var joined = text.replace(/[\s:-]+/g, "");
    return /^[0-9a-f]{64}$/i.test(joined) ? joined.toLowerCase() : "";
  }

  // Is the pasted fingerprint a real Animus installer's (Engine Pro's or Pro Lite's)? One of:
  //   { state: "empty" }                               nothing pasted
  //   { state: "invalid" }                             something, but no fingerprint in it
  //   { state: "unknown" }                             GitHub gave no fingerprints to check against - never say "no"
  //   { state: "match", version, edition, newest, latest }
  //                                                    that version's installer, exactly as published (edition: "pro" or
  //                                                    "lite"; newest: is it that edition's newest installer? latest: the
  //                                                    version of that edition's newest installer)
  //   { state: "nomatch" }                             a fingerprint, but no published installer's
  function checkFingerprint(releases, text) {
    if (!String(text || "").trim()) return { state: "empty" };
    var mine = fingerprintIn(text);
    if (!mine) return { state: "invalid" };
    var known = installerDigests(releases || []);
    if (!known.length) return { state: "unknown" };
    for (var i = 0; i < known.length; i++) {
      if (known[i].sha256 !== mine) continue;
      var edition = known[i].edition, latest = known[i].version;
      for (var k = 0; k < known.length; k++) {
        if (known[k].edition === edition) { latest = known[k].version; break; }     // that edition's newest, newest first
      }
      return { state: "match", version: known[i].version, edition: edition, newest: latest === known[i].version, latest: latest };
    }
    return { state: "nomatch" };
  }

  return { INSTALLER: INSTALLER, LITE_INSTALLER: LITE_INSTALLER, EDITION_NAMES: EDITION_NAMES, installerOf: installerOf,
           newestInstaller: newestInstaller, newestRelease: newestRelease, installerDownloads: installerDownloads, legends: legends,
           installerDigests: installerDigests, fingerprintIn: fingerprintIn, checkFingerprint: checkFingerprint };
});
