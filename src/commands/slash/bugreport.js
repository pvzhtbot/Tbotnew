const {
  SlashCommandBuilder,
  EmbedBuilder,
  MessageFlags,
  ChannelType,
} = require("discord.js");

const BUG_REPORT_FORUM_ID = "1579505484082454599";

module.exports = {
  data: new SlashCommandBuilder()
    .setName("bugreport")
    .setDescription("Report a bug in Tbot")
    .addStringOption((option) =>
      option
        .setName("command_name")
        .setDescription("The name of the command where you found the bug")
        .setRequired(true)
        .setAutocomplete(true),
    )
    .addStringOption((option) =>
      option
        .setName("bug_description")
        .setDescription("A detailed description of the bug")
        .setRequired(true),
    ),

  async autocomplete(interaction) {
    try {
      const focusedValue = interaction.options.getFocused();

      const fetched = await interaction.client.application.commands.fetch();

      const slashNames = Array.from(fetched.values())
        .map((cmd) => cmd?.name)
        .filter(Boolean);

      const choices = [...new Set(slashNames)].sort((a, b) =>
        a.localeCompare(b),
      );

      const searchTerm = focusedValue.toLowerCase().replaceAll(/\s+/g, "");

      const filtered = choices
        .filter((choice) =>
          choice.toLowerCase().replaceAll(/\s+/g, "").startsWith(searchTerm),
        )
        .slice(0, 25);

      await interaction.respond(
        filtered.map((choice) => ({
          name: choice,
          value: choice,
        })),
      );
    } catch (error) {
      console.error("[Bug Reports] Autocomplete error:", error);
      await interaction.respond([]);
    }
  },

  async execute(interaction) {
    await interaction.deferReply({
      flags: MessageFlags.Ephemeral,
    });

    try {
      const fetched = await interaction.client.application.commands.fetch();

      const slashNames = Array.from(fetched.values())
        .map((cmd) => cmd?.name)
        .filter(Boolean);

      const commandName = interaction.options.getString("command_name");
      const bugDescription = interaction.options.getString("bug_description");

      if (!slashNames.includes(commandName)) {
        await interaction.editReply({
          content:
            "The command name you provided does not exist. Please check the name and try again.",
        });
        return;
      }

      const forumChannel = await interaction.client.channels
        .fetch(BUG_REPORT_FORUM_ID)
        .catch(() => null);

      if (forumChannel?.type !== ChannelType.GuildForum) {
        throw new Error(
          `Bug report forum not found or invalid: ${BUG_REPORT_FORUM_ID}`,
        );
      }

      const embed = new EmbedBuilder()
        .setTitle("New Discord Bot Bug Report")
        .setColor("Random")
        .setAuthor({
          name: interaction.user.tag,
          iconURL: interaction.user.displayAvatarURL(),
        })
        .setDescription(bugDescription)
        .addFields(
          {
            name: "Command",
            value: `${commandName}`,
            inline: true,
          },
        )
        .setTimestamp();

      const thread = await forumChannel.threads.create({
        name: `Discord Bot Bug Report`,
        message: {
          embeds: [embed],
        },
      });

      await interaction.editReply({
        content: `Thank you for your bug report! Your report has been submitted: ${thread.url}`,
      });
    } catch (error) {
      console.error("[Bug Reports] Error submitting bug report:", error);

      await interaction.editReply({
        content:
          "There was an error processing your bug report. Please try again later.",
      });
    }
  },
};
