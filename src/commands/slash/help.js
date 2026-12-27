

const { SlashCommandBuilder, EmbedBuilder } = require("discord.js");

const WEBSITE_URL = "https://pvzhtbot.com";

const WEBSITE_PAGES = [
  {
    name: "All Decks",
    path: "/decklists",
    description: "Browse Tbot Deck Database.",
  },
  {
    name: "Deck Builders",
    path: "/deckbuilders",
    description: "Explore community deck builders and their decks.",
  },
  {
    name: "Card Database",
    path: "/cardinfo",
    description: "Browse cards and view detailed card information.",
  },
  {
    name: "Hero Database",
    path: "/heroinfo",
    description: "Explore heroes and their abilities.",
  },
  {
    name: "Keep or Scrap",
    path: "/keeporscrap",
    description: "Get help deciding which cards to keep or scrap.",
  },
  {
    name: "Deck Guidelines",
    path: "/deckguidelines",
    description: "View guidelines and requirements for submitting decks.",
  },
  {
    name: "Suggestions",
    path: "/suggestions",
    description: "Suggest new features and improvements for Tbot.",
  },
  {
    name: "Bug Reports",
    path: "/bugreport",
    description: "Report issues with the Tbot website or Discord bot.",
  },
  {
    name: "Site Updates",
    path: "/updates",
    description: "See the latest Tbot website updates and improvements.",
  },
  {
    name: "Legacy Decks",
    path: "/legacydecks",
    description: "Browse older PvZ Heroes decklists not findable on the Discord Bot.",
  },
  {
    name: "Public Decks",
    path: "/publicdecks",
    description: "Browse decks uploaded by the PvZH community that are not findable on the Discord Bot.",
  },
  {
    name: "Discord Servers",
    path: "/servers",
    description: "Find PvZH Discord Servers.",
  },
  {
    name: "Tbot Profiles",
    path: "/users",
    description: "Browse public PvZH player profiles and explore their decklists, and card collections"
  }
];

const COMMAND_WEBSITE_PAGES = {
  database: "All Decks",
  deckbuilders: "Deck Builders",
  cardinfo: "Card Database",
  heroinfo: "Hero Database",
  keeporscrap: "Keep or Scrap",
  submitdeck: "Deck Guidelines",
  bugreport: "Bug Reports",
};

const STANDALONE_WEBSITE_PAGES = new Set([
  "Suggestions",
  "Site Updates",
  "Legacy Decks",
  "Public Decks",
  "Discord Servers",
  "Tbot Profiles"
]);
const OWNER_ONLY_COMMANDS = new Set([
  // Add owner-only command names here
  "adddeckbuilder",
  "setup-tbot-roles",
  "edittbotroles",
  "deletedeckbuilder",
  "deletedeck",
  "removestatus",
  "addstatus",
  "tbot-deck-classic",
  "updateavatar"
]);
function categorizeCommands(slashCommands) {
  const heroDecks = [];
  const others = [];

  for (const c of slashCommands) {
    if (OWNER_ONLY_COMMANDS.has(c.name)) continue;

    const mention = c.id
      ? `</${c.name}:${c.id}>`
      : `/${c.name}`;

    const isHeroDeck =
      c.name !== "herodecks" &&
      /decks$/i.test(c.name) &&
      /decks/i.test(c.description);

    const websitePageName = COMMAND_WEBSITE_PAGES[c.name];

    const websitePage = WEBSITE_PAGES.find(
      page => page.name === websitePageName
    );

    const websiteLink = websitePage
      ? ` ([Website](${WEBSITE_URL}${websitePage.path}))`
      : "";

    if (isHeroDeck) {
      heroDecks.push(`- ${mention} — ${c.description}`);
    } else {
      others.push(
  `- **${mention}**${websiteLink}\n${c.description}`
);
    }
  }

  return { heroDecks, others };
}

function buildFields(lines, maxLength = 1024) {
  const fields = [];
  let buffer = [];

  for (const line of lines) {
    const next = [...buffer, line].join("\n\n");

    if (next.length > maxLength) {
      if (buffer.length) {
        fields.push(buffer.join("\n\n"));
      }

      buffer = [line];
    } else {
      buffer.push(line);
    }
  }

  if (buffer.length) {
    fields.push(buffer.join("\n\n"));
  }

  return fields;
}

function buildWebsiteFields() {
  return WEBSITE_PAGES
    .filter(page => STANDALONE_WEBSITE_PAGES.has(page.name))
    .map(
      page =>
        `- **[${page.name}](${WEBSITE_URL}${page.path})**\n${page.description}`
    );
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName("help")
    .setDescription("View help commands for Tbot"),

 async execute(interaction) {
  await interaction.deferReply();

  try {
    const fetched =
      await interaction.client.application.commands.fetch();

    const slashCommands = Array.from(fetched.values())
      .map(cmd => ({
        id: cmd?.id,
        name: cmd?.name,
        description:
          cmd?.description || "No description provided.",
      }))
      .filter(cmd => cmd.name)
      .sort((a, b) => a.name.localeCompare(b.name));

    const { heroDecks, others } =
      categorizeCommands(slashCommands);

    const embed = new EmbedBuilder()
      .setColor("Random")
      .setTitle("Tbot Help")
      .setThumbnail(interaction.client.user.displayAvatarURL())
      .setDescription(
        `Explore Tbot's Discord commands and website features.\n\n` +
        `**Website:** [pvzhtbot.com](${WEBSITE_URL})`
      );

    buildFields(others).forEach((value, i) => {
      embed.addFields({
        name:
          i === 0
            ? "Slash Commands"
            : "Slash Commands (cont.)",
        value,
      });
    });

    buildFields(heroDecks).forEach((value, i) => {
      embed.addFields({
        name:
          i === 0
            ? "Hero Decks"
            : "Hero Decks (cont.)",
        value,
      });
    });

    buildFields(buildWebsiteFields()).forEach((value, i) => {
      embed.addFields({
        name:
          i === 0
            ? "Website Resources"
            : "Website Resources (cont.)",
        value,
      });
    });

    embed.setFooter({
      text: `Total Slash Commands: ${slashCommands.length}`,
    });

    return interaction.editReply({
      embeds: [embed],
    });
  } catch (error) {
    console.error("Help command error:", error);

    return interaction.editReply({
      content: "An error occurred while loading the help command.",
      embeds: [],
    });
  }
},
};
