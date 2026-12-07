
const { EmbedBuilder, ChannelType } = require("discord.js");
const BUG_REPORT_CHANNEL_ID = "1579505484082454599";

let latestBugReportId = null;

function truncate(value, maxLength) {
  const text = String(value ?? "").trim();

  if (!text) {
    return "Not provided";
  }

  return text.length > maxLength
    ? `${text.slice(0, maxLength - 3)}...`
    : text;
}

function buildBugReportEmbed(report) {
  const embed = new EmbedBuilder()
    .setTitle(truncate(report.title || `Bug Report #${report.id}`, 256))
    .setDescription(truncate(report.description, 4000))
    .setColor(0xe74c3c)
    .addFields(
      {
        name: "Submitted By",
        value: truncate(
          report.discord_username || report.discord_id || "Unknown user",
          1024,
        ),
        inline: true,
      },
      {
        name: "Category",
        value: truncate(report.category, 1024),
        inline: true,
      },
      {
        name: "Priority",
        value: truncate(report.priority, 1024),
        inline: true,
      },
      {
        name: "Status",
        value: truncate(report.status, 1024),
        inline: true,
      },
      {
        name: "Page",
        value: report.page_url
          ? truncate(report.page_url, 1024)
          : "Not provided",
        inline: true,
      },
      {
        name: "Browser",
        value: truncate(report.browser, 1024),
        inline: true,
      },
      {
        name: "Operating System",
        value: truncate(report.operating_system, 1024),
        inline: true,
      },
    )
    .setFooter({
      text: `Tbot Bug Report #${report.id}`,
    });

  if (report.created_at) {
    const timestamp = new Date(report.created_at);

    if (!Number.isNaN(timestamp.getTime())) {
      embed.setTimestamp(timestamp);
    }
  }

  if (report.screenshot) {
    const screenshot = String(report.screenshot).trim();

    if (/^https?:\/\/\S+$/i.test(screenshot)) {
      embed.setImage(screenshot);
    }
  }

  return embed;
}

async function initializeBugReportWatcher() {
  try {
    const db = require("../index.js");

    const result = await db.query(`
      SELECT id
      FROM bug_reports
      ORDER BY id DESC
      LIMIT 1
    `);

    latestBugReportId = result.rows?.[0]?.id
      ? Number(result.rows[0].id)
      : 0;

    console.log(
      `[Bug Reports] Watcher initialized at report #${latestBugReportId}.`,
    );
  } catch (error) {
    console.error(
      "[Bug Reports] Failed to initialize bug report watcher:",
      error,
    );

    latestBugReportId = 0;
  }
}

async function processBugReports(client) {
  try {
    const db = require("../index.js");

    if (latestBugReportId === null) {
      await initializeBugReportWatcher();
      return;
    }

    const channel = await client.channels
      .fetch(BUG_REPORT_CHANNEL_ID)
      .catch(() => null);

    if (
      !channel ||
      ![ChannelType.GuildText, ChannelType.GuildAnnouncement].includes(
        channel.type,
      )
    ) {
      console.error("[Bug Reports] Destination channel not found or invalid.");
      return;
    }

    const result = await db.query(
      `
        SELECT *
        FROM bug_reports
        WHERE id > $1
        ORDER BY id ASC
      `,
      [latestBugReportId],
    );

    const reports = result.rows || [];

    await Promise.all(
      reports.map((report) =>
        channel.send({
          embeds: [buildBugReportEmbed(report)],
          allowedMentions: {
            parse: [],
          },
        }),
      ),
    );

    if (reports.length > 0) {
      latestBugReportId = Number(reports[reports.length - 1].id);

      reports.forEach((report) => {
        console.log(
          `[Bug Reports] Posted bug report #${report.id}: ${report.title || "Untitled"}.`,
        );
      });
    }
  } catch (error) {
    console.error("[Bug Reports] Error processing bug reports:", error);
  }
}

let watcherRunning = false;

async function startBugReportWatcher(client, runOnce = false) {
  if (watcherRunning) {
    console.log("[Bug Reports] Watcher already running.");
    return;
  }

  watcherRunning = true;

  await initializeBugReportWatcher();
  await processBugReports(client);

  console.log("[Bug Reports] Watcher started.");

  if (!runOnce) {
    setInterval(() => {
      void processBugReports(client);
    }, 30_000);
  }
}

module.exports = {
  startBugReportWatcher,
  initializeBugReportWatcher,
  processBugReports,
};
