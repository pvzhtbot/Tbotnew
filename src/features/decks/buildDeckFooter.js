function formatDeckDate(date) {
  if (!date) return "";

  const parsed = new Date(date);

  if (Number.isNaN(parsed.getTime())) return "";

  return `${parsed.getMonth() + 1}/${parsed.getDate()}/${String(
    parsed.getFullYear(),
  ).slice(-2)}`;
}

function buildDeckFooter(row) {
  const lines = [];

  const credits = [];

  const creator = row?.creator || row?.created_by || row?.creator_name || "";

  const inspiration = row?.inspiration || row?.inspired_by || "";

  const optimization =
    row?.optimization || row?.optimized_by || row?.optimizer || "";

  if (creator.trim()) {
    credits.push(`Created by ${creator.trim()}`);
  }
  if (optimization.trim()) {
    credits.push(`Optimized by ${optimization.trim()}`);
  }
  if (inspiration.trim()) {
    credits.push(`Inspired by ${inspiration.trim()}`);
  }

  if (credits.length > 0) {
    lines.push(credits.join(", "));
  }

  const suggestedDate = formatDeckDate(row?.suggested_date || row?.suggested);

  const updatedDate = formatDeckDate(row?.updated_date || row?.updated);

  if (suggestedDate) {
    lines.push(`Suggested on ${suggestedDate}`);
  }

  if (updatedDate) {
    lines.push(`Updated on ${updatedDate}`);
  }

  lines.push(
    "All decks in Tbot are exclusive to Tbot and have permission to be used and added from the deck creator. \nPermission from Tbone and the original creators is required before reposting or adding the deck to another database.",
  );

  return lines.join("\n").slice(0, 2048);
}

module.exports = buildDeckFooter;
