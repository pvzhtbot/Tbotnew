const { ChannelType, EmbedBuilder } = require("discord.js");

const SITE_UPDATES_CHANNEL_ID = "1532126385873616976";

let latestSiteUpdateId = null;
let watcherRunning = false;

function getSiteUpdateCategoryLabel(category) {
  const labels = {
    new_feature: "New Feature",
    improvement: "Improvement",
    bug_fix: "Bug Fix",
    data: "Data",
    announcement: "Announcement",
    ui_design: "UI / Design",
    new_deck: "New Deck",
    deck_update: "Deck Update",
    deleted_deck: "Deleted Deck",
    other: "Other",
  };

  const normalizedCategory = String(category || "")
    .trim()
    .toLowerCase();

  return (
    labels[normalizedCategory] ||
    normalizedCategory
      .replace(/[_-]+/g, " ")
      .replace(/\b\w/g, (character) => character.toUpperCase()) ||
    "Update"
  );
}

function formatSiteUpdateDiscordContent(content) {
  return String(content || "").replace(
    /\]\((\/[^)\s]*)\)/g,
    "](https://pvzhtbot.com$1)",
  );
}

function buildSiteUpdateEmbed(update) {
  const fields = [
    {
      name: "Category",
      value: `**__${getSiteUpdateCategoryLabel(update.category)}__**`,
      inline: true,
    },
  ];

  if (update.page_url) {
    fields.push({
      name: "Related Page",
      value: `[View Page](${update.page_url})`,
      inline: true,
    });
  }

  return new EmbedBuilder()
    .setTitle(update.title || "Tbot Site Update")
    .setDescription(
      formatSiteUpdateDiscordContent(
        update.content || "No update description provided.",
      ),
    )
    .addFields(fields)
    .setColor("Random")
    .setFooter({
      text: `Tbot Site Update #${update.id}`,
    });
}

async function initializeSiteUpdateWatcher() {
  try {
    const db = require("../index.js");

    const result = await db.query(`
      SELECT id
      FROM site_updates
      WHERE published = TRUE
      ORDER BY id DESC
      LIMIT 1
    `);

    latestSiteUpdateId = result.rows?.[0]?.id ? Number(result.rows[0].id) : 0;

    console.log(
      `[Site Updates] Watcher initialized at update #${latestSiteUpdateId}.`,
    );
  } catch (error) {
    console.error(
      "[Site Updates] Failed to initialize site update watcher:",
      error,
    );

    latestSiteUpdateId = 0;
  }
}

async function processSiteUpdates(client) {
  try {
    const db = require("../index.js");

    const channel = client.channels.cache.get(SITE_UPDATES_CHANNEL_ID);

    if (channel?.type !== ChannelType.PublicThread) {
      console.error("[Site Updates] Thread channel not found or invalid.");
      return;
    }

    if (latestSiteUpdateId === null) {
      await initializeSiteUpdateWatcher();
      return;
    }

    const result = await db.query(
      `
        SELECT *
        FROM site_updates
        WHERE published = TRUE
          AND id > $1
        ORDER BY id ASC
      `,
      [latestSiteUpdateId],
    );

    const updates = result.rows || [];

    if (!updates.length) {
      return;
    }

    const roles = await channel.guild.roles.fetch();

    const role = roles.find(
      (guildRole) => guildRole.name.toLowerCase() === "web updates",
    );

    await Promise.all(
      updates.map((update) =>
        channel.send({
          content: role?.id ? `<@&${role.id}>` : undefined,
          embeds: [buildSiteUpdateEmbed(update)],
          allowedMentions: {
            parse: [],
            roles: role?.id ? [role.id] : [],
          },
        }),
      ),
    );

    latestSiteUpdateId = Number(updates[updates.length - 1].id);

    updates.forEach((update) => {
      console.log(
        `[Site Updates] Posted site update #${update.id}: ${update.title}`,
      );
    });
  } catch (error) {
    console.error("[Site Updates] Error processing site updates:", error);
  }
}

async function startSiteUpdateWatcher(client, runOnce = false) {
  if (runOnce) {
    if (latestSiteUpdateId === null) {
      await initializeSiteUpdateWatcher();
      return;
    }

    await processSiteUpdates(client);
    return;
  }

  if (watcherRunning) {
    console.log("[Site Updates] Watcher already running.");
    return;
  }

  watcherRunning = true;

  console.log("[Site Updates] Watcher started.");

  await initializeSiteUpdateWatcher();
  await processSiteUpdates(client);

  setInterval(() => {
   void processSiteUpdates(client);
  }, 30 * 1000);
}

module.exports = {
  startSiteUpdateWatcher,
  processSiteUpdates,
  initializeSiteUpdateWatcher,
};
