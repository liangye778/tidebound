/* FOSSILCRAFT configuration: world size, block catalogue and the aging chains.
   Aging is the core rule of the game: any block the player places begins to
   weather immediately, and each kind has its own road back to sand. */
(function () {
  var FC = (window.FC = window.FC || {});

  FC.WORLD = { SX: 48, SZ: 48, SY: 32, CHUNK: 16 };
  FC.DAY_SECONDS = 60;
  FC.SURVIVE_DAYS = 5; // reach the dawn of day 6 to win

  FC.CRYSTAL = {
    max: 100,
    grace: 60,        // first day is safe
    decay: 0.45,      // health lost per second once weathering starts
    wardRadius: 6,    // amber within this distance slows the crystal
    wardCut: 0.035,   // each ward cuts the decay rate
    maxCut: 0.55,
    coatHeal: 8
  };

  FC.PLAYER = {
    halfWidth: 0.3,
    height: 1.78,
    eye: 1.62,
    speed: 4.4,
    sprint: 6.6,
    gravity: 26,
    jump: 8.2,
    reach: 6.2
  };

  FC.TILE = {
    TIMBER: 0,
    TIMBER_CRACKED: 1,
    PETRIFIED: 2,
    PETRIFIED_CRACKED: 3,
    STONE: 4,
    STONE_CRACKED: 5,
    SAND: 6,
    SAND_CRACKED: 7,
    LOAM: 8,
    LOAM_DRY: 9,
    MOSS: 10,
    CANOPY: 11,
    WITHERED: 12,
    AMBER: 13,
    FOSSIL: 14,
    CRYSTAL: 15,
    CRYSTAL_CRACKED: 16,
    CRYSTAL_WORN: 17,
    ASH: 18,
    RINGS: 19,
    DEEPSTONE: 20
  };
  FC.ATLAS_COLS = 8;
  FC.ATLAS_ROWS = 8;
  FC.TILE_PX = 16;

  var T = FC.TILE;

  /* Static block catalogue. `tiles` are atlas tiles per face. */
  FC.BLOCKS = {
    bedrock: {
      solid: true, breakable: false, label: 'Bedrock',
      tiles: { top: T.ASH, side: T.ASH, bottom: T.ASH }
    },
    stone: {
      solid: true, breakable: true, gives: 'stone', label: 'Stone',
      tiles: { top: T.STONE, side: T.STONE, bottom: T.DEEPSTONE }
    },
    loam: {
      solid: true, breakable: true, gives: 'loam', label: 'Loam',
      tiles: { top: T.LOAM, side: T.LOAM, bottom: T.LOAM }
    },
    moss: {
      solid: true, breakable: true, gives: 'loam', label: 'Mossy Loam',
      tiles: { top: T.MOSS, side: T.LOAM, bottom: T.LOAM }
    },
    timber: {
      solid: true, breakable: true, gives: 'timber', label: 'Timber',
      tiles: { top: T.RINGS, side: T.TIMBER, bottom: T.RINGS }
    },
    canopy: {
      solid: true, breakable: true, gives: 'canopy', label: 'Canopy',
      tiles: { top: T.CANOPY, side: T.CANOPY, bottom: T.CANOPY }
    },
    fossil: {
      solid: true, breakable: true, gives: 'fossil', label: 'Fossil',
      tiles: { top: T.FOSSIL, side: T.FOSSIL, bottom: T.FOSSIL }
    },
    amber: {
      solid: true, breakable: true, gives: 'amber', label: 'Amber Ward',
      tiles: { top: T.AMBER, side: T.AMBER, bottom: T.AMBER }
    },
    crystal: {
      solid: true, breakable: false, label: 'Core Crystal',
      tiles: { top: T.CRYSTAL, side: T.CRYSTAL, bottom: T.CRYSTAL }
    },
    sand: {
      solid: true, breakable: true, gives: null, label: 'Sand',
      tiles: { top: T.SAND, side: T.SAND, bottom: T.SAND }
    }
  };

  FC.HOTBAR = ['timber', 'stone', 'loam', 'canopy', 'amber'];
  FC.HOTBAR_LABEL = {
    timber: 'Timber', stone: 'Stone', loam: 'Loam', canopy: 'Canopy', amber: 'Amber'
  };
  FC.HOTBAR_SWATCH = {
    timber: '#9c6a3a', stone: '#7d8a8c', loam: '#7a5a3a', canopy: '#5d8a3f', amber: '#e6a93e'
  };

  /* Aging chains: each stage begins at `at` seconds after the block was placed.
     `becomes` turns the block into another kind (with a fresh clock) and null
     crumbles it away. `tint` multiplies the atlas colour. */
  FC.AGING = {
    timber: [
      { at: 0, tile: T.TIMBER, tint: 0xffffff, stage: 0 },
      { at: 24, tile: T.PETRIFIED, tint: 0xdcd3c2, stage: 1 },
      { at: 48, tile: T.PETRIFIED_CRACKED, tint: 0xbdb2a0, stage: 2 },
      { at: 72, becomes: 'stone' }
    ],
    stone: [
      { at: 0, tile: T.STONE, tint: 0xffffff, stage: 0 },
      { at: 26, tile: T.STONE_CRACKED, tint: 0xd6d6d0, stage: 1 },
      { at: 52, tile: T.STONE_CRACKED, tint: 0xb3a894, stage: 2 },
      { at: 78, becomes: 'sand' }
    ],
    loam: [
      { at: 0, tile: T.LOAM, tint: 0xffffff, stage: 0 },
      { at: 22, tile: T.LOAM_DRY, tint: 0xdccdb2, stage: 1 },
      { at: 44, tile: T.LOAM_DRY, tint: 0xb9a88c, stage: 2 },
      { at: 66, becomes: 'sand' }
    ],
    canopy: [
      { at: 0, tile: T.CANOPY, tint: 0xffffff, stage: 0 },
      { at: 18, tile: T.WITHERED, tint: 0xd8c2a2, stage: 1 },
      { at: 36, becomes: null }
    ],
    sand: [
      { at: 0, tile: T.SAND, tint: 0xffffff, stage: 0 },
      { at: 20, tile: T.SAND_CRACKED, tint: 0xd8c8aa, stage: 1 },
      { at: 32, becomes: null }
    ]
  };

  /* Resolve the visual stage of an aging block at a given age. */
  FC.ageInfo = function (kind, age) {
    var chain = FC.AGING[kind];
    if (!chain) return null;
    var chosen = chain[0];
    for (var i = 0; i < chain.length; i++) {
      if (age >= chain[i].at) chosen = chain[i];
    }
    return chosen;
  };

  FC.crystalTile = function (health, max) {
    if (health > max * 0.66) return T.CRYSTAL;
    if (health > max * 0.33) return T.CRYSTAL_CRACKED;
    if (health > 0) return T.CRYSTAL_WORN;
    return T.SAND;
  };
})();
