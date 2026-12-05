import { dayPerm, type BoardId } from '../../shared/game';
import { BOARDS } from '../../shared/const';

// One puzzle per board per day. `items` are listed in their CORRECT order. The game shuffles them.
// Every puzzle has strictly distinct sort keys, and the tests recompute each order from
// the items themselves (or from fixed facts) so a wrong answer cannot ship.
// Standard pool (A) is 6 cards, 4 tries, with a theme and a nudge. Expert pool (B) is
// 7 cards, 3 tries, harder families, theme only.
export type PuzzleDef = {
  id: string;
  theme: string; // shown after the first try
  rule: string; // shown when the round ends
  nudge: string; // shown after the second try (Standard only; Expert never shows it)
  items: readonly string[];
  vals: readonly string[]; // what each item scored, for the reveal
};

const POOL_A: readonly PuzzleDef[] = [
  { id: 'len-up', theme: 'Count something', rule: 'Fewest letters first', nudge: 'Look at the size of each word, not what it means.', items: ['sun', 'moon', 'comet', 'saturn', 'eclipse', 'asteroid'], vals: ['3', '4', '5', '6', '7', '8'] },
  { id: 'last-letter', theme: 'Look at the ends', rule: 'Alphabetical by last letter', nudge: 'Ignore how the words start.', items: ['bread', 'table', 'clock', 'piano', 'lamp', 'river'], vals: ['d', 'e', 'k', 'o', 'p', 'r'] },
  { id: 'planets', theme: 'Out there', rule: 'Closest to the Sun first', nudge: 'Start at home and walk outwards.', items: ['Venus', 'Earth', 'Mars', 'Jupiter', 'Uranus', 'Neptune'], vals: ['0.7 AU', '1 AU', '1.5 AU', '5.2 AU', '19.2 AU', '30.1 AU'] },
  { id: 'vowels', theme: 'Hidden letters', rule: 'Fewest vowels first (a, e, i, o, u)', nudge: 'Only five letters matter here.', items: ['gym', 'cat', 'tree', 'banana', 'pineapple', 'education'], vals: ['0', '1', '2', '3', '4', '5'] },
  { id: 'roman', theme: 'Old numbers', rule: 'Smallest value first (Roman numerals)', nudge: 'Read them like a Roman would.', items: ['VII', 'IX', 'XIV', 'XXIX', 'XL', 'LX'], vals: ['7', '9', '14', '29', '40', '60'] },
  { id: 'spelled', theme: 'Forget the meaning', rule: 'Alphabetical, with the numbers spelled out', nudge: 'The numbers are a decoy. Treat them as plain words.', items: ['four', 'nine', 'one', 'seven', 'three', 'two'], vals: ['four', 'nine', 'one', 'seven', 'three', 'two'] },
  { id: 'binary', theme: 'Just ones and zeros', rule: 'Smallest value first (read as binary)', nudge: 'Longer is not always bigger. Read them in base 2.', items: ['11', '101', '110', '1001', '1111', '10000'], vals: ['3', '5', '6', '9', '15', '16'] },
  { id: 'atomic', theme: 'Lab bench', rule: 'Lowest atomic number first', nudge: 'Think periodic table, from the top left.', items: ['Hydrogen', 'Carbon', 'Oxygen', 'Iron', 'Silver', 'Gold'], vals: ['1', '6', '8', '26', '47', '79'] },
  { id: 'weekdays', theme: 'Not the calendar', rule: 'Alphabetical, not calendar order', nudge: 'The week is a decoy. Treat them as plain words.', items: ['Friday', 'Monday', 'Saturday', 'Thursday', 'Tuesday', 'Wednesday'], vals: ['F', 'Mo', 'Sa', 'Th', 'Tu', 'W'] },
  { id: 'second-letter', theme: 'A closer look', rule: 'Alphabetical by second letter', nudge: 'Skip the first letter and look at the next one.', items: ['cat', 'pen', 'bird', 'tomorrow', 'sun', 'myth'], vals: ['a', 'e', 'i', 'o', 'u', 'y'] },
  { id: 'len-down', theme: 'Count something, backwards', rule: 'Most letters first', nudge: 'Biggest word goes on top this time.', items: ['strawberry', 'pineapple', 'cherry', 'mango', 'kiwi', 'fig'], vals: ['10', '9', '6', '5', '4', '3'] },
  { id: 'digit-sum', theme: 'Inside the numbers', rule: 'Smallest digit sum first', nudge: 'Add up the digits of each number.', items: ['100', '12', '40', '51', '79', '99'], vals: ['1', '3', '4', '6', '16', '18'] },
  { id: 'sides', theme: 'Shapes', rule: 'Fewest sides first', nudge: 'The Greek prefixes tell you how many.', items: ['triangle', 'pentagon', 'hexagon', 'octagon', 'decagon', 'dodecagon'], vals: ['3', '5', '6', '8', '10', '12'] },
  { id: 'reverse-az', theme: 'Upside down', rule: 'Reverse alphabetical (Z to A)', nudge: 'Start from the end of the alphabet.', items: ['zebra', 'tiger', 'lion', 'horse', 'camel', 'ape'], vals: ['z', 't', 'l', 'h', 'c', 'a'] },
  { id: 'months', theme: 'Time', rule: 'Earliest in the year first', nudge: 'Open a calendar.', items: ['March', 'May', 'July', 'September', 'October', 'December'], vals: ['3', '5', '7', '9', '10', '12'] },
  { id: 'cons-up', theme: 'Hidden letters', rule: 'Fewest consonants first', nudge: 'Vowels get a free pass here.', items: ['lava', 'cider', 'window', 'brunch', 'flights', 'strengths'], vals: ['2', '3', '4', '5', '6', '8'] },
  { id: 'first-letter', theme: 'First things first', rule: 'Alphabetical by first letter', nudge: 'Only the opening letter counts.', items: ['ant', 'echo', 'igloo', 'octopus', 'umbrella', 'yak'], vals: ['1', '5', '9', '15', '21', '25'] },
  { id: 'continents', theme: 'Solid ground', rule: 'Largest continent first', nudge: 'Think map, not population.', items: ['Asia', 'Africa', 'North America', 'South America', 'Europe', 'Australia'], vals: ['44.6M km2', '30.3M km2', '24.7M km2', '17.8M km2', '10.2M km2', '8.6M km2'] },
  { id: 'rainbow', theme: 'Light', rule: 'Rainbow order, red to violet', nudge: 'Longest wavelength first.', items: ['red', 'orange', 'yellow', 'green', 'blue', 'violet'], vals: ['~650 nm', '~600 nm', '~580 nm', '~530 nm', '~470 nm', '~400 nm'] },
  { id: 'speed', theme: 'Race day', rule: 'Slowest top speed first', nudge: 'No engines allowed.', items: ['tortoise', 'chicken', 'elephant', 'horse', 'lion', 'cheetah'], vals: ['0.3 km/h', '14 km/h', '40 km/h', '71 km/h', '80 km/h', '113 km/h'] },
  { id: 'segments', theme: 'Digital clock', rule: 'Fewest segments lit on a seven-segment display', nudge: 'Draw each digit on a calculator screen.', items: ['one', 'seven', 'four', 'five', 'nine', 'eight'], vals: ['2', '3', '4', '5', '6', '7'] },
  { id: 'planet-mass', theme: 'Heavyweight', rule: 'Heaviest planet first', nudge: 'Not distance this time. Mass.', items: ['Jupiter', 'Saturn', 'Neptune', 'Earth', 'Mars', 'Mercury'], vals: ['318 Earths', '95 Earths', '17 Earths', '1 Earth', '0.11 Earths', '0.055 Earths'] },
] as const;

const POOL_B: readonly PuzzleDef[] = [
  { id: 'morse', theme: 'Dots and dashes', rule: 'Shortest morse code first', nudge: '', items: ['at', 'tea', 'east', 'notes', 'island', 'purple', 'quality'], vals: ['3', '4', '7', '10', '16', '19', '20'] },
  { id: 'scrabble', theme: 'Triple word score', rule: 'Lowest Scrabble score first', nudge: '', items: ['tea', 'load', 'garden', 'baking', 'jockey', 'puzzle', 'whizzy'], vals: ['3', '5', '8', '13', '22', '26', '33'] },
  { id: 'qwerty-first', theme: 'Touch typing', rule: 'First letter sits earliest on a QWERTY keyboard', nudge: '', items: ['quiz', 'wolf', 'echo', 'yarn', 'jade', 'vest', 'moon'], vals: ['q = 1', 'w = 2', 'e = 3', 'y = 6', 'j = 17', 'v = 24', 'm = 27'] },
  { id: 'qwerty-rows', theme: 'Between the rows', rule: 'Lowest total keyboard row first (top row = 1)', nudge: '', items: ['puppy', 'queen', 'piano', 'habit', 'jazz', 'mango', 'cabin'], vals: ['5', '7', '8', '9', '10', '11', '12'] },
  { id: 'nato', theme: 'Radio check', rule: 'Earliest in the NATO phonetic alphabet first', nudge: '', items: ['foxtrot', 'hotel', 'kilo', 'oscar', 'romeo', 'victor', 'zulu'], vals: ['#6', '#8', '#11', '#15', '#18', '#22', '#26'] },
  { id: 'syllables', theme: 'Say it out loud', rule: 'Fewest syllables first', nudge: '', items: ['frog', 'water', 'beautiful', 'california', 'electricity', 'encyclopedia', 'indivisibility'], vals: ['1', '2', '3', '4', '5', '6', '7'] },
  { id: 'zodiac', theme: 'Star signs', rule: 'Earliest in the zodiac year first', nudge: '', items: ['Aries', 'Gemini', 'Leo', 'Libra', 'Scorpio', 'Capricorn', 'Pisces'], vals: ['#1', '#3', '#5', '#7', '#8', '#10', '#12'] },
  { id: 'rivers', theme: 'Long and winding', rule: 'Longest river first', nudge: '', items: ['Nile', 'Yangtze', 'Congo', 'Danube', 'Ganges', 'Seine', 'Thames'], vals: ['6650 km', '6300 km', '4700 km', '2860 km', '2525 km', '777 km', '346 km'] },
  { id: 'olympics', theme: 'Five rings', rule: 'Earliest Summer Games first', nudge: '', items: ['Atlanta', 'Sydney', 'Beijing', 'London', 'Rio', 'Tokyo', 'Paris'], vals: ['1996', '2000', '2008', '2012', '2016', '2020', '2024'] },
  { id: 'months-len', theme: 'Time flies', rule: 'Shortest month name first', nudge: '', items: ['May', 'June', 'March', 'August', 'October', 'November', 'September'], vals: ['3', '4', '5', '6', '7', '8', '9'] },
] as const;

export function poolFor(board: BoardId): readonly PuzzleDef[] {
  return board === 'xpt' ? POOL_B : POOL_A;
}

export function puzzleFor(day: number, board: BoardId = 'std'): PuzzleDef {
  const pool = poolFor(board);
  const p = pool[(day - 1) % pool.length];
  if (!p) throw new Error('puzzle index out of range');
  if (p.items.length !== BOARDS[board].size) throw new Error(`puzzle ${p.id} has wrong card count for ${board}`);
  return p;
}

/** Cards in the order they are first shown, from the server-held shuffle. */
export function cardsFor(day: number, seed: number, board: BoardId = 'std'): string[] {
  const def = puzzleFor(day, board);
  const perm = dayPerm(day, seed, BOARDS[board].size);
  return perm.map((pos) => def.items[pos] ?? '');
}
