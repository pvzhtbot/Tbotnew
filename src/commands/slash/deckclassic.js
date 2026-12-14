const {
  SlashCommandBuilder,
  ContainerBuilder,
  TextDisplayBuilder,
  SeparatorSpacingSize,
  MediaGalleryBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
} = require("discord.js");
const { ownerId } = require("../../../config.json");
const TARGET_CHANNEL_ID = "1044038030505283664";
const MESSAGE_ID = "1574288895539945473";
module.exports = {
  data: new SlashCommandBuilder()
    .setName("tbot-deck-classic")
    .setDescription("Send the Tbot deck-classic announcement."),

  async execute(interaction) {
    await interaction.deferReply({ ephemeral: true });
    if (interaction.user.id !== ownerId) {
      return interaction.editReply({
        content: "Only the bot owner can use this command.",
      });
    }
    try {
      const channel =
        await interaction.client.channels.fetch(TARGET_CHANNEL_ID);

      if (!channel?.isTextBased()) {
        throw new Error("Target channel is not a text channel.");
      }

      const anniversaryContainer = new ContainerBuilder()
        .setAccentColor(0xadd8e6)
        .addTextDisplayComponents(
          new TextDisplayBuilder().setContent(
            [
              "## Announcing the Tbot Deck Classic",
              "## What is the Tbot Deck Classic",
              "",
              "The Tbot Deck Classic is not a tournament, it is an monthly event  where <@625172218120372225> will pick 5 random plant decks and 5 random zombie decks from public decks(User uploaded decks not offical Tbot DB Decks).",
              "",
              "Tbone will pick a random deck, play it into ladder until the deck loses. Once that deck loses it will be out and the next deck will be randomly selected.",
              "",
              "The deck with the most **wins** would get showcased on the Tbot homepage as **the deck of the month** and the creator of the winning deck would get the special **Tbot deck classic winner role**",
              "",
              "The point of the tbot deck classic is to determine who has the best user uploaded deck and make it the deck of the month.",
            ].join("\n"),
          ),
        )
        .addActionRowComponents(
          new ActionRowBuilder().addComponents(
            new ButtonBuilder()
              .setLabel("Public Decks Page")
              .setStyle(ButtonStyle.Link)
              .setEmoji("<:green_lantern_swab:1574286344811716669>")
              .setURL("https://pvzhtbot.com/publicdecks"),
          ),
        )
        .addSeparatorComponents((separator) =>
          separator.setSpacing(SeparatorSpacingSize.Large),
        )
        .addTextDisplayComponents(
          new TextDisplayBuilder().setContent(
            [
              "## Rules of the Tbot deck classic",
              "Credit to <@710134009140609024> for the help workshopping these rules",
              "",
              "1. No Modification of offical Tbot DB decks (uploading your version of Trickstache, sham control, logbait etc would not be included). If these happen to get selected while on stream a reroll for a new deck will occur. This means all decklists must be original",
              "",
              "2. The deck creators must be in the discord server ",
              "",
              "3. Creators will only get one deck selected. Once a deck by a certain creator has been picked, their decks may not be selected in the random queue again. If a deck by a certain creator gets selected a 2nd time throughout the stream, a deck reroll will occur.",
              "",
              "4. You must have a discord account linked to the tbot website and your profile must be set up to public not private in order to participate(Private profile will not show up in public decks)",
              "",
              "5. Any deck categories will be accepted including budget. ",
              "",
              "6. No Decks made in PvZHeroes Mods or deckbuilding websites. All Decks entered must be made in the original pvzh game. PVZH Modded decks or decks made on a deckbuilder website usually get deleted by Tbone if they are uploaded onto the site in general anyways.",
              "",
              "7. User Uploaded decks that have been accepted into Tbot's offical DB can not be selected. If one of these decks are selected a reroll for a new deck will occur.",
              "",
              "8. Deck that won last months deck classic can not be reselected (Wildtron)"
            ].join("\n"),
          ),
        )
        .addActionRowComponents(
          new ActionRowBuilder().addComponents(
            new ButtonBuilder()
              .setLabel("Tbot's Official DB")
              .setStyle(ButtonStyle.Link)
              .setEmoji("<:darth_vader_swabbie:1574281767299448832>")
              .setURL("https://pvzhtbot.com/decklists"),
          ),
        )
        .addSeparatorComponents((separator) =>
          separator.setSpacing(SeparatorSpacingSize.Large),
        )
        .addTextDisplayComponents(
          new TextDisplayBuilder().setContent(
            [
              "## How to upload tbot decks",
              "Visit the Tbot Website log in with discord. After logging in find your icon and username in the navbar then click on it -> user dashbaord -> My Decklists -> Manage -> + Add Deck button and fill out the fourm.",
              "",
              "If you have a deck on the Tbot website you may still edit it before the tbot deck clssic happens, however if you make changes after your deck has been selected Tbone will not edit or replay the deck on stream.",
              "",
              "In order to edit a deck on the Tbot website you must go to your deck manager click on a deck then click edit deck and fill out whatever needs to change (deck image, cards and card ratios) then click save deck.",
            ].join("\n"),
          ),
        )
        .addActionRowComponents(
          new ActionRowBuilder().addComponents(
            new ButtonBuilder()
              .setLabel("Tbot Website")
              .setStyle(ButtonStyle.Link)
              .setEmoji("<:thanksgiving_swabbie:1574273734808834078>")
              .setURL("https://pvzhtbot.com"),
          ),
        )
        .addTextDisplayComponents(
          new TextDisplayBuilder().setContent(
            [
              "## How to know which decks get selected",
              "You can watch the deck classic stream where the decks will be randomly selected on or check the <#1574280075757756546> thread.",
              "",
              "The tbot deck classic thread is where the winners and the decks used will be announced at the end of the tbot deck classic stream. The tbot deck classic stream vod will also be posted here for people to watch who missed it.",
            ].join("\n"),
          ),
        )
        .addSeparatorComponents((separator) =>
          separator.setSpacing(SeparatorSpacingSize.Large),
        )
        .addTextDisplayComponents(
          new TextDisplayBuilder().setContent(
            [
              "## When is the tbot deck classic",
              "",
              "The Tbot deck classic will be on <t:1799937000:R>. It will be streamed on both Twitch and Youtube at this time, make sure to follow or subscribe to the channels if you haven't already!",
              "This means you will have three weeks to upload any decks that you may want to be selected to enter the tbot classic onto the website.",
              "",
              "Credit to <@710701184293535795>, and <@860621866183557170> for the related Tbot artwork.",
              "",
              "Credit to <@860621866183557170> for the deck of the month suggestion <#1574237402896011265>",
            ].join("\n"),
          ),
        )
        .addMediaGalleryComponents(
          new MediaGalleryBuilder().addItems(
            (media) =>
              media.setURL("https://cdn.pvzhtbot.com/tbotdeckclassic.webp"),
            (media) =>
              media.setURL(
                "https://cdn.pvzhtbot.com/art/flowerr/johncena_swabbie.png",
              ),
            (media) =>
              media.setURL(
                "https://cdn.pvzhtbot.com/art/airheadz/public_deck_banner.webp",
              ),
          ),
        )
        .addActionRowComponents(
          new ActionRowBuilder().addComponents(
            new ButtonBuilder()
              .setLabel("Public Decks Page")
              .setStyle(ButtonStyle.Link)
              .setEmoji("<:batman:1373302805326200842>")
              .setURL("https://pvzhtbot.com/publicdecks"),
            new ButtonBuilder()
              .setLabel("Tbot YouTube")
              .setStyle(ButtonStyle.Link)
              .setEmoji("<:YouTube:1558316910779572374>")
              .setURL("https://www.youtube.com/@PVZHTbot"),
            new ButtonBuilder()
              .setLabel("Tbot Twitch")
              .setStyle(ButtonStyle.Link)
              .setEmoji("<:twitch:1558317054451519511>")
              .setURL("https://www.twitch.tv/pvzhtbot"),
          ),
        );
      const announcement = await channel.messages.fetch(MESSAGE_ID);

      await announcement.edit({
        flags: MessageFlags.IsComponentsV2,
        components: [anniversaryContainer],
      });

      await interaction.editReply({
        content: `Successfully updated the Tbot Deck Classic announcement in <#${TARGET_CHANNEL_ID}>!\nMessage ID: ${announcement.id}`,
      });
    } catch (error) {
      console.error("Error sending Tbot anniversary announcement:", error);

      await interaction.editReply({
        content: "An error occurred while sending the announcement.",
      });
    }
  },
};
