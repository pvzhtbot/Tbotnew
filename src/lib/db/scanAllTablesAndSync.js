const registerOrUpdateDbCommand = require("./registerOrUpdateDbCommand");
const unregisterDbCommandByKey = require("./unregisterDbCommandByKey");

const fallbackDbCommandMap = new Map();

let warnedInvalidDbCommandMap = false;

const deckUpdatedDates = new Map();
let knownDeckIds = new Set();

const deckbuilderHashes = new Map();
let knownDeckbuilderIds = new Set();

let lastDeckbuilderSyncAt = 0;

const DECKBUILDER_SYNC_INTERVAL = 15 * 60 * 1000;

function resolveDbCommandMap(dbCommandMap) {
  const isMapLike =
    dbCommandMap &&
    typeof dbCommandMap.get === "function" &&
    typeof dbCommandMap.set === "function" &&
    typeof dbCommandMap.keys === "function" &&
    typeof dbCommandMap.entries === "function";

  if (isMapLike) {
    return dbCommandMap;
  }

  if (!warnedInvalidDbCommandMap) {
    warnedInvalidDbCommandMap = true;

    console.warn(
      "DB sync received invalid dbCommandMap. Falling back to internal map.",
    );
  }

  return fallbackDbCommandMap;
}

function generateRowKey(table, row) {
  const identifier =
    row.DeckID ??
    row.deckID ??
    row.deckid ??
    row.id ??
    row.cardid ??
    row.heroID ??
    row.card_name ??
    row.title ??
    row.name ??
    row.deckbuilder_name ??
    row.herocommand ??
    row.heroname;

  return `${table}:${identifier}`;
}

function normalizeId(value) {
  if (value === null || value === undefined) {
    return null;
  }

  const id = Number(value);

  return Number.isNaN(id) ? String(value) : id;
}

function parseUpdatedDate(value) {
  if (!value) {
    return null;
  }

  if (value instanceof Date) {
    return value.getTime();
  }

  const stringValue = String(value).trim();

  if (!stringValue) {
    return null;
  }

  const datePattern = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/;
  const match = datePattern.exec(stringValue);

  if (match) {
    const month = Number(match[1]);
    const day = Number(match[2]);
    let year = Number(match[3]);

    if (year < 100) {
      year += 2000;
    }

    const date = new Date(year, month - 1, day);

    if (
      date.getFullYear() !== year ||
      date.getMonth() !== month - 1 ||
      date.getDate() !== day
    ) {
      return null;
    }

    return date.getTime();
  }

  const parsed = Date.parse(stringValue);

  return Number.isNaN(parsed) ? null : parsed;
}

async function processTableRows(t, rows, options) {
  const {
    client,
    dbCommandMap,
    dbTableColors,
    notificationChannelId,
    isInitialLoad,
    db,
  } = options;

  const seenKeys = new Set();
  const currentDeckNames = new Set();

  const channelId = isInitialLoad ? null : notificationChannelId;

  await Promise.all(
    (rows || []).map(async (row) => {
      const key = generateRowKey(t.table, row);

      seenKeys.add(key);

      if (row.name) {
        currentDeckNames.add(row.name);
      }

      await registerOrUpdateDbCommand(t, {
        row,
        client,
        dbCommandMap,
        dbTableColors,
        notificationChannelId: channelId,
        db,
        isInitialLoad,
      });
    }),
  );

  return {
    seenKeys,
    currentDeckNames,
  };
}

async function removeDeletedCommands(
  table,
  seenKeys,
  currentDeckNames,
  t,
  options,
) {
  const {
    client,
    dbCommandMap,
    dbTableColors,
    notificationChannelId,
    isInitialLoad,
    db,
  } = options;

  const channelId = isInitialLoad ? null : notificationChannelId;

  if (!dbCommandMap || typeof dbCommandMap.keys !== "function") {
    console.warn("DB command cleanup skipped: invalid dbCommandMap");
    return;
  }

  const deletedKeys = Array.from(dbCommandMap.keys()).filter(
    (key) => key.startsWith(`${table}:`) && !seenKeys.has(key),
  );

  await Promise.all(
    deletedKeys.map((key) =>
      unregisterDbCommandByKey(key, {
        client,
        dbCommandMap,
        tableConfig: t,
        dbTableColors,
        notificationChannelId: channelId,
        currentDeckNames,
        db,
      }),
    ),
  );
}

async function getDeckMetadata(db) {
  const result = await db.query(`
    SELECT deckid, updated_date, name
    FROM "web_decks"
  `);

  return result.rows || [];
}

async function getDeckRowsByIds(db, deckIds) {
  if (!deckIds.length) {
    return [];
  }

  const result = await db.query(
    `
      SELECT *
      FROM "web_decks"
      WHERE deckid = ANY($1::integer[])
    `,
    [deckIds],
  );

  return result.rows || [];
}
async function initializeDeckSync(
  db,
  deckTable,
  metadataRows,
  currentDeckIds,
  options,
) {
  const result = await db.query(`
    SELECT *
    FROM "web_decks"
  `);

  const rows = result.rows || [];

  const { seenKeys, currentDeckNames } = await processTableRows(
    deckTable,
    rows,
    options,
  );

  await removeDeletedCommands(
    deckTable.table,
    seenKeys,
    currentDeckNames,
    deckTable,
    options,
  );

  deckUpdatedDates.clear();
  knownDeckIds = currentDeckIds;

  for (const row of metadataRows) {
    const deckId = normalizeId(row.deckid);

    if (deckId !== null) {
      deckUpdatedDates.set(deckId, row.updated_date ?? null);
    }
  }
}

function findChangedDeckIds(metadataRows, isInitialLoad) {
  const currentDeckIds = new Set();
  const changedDeckIds = [];

  for (const row of metadataRows) {
    const deckId = normalizeId(row.deckid);

    if (deckId === null) {
      continue;
    }

    currentDeckIds.add(deckId);

    if (isInitialLoad) {
      continue;
    }

    const currentUpdatedDate = row.updated_date ?? null;
    const previousUpdatedDate = deckUpdatedDates.get(deckId);

    const currentTimestamp = parseUpdatedDate(currentUpdatedDate);
    const previousTimestamp = parseUpdatedDate(previousUpdatedDate);

    const isNewDeck = !knownDeckIds.has(deckId);

    const dateChanged =
      currentTimestamp !== previousTimestamp ||
      String(currentUpdatedDate ?? "") !== String(previousUpdatedDate ?? "");

    if (isNewDeck || dateChanged) {
      changedDeckIds.push(deckId);
    }
  }

  return {
    currentDeckIds,
    changedDeckIds,
  };
}

async function processChangedDecks(db, deckTable, changedDeckIds, options) {
  if (changedDeckIds.length === 0) {
    return;
  }

  const changedRows = await getDeckRowsByIds(db, changedDeckIds);

  await processTableRows(deckTable, changedRows, options);

  for (const row of changedRows) {
    const deckId = normalizeId(row.deckid);

    if (deckId !== null) {
      deckUpdatedDates.set(deckId, row.updated_date ?? null);
    }
  }
}

async function removeDeletedDecks(
  deckTable,
  metadataRows,
  currentDeckIds,
  options,
) {
  const deletedDeckIds = [...knownDeckIds].filter(
    (deckId) => !currentDeckIds.has(deckId),
  );

  if (deletedDeckIds.length === 0) {
    return;
  }

  const seenKeys = new Set(
    [...currentDeckIds].map((deckId) => `web_decks:${deckId}`),
  );

  const currentDeckNames = new Set(
    metadataRows.map((row) => row.name).filter(Boolean),
  );

  await removeDeletedCommands(
    deckTable.table,
    seenKeys,
    currentDeckNames,
    deckTable,
    options,
  );

  for (const deckId of deletedDeckIds) {
    deckUpdatedDates.delete(deckId);
  }
}
async function syncDecks(
  db,
  deckTable,
  client,
  dbCommandMap,
  dbTableColors,
  notificationChannelId,
  isInitialLoad,
) {
  const options = {
    client,
    dbCommandMap,
    dbTableColors,
    notificationChannelId,
    isInitialLoad,
    db,
  };

  let metadataRows;

  try {
    metadataRows = await getDeckMetadata(db);
  } catch (err) {
    console.error("[Scan] Query error for web_decks metadata:", err.message);
    return;
  }

  const { currentDeckIds, changedDeckIds } = findChangedDeckIds(
    metadataRows,
    isInitialLoad,
  );

  if (isInitialLoad) {
    try {
      await initializeDeckSync(
        db,
        deckTable,
        metadataRows,
        currentDeckIds,
        options,
      );
    } catch (err) {
      console.error("[Scan] Query error for web_decks:", err.message);
    }

    return;
  }

  try {
    await processChangedDecks(db, deckTable, changedDeckIds, options);
  } catch (err) {
    console.error("[Scan] Query error for changed web_decks:", err.message);
    return;
  }

  await removeDeletedDecks(deckTable, metadataRows, currentDeckIds, options);

  knownDeckIds = currentDeckIds;
}

async function getDeckbuilderMetadata(db) {
  const result = await db.query(`
    SELECT
      id,
      md5(
        concat_ws(
          '||',
          COALESCE(deckbuilder_name, ''),
          COALESCE(color, ''),
          COALESCE(userid, ''),
          COALESCE(aliases, ''),
          COALESCE(numb_of_decks::text, '')
        )
      ) AS row_hash
    FROM "web_deckbuilders"
  `);

  return result.rows || [];
}

async function getDeckbuilderRowsByIds(db, ids) {
  if (!ids.length) {
    return [];
  }

  const result = await db.query(
    `
      SELECT *
      FROM "web_deckbuilders"
      WHERE id = ANY($1::integer[])
    `,
    [ids],
  );

  return result.rows || [];
}
function getChangedDeckbuilderIds(metadataRows) {
  const currentIds = new Set();
  const changedIds = [];

  for (const row of metadataRows) {
    const id = normalizeId(row.id);

    if (id === null) continue;

    currentIds.add(id);

    if (
      !knownDeckbuilderIds.has(id) ||
      deckbuilderHashes.get(id) !== row.row_hash
    ) {
      changedIds.push(id);
    }
  }

  return { currentIds, changedIds };
}
async function fetchChangedDeckbuilderRows(db, changedIds) {
  try {
    return await getDeckbuilderRowsByIds(db, changedIds);
  } catch (err) {
    console.error(
      "[Scan] Query error for changed web_deckbuilders:",
      err.message,
    );
    return null;
  }
}

async function processChangedDeckbuilders(
  db,
  deckbuilderTable,
  metadataRows,
  changedIds,
  options,
) {
  if (changedIds.length === 0) return true;

  const changedRows = await fetchChangedDeckbuilderRows(db, changedIds);

  if (changedRows === null) return false;

  await processTableRows(deckbuilderTable, changedRows, options);

  const metadataById = new Map(
    metadataRows.map((row) => [normalizeId(row.id), row.row_hash]),
  );

  for (const row of changedRows) {
    const id = normalizeId(row.id);

    if (id !== null && metadataById.has(id)) {
      deckbuilderHashes.set(id, metadataById.get(id));
    }
  }

  return true;
}

function getCurrentDeckbuilderNames(metadataRows, dbCommandMap) {
  const names = new Set();

  for (const row of metadataRows) {
    const id = normalizeId(row.id);

    if (id === null) continue;

    const existing = dbCommandMap.get(`web_deckbuilders:${id}`);

    if (existing?.rowData?.deckbuilder_name) {
      names.add(existing.rowData.deckbuilder_name);
    }
  }

  return names;
}

async function cleanupDeletedDeckbuilders(
  deckbuilderTable,
  metadataRows,
  currentIds,
  options,
) {
  const seenKeys = new Set(
    [...currentIds].map((id) => `web_deckbuilders:${id}`),
  );

  const currentNames = getCurrentDeckbuilderNames(
    metadataRows,
    options.dbCommandMap,
  );

  await removeDeletedCommands(
    deckbuilderTable.table,
    seenKeys,
    currentNames,
    deckbuilderTable,
    options,
  );

  for (const previousId of knownDeckbuilderIds) {
    if (!currentIds.has(previousId)) {
      deckbuilderHashes.delete(previousId);
    }
  }

  knownDeckbuilderIds = currentIds;
}

async function syncDeckbuilders(db, deckbuilderTable, options) {
  let metadataRows;

  try {
    metadataRows = await getDeckbuilderMetadata(db);
  } catch (err) {
    console.error(
      "[Scan] Query error for web_deckbuilders metadata:",
      err.message,
    );
    return;
  }

  const { currentIds, changedIds } = getChangedDeckbuilderIds(metadataRows);

  const processed = await processChangedDeckbuilders(
    db,
    deckbuilderTable,
    metadataRows,
    changedIds,
    options,
  );

  if (!processed) return;

  await cleanupDeletedDeckbuilders(
    deckbuilderTable,
    metadataRows,
    currentIds,
    options,
  );

  lastDeckbuilderSyncAt = Date.now();
}
async function scanStaticTable(db, tableConfig, options) {
  let rows = [];

  try {
    const result = await db.query(`SELECT * FROM "${tableConfig.table}"`);

    rows = result.rows || [];
  } catch (err) {
    console.error(`[Scan] Query error for ${tableConfig.table}:`, err.message);

    return;
  }

  const { seenKeys, currentDeckNames } = await processTableRows(
    tableConfig,
    rows,
    options,
  );

  await removeDeletedCommands(
    tableConfig.table,
    seenKeys,
    currentDeckNames,
    tableConfig,
    options,
  );
}

async function initializeDeckbuilderHashes(db) {
  const metadataRows = await getDeckbuilderMetadata(db);

  deckbuilderHashes.clear();
  knownDeckbuilderIds.clear();

  for (const row of metadataRows) {
    const id = normalizeId(row.id);

    if (id === null) continue;

    knownDeckbuilderIds.add(id);
    deckbuilderHashes.set(id, row.row_hash);
  }
}

async function scanInitialTables(db, dbTables, options) {
  const staticTables = dbTables.filter(
    (tableConfig) => tableConfig.table !== "web_decks",
  );

  await Promise.all(
    staticTables.map(async (tableConfig) => {
      await scanStaticTable(db, tableConfig, options);

      if (tableConfig.table === "web_deckbuilders") {
        await initializeDeckbuilderHashes(db);
      }
    }),
  );

  lastDeckbuilderSyncAt = Date.now();
}

async function syncScheduledDeckbuilders(db, dbTables, options) {
  if (Date.now() - lastDeckbuilderSyncAt < DECKBUILDER_SYNC_INTERVAL) {
    return;
  }

  const deckbuilderTable = dbTables.find(
    (table) => table.table === "web_deckbuilders",
  );

  if (!deckbuilderTable) return;

  await syncDeckbuilders(db, deckbuilderTable, options);
}

async function scanAllTablesAndSync(
  db,
  dbTables,
  client,
  dbCommandMap,
  dbTableColors,
  notificationChannelId = null,
  isInitialLoad = false,
) {
  try {
    const resolvedDbCommandMap = resolveDbCommandMap(dbCommandMap);

    const options = {
      client,
      dbCommandMap: resolvedDbCommandMap,
      dbTableColors,
      notificationChannelId,
      isInitialLoad,
      db,
    };

    const deckTable = dbTables.find((table) => table.table === "web_decks");

    if (!deckTable) {
      console.error("[Scan] web_decks is missing from dbTables.");
      return;
    }

    await syncDecks(
      db,
      deckTable,
      client,
      resolvedDbCommandMap,
      dbTableColors,
      notificationChannelId,
      isInitialLoad,
    );

    if (isInitialLoad) {
      await scanInitialTables(db, dbTables, options);
      return;
    }

    await syncScheduledDeckbuilders(db, dbTables, options);
  } catch (err) {
    console.error("DB command loader error:", err);
  }
}

let syncQueue = Promise.resolve();

async function runSerializedDbSync(...args) {
  const run = async () => {
    return scanAllTablesAndSync(...args);
  };

  const previous = syncQueue;

  syncQueue = previous.then(run, run);

  return syncQueue;
}

module.exports = runSerializedDbSync;
