const { startDeckSuggestionWatcher } = require("./deckSuggestions.js");

const { startWebsiteSuggestionWatcher } = require("./websiteSuggestions.js");

const { startSiteUpdateWatcher } = require("./siteUpdates.js");
const { startBugReportWatcher } = require("./bugReports.js");
let watcherRunning = false;

async function startCommunityWatchers(client) {
  if (watcherRunning) {
    console.log("[Community] Watchers already running.");
    return;
  }

  watcherRunning = true;

  console.log("[Community] Watchers started.");

  await Promise.all([
    startDeckSuggestionWatcher(client),
    startWebsiteSuggestionWatcher(client),
    startBugReportWatcher(client),
    startSiteUpdateWatcher(client),
  ]);
}

module.exports = {
  startCommunityWatchers,
};
