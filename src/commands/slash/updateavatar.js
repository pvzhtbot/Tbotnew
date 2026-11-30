const {
  SlashCommandBuilder,
  EmbedBuilder,
  MessageFlags,
} = require("discord.js");

const { ownerId } = require("../../../config.json");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("updateavatar")
    .setDescription("Update a user's Tbot profile avatar from Discord.")
    .addUserOption((option) =>
      option
        .setName("user")
        .setDescription("The user whose profile avatar you want to update.")
        .setRequired(true),
    ),

  async execute(interaction) {
    if (interaction.user.id !== ownerId) {
      return interaction.reply({
        content: "You do not have permission to use this command.",
        flags: MessageFlags.Ephemeral,
      });
    }

    await interaction.deferReply({
      flags: MessageFlags.Ephemeral,
    });

    const db = require("../../../index.js");

    const user = interaction.options.getUser("user");

    try {
      const avatar = user.displayAvatarURL({
        extension: "png",
        size: 512,
      });

      const { rows } = await db.query(
        `
          UPDATE user_profiles
          SET avatar = $1
          WHERE discord_id = $2
          RETURNING discord_id, avatar
        `,
        [avatar, user.id],
      );

      if (!rows || rows.length === 0) {
        return interaction.editReply({
          content: `No Tbot profile was found for ${user.tag}.`,
        });
      }

      const embed = new EmbedBuilder()
        .setColor(0x8fe38b)
        .setTitle("Profile Avatar Updated")
        .setDescription(
          `Successfully updated ${user}'s Tbot profile avatar.`,
        )
        .setThumbnail(avatar)
        .addFields(
          {
            name: "User",
            value: `${user.tag} (<@${user.id}>)`,
          },
          {
            name: "Discord ID",
            value: user.id,
          },
        )
        .setFooter({
          text: "Tbot Profile Management",
        });

      return interaction.editReply({
        embeds: [embed],
      });
    } catch (error) {
      console.error("Error updating profile avatar:", error);

      return interaction.editReply({
        content: "An error occurred while updating the user's profile avatar.",
      });
    }
  },
};