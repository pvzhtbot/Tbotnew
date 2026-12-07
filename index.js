
/*
COPYRIGHT (C) 2026 Tbone All rights reserved.
This project is about the Plants vs Zombies Heroes card game
and showcases Unique and Viable optimized decks for the card game
Author: Tbone Gaming
*/

const { token, database_url } = require("./config.json");

const {
  Client,
  Partials,
  Collection,
  GatewayIntentBits,
} = require("discord.js");

const { Pool } = require("pg");

const client = new Client({
  partials: [Partials.Channel],
  intents: [GatewayIntentBits.Guilds],
});

const dbPool = new Pool({
  connectionString: database_url,
  ssl: {
    rejectUnauthorized: false,
  },
  application_name: "tbot_discord_bot",
  max: 3,
  connectionTimeoutMillis: 10000,
  idleTimeoutMillis: 10000,
});

const wait = (ms) =>
  new Promise((resolve) => setTimeout(resolve, ms));

async function executeWithRetry(queryFn, attempt = 1) {
  try {
    return await queryFn();
  } catch (error) {
    const retryableErrors = [
      "ECONNRESET",
      "ETIMEDOUT",
      "57P01",
      "57P02",
      "57P03",
    ];

    if (
      retryableErrors.includes(error?.code) &&
      attempt < 4
    ) {
      console.warn(
        `[DB] Database error (${error.code}), retrying in ${
          attempt * 2
        }s...`,
      );

      await wait(attempt * 2000);

      return executeWithRetry(queryFn, attempt + 1);
    }

    throw error;
  }
}

let activeDbQuery = Promise.resolve();

const serializedQuery = (...args) => {
  const runQuery = () =>
    executeWithRetry(() => dbPool.query(...args));

  const previousQuery = activeDbQuery;
  const nextQuery = previousQuery.then(runQuery, runQuery);

  activeDbQuery = nextQuery.catch(() => {});

  return nextQuery;
};

const db = new Proxy(dbPool, {
  get(target, prop, receiver) {
    if (prop === "query") {
      return serializedQuery;
    }

    if (prop === "execute") {
      return (...args) => serializedQuery(...args);
    }

    return Reflect.get(target, prop, receiver);
  },
});

module.exports = db;
client.db = db;

client.slashCommands = new Collection();

const fs = require("node:fs");
const path = require("node:path");

const foldersPath = path.join(__dirname, "src", "commands");
const commandFolders = fs.readdirSync(foldersPath);

for (const folder of commandFolders) {
  const commandsPath = path.join(foldersPath, folder);

  const commandFiles = fs
    .readdirSync(commandsPath)
    .filter((file) => file.endsWith(".js"));

  for (const file of commandFiles) {
    const filePath = path.join(commandsPath, file);
    const command = require(filePath);

    if ("data" in command && "execute" in command) {
      client.slashCommands.set(command.data.name, command);
    } else {
      console.log(
        `[WARNING] The command at ${filePath} is missing a required "data" or "execute" property.`,
      );
    }
  }
}

const eventsPath = path.join(__dirname, "src", "events");

const eventFiles = fs
  .readdirSync(eventsPath)
  .filter((file) => file.endsWith(".js"));

for (const file of eventFiles) {
  const filePath = path.join(eventsPath, file);
  const event = require(filePath);

  client.on(event.name, event.run);
}

void client.login(token);
