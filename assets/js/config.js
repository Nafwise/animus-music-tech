/* ==========================================================================
   The site's settings.
   ========================================================================== */
window.ANIMUS = {
  // Where Animus Engine Pro's installers and updates are published (GitHub Releases).
  releasesRepo: "Nafwise/Animus-Releases",

  // The Legends count on the home page: downloads of the installers in the releases - every AnimusPro-Setup-*.exe, and from
  // V0.2.024 every Pro Lite AnimusProLite-Setup-*.exe - as GitHub counts them. App updates fetch other files, so they never count.
  legends: {
    // Downloads before the count started on 25 November 2026 - the developer's own tests - so it began at 0. To leave out
    // another test download of your own, add 1.
    notCounted: 1,
    // GitHub forgets an installer's downloads when it's deleted from a release. Before deleting one, add its download count
    // here (gh api repos/Nafwise/Animus-Releases/releases), or the count drops.
    //   1 - V0.2.016's installer (deleted 26 November 2026, when V0.2.020 became the baseline): its one download was the test
    //       that notCounted leaves out, so the count stays where it was.
    //  26 - V0.2.020's installer (deleted 2 December 2026, when V0.2.021's took its place).
    carried: 27
  },

  // The controller capture's "Upload to Animus" (capture.html): a Firestore database in Frankfurt (europe-west3), in the Firebase
  // project animus-sysexdb. The key only names the project - a Firebase web key is public by design; the database's rules let a
  // page ADD a capture and nothing else (Tools/Firebase/firestore.rules in the app's repo).
  captureUpload: {
    projectId: "animus-sysexdb",
    apiKey: "AIzaSyBypij4vgj0A5qBn1cS0-otxJwpXFJ5J98"
  }
};
// The feedback address is in the pages themselves (feedback.html, legal.html, privacy.html), not here: the feedback page reads
// it from its own mailto link.
