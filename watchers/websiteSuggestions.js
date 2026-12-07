const { ChannelType, EmbedBuilder } = require("discord.js");

const WEBSITE_SUGGESTION_FORUM_ID = "1547224571676196964";

const WEBSITE_SUGGESTION_TAG_MAP = {
  improvement: "1548396026736672828",
  ui: "1548396183574020126",
  feature: "1548396322141372466",
  performance: "1548396738199425055",
  other: "1548396818013094039",
};

const UPVOTE_EMOJI = "<:upvote:1081953853903220876>";
const DOWNVOTE_EMOJI = "<:downvote:1081953860534403102>";

let watcherRunning = false;

function getWebsiteSuggestionCategoryLabel(category) {
  const labels = {
    improvement: "Improvement",
    ui: "UI / Design",
    feature: "Feature",
    performance: "Performance",
    other: "Other",
  };

  return labels[String(category || "").toLowerCase()] || "Other";
}

function getWebsiteSuggestionTag(category) {
  const normalizedCategory = String(category || "")
    .trim()
    .toLowerCase();

  return WEBSITE_SUGGESTION_TAG_MAP[normalizedCategory] || null;
}

function buildWebsiteSuggestionEmbed(suggestion) {
  const category = String(suggestion.category || "")
    .trim()
    .toLowerCase();

  const categoryLabel = getWebsiteSuggestionCategoryLabel(category);
  const suggestedBy = suggestion.discord_username || "Unknown user";

  const fields = [
    {
      name: "Category",
      value: `**__${categoryLabel}__**`,
      inline: true,
    },
  ];

  if (suggestion.page_url) {
    fields.push({
      name: "Page",
      value: `[View Page](${suggestion.page_url})`,
      inline: false,
    });
  }

  return new EmbedBuilder()
    .setTitle(suggestion.title || "Website Suggestion")
    .setDescription(suggestion.description || "No description provided.")
    .addFields(fields)
    .setColor("Random")
    .setFooter({
      text: `Suggested by ${suggestedBy}`,
    });
}

async function processWebsiteSuggestions(client) {
  try {
    const db = require("../index.js");

    const forumChannel = client.channels.cache.get(
      WEBSITE_SUGGESTION_FORUM_ID,
    );

    if (forumChannel?.type !== ChannelType.GuildForum) {
      console.error(
        "[Website Suggestions] Forum channel not found or invalid.",
      );
      return;
    }

    const result = await db.query(`
      SELECT *
      FROM user_suggestions
      WHERE status = 'pending'
        AND discord_thread_id IS NULL
      ORDER BY created_at ASC
    `);

    await Promise.all(
      (result.rows || []).map((suggestion) =>
        processSingleWebsiteSuggestion(db, forumChannel, suggestion),
      ),
    );
  } catch (error) {
    console.error("[Website Suggestions] Error processing suggestions:", error);
  }
}

async function processSingleWebsiteSuggestion(db, forumChannel, suggestion) {
  try {
    console.log(
      `[Website Suggestions] Processing suggestion #${suggestion.id}: ${suggestion.title}`,
    );

    const tagId = getWebsiteSuggestionTag(suggestion.category);

    if (!tagId) {
      console.error(
        `[Website Suggestions] No forum tag configured for category "${suggestion.category}" on suggestion #${suggestion.id}.`,
      );
      return;
    }

    const availableTags = forumChannel.availableTags || [];

    const validTag = availableTags.find(
      (tag) => String(tag.id) === String(tagId),
    );

    if (!validTag) {
      console.error(
        `[Website Suggestions] Configured tag ${tagId} does not exist on forum channel ${forumChannel.id} for suggestion #${suggestion.id}.`,
      );
      return;
    }

    const thread = await forumChannel.threads.create({
      name: suggestion.title || "Website Suggestion",
      appliedTags: [validTag.id],
      message: {
        embeds: [buildWebsiteSuggestionEmbed(suggestion)],
      },
    });

    const starterMessage = await thread.fetchStarterMessage();

    if (starterMessage) {
      await starterMessage.pin();
      await starterMessage.react(UPVOTE_EMOJI);
      await starterMessage.react(DOWNVOTE_EMOJI);
    }

    const discordThreadUrl = `https://discord.com/channels/${thread.guild.id}/${thread.id}`;

    console.log(
      `[Website Suggestions] Saving Discord thread data for suggestion #${suggestion.id}:`,
      {
        threadId: thread.id,
        messageId: starterMessage ? starterMessage.id : null,
        threadUrl: discordThreadUrl,
      },
    );

    const updateResult = await db.query(
      `
        UPDATE user_suggestions
        SET
          discord_thread_id = $1,
          discord_message_id = $2,
          discord_thread_url = $3,
          updated_at = NOW()
        WHERE id = $4
      `,
      [
        thread.id,
        starterMessage ? starterMessage.id : null,
        discordThreadUrl,
        suggestion.id,
      ],
    );

    console.log(
      `[Website Suggestions] Database update affected ${updateResult.rowCount} row(s) for suggestion #${suggestion.id}.`,
    );

    if (updateResult.rowCount !== 1) {
      console.error(
        `[Website Suggestions] WARNING: Discord thread was created, but database update affected ${updateResult.rowCount} rows for suggestion #${suggestion.id}.`,
      );
      return;
    }

    console.log(
      `[Website Suggestions] Created thread ${thread.id} for suggestion #${suggestion.id} and saved Discord metadata.`,
    );
  } catch (error) {
    console.error(
      `[Website Suggestions] Failed to process suggestion #${suggestion.id}:`,
      error,
    );
  }
}

async function startWebsiteSuggestionWatcher(client, runOnce = false) {
  if (runOnce) {
    await processWebsiteSuggestions(client);
    return;
  }

  if (watcherRunning) {
    console.log("[Website Suggestions] Watcher already running.");
    return;
  }

  watcherRunning = true;

  console.log("[Website Suggestions] Watcher started.");

  await processWebsiteSuggestions(client);

  setInterval(() => {
   void processWebsiteSuggestions(client);
  }, 30 * 1000);
}

module.exports = {
  startWebsiteSuggestionWatcher,
  processWebsiteSuggestions,
};
