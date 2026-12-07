function normalizeCreditName(value) {
  return (value || "")
    .toString()
    .replaceAll("&#x20;", " ")
    .replaceAll(/\s+/g, " ")
    .trim()
    .replace(/^by\s+/i, "")
    .replaceAll("\\", "")
    .trim();
}

function comparableName(value) {
  return normalizeCreditName(value)
    .replaceAll(/\s+/g, "")
    .toLowerCase();
}

function splitCreditNames(value) {
  if (!value) return [];

  return value
    .toString()
    .replaceAll("&#x20;", " ")
    .replaceAll("\r", "\n")
    .replaceAll("\\", ",")
    .split("\n")
    .flatMap((line) =>
      line
        .replaceAll(" and ", ",")
        .replaceAll(" And ", ",")
        .replaceAll(" AND ", ",")
        .replaceAll(" & ", ",")
        .split(","),
    )
    .map(normalizeCreditName)
    .filter(Boolean);
}

function extractSection(text, label, endMarkers) {
  const lowerText = text.toLowerCase();
  const startIndex = lowerText.indexOf(label.toLowerCase());

  if (startIndex === -1) return [];

  const contentStart = startIndex + label.length;
  const endIndex = endMarkers.reduce((earliest, marker) => {
    const index = lowerText.indexOf(marker.toLowerCase(), contentStart);

    return index === -1 ? earliest : Math.min(earliest, index);
  }, text.length);

  return splitCreditNames(text.slice(contentStart, endIndex));
}

function extractDeckbuilderNames(creator) {
  if (!creator) return [];

  const text = creator.toString().trim();

  if (!text.toLowerCase().includes("created by")) {
    return [...new Set(splitCreditNames(text))];
  }

  const names = [
    ...extractSection(text, "Created By", [
      ", Inspired By",
      ", Optimized By",
      "Suggested on",
      "Updated on",
    ]),
    ...extractSection(text, "Inspired By", [
      ", Optimized By",
      "Suggested on",
      "Updated on",
    ]),
    ...extractSection(text, "Optimized By", [
      "Suggested on",
      "Updated on",
    ]),
  ];

  return [...new Set(names)];
}

function getDeckbuilderSearchNames(deckbuilder) {
  const name =
    typeof deckbuilder === "string"
      ? deckbuilder
      : deckbuilder?.deckbuilder_name;

  const aliases =
    typeof deckbuilder === "string"
      ? ""
      : deckbuilder?.aliases;

  return [name, ...(aliases || "").toString().split(",")]
    .map((value) => value.trim())
    .filter(Boolean);
}

function deckMatchesDeckbuilder(creator, deckbuilder) {
  const targets = new Set(
    getDeckbuilderSearchNames(deckbuilder)
      .map(comparableName)
      .filter(Boolean),
  );

  if (targets.size === 0) return false;

  return extractDeckbuilderNames(creator).some((name) =>
    targets.has(comparableName(name)),
  );
}

function resolveDeckbuilderNamesFromRows(deckbuilderRows, creator) {
  const credits = extractDeckbuilderNames(creator);

  if (credits.length === 0) return [];

  return (deckbuilderRows || [])
    .filter((row) =>
      credits.some((credit) =>
        deckMatchesDeckbuilder(`Created By ${credit}`, row),
      ),
    )
    .map((row) => row.deckbuilder_name);
}

async function resolveDeckbuilderNames(db, creator) {
  if (!db) return [];

  const result = await db.query(`
    SELECT
      deckbuilder_name,
      aliases
    FROM "web_deckbuilders"
  `);

  return resolveDeckbuilderNamesFromRows(result.rows || [], creator);
}

module.exports = {
  deckMatchesDeckbuilder,
  extractDeckbuilderNames,
  getDeckbuilderSearchNames,
  resolveDeckbuilderNames,
  resolveDeckbuilderNamesFromRows,
};