const LEAP_CHANNEL_ID = "780141103558295592";

const COST_POOLS = [
  ["Goat", "Swabbie"],
  [
    "Cat Lady", "Cheese Cutter", "Dog Walker", "Fraidy Cat",
    "Skunk Punk", "Snorkel Zombie", "Cardboard Robot Zombie",
    "Chimney Sweep", "Interdimensional Zombie", "Genetic Experiment",
    "Leprechaun Imp", "Mustache Waxer", "Neutron Imp", "Backup Dancer",
    "Disco-Naut", "Grave Robber", "Loose Cannon", "Mystery Egg",
    "Quickdraw Con Man", "Tennis Champ", "Unlife of the Party",
    "Arm Wrestler", "Baseball Zombie", "Paparazzi Zombie",
    "Planetary Gladiator", "Zombie Middle Manager", "Zombology Teacher",
    "Buried Treasure", "Ducky Tube Zombie", "Headstone Carver", "Imp",
    "Imposter", "Mini-Ninja", "Zombie Chicken",
  ],
  [
    "Biodome Botanist", "Cyborg Zombie", "Energy Drink Zombie",
    "Haunting Ghost", "Haunting Zombie", "Killer Whale", "Pied Piper",
    "Squirrel Herder", "Synchronized Swimmer", "Zookeeper",
    "Cosmic Scientist", "Pool Shark", "Teleportation Zombie",
    "Zombot Drone Engineer", "Aerobics Instructor", "Barrel of Deadbeards",
    "Conga Zombie", "Cuckoo Zombie", "Disco Dance Floor", "Newspaper Zombie",
    "Quasar Wizard", "Space Ninja", "Zombie's Best Friend", "Conehead",
    "Flag Zombie", "Gargologist", "Jurassic Fossilhead", "Lost Colosseum",
    "Sumo Wrestler", "Turkey Rider", "Dr. Spacetime", "Fire Rooster",
    "Fishy Imp", "Hot Dog Imp", "Ice Pirate", "Imp-Throwing Imp",
    "Monkey Smuggler", "Swashbuckler Zombie", "Toxic Waste Imp",
  ],
  [
    "Dolphin Rider", "Hover-Goat 3000", "Loudmouth", "Vimpire",
    "Zombie Yeti", "Brain Vendor", "Duckstache", "Electrician",
    "Gentleman Zombie", "Kite Flyer", "Moonwalker", "Mustache Monument",
    "Regifting Zombie", "Trick-or-Treater", "Wormhole Gatekeeper",
    "Zomblob", "Abracadaver", "Disco Zombie", "Exploding Imp",
    "Fireworks Zombie", "Gizzard Lizard", "Jester", "Cosmic Sports Star",
    "Landscaper", "Team Mascot", "Trash Can Zombie", "Captain Flameface",
    "Cosmic Imp", "Excavator Zombie", "Imp Commander",
    "Line Dancing Zombie", "Raiding Raptor", "Smelly Zombie",
    "Space Pirate", "Stealthy Imp", "Zombie High Diver",
  ],
  [
    "Ancient Vimpire", "Cosmic Yeti", "Interstellar Bounty Hunter",
    "Kangaroo Rider", "Overstuffed Zombie", "Primordial Cheese Shover",
    "Sneezing Zombie", "Surfer Zombie", "Drum Major", "Mad Chemist",
    "Mountain Climber", "Parasol Zombie", "Bobblehead", "Cosmic Dancer",
    "Gargantuar-Throwing Imp", "Orchestra Conductor", "Stupid Cupid",
    "Tankylosaurus", "Valkyrie", "Bonus Track Buckethead", "Buckethead",
    "Celestial Custodian", "Medic", "Stompadon", "Turquoise Skull Zombie",
    "Zombie Coach", "Zombie King", "Barrel Roller Zombie", "Firefighter",
    "Pogo Bouncer", "Space Cowboy", "Tomb Raiser Zombie",
    "Trapper Zombie", "Unthawed Viking",
  ],
  [
    "Mondo Bronto", "Smashing Gargantuar", "Supernova Gargantuar",
    "Vengeful Cyborg", "Gargantuar Mime", "Portal Technician",
    "Shieldcrusher Viking", "Binary Stars", "Flamenco Zombie",
    "Foot Solider Zombie", "Frankentuar", "Hippity Hop Gargantuar",
    "Imp-Throwing Gargantuar", "All-star Zombie", "Chum Champion",
    "Intergalactic Warlord", "Primeval Yeti", "Ra Zombie",
    "Screen Door Zombie", "Blowgun Imp", "Cryo-Yeti",
    "Mixed-Up Gravedigger", "Suprise Gargantuar", "Walrus Rider",
  ],
  [
    "Deep Sea Gargantuar", "King of the Grill", "Kitchen Sink Zombie",
    "Wizard Gargantuar", "Disco-Tron 3000", "Gas Giant", "Coffee Zombie",
    "Defensive End", "Undying Pharaoh", "Zombot Battlecruiser 5000",
    "Cursed Gargolith", "Zombot Aerostatic Gondola",
  ],
  [
    "Gargantuar-Throwing Gargantuar", "Nurse Gargantuar",
    "Zombot Dinotronic Mechasaur", "Knight of the Living Dead",
    "Rodeo Gargantuar", "Wannabe Hero",
  ],
  ["Octo Zombie", "Plank Walker"],
  ["Zombot 1000"],
  ["Trickster"],
];

const LEAP_WEIGHTS = [
  68, 1326, 1404, 1224, 816, 288, 72, 12, 2, 1,
];

function getRandomItem(items) {
  return items[Math.floor(Math.random() * items.length)];
}

function buildLeapResults() {
  const drops = COST_POOLS.map(getRandomItem);
  const results = [];

  for (let i = 0; i < LEAP_WEIGHTS.length; i++) {
    const result = `You Have leaped ${drops[i]} into ${drops[i + 1]}`;

    results.push(...new Array(LEAP_WEIGHTS[i]).fill(result));
  }

  return results;
}

module.exports = {
  name: "zombieleap",
  aliases: ["l"],
  category: "Miscellaneous",

  run: async (client, message) => {
    if (message.channel.id !== LEAP_CHANNEL_ID) return;

    await message.channel.send(getRandomItem(buildLeapResults()));
  },
};