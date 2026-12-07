
const scanAllTablesAndSync = require("../lib/db/scanAllTablesAndSync");
const { startCommunityWatchers } = require("../../watchers/index.js");

const {
  deckNotificationChannelId,
  newDeckNotificationThreadId,
  updateDeckNotificationThreadId,
} = require("../../config.json");

const { Events, ActivityType } = require("discord.js");
const crypto = require("node:crypto");
const XLSX = require("xlsx");
const path = require("node:path");

const dbTables = [
  { table: "web_decks", prefix: "deck", category: "Decks" },
  { table: "web_cards", prefix: "cards", category: "cards" },
  { table: "web_deckbuilders", prefix: "db", category: "DeckBuilders" },
  { table: "helpcommands", prefix: "help", category: "Miscellaneous" },
  { table: "herocommands", prefix: "help", category: "Miscellaneous" },
];

const dbTableColors = {
  web_decks: "Random",
  Guardian: "#964B00",
  Kabloom: "Red",
  "Mega-Grow": "Green",
  Smarty: "White",
  Solar: "Yellow",
  Beastly: "Blue",
  Brainy: "Purple",
  Crazy: "Purple",
  Hearty: "Orange",
  Sneaky: "#000000",
};

const dbCommandMap = new Map();

const deckNotificationTargets = {
  defaultChannelId: deckNotificationChannelId,
  newDeckThreadId: newDeckNotificationThreadId,
  updateDeckThreadId: updateDeckNotificationThreadId,
};

module.exports = {
  name: Events.ClientReady,

  async run(client) {
    const db = require("../../index.js");

    try {
      await startCommunityWatchers(client);
    } catch (error) {
      console.error("[Community] Failed to start watchers:", error);
    }

    try {
      await scanAllTablesAndSync(
        db,
        dbTables,
        client,
        dbCommandMap,
        dbTableColors,
        deckNotificationTargets,
        true,
      );

      setInterval(() => {
        void scanAllTablesAndSync(
          db,
          dbTables,
          client,
          dbCommandMap,
          dbTableColors,
          deckNotificationTargets,
          false,
        ).catch((error) => {
          console.error("[DB Sync] Scheduled table sync failed:", error);
        });
      }, 60_000);
    } catch (error) {
      console.error("[DB Sync] Initial table sync failed:", error);
    }

    client.deckData = [];
    client.statusData = [];
    client.tourneyData = [];

    await updateDeckData(client, db);
    await updateStatusData(client, db);
    await updateTourneyData(client, db);

    console.log(`Tbot is in ${client.guilds.cache.size} servers`);

    client.user.setStatus("dnd");

    console.log(`${client.user.username} is online`);
    console.log(`${client.deckData.length} decks are in the tbot system`);
    console.log(
      `${client.statusData.length} custom statuses loaded from database`,
    );
    console.log(
      `${client.tourneyData.length} tournaments loaded from database`,
    );

    const youtubers = [
      "FryEmUp",
      "PvzTryHard",
      "PVZHTbot",
      "AirheadZ",
      "SurferZombieFan",
      "Mr. AP",
      "Outcastsage",
      "zagzig",
      "Xenoblast",
      "Sustained_x",
      "TinyGargantuar",
      "SybertoxGaming",
      "Something_From_Space",
      "stormallan",
      "creeperblade711",
      "Highlight Em Up",
    ];

    const streamers = [
      "FryEmUp",
      "first hero",
      "Sustained_x",
      "SurferZombieFan",
    ];

    const rotateStatus = () => {
      const randomYoutuber =
        youtubers[getSecureRandomIndex(youtubers.length)];

      const randomStreamer =
        streamers[getSecureRandomIndex(streamers.length)];

      const randomDeck =
        client.deckData[getSecureRandomIndex(client.deckData.length)];

      const randomTourney =
        client.tourneyData[getSecureRandomIndex(client.tourneyData.length)];

      const totalMembers = client.guilds.cache
        .map((guild) => guild.memberCount)
        .reduce((a, b) => a + b, 0);

      const customStatuses = client.statusData.map(
        (row) => row.status,
      );

      const dynamicStatuses = [
        `Watching every ${randomYoutuber} video`,
        `Waiting for ${randomYoutuber} next post`,
        `Playing ${randomDeck?.name || "PvZ Heroes"}`,
        `Throwing in ${randomTourney?.name || "a tournament"}`,
        `/help in ${client.guilds.cache.size} servers and serving decklists to ${totalMembers} users`,
        `Watching ${randomYoutuber}'s Latest Video`,
        `Watching ${randomStreamer}'s Latest Stream`,
        `Waiting for ${randomStreamer}'s next Stream`,
        `${client.deckData.length} decks are in the tbot system`,
        `Craft ${randomDeck?.name || "a deck"} today!`,
        `Stream Sniping ${randomStreamer}`,
      ];

      const allStatuses = [...customStatuses, ...dynamicStatuses];

      if (!allStatuses.length) {
        return;
      }

      const status = allStatuses[getSecureRandomIndex(allStatuses.length)];

      client.user.setActivity({
        type: ActivityType.Custom,
        name: status,
      });
    };

    rotateStatus();

    setInterval(rotateStatus, 300000);

    setInterval(async () => {
      await updateStatusData(client, db);
      await updateTourneyData(client, db);
    }, 1800000);

    setInterval(async () => {
      await updateDeckData(client, db);
    }, 3600000);
  },
};

function getSecureRandomIndex(length) {
  if (!length) return 0;

  const randomBytes = crypto.randomBytes(4);
  const randomValue = randomBytes.readUInt32BE(0);

  return Math.floor((randomValue / 0x100000000) * length);
}

async function updateDeckData(client, db) {
  try {
    console.log("Updating deck data...");

    const result = await db.query(`
      SELECT name
      FROM web_decks
      ORDER BY LOWER(name) ASC
    `);

    const rows = result.rows || [];

    client.deckData = rows;

    console.log(`Deck data updated: ${rows.length} decks`);
  } catch (error) {
    console.error("Error updating deck data:", error);
  }
}

async function updateStatusData(client, db) {
  try {
    console.log("Updating status data...");

    const result = await db.query(`
      SELECT status, creator
      FROM customstatus
      ORDER BY creator, status
    `);

    const statusRows = result.rows || [];

    const hasChanged =
      JSON.stringify(client.statusData) !== JSON.stringify(statusRows);

    if (!hasChanged) {
      console.log("Status data unchanged. Skipping Excel update.");
      return;
    }

    console.log(
      `Status data changed: ${client.statusData.length} → ${statusRows.length} statuses`,
    );

    client.statusData = statusRows;

    await createStatusExcel(statusRows);
  } catch (error) {
    console.error("Error updating status data:", error);
  }
}

async function updateTourneyData(client, db) {
  try {
    console.log("Updating tournament data...");

    const result = await db.query(`
      SELECT id, name
      FROM discord_servers
      WHERE name IS NOT NULL
        AND TRIM(name) <> ''
      ORDER BY id ASC
    `);

    const tourneyRows = result.rows || [];

    const hasChanged =
      JSON.stringify(client.tourneyData) !== JSON.stringify(tourneyRows);

    if (!hasChanged) {
      console.log("Tournament data unchanged.");
      return;
    }

    console.log(
      `Tournament data changed: ${client.tourneyData.length} → ${tourneyRows.length} tournaments`,
    );

    client.tourneyData = tourneyRows;
  } catch (error) {
    console.error("Error updating tournament data:", error);
  }
}

async function createStatusExcel(statusData) {
  try {
    const workbook = XLSX.utils.book_new();

    const data = [
      ["Status", "Creator"],
      ...statusData.map((row) => [row.status, row.creator]),
    ];

    const worksheet = XLSX.utils.aoa_to_sheet(data);

    const maxWidth = 100;

    const colWidths = [
      {
        wch: Math.min(
          Math.max(...data.map((row) => (row[0] || "").toString().length)),
          maxWidth,
        ),
      },
      {
        wch: Math.min(
          Math.max(...data.map((row) => (row[1] || "").toString().length)),
          maxWidth,
        ),
      },
    ];

    worksheet["!cols"] = colWidths;

    XLSX.utils.book_append_sheet(workbook, worksheet, "Custom Statuses");

    const filePath = path.join(
      __dirname,
      "..",
      "..",
      "custom_statuses.xlsx",
    );

    XLSX.writeFile(workbook, filePath);

    console.log(`Excel file updated: ${filePath}`);
    console.log(`Total statuses: ${statusData.length}`);
  } catch (error) {
    console.error("Error creating status Excel file:", error);
  }
}
