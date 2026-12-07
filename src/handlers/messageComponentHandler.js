const {
  ModalBuilder,
  TextInputBuilder,
  ActionRowBuilder,
  TextInputStyle,
  MessageFlags,
} = require("discord.js");

const { handleCardInfo } = require("./cardInfoHandler.js");

const {
  handleDetectDecks,
  handleDetectDecksNavigation,
} = require("./detectDecksHandler.js");

const {
  handleDeckBuilderCategory,
} = require("./deckBuilderHandler.js");

const {
  handleHeroHelp,
  handleHeroDeckCategory,
  handleHeroDeckNavigation,
  handleHeroDeckBackToList,
  handleHeroCategorySelect,
} = require("./heroHandler.js");

const {
  handleTbotRoleSelection,
} = require("../features/misc/tbotRoles.js");

const {
  handleDeckbuilderPager,
} = require("../features/misc/deckbuilders.js");

const {
  handleDeckSuggestionConsent,
} = require("../features/decks/deckSuggestonConsent.js");


async function routeMessageComponent(interaction, db, client) {
  const { customId } = interaction;

  if (customId.startsWith("decksuggestion_consent_")) {
    return handleDeckSuggestionConsent(interaction, db);
  }

  if (customId.startsWith("cardinfo_")) {
    return handleCardInfo(interaction, db);
  }

  if (customId.startsWith("detectdecks_")) {
    const handled = await handleDetectDecks(interaction, db);
    if (handled) return;
  }

  if (
    customId.startsWith("deckcat_") ||
    customId.startsWith("decknav_") ||
    customId.startsWith("decklist_")
  ) {
    return handleDetectDecksNavigation(
      interaction,
      interaction.message.id,
      interaction.client,
    );
  }

  if (customId.startsWith("deckbuildercat_")) {
    return handleDeckBuilderCategory(interaction);
  }

  if (
    customId === "deckbuilderpager_prev" ||
    customId === "deckbuilderpager_next"
  ) {
    return handleDeckbuilderPager(interaction);
  }

  if (customId.startsWith("herocat_")) {
    return handleHeroCategorySelect(interaction);
  }

  if (customId.startsWith("herohelp_")) {
    return handleHeroHelp(interaction, db, client);
  }

  if (customId.startsWith("herodeck_")) {
    return handleHeroDeckCategory(interaction);
  }

  if (customId.startsWith("herodknav_")) {
    return handleHeroDeckNavigation(interaction);
  }

  if (customId.startsWith("herodklist_")) {
    return handleHeroDeckBackToList(interaction);
  }

  if (customId === "tbot_roles") {
    return handleTbotRoleSelection(interaction);
  }

  if (customId.startsWith("hangman-")) {
    return showHangmanModal(interaction);
  }
}

async function handleMessageComponent(interaction, db, client) {
  const { customId } = interaction;

  try {
    return await routeMessageComponent(interaction, db, client);
  } catch (error) {
    console.error(
      "Error handling message component",
      customId,
      error,
    );

    const replyPayload = {
      content:
        "Something went wrong while processing that button. Please try again later or ask an admin.",
      flags: MessageFlags.Ephemeral,
    };

    if (interaction.replied || interaction.deferred) {
      return interaction.followUp(replyPayload);
    }

    return interaction.reply(replyPayload);
  }
}


async function showHangmanModal(
  interaction,
) {
  const type =
    interaction.customId
      .split("-")
      .at(-1);

  const modal = new ModalBuilder()
    .setTitle(`Guess a ${type}`)
    .setCustomId(
      `hangman-guess-modal-${type}`,
    );

  const modalInput =
    new TextInputBuilder()
      .setCustomId(
        `hangman-${type}-input-field`,
      )
      .setLabel(
        `What ${type} would you like to guess?`,
      )
      .setMinLength(
        type === "letter" ? 1 : 2,
      )
      .setMaxLength(
        type === "letter" ? 1 : 25,
      )
      .setStyle(
        TextInputStyle.Short,
      );

  const row =
    new ActionRowBuilder({
      components: [modalInput],
    });

  modal.addComponents(row);

  await interaction.showModal(
    modal,
  );
}


module.exports = {
  handleMessageComponent,
};