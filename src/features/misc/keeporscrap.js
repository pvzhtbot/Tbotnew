const {
  ContainerBuilder,
  ThumbnailBuilder,
  SectionBuilder,
  TextDisplayBuilder,
  SeparatorSpacingSize,
  MessageFlags,
} = require("discord.js");

const MAX_DISPLAYABLE_TEXT = 3800;

function splitText(text, maxLength = MAX_DISPLAYABLE_TEXT) {
  const value = String(text || "").trim();

  if (!value) {
    return ["No information provided."];
  }

  if (value.length <= maxLength) {
    return [value];
  }

  const chunks = [];
  let remaining = value;

  while (remaining.length > maxLength) {
    let splitAt = remaining.lastIndexOf("\n\n", maxLength);

    if (splitAt <= 0) {
      splitAt = remaining.lastIndexOf("\n", maxLength);
    }

    if (splitAt <= 0) {
      splitAt = remaining.lastIndexOf(" ", maxLength);
    }

    if (splitAt <= 0) {
      splitAt = maxLength;
    }

    chunks.push(remaining.slice(0, splitAt).trim());
    remaining = remaining.slice(splitAt).trim();
  }

  if (remaining.length > 0) {
    chunks.push(remaining);
  }

  return chunks;
}

async function getKeepOrScrapData(client) {
  const db = client.db || require("../../../index.js");

  const result = await db.query(`
    SELECT
      tierid,
      side,
      class,
      image,
      reasoning,
      faq,
      creator
    FROM web_keep_or_scrap
    ORDER BY tierid ASC
  `);

  return result.rows || [];
}

function buildClassSection(row, textOverride = null) {
  const className = String(row?.class || "Unknown Class").trim();

  const reasoning = String(
    textOverride !== null
      ? textOverride
      : row?.reasoning || "No reasoning provided.",
  ).trim();

  const text = new TextDisplayBuilder().setContent(
    `# ${className}\n${reasoning}`,
  );

  const imageUrl = String(row?.image || "").trim();

  if (imageUrl) {
    try {
      const thumbnail = new ThumbnailBuilder().setURL(imageUrl);

      return new SectionBuilder()
        .addTextDisplayComponents(text)
        .setThumbnailAccessory(thumbnail);
    } catch (error) {
      console.error(
        `Invalid image URL for Keep or Scrap class "${className}":`,
        imageUrl,
        error,
      );
    }
  }

  return text;
}

async function buildIntroContainers(client, introRow) {
  if (!introRow) {
    return [];
  }

  const containers = [];

  const creatorId = "256910306003910658";

  const user = await client.users.fetch(creatorId).catch(() => null);

  const introTitle = new TextDisplayBuilder().setContent(
    "# Keep or Scrap Created By <@256910306003910658>.",
  );

  const firstContainer = new ContainerBuilder();

  if (user) {
    const authorImage = new ThumbnailBuilder().setURL(user.displayAvatarURL());

    const authorSection = new SectionBuilder()
      .addTextDisplayComponents(introTitle)
      .setThumbnailAccessory(authorImage);

    firstContainer.addSectionComponents(authorSection);
  } else {
    firstContainer.addTextDisplayComponents(introTitle);
  }

  firstContainer.addSeparatorComponents((separator) =>
    separator.setSpacing(SeparatorSpacingSize.Large),
  );

  const introText = String(
    introRow?.reasoning || "No introduction provided.",
  ).trim();

  const introChunks = splitText(introText);
  const firstChunk = introChunks.shift();

  if (firstChunk) {
    firstContainer.addTextDisplayComponents(
      new TextDisplayBuilder().setContent(firstChunk),
    );
  }

  firstContainer.setAccentColor(16777215);
  containers.push(firstContainer);

  for (const chunk of introChunks) {
    const container = new ContainerBuilder();

    container.addTextDisplayComponents(
      new TextDisplayBuilder().setContent(chunk),
    );

    container.setAccentColor(16777215);
    containers.push(container);
  }

  return containers;
}

function createFaqContainer() {
  const container = new ContainerBuilder();

  container.addTextDisplayComponents(
    new TextDisplayBuilder().setContent("# Frequently Asked Questions"),
  );

  return {
    container,
    textLength: "# Frequently Asked Questions".length,
    hasContent: false,
  };
}

function appendFaqChunk(state, chunk) {
  const separatorLength = state.hasContent ? 2 : 0;
  const projectedLength = state.textLength + separatorLength + chunk.length;

  if (state.hasContent && projectedLength > MAX_DISPLAYABLE_TEXT) {
    state.container.setAccentColor(16777215);

    return {
      container: state.container,
      ...createFaqContainer(),
    };
  }

  if (state.hasContent) {
    state.container.addSeparatorComponents((separator) =>
      separator.setSpacing(SeparatorSpacingSize.Large),
    );

    state.textLength += 2;
  }

  state.container.addTextDisplayComponents(
    new TextDisplayBuilder().setContent(chunk),
  );

  state.textLength += chunk.length;
  state.hasContent = true;

  return state;
}

function buildFaqContainers(faqRows) {
  if (!faqRows.length) {
    return [];
  }

  const containers = [];
  let state = createFaqContainer();

  for (const row of faqRows) {
    const faqText = String(row?.faq || "").trim();

    if (!faqText) continue;

    for (const chunk of splitText(faqText)) {
      if (
        state.hasContent &&
        state.textLength + 2 + chunk.length > MAX_DISPLAYABLE_TEXT
      ) {
        containers.push(state.container);
        state = createFaqContainer();
      }

      state = appendFaqChunk(state, chunk);
    }
  }

  if (state.hasContent) {
    state.container.setAccentColor(16777215);
    containers.push(state.container);
  }

  return containers;
}

function createSideContainer() {
  return {
    container: new ContainerBuilder(),
    textLength: 0,
    classes: 0,
  };
}

function flushSideContainer(state, containers, accentColor) {
  if (state.classes === 0) return createSideContainer();

  state.container.setAccentColor(accentColor);
  containers.push(state.container);

  return createSideContainer();
}

function addSideSeparator(state) {
  state.container.addSeparatorComponents((separator) =>
    separator.setSpacing(SeparatorSpacingSize.Large),
  );

  state.textLength += 2;
}

function addClassSection(state, row, chunk) {
  if (state.classes > 0) {
    addSideSeparator(state);
  }

  state.container.addSectionComponents(buildClassSection(row, chunk));

  state.textLength += chunk.length;
  state.classes++;
}

function addClassTextChunk(state, chunk) {
  if (state.textLength > 0) {
    addSideSeparator(state);
  }

  state.container.addTextDisplayComponents(
    new TextDisplayBuilder().setContent(chunk),
  );

  state.textLength += chunk.length;
}

function normalizeSideRow(row) {
  return String(row?.side || "")
    .trim()
    .toLowerCase();
}

function isSideRow(row, side) {
  const rowSide = normalizeSideRow(row);

  return side === "plant"
    ? rowSide === "plant" || rowSide === "plants"
    : rowSide === "zombie" || rowSide === "zombies";
}

function processSideRow(state, row, containers, accentColor) {
  const className = String(row?.class || "Unknown Class").trim();
  const reasoning = String(row?.reasoning || "No reasoning provided.").trim();

  const chunks = splitText(
    `# ${className}\n${reasoning}`,
    MAX_DISPLAYABLE_TEXT,
  );

  if (chunks.length === 1) {
    const projectedLength = state.textLength + 2 + chunks[0].length;

    if (state.classes > 0 && projectedLength > MAX_DISPLAYABLE_TEXT) {
      state = flushSideContainer(state, containers, accentColor);
    }

    addClassSection(state, row, chunks[0]);
    return state;
  }

  if (state.classes > 0) {
    state = flushSideContainer(state, containers, accentColor);
  }

  addClassSection(state, row, chunks[0]);

  for (const chunk of chunks.slice(1)) {
    if (
      state.textLength > 0 &&
      state.textLength + 2 + chunk.length > MAX_DISPLAYABLE_TEXT
    ) {
      state = flushSideContainer(state, containers, accentColor);
    }

    addClassTextChunk(state, chunk);
  }

  return state;
}

function buildSideContainers(rows, side) {
  const normalizedSide = String(side || "")
    .trim()
    .toLowerCase();
  const isPlant = normalizedSide === "plant";

  const sideRows = rows
    .filter((row) => isSideRow(row, normalizedSide))
    .toSorted((a, b) => (Number(a?.tierid) || 0) - (Number(b?.tierid) || 0));

  if (sideRows.length === 0) return [];

  const containers = [];
  const accentColor = isPlant ? 65280 : 10494192;
  const sideTitle = isPlant ? "Plants" : "Zombies";

  let state = createSideContainer();

  state.container.addTextDisplayComponents(
    new TextDisplayBuilder().setContent(`# ${sideTitle}`),
  );

  state.textLength = `# ${sideTitle}`.length;

  for (const row of sideRows) {
    state = processSideRow(state, row, containers, accentColor);
  }

  if (state.classes > 0) {
    flushSideContainer(state, containers, accentColor);
  }

  return containers;
}

async function buildKeepOrScrapContainers(client) {
  const rows = await getKeepOrScrapData(client);

  const introRow = rows.find((row) => Number(row?.tierid) === 1);

  const faqRows = rows.filter((row) => String(row?.faq || "").trim());

  const classRows = rows.filter(
    (row) => Number(row?.tierid) !== 1 && !String(row?.faq || "").trim(),
  );

  const introContainers = await buildIntroContainers(client, introRow);

  const faqContainers = buildFaqContainers(faqRows);

  const plantContainers = buildSideContainers(classRows, "plant");

  const zombieContainers = buildSideContainers(classRows, "zombie");

  console.log(
    `Keep or Scrap generated:
 Intro: ${introContainers.length} container(s)
 FAQ: ${faqContainers.length} container(s)
 Plants: ${plantContainers.length} container(s)
 Zombies: ${zombieContainers.length} container(s)`,
  );

  return {
    introContainers,
    faqContainers,
    plantContainers,
    zombieContainers,

    introContainer: introContainers[0] || null,

    faqContainer: faqContainers[0] || null,

    plantContainer: plantContainers[0] || null,

    zombieContainer: zombieContainers[0] || null,
  };
}

module.exports = {
  name: "keeporscrap",
  aliases: ["kos"],
  category: "Miscellaneous",

  buildKeepOrScrapContainers,
  buildIntroContainers,
  buildFaqContainers,
  buildSideContainers,
  getKeepOrScrapData,

  run: async (client, message) => {
    const {
      introContainers,
      faqContainers,
      plantContainers,
      zombieContainers,
    } = await buildKeepOrScrapContainers(client);

    const allContainers = [
      ...introContainers,
      ...faqContainers,
      ...plantContainers,
      ...zombieContainers,
    ];

    await Promise.all(
      allContainers.map((container) =>
        message.channel.send({
          components: [container],
          flags: MessageFlags.IsComponentsV2,
          allowedMentions: {
            parse: [],
          },
        }),
      ),
    );
  },
};
