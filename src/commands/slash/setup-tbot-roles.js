
const {
  SlashCommandBuilder,
  ActionRowBuilder,
  MessageFlags,
} = require("discord.js");

const {
  buildTbotRoleEmbed,
  buildTbotRoleSelectMenu,
} = require("../../features/misc/tbotRoles.js");

const { ownerId } = require("../../../config.json");

const TBOT_ROLE_MESSAGE_ID = "1558329800915943516";

module.exports = {
  data: new SlashCommandBuilder()
    .setName("setup-tbot-roles")
    .setDescription("Update the Tbot role selection menu"),

  async execute(interaction) {
    if (interaction.user.id !== ownerId) {
      return interaction.reply({
        content: "Only the bot owner can use this command.",
        flags: MessageFlags.Ephemeral,
      });
    }

    try {
      const menu = await buildTbotRoleSelectMenu(interaction.guild);

      const components = [
        new ActionRowBuilder().addComponents(menu),
      ];

      let message;

      if (TBOT_ROLE_MESSAGE_ID !== "YOUR_EXISTING_MESSAGE_ID") {
        try {
          message = await interaction.channel.messages.fetch(
            TBOT_ROLE_MESSAGE_ID,
          );
        } catch (error) {
          if (error.code !== 10008) throw error;
        }
      }

      if (message) {
        await message.edit({
          embeds: [buildTbotRoleEmbed()],
          components,
        });
      } else {
        message = await interaction.channel.send({
          embeds: [buildTbotRoleEmbed()],
          components,
        });

        console.log("Tbot role message ID:", message.id);
      }

      await interaction.reply({
        content: message
          ? "Tbot's role selection menu has been updated."
          : "Tbot's role selection menu has been posted.",
        flags: MessageFlags.Ephemeral,
      });
    } catch (error) {
      console.error("Failed to update Tbot role menu:", error);

      await interaction.reply({
        content: "Failed to update the Tbot role menu. Check the bot logs.",
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};