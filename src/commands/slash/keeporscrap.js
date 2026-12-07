const { SlashCommandBuilder, MessageFlags } = require("discord.js");

const keepOrScrapFeature = require("../../features/misc/keeporscrap.js");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("keeporscrap")
    .setDescription("View Keep or Scrap tiers")
    .addStringOption((option) =>
      option
        .setName("side")
        .setDescription("Choose which part of the guide to view")
        .setRequired(true)
        .addChoices(
          {
            name: "Intro/Explanation",
            value: "intro",
          },
          {
            name: "Plants",
            value: "plants",
          },
          {
            name: "Zombies",
            value: "zombies",
          },
          {
            name: "FAQ",
            value: "faq",
          },
        )
    ),

 async execute(interaction) {
  try {
    const side = interaction.options.getString("side");

    const {
      introContainers,
      faqContainers,
      plantContainers,
      zombieContainers,
    } = await keepOrScrapFeature.buildKeepOrScrapContainers(
      interaction.client,
    );

    let containers = [];

    switch (side) {
      case "intro":
        containers = introContainers;
        break;
      case "faq":
        containers = faqContainers;
        break;
      case "plants":
        containers = plantContainers;
        break;
      case "zombies":
        containers = zombieContainers;
        break;
      default:
        containers = [];
        break;
    }

    if (!containers?.length) {
      return interaction.reply({
        content: "❌ No Keep or Scrap data was found for that section.",
        flags: MessageFlags.Ephemeral,
      });
    }

    await interaction.reply({
      components: [containers[0]],
      flags: MessageFlags.IsComponentsV2,
      allowedMentions: {
        parse: [],
      },
    });

    await Promise.all(
      containers.slice(1).map((container) =>
        interaction.channel.send({
          components: [container],
          flags: MessageFlags.IsComponentsV2,
          allowedMentions: {
            parse: [],
          },
        }),
      ),
    );
  } catch (error) {
    console.error("Error executing command: keeporscrap", error);

    if (interaction.replied || interaction.deferred) {
      try {
        await interaction.editReply({
          content: "❌ An error occurred while loading the Keep or Scrap list.",
          components: [],
        });
      } catch (editError) {
        console.error(
          "Could not edit Keep or Scrap error reply:",
          editError,
        );
      }

      return;
    }

    try {
      await interaction.reply({
        content: "❌ An error occurred while loading the Keep or Scrap list.",
        flags: MessageFlags.Ephemeral,
      });
    } catch (replyError) {
      console.error(
        "Could not send Keep or Scrap error reply:",
        replyError,
      );
    }
  }
},
};