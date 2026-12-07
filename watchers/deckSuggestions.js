const {
  ChannelType,
  EmbedBuilder,
  ButtonBuilder,
  ButtonStyle,
  ActionRowBuilder,
} = require("discord.js");

const buildDeckEmbed = require("../src/features/decks/buildDeckEmbed.js");
const buildDeckEmbedFromRow = require("../src/features/decks/buildDeckEmbedFromRow.js");
const dbTableColors = require("../src/lib/db/dbTableColors.js");

const DECK_SUGGESTION_FORUM_ID = "1100160031128830104";

const COMPLETED_EMOJI = "✅";
const DECLINED_EMOJI = "❌";

const UPVOTE_EMOJI = "<:upvote:1081953853903220876>";
const DOWNVOTE_EMOJI = "<:downvote:1081953860534403102>";

let watcherRunning = false;

function getHeroTags(hero) {
  const normalizedHero = String(hero || "")
    .trim()
    .toLowerCase()
    .replace(/[-_\s]+/g, "");

  const heroTagMap = {
    captaincombustible: ["1100172143603482786"],
    chompzilla: ["1100171601045106819"],
    betacarrotina: ["1100171558263193700"],
    citron: ["1100171558263193700"],
    grassknuckles: ["1100171819148906628"],
    greenshadow: ["1100172254983241820"],
    nightcap: ["1100171997167747172"],
    rose: ["1100171855316406343"],
    solarflare: ["1100171646557491220"],
    spudow: ["1100171758256013412"],
    wallknight: ["1100171712391295006"],
    brainfreeze: ["1100170721994477668"],
    electricboogaloo: ["1100171042380578857"],
    superbrainz: ["1100170925208502282"],
    hugegigantacus: ["1100170925208502282"],
    impfinity: ["1100170791594762260"],
    immorticia: ["1100171253790285904"],
    neptuna: ["1100170647050649620"],
    rustbolt: ["1100171459785150585"],
    professorbrainstorm: ["1100171115504078901"],
    thesmash: ["1100171177529446492"],
    zmech: ["1100170981013729410"],
  };

  return heroTagMap[normalizedHero] || [];
}

function buildSuggestionEmbed(suggestion, existingDeck = null) {
  const isUpdate = suggestion.suggestion_type === "update";

  const suggestedBy =
    suggestion.suggested_by_display_name ||
    suggestion.suggested_by_username ||
    "Unknown user";

  const deckRow = {
    ...suggestion,
    name: suggestion.deck_name || "Untitled Deck",
  };

  const embed = buildDeckEmbed(deckRow, "Random");

  if (isUpdate) {
    embed.setTitle(`Update ${existingDeck?.name || "Untitled Deck"}`);
  }

  if (suggestion.aliases && String(suggestion.aliases).trim() !== "") {
    embed.addFields({
      name: "Aliases",
      value: String(suggestion.aliases),
      inline: true,
    });
  }

  const existingFooter = embed.data.footer?.text;

  embed.setFooter({
    text: [existingFooter, `Suggested by ${suggestedBy}`]
      .filter(Boolean)
      .join("\n"),
  });

  return embed;
}

async function processDeckSuggestions(client) {
  try {
    const db = require("../index.js");

    const consentResult = await db.query(`
      SELECT *
      FROM user_deck_suggestions
      WHERE status = 'pending'
        AND consent_status = 'awaiting_creator'
        AND consent_request_sent = FALSE
      ORDER BY created_at ASC
    `);

    await Promise.all(
      (consentResult.rows || []).map((suggestion) =>
        sendConsentRequest(client, db, suggestion),
      ),
    );

    const forumChannel = client.channels.cache.get(DECK_SUGGESTION_FORUM_ID);

    if (forumChannel?.type !== ChannelType.GuildForum) {
      console.error("[Deck Suggestions] Forum channel not found or invalid.");
      return;
    }

    const result = await db.query(`
      SELECT *
      FROM user_deck_suggestions
      WHERE status = 'pending'
        AND consent_status = 'confirmed'
      ORDER BY created_at ASC
    `);

    await Promise.all(
      (result.rows || []).map((suggestion) =>
        suggestion.discord_thread_id
          ? syncExistingSuggestion(db, forumChannel, suggestion)
          : processSingleSuggestion(db, forumChannel, suggestion),
      ),
    );

    await processCompletedAndDeclinedSuggestions(db, forumChannel);
  } catch (error) {
    console.error("[Deck Suggestions] Error processing suggestions:", error);
  }
}

function getChangedSuggestionFields(suggestion, deck) {
  const fields = [
    ["deck_name", "name"],
    ["hero", "hero"],
    ["side", "side"],
    ["category", "category"],
    ["archetype", "archetype"],
    ["creator", "creator"],
    ["inspiration", "inspiration"],
    ["optimization", "optimization"],
    ["description", "description"],
    ["image", "image"],
    ["cost", "cost"],
    ["aliases", "aliases"],
  ];

  return fields.filter(([suggestionField, deckField]) => {
    const suggestionValue = suggestion[suggestionField] ?? "";
    const deckValue = deck[deckField] ?? "";

    return JSON.stringify(suggestionValue) !== JSON.stringify(deckValue);
  });
}

function getValidAppliedTags(forumChannel, hero) {
  const availableTags = forumChannel.availableTags || [];

  return getHeroTags(hero).filter((tagId) =>
    availableTags.some((tag) => String(tag.id) === String(tagId)),
  );
}

async function getPublishedDeck(db, suggestion) {
  if (!suggestion.published_deckid) {
    console.error(
      `[Deck Suggestions] Update proposal #${suggestion.id} has no published_deckid.`,
    );
    return null;
  }

  const result = await db.query(
    `
      SELECT *
      FROM web_decks
      WHERE deckid = $1
      LIMIT 1
    `,
    [suggestion.published_deckid],
  );

  const publishedDeck = result.rows?.[0];

  if (!publishedDeck) {
    console.error(
      `[Deck Suggestions] Published deck #${suggestion.published_deckid} not found for proposal #${suggestion.id}.`,
    );
  }

  return publishedDeck || null;
}

async function updateSuggestionThread(
  forumChannel,
  suggestion,
  deck,
  publishedDeck,
  isUpdate,
) {
  const thread = await forumChannel.threads
    .fetch(suggestion.discord_thread_id)
    .catch(() => null);

  if (!thread) {
    console.error(
      `[Deck Suggestions] Could not fetch thread for suggestion #${suggestion.id}.`,
    );
    return false;
  }

  const message = await thread.messages
    .fetch(suggestion.discord_message_id)
    .catch(() => null);

  if (!message) {
    console.error(
      `[Deck Suggestions] Could not fetch message for suggestion #${suggestion.id}.`,
    );
    return false;
  }

  const syncedSuggestion = {
    ...suggestion,
    deck_name: deck.name,
    hero: deck.hero,
    side: deck.side,
    category: deck.category,
    archetype: deck.archetype,
    creator: deck.creator,
    inspiration: deck.inspiration,
    optimization: deck.optimization,
    description: deck.description,
    image: deck.image,
    cost: deck.cost,
    aliases: deck.aliases,
  };

  await message.edit({
    embeds: [
      buildSuggestionEmbed(syncedSuggestion, isUpdate ? publishedDeck : null),
    ],
  });

  const expectedThreadName = isUpdate
    ? `${publishedDeck.name || "Untitled Deck"} needs an update`
    : deck.name || "Deck Suggestion";

  if (thread.name !== expectedThreadName) {
    await thread.setName(expectedThreadName);
  }

  const validTags = getValidAppliedTags(forumChannel, deck.hero);
  const currentTagIds = thread.appliedTags || [];

  const tagsChanged =
    currentTagIds.length !== validTags.length ||
    currentTagIds.some((tagId) => !validTags.includes(String(tagId)));

  if (validTags.length && tagsChanged) {
    await thread.setAppliedTags(validTags);
  }

  return true;
}

async function saveSyncedSuggestion(db, suggestion, deck) {
  await db.query(
    `
      UPDATE user_deck_suggestions
      SET
        deck_name = $1,
        hero = $2,
        side = $3,
        category = $4,
        archetype = $5,
        creator = $6,
        inspiration = $7,
        optimization = $8,
        description = $9,
        image = $10,
        cost = $11,
        aliases = $12,
        last_synced_deck_modified_at = $13,
        updated_at = NOW()
      WHERE id = $14
    `,
    [
      deck.name,
      deck.hero,
      deck.side,
      deck.category,
      deck.archetype,
      deck.creator,
      deck.inspiration,
      deck.optimization,
      deck.description,
      deck.image,
      deck.cost,
      deck.aliases,
      deck.modified_at,
      suggestion.id,
    ],
  );
}

async function updateSuggestionSyncTimestamp(db, suggestion, deck) {
  const sourceModifiedAt = deck.modified_at
    ? new Date(deck.modified_at).getTime()
    : null;

  const lastSyncedAt = suggestion.last_synced_deck_modified_at
    ? new Date(suggestion.last_synced_deck_modified_at).getTime()
    : null;

  if (
    sourceModifiedAt === null ||
    !Number.isFinite(sourceModifiedAt) ||
    sourceModifiedAt === lastSyncedAt
  ) {
    return;
  }

  await db.query(
    `
      UPDATE user_deck_suggestions
      SET last_synced_deck_modified_at = $1
      WHERE id = $2
    `,
    [deck.modified_at, suggestion.id],
  );
}
function isSuggestionAlreadySynced(deck, suggestion) {
  const sourceModifiedAt = deck.modified_at
    ? new Date(deck.modified_at).getTime()
    : null;

  const lastSyncedAt = suggestion.last_synced_deck_modified_at
    ? new Date(suggestion.last_synced_deck_modified_at).getTime()
    : null;

  return (
    sourceModifiedAt !== null &&
    Number.isFinite(sourceModifiedAt) &&
    sourceModifiedAt === lastSyncedAt
  );
}
async function syncExistingSuggestion(db, forumChannel, suggestion) {
  try {
    const isUpdate = suggestion.suggestion_type === "update";

    const deckResult = await db.query(
      `
        SELECT *
        FROM user_decks
        WHERE id = $1
        LIMIT 1
      `,
      [suggestion.deck_id],
    );

    const deck = deckResult.rows?.[0];

    if (!deck) {
      console.error(
        `[Deck Suggestions] Source deck not found for suggestion #${suggestion.id}; deck_id=${suggestion.deck_id}, type=${suggestion.suggestion_type}.`,
      );
      return;
    }

    if (isSuggestionAlreadySynced(deck, suggestion)) {
      return;
    }

    const changedFields = getChangedSuggestionFields(suggestion, deck);

    if (!changedFields.length) {
      await updateSuggestionSyncTimestamp(db, suggestion, deck);
      return;
    }

    console.log(
      `[Deck Suggestions] Changes detected for #${suggestion.id}: ${changedFields
        .map(([field]) => field)
        .join(", ")}`,
    );

    console.log(
      `[Deck Suggestions] Differences for #${suggestion.id}:`,
      changedFields.map(([suggestionField, deckField]) => ({
        field: suggestionField,
        suggestion: suggestion[suggestionField],
        deck: deck[deckField],
      })),
    );

    const publishedDeck = isUpdate
      ? await getPublishedDeck(db, suggestion)
      : null;

    if (isUpdate && !publishedDeck) {
      return;
    }

    const threadUpdated = await updateSuggestionThread(
      forumChannel,
      suggestion,
      deck,
      publishedDeck,
      isUpdate,
    );

    if (!threadUpdated) {
      return;
    }

    await saveSyncedSuggestion(db, suggestion, deck);

    console.log(
      `[Deck Suggestions] Synced ${
        isUpdate ? "update proposal" : "suggestion"
      } #${suggestion.id}.`,
    );
  } catch (error) {
    console.error(
      `[Deck Suggestions] Failed to sync suggestion #${suggestion.id}:`,
      error,
    );
  }
}

async function processCompletedOrDeclinedSuggestion(
  db,
  forumChannel,
  suggestion,
) {
  const thread = await forumChannel.threads
    .fetch(suggestion.discord_thread_id)
    .catch(() => null);

  if (!thread) {
    console.error(
      `[Deck Suggestions] Could not fetch thread ${suggestion.discord_thread_id} for ${suggestion.status} suggestion #${suggestion.id}.`,
    );
    return;
  }

  const message = await thread.messages
    .fetch(suggestion.discord_message_id)
    .catch(() => null);

  if (!message) {
    console.error(
      `[Deck Suggestions] Could not fetch original message ${suggestion.discord_message_id} for suggestion #${suggestion.id}.`,
    );
    return;
  }

  await applySuggestionStatusReaction(message, suggestion);

  if (!thread.locked) {
    await thread.setLocked(true);

    console.log(
      `[Deck Suggestions] Locked ${suggestion.status} suggestion thread ${thread.id} for suggestion #${suggestion.id}.`,
    );
  }

  if (!thread.archived) {
    await thread.setArchived(true);

    console.log(
      `[Deck Suggestions] Archived ${suggestion.status} suggestion thread ${thread.id} for suggestion #${suggestion.id}.`,
    );
  }

  await saveSuggestionThreadUrl(db, thread, suggestion);
}

async function applySuggestionStatusReaction(message, suggestion) {
  const emoji =
    suggestion.status === "completed"
      ? COMPLETED_EMOJI
      : DECLINED_EMOJI;

  if (message.reactions.cache.has(emoji)) {
    return;
  }

  await message.react(emoji);

  console.log(
    `[Deck Suggestions] Added ${emoji} to ${suggestion.status} suggestion #${suggestion.id}.`,
  );
}

async function saveSuggestionThreadUrl(db, thread, suggestion) {
  if (suggestion.discord_thread_url) {
    return;
  }

  const discordThreadUrl = `https://discord.com/channels/${thread.guild.id}/${thread.id}`;

  await db.query(
    `
      UPDATE user_deck_suggestions
      SET
        discord_thread_url = $1,
        updated_at = NOW()
      WHERE id = $2
    `,
    [discordThreadUrl, suggestion.id],
  );
}

async function processCompletedAndDeclinedSuggestions(db, forumChannel) {
  try {
    const result = await db.query(`
      SELECT *
      FROM user_deck_suggestions
      WHERE status IN ('completed', 'declined')
        AND discord_thread_id IS NOT NULL
        AND discord_message_id IS NOT NULL
    `);

    await Promise.all(
      (result.rows || []).map((suggestion) =>
        processCompletedOrDeclinedSuggestion(
          db,
          forumChannel,
          suggestion,
        ).catch((error) => {
          console.error(
            `[Deck Suggestions] Failed to process ${suggestion.status} suggestion #${suggestion.id}:`,
            error,
          );
        }),
      ),
    );
  } catch (error) {
    console.error(
      "[Deck Suggestions] Error processing completed/declined suggestions:",
      error,
    );
  }
}

async function sendConsentRequest(client, db, suggestion) {
  try {
    if (suggestion.consent_request_sent) {
      return;
    }

    if (!suggestion.consent_creator_discord_id) {
      console.error(
        `[Deck Suggestions] Suggestion #${suggestion.id} has no creator Discord ID.`,
      );
      return;
    }

    const creator = await client.users.fetch(
      suggestion.consent_creator_discord_id,
    );

    const suggestedBy =
      suggestion.suggested_by_display_name ||
      suggestion.suggested_by_username ||
      "Unknown user";

    const embed = new EmbedBuilder()
      .setTitle("Deck Suggestion Permission Request")
      .setDescription(
        `**${suggestedBy}** wants to suggest your deck **${suggestion.deck_name}** to the Tbot Discord deck suggestion forum.\n\n` +
          "Do you give permission for this deck to be suggested?",
      )
      .addFields(
        {
          name: "Hero",
          value: suggestion.hero || "Unknown",
          inline: true,
        },
        {
          name: "Side",
          value: suggestion.side || "Unknown",
          inline: true,
        },
        {
          name: "Category",
          value: suggestion.category || "Unknown",
          inline: true,
        },
        {
          name: "Archetype",
          value: suggestion.archetype || "Unknown",
          inline: true,
        },
      )
      .setColor("Random");

    if (suggestion.image) {
      embed.setImage(suggestion.image);
    }

    const buttons = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`decksuggestion_consent_yes_${suggestion.id}`)
        .setLabel("Yes, Allow")
        .setStyle(ButtonStyle.Success),
      new ButtonBuilder()
        .setCustomId(`decksuggestion_consent_no_${suggestion.id}`)
        .setLabel("No, Decline")
        .setStyle(ButtonStyle.Danger),
    );

    await creator.send({
      embeds: [embed],
      components: [buttons],
    });

    await db.query(
      `
        UPDATE user_deck_suggestions
        SET consent_request_sent = TRUE
        WHERE id = $1
      `,
      [suggestion.id],
    );

    console.log(
      `[Deck Suggestions] Sent consent request for suggestion #${suggestion.id} to ${creator.tag}.`,
    );
  } catch (error) {
    console.error(
      `[Deck Suggestions] Failed to send consent request for suggestion #${suggestion.id}:`,
      error,
    );
  }
}

async function processSingleSuggestion(db, forumChannel, suggestion) {
  try {
    const isUpdate = suggestion.suggestion_type === "update";

    console.log(
      `[Deck Suggestions] Processing ${
        isUpdate ? "update proposal" : "new suggestion"
      } #${suggestion.id}: ${suggestion.deck_name}`,
    );

    const appliedTags = getHeroTags(suggestion.hero);

    if (!appliedTags.length) {
      console.error(
        `[Deck Suggestions] No forum tag configured for hero "${suggestion.hero}" on suggestion #${suggestion.id}.`,
      );
      return;
    }

    const availableTags = forumChannel.availableTags || [];

    const validTags = appliedTags.filter((tagId) =>
      availableTags.some((tag) => String(tag.id) === String(tagId)),
    );

    if (!validTags.length) {
      console.error(
        `[Deck Suggestions] Hero tag for "${suggestion.hero}" is unavailable on forum ${forumChannel.id}.`,
      );
      return;
    }

    let existingDeck = null;

    if (isUpdate) {
      if (!suggestion.published_deckid) {
        console.error(
          `[Deck Suggestions] Update proposal #${suggestion.id} has no published_deckid.`,
        );
        return;
      }

      const deckResult = await db.query(
        `
          SELECT *
          FROM web_decks
          WHERE deckid = $1
          LIMIT 1
        `,
        [suggestion.published_deckid],
      );

      existingDeck = deckResult.rows?.[0];

      if (!existingDeck) {
        console.error(
          `[Deck Suggestions] Published deck #${suggestion.published_deckid} not found for proposal #${suggestion.id}.`,
        );
        return;
      }
    }

    const thread = await forumChannel.threads.create({
      name: isUpdate
        ? `${existingDeck.name || "Untitled Deck"} needs an update`
        : suggestion.deck_name || "Deck Suggestion",
      appliedTags: validTags,
      message: {
        embeds: [buildSuggestionEmbed(suggestion, existingDeck)],
      },
    });

    const starterMessage = await thread.fetchStarterMessage();

    if (starterMessage) {
      await starterMessage.pin();
      await starterMessage.react(UPVOTE_EMOJI);
      await starterMessage.react(DOWNVOTE_EMOJI);
    }

    if (isUpdate) {
      const previousInfoEmbed = buildDeckEmbedFromRow(
        existingDeck,
        "web_decks",
        dbTableColors,
      );

      const previousInfoMessage = await thread.send({
        embeds: [previousInfoEmbed],
      });

      await previousInfoMessage.pin();
    }

    const discordThreadUrl = `https://discord.com/channels/${thread.guild.id}/${thread.id}`;

    const sourceDeckResult = await db.query(
      `
        SELECT modified_at
        FROM user_decks
        WHERE id = $1
        LIMIT 1
      `,
      [suggestion.deck_id],
    );

    const sourceModifiedAt = sourceDeckResult.rows?.[0]?.modified_at ?? null;

    const updateResult = await db.query(
      `
        UPDATE user_deck_suggestions
        SET
          discord_thread_id = $1,
          discord_message_id = $2,
          discord_thread_url = $3,
          last_synced_deck_modified_at = $4,
          updated_at = NOW()
        WHERE id = $5
      `,
      [
        thread.id,
        starterMessage ? starterMessage.id : null,
        discordThreadUrl,
        sourceModifiedAt,
        suggestion.id,
      ],
    );

    if (updateResult.rowCount !== 1) {
      console.error(
        `[Deck Suggestions] Thread created, but database update affected ${updateResult.rowCount} rows for suggestion #${suggestion.id}.`,
      );
      return;
    }

    console.log(
      `[Deck Suggestions] Created ${
        isUpdate ? "update proposal" : "suggestion"
      } thread ${thread.id} for suggestion #${suggestion.id}.`,
    );
  } catch (error) {
    console.error(
      `[Deck Suggestions] Failed to process suggestion #${suggestion.id}:`,
      error,
    );
  }
}

async function startDeckSuggestionWatcher(client, runOnce = false) {
  if (runOnce) {
    await processDeckSuggestions(client);
    return;
  }

  if (watcherRunning) {
    console.log("[Deck Suggestions] Watcher already running.");
    return;
  }

  watcherRunning = true;

  console.log("[Deck Suggestions] Watcher started.");

  await processDeckSuggestions(client);

  setInterval(() => {
    void processDeckSuggestions(client);
  }, 30 * 1000);
}

module.exports = {
  startDeckSuggestionWatcher,
  processDeckSuggestions,
};
