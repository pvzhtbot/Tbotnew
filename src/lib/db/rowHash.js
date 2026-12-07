
const crypto = require("node:crypto");

/**
 * @description Generates a hash for a given row object.
 * @param {object} row - The database row object.
 * @return {string} - The generated hash.
 */
function rowHash(row) {
  try {
    const sortedRow = Object.keys(row)
      .sort((a, b) => a.localeCompare(b))
      .reduce((acc, key) => {
        acc[key] = row[key];
        return acc;
      }, {});

    return crypto
      .createHash("sha256")
      .update(JSON.stringify(sortedRow))
      .digest("hex");
  } catch {
    return Date.now().toString();
  }
}

module.exports = rowHash;