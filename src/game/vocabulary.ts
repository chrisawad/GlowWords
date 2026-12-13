import { normalizeWord } from './rules.ts';
import type { AgeGroup, GameSettings, WordEntry } from '../types';

function entry(word: string, ...acceptedTranscriptions: string[]): WordEntry {
  return { word, acceptedTranscriptions: [word, ...acceptedTranscriptions] };
}

export const WORD_BANKS: Record<AgeGroup, WordEntry[]> = {
  '5-6': [
    entry('CAT', 'CATS'), entry('DOG', 'DOGS'), entry('SUN', 'SUNS'), entry('MOON', 'MOONS'), entry('FISH', 'FISHES'),
    entry('BIRD', 'BIRDS'), entry('TREE', 'TREES'), entry('STAR', 'STARS'), entry('BOOK', 'BOOKS'), entry('PLAY', 'PLAYS'),
    entry('JUMP', 'JUMPS'), entry('BLUE'), entry('RED'), entry('HAT', 'HATS'), entry('CAKE', 'CAKES'),
    entry('FROG', 'FROGS'), entry('DUCK', 'DUCKS'), entry('MILK'), entry('BALL', 'BALLS'), entry('RAIN'),
    entry('BEAR', 'BEARS'), entry('LION', 'LIONS'), entry('HOME', 'HOMES'), entry('KIND', 'KINDS'), entry('HAPPY'),
    entry('SMILE', 'SMILES'), entry('GREEN'), entry('CLOUD', 'CLOUDS'), entry('APPLE', 'APPLES'), entry('TRAIN', 'TRAINS'),
  ],
  '7-8': [
    entry('PLANET', 'PLANETS'), entry('GARDEN', 'GARDENS'), entry('RABBIT', 'RABBITS'), entry('ORANGE', 'ORANGES'), entry('WINDOW', 'WINDOWS'),
    entry('FRIEND', 'FRIENDS'), entry('PURPLE'), entry('CASTLE', 'CASTLES'), entry('SCHOOL', 'SCHOOLS'), entry('ROCKET', 'ROCKETS'),
    entry('PENCIL', 'PENCILS'), entry('TURTLE', 'TURTLES'), entry('JUNGLE', 'JUNGLES'), entry('FLOWER', 'FLOWERS'), entry('COOKIE', 'COOKIES'),
    entry('BUBBLE', 'BUBBLES'), entry('KITTEN', 'KITTENS'), entry('WINTER', 'WINTERS'), entry('SUMMER', 'SUMMERS'), entry('BRIDGE', 'BRIDGES'),
    entry('MARKET', 'MARKETS'), entry('PIRATE', 'PIRATES'), entry('DRAGON', 'DRAGONS'), entry('BRIGHT'), entry('DOLPHIN', 'DOLPHINS'),
    entry('RAINBOW', 'RAINBOWS'), entry('MONKEY', 'MONKEYS'), entry('BUTTON', 'BUTTONS'), entry('PICNIC', 'PICNICS'), entry('THUNDER'),
  ],
  '9-10': [
    entry('ADVENTURE', 'ADVENTURES'), entry('DINOSAUR', 'DINOSAURS'), entry('MOUNTAIN', 'MOUNTAINS'), entry('TREASURE', 'TREASURES'), entry('CHAMPION', 'CHAMPIONS'),
    entry('NOTEBOOK', 'NOTEBOOKS'), entry('BASEBALL', 'BASEBALLS'), entry('ELEPHANT', 'ELEPHANTS'), entry('DISCOVER'), entry('HOSPITAL', 'HOSPITALS'),
    entry('LANGUAGE', 'LANGUAGES'), entry('SANDWICH', 'SANDWICHES'), entry('CALENDAR', 'CALENDARS'), entry('VOLCANO', 'VOLCANOES', 'VOLCANOS'), entry('BUTTERFLY', 'BUTTERFLIES'),
    entry('FESTIVAL', 'FESTIVALS'), entry('FOOTPRINT', 'FOOTPRINTS'), entry('MARVELOUS'), entry('INVENTOR', 'INVENTORS'), entry('TELESCOPE', 'TELESCOPES'),
    entry('KEYBOARD', 'KEYBOARDS'), entry('WATERFALL', 'WATERFALLS'), entry('SQUIRREL', 'SQUIRRELS'), entry('OCTOPUS', 'OCTOPUSES'), entry('SURPRISE', 'SURPRISES'),
    entry('COURAGE'), entry('JOURNEY', 'JOURNEYS'), entry('CRYSTAL', 'CRYSTALS'), entry('HARMONY', 'HARMONIES'), entry('LIBRARY', 'LIBRARIES'),
  ],
  '11-12': [
    entry('ATMOSPHERE', 'ATMOSPHERES'), entry('BIOLOGY', 'BIOLOGIES'), entry('CONSTELLATION', 'CONSTELLATIONS'), entry('CREATIVITY', 'CREATIVITIES'), entry('EXPERIMENT', 'EXPERIMENTS'),
    entry('GEOGRAPHY', 'GEOGRAPHIES'), entry('ILLUSION', 'ILLUSIONS'), entry('KNOWLEDGE'), entry('LABYRINTH', 'LABYRINTHS'), entry('MICROSCOPE', 'MICROSCOPES'),
    entry('NUTRITION'), entry('OBSERVATORY', 'OBSERVATORIES'), entry('PHOTOGRAPH', 'PHOTOGRAPHS'), entry('QUESTION', 'QUESTIONS'), entry('RESERVOIR', 'RESERVOIRS'),
    entry('SATELLITE', 'SATELLITES'), entry('TECHNOLOGY', 'TECHNOLOGIES'), entry('UNIVERSE', 'UNIVERSES'), entry('VELOCITY', 'VELOCITIES'), entry('WILDERNESS', 'WILDERNESSES'),
    entry('ARCHITECT', 'ARCHITECTS'), entry('ECOSYSTEM', 'ECOSYSTEMS'), entry('FRACTION', 'FRACTIONS'), entry('HERITAGE', 'HERITAGES'), entry('JOURNAL', 'JOURNALS'),
    entry('MAGNETIC'), entry('POLLINATE'), entry('SYMMETRY', 'SYMMETRIES'), entry('TRIANGLE', 'TRIANGLES'), entry('VOLUNTEER', 'VOLUNTEERS'),
  ],
  '13+': [
    entry('ANALOGY', 'ANALOGIES'), entry('CATALYST', 'CATALYSTS'), entry('DILEMMA', 'DILEMMAS'), entry('EQUATION', 'EQUATIONS'),
    entry('FUSION'), entry('INERTIA'), entry('LOGIC'), entry('PARADOX', 'PARADOXES'), entry('QUANTUM'), entry('THEOREM', 'THEOREMS'),
    entry('ALGORITHM', 'ALGORITHMS'), entry('BIODIVERSITY', 'BIODIVERSITIES'), entry('CHRONOLOGY', 'CHRONOLOGIES'), entry('DEMOCRACY', 'DEMOCRACIES'), entry('ENTREPRENEUR', 'ENTREPRENEURS'),
    entry('FASCINATING'), entry('GRAVITATION', 'GRAVITATIONS'), entry('HYPOTHESIS', 'HYPOTHESES'), entry('IMAGINATION', 'IMAGINATIONS'), entry('JOURNALISM'),
    entry('KALEIDOSCOPE', 'KALEIDOSCOPES'), entry('LITERATURE', 'LITERATURES'), entry('METAMORPHOSIS', 'METAMORPHOSES'), entry('NEUROSCIENCE', 'NEUROSCIENCES'), entry('OPPORTUNITY', 'OPPORTUNITIES'),
    entry('PHILOSOPHY', 'PHILOSOPHIES'), entry('QUANTITATIVE'), entry('RENAISSANCE', 'RENAISSANCES'), entry('SUSTAINABLE'), entry('THERMODYNAMICS'),
    entry('UNDERSTANDING', 'UNDERSTANDINGS'), entry('VULNERABILITY', 'VULNERABILITIES'), entry('WAVELENGTH', 'WAVELENGTHS'), entry('EXPLORATION', 'EXPLORATIONS'), entry('PERSEVERANCE', 'PERSEVERANCES'),
    entry('ARCHAEOLOGY', 'ARCHAEOLOGIES'), entry('CIRCUMFERENCE', 'CIRCUMFERENCES'), entry('EQUILIBRIUM', 'EQUILIBRIUMS', 'EQUILIBRIA'), entry('INNOVATION', 'INNOVATIONS'), entry('PERSPECTIVE', 'PERSPECTIVES'),
  ],
};

const API_TIMEOUT_MS = 2500;

// Dense challenges need two words on some lines. Keep the usual reading-level
// vocabulary for ordinary boards and draw from these shorter terms as needed.
const compactWords: Partial<Record<AgeGroup, WordEntry[]>> = {
  '7-8': [
    entry('BEAK', 'BEAKS'), entry('BELL', 'BELLS'), entry('CAVE', 'CAVES'), entry('CLAY'), entry('DRUM', 'DRUMS'),
    entry('FARM', 'FARMS'), entry('GLOW'), entry('HILL', 'HILLS'), entry('KITE', 'KITES'), entry('LAKE', 'LAKES'),
    entry('LEAF', 'LEAVES'), entry('NEST', 'NESTS'), entry('POND', 'PONDS'), entry('SAIL', 'SAILS'), entry('WING', 'WINGS'),
  ],
  '9-10': [
    entry('BARK'), entry('CLAW', 'CLAWS'), entry('DUNE', 'DUNES'), entry('ECHO', 'ECHOES'), entry('FERN', 'FERNS'),
    entry('FOAM'), entry('GEAR', 'GEARS'), entry('HIVE', 'HIVES'), entry('LAVA'), entry('MIST'),
    entry('REEF', 'REEFS'), entry('SOIL'), entry('TIDE', 'TIDES'), entry('VINE', 'VINES'), entry('WAVE', 'WAVES'),
  ],
  '11-12': [
    entry('ATOM', 'ATOMS'), entry('CELL', 'CELLS'), entry('COIL', 'COILS'), entry('CORE', 'CORES'), entry('DEBT', 'DEBTS'),
    entry('FUEL'), entry('GERM', 'GERMS'), entry('IRON'), entry('LENS', 'LENSES'), entry('MASS', 'MASSES'),
    entry('MYTH', 'MYTHS'), entry('ORE', 'ORES'), entry('POLE', 'POLES'), entry('TONE', 'TONES'), entry('ZINC'),
  ],
  '13+': [
    entry('AXIS', 'AXES'), entry('BIAS', 'BIASES'), entry('CITE'), entry('DATA'), entry('DUAL'),
    entry('FLUX'), entry('GENE', 'GENES'), entry('ION', 'IONS'), entry('MEAN', 'MEANS'), entry('NULL'),
    entry('PACT', 'PACTS'), entry('RANK', 'RANKS'), entry('UNIT', 'UNITS'), entry('VETO', 'VETOES'), entry('ZEAL'),
  ],
};

export function shuffle<T>(items: T[], random: () => number): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j]!, result[i]!];
  }
  return result;
}

function cleanWords(words: unknown, maxLength: number): WordEntry[] {
  if (!Array.isArray(words)) return [];
  const cleaned = new Map<string, WordEntry>();

  words.forEach((value) => {
    const rawWord = typeof value === 'string'
      ? value
      : value && typeof value === 'object' && 'word' in value
        ? (value as { word?: unknown }).word
        : null;
    if (typeof rawWord !== 'string') return;

    const word = normalizeWord(rawWord);
    if (word.length < 3 || word.length > maxLength) return;

    const rawAccepted = typeof value === 'object' && value && 'acceptedTranscriptions' in value
      ? (value as { acceptedTranscriptions?: unknown }).acceptedTranscriptions
      : [];
    const acceptedTranscriptions = [
      word,
      ...(Array.isArray(rawAccepted) ? rawAccepted : [])
        .filter((transcription): transcription is string => typeof transcription === 'string')
        .map(normalizeWord)
        .filter(Boolean),
    ];
    const existing = cleaned.get(word)?.acceptedTranscriptions ?? [];
    cleaned.set(word, {
      word,
      acceptedTranscriptions: [...new Set([...existing, ...acceptedTranscriptions])],
    });
  });

  return [...cleaned.values()];
}

function wordPools({ ageGroup, gridSize, wordCount }: GameSettings) {
  const regular = WORD_BANKS[ageGroup].filter(({ word }) => word.length <= gridSize);
  const compact = compactWords[ageGroup] ?? regular;
  const short = compact.filter(({ word }) => word.length * 2 <= gridSize);
  // Each word beyond the number of lines calls for one pair of short words.
  const paired = 2 * Math.max(0, wordCount - gridSize);
  return { regular, short, paired };
}

export function supportsChallenge(settings: GameSettings): boolean {
  const { ageGroup, gridSize, wordCount } = settings;
  if (!Object.hasOwn(WORD_BANKS, ageGroup) || !Number.isInteger(gridSize) || !Number.isInteger(wordCount)
    || gridSize < 1 || gridSize > 16 || wordCount < 1 || wordCount > 14) return false;
  const { regular, short, paired } = wordPools(settings);
  return paired <= short.length && paired <= wordCount && regular.length >= wordCount - paired
    && new Set([...short, ...regular].map(entry => entry.word)).size >= wordCount;
}

export function bundledWords(settings: GameSettings, random: () => number): WordEntry[] {
  const { regular, short, paired } = wordPools(settings);
  const pairs = shuffle(short, random).slice(0, paired);
  const singles = regular.filter(entry => !pairs.includes(entry));
  return [...pairs, ...shuffle(singles, random).slice(0, settings.wordCount - paired)];
}

export async function requestWords(settings: GameSettings, signal?: AbortSignal): Promise<WordEntry[] | null> {
  const query = new URLSearchParams({
    age: settings.ageGroup,
    gridSize: String(settings.gridSize),
    count: String(settings.wordCount),
  });
  try {
    const timeout = AbortSignal.timeout(API_TIMEOUT_MS);
    const response = await fetch(`/api/words?${query}`, {
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    if (!response.ok) return null;
    const data: unknown = await response.json();
    const rawWords = Array.isArray(data) ? data : (data as { words?: unknown })?.words;
    const words = cleanWords(rawWords, settings.gridSize);
    if (words.length < settings.wordCount) return null;
    return shuffle(words, Math.random).slice(0, settings.wordCount);
  } catch {
    // Only an explicit round cancellation should prevent a local fallback.
    signal?.throwIfAborted();
    return null;
  }
}
