// SPDX-License-Identifier: AGPL-3.0-or-later
// Names for people the rules make (rules version 7): advisers formed with no AI, a governor in an event card, a
// rival at court. Invented, drawn from the game's seed and a label, so the same game always names the same person.
// Eight pools of common given names and surnames, by the broad language of the country; any other country takes
// the mixed pool. Never a real person: a name is a common first name and a common surname, joined by the draw.
import { hash32 } from "./line.js";

const POOLS = {
  latin: [["Ana", "Lucía", "Marta", "Elena", "Carmen", "Inés", "Paula", "Rosa", "Diego", "Mateo", "Pablo", "Andrés", "Tomás", "Rafael", "Julio", "Hugo"], ["Ruiz", "Ortega", "Salas", "Navarro", "Vidal", "Campos", "Ferrer", "Molina", "Rivas", "Soto", "Varela", "Paredes", "Lozano", "Cordero", "Prieto", "Aguirre"]],
  french: [["Claire", "Hélène", "Margaux", "Sophie", "Juliette", "Anne", "Camille", "Odile", "Luc", "Henri", "Mathieu", "Olivier", "Bastien", "Gilles", "Étienne", "Rémi"], ["Martel", "Rousseau", "Fabre", "Lemaire", "Garnier", "Perrin", "Chevalier", "Morel", "Fournier", "Brunet", "Lacroix", "Mercier", "Roche", "Vasseur", "Duval", "Collet"]],
  german: [["Anna", "Greta", "Lena", "Katrin", "Ute", "Ingrid", "Hanna", "Sabine", "Jonas", "Lukas", "Felix", "Stefan", "Matthias", "Dieter", "Ernst", "Karl"], ["Brandt", "Keller", "Vogel", "Hartmann", "Krause", "Lang", "Winter", "Schäfer", "Roth", "Becker", "Neumann", "Frank", "Haas", "Lorenz", "Sommer", "Ebert"]],
  english: [["Alice", "Mary", "Helen", "Grace", "Ruth", "Clara", "Joan", "Emma", "James", "Thomas", "Edward", "Henry", "Arthur", "Owen", "Samuel", "Peter"], ["Hale", "Barrow", "Fletcher", "Marsh", "Whitlock", "Ashby", "Greaves", "Holt", "Pryor", "Lyle", "Kendall", "Rowe", "Ainsley", "Brook", "Dunmore", "Carver"]],
  slavic: [["Anna", "Irena", "Marta", "Olga", "Vera", "Zofia", "Nadia", "Lidia", "Jan", "Piotr", "Pavel", "Marek", "Tomas", "Igor", "Viktor", "Lukas"], ["Novak", "Kowal", "Petrov", "Marek", "Horak", "Sokol", "Zielin", "Dvorak", "Orlov", "Kravets", "Bielik", "Hruby", "Lisak", "Volkov", "Malek", "Kostka"]],
  arabic: [["Amina", "Layla", "Salma", "Nour", "Huda", "Rania", "Yasmin", "Mariam", "Omar", "Karim", "Tariq", "Samir", "Yusuf", "Hassan", "Khalid", "Nabil"], ["Haddad", "Mansour", "Khoury", "Saleh", "Nasser", "Farah", "Aziz", "Rahman", "Bakr", "Qasim", "Halabi", "Sayed", "Darwish", "Hamdan", "Issa", "Jaber"]],
  east: [["Mei", "Lin", "Yuki", "Hana", "Min", "Sora", "Lan", "Jia", "Wei", "Jun", "Hiro", "Tao", "Ken", "Bo", "Shin", "Ming"], ["Chen", "Wang", "Tanaka", "Sato", "Park", "Kim", "Liu", "Zhao", "Mori", "Ito", "Han", "Song", "Lee", "Huang", "Kato", "Yang"]],
  south: [["Asha", "Priya", "Meera", "Leela", "Kavya", "Anjali", "Riya", "Sita", "Arjun", "Ravi", "Vikram", "Kiran", "Dev", "Rohan", "Sunil", "Amit"], ["Rao", "Mehta", "Iyer", "Nair", "Joshi", "Kapoor", "Das", "Menon", "Pillai", "Bose", "Shah", "Reddy", "Varma", "Sen", "Gill", "Kulkarni"]],
  mixed: [["Ada", "Nora", "Ines", "Sara", "Leah", "Mira", "Tess", "Lina", "Elias", "Noah", "Adam", "Ivan", "Leon", "Marco", "Oskar", "Teo"], ["Varga", "Lund", "Moreau", "Dahl", "Costa", "Berg", "Rossi", "Weber", "Silva", "Holm", "Laine", "Marin", "Kaya", "Ahmadi", "Okafor", "Mensah"]],
};
// countries by the pool their names come from; the rest take the mixed pool
const BY = {
  latin: "ESP MEX ARG COL PER CHL VEN ECU BOL PRY URY CUB DOM GTM HND SLV NIC CRI PAN ITA PRT BRA ROU",
  french: "FRA BEL LUX MCO SEN CIV MLI BFA NER GIN CMR GAB COG COD HTI MDG BEN TGO TCD CAF",
  german: "DEU AUT CHE LIE NLD DNK SWE NOR ISL FIN",
  english: "GBR IRL USA CAN AUS NZL JAM",
  slavic: "POL CZE SVK UKR BLR RUS SRB HRV SVN BIH MNE MKD BGR LTU LVA EST",
  arabic: "EGY SAU IRQ SYR JOR LBN PSX PSE YEM OMN ARE QAT KWT BHR LBY TUN DZA MAR SDN MRT",
  east: "CHN JPN KOR PRK TWN MNG VNM",
  south: "IND PAK BGD NPL LKA BTN",
};
const POOL_OF = Object.fromEntries(Object.entries(BY).flatMap(([k, v]) => v.split(" ").map((c) => [c, k])));
export const poolOf = (code) => POOLS[POOL_OF[code] || "mixed"];

/** A full name for someone of `code`, drawn from the game's seed and a label: the same label, the same name. */
export function nameFor(seed, code, label, taken = []) {
  const [first, last] = poolOf(code);
  for (let i = 0; i < 8; i++) {
    const h = hash32(seed, `name:${label}:${i}`), n = `${first[h % first.length]} ${last[(h >>> 8) % last.length]}`;
    // nobody shares a first name or a surname with someone already named, while the draw allows
    if (!taken.some((t) => t === n || t.split(" ")[0] === n.split(" ")[0] || t.split(" ").pop() === n.split(" ").pop())) return n;
  }
  const h = hash32(seed, `name:${label}:last`), n = `${first[h % first.length]} ${last[(h >>> 8) % last.length]}`;
  return taken.includes(n) ? `${n.split(" ")[0]} ${last.find((l) => !taken.some((t) => t.endsWith(` ${l}`))) || last[0]}` : n;
}

// Country names in prose. The map names some countries in a form that takes "the" in a sentence ("the Netherlands",
// "the United Kingdom"); a name the player makes ("Kingdom of Asha") may take it too. A name that already begins
// with "The" keeps it, in lower case inside a sentence.
const THE = /^(united |netherlands$|philippines$|czech republic$|dominican republic$|central african republic$|gambia$|maldives$|comoros$|seychelles$|ivory coast$|west bank$|vatican$|(marshall|solomon|cook|cayman|faroe|falkland|pitcairn|turks and caicos|virgin) islands$|(republic|democratic republic|kingdom|united kingdom|empire|federation|union|commonwealth|confederation|duchy|grand duchy|principality|sultanate|emirate|khanate|free state|league|state) of |.*sovereign base area$)/i;
/** A country's name as it reads inside a sentence: "the Netherlands", "Peru". */
export const theName = (n) => { const s = String(n || ""); return /^the /i.test(s) ? `the ${s.slice(4)}` : THE.test(s) ? `the ${s}` : s; };
/**
 * Fill {slots} in prose: v holds the words, countries names the slots that hold a country (given "the" where it
 * needs one). A slot at the start of a sentence is capitalised; a possessive after a plural name (the Netherlands) is a bare '.
 */
export function fillProse(text, v, countries = []) {
  const t = String(text), set = new Set(countries);
  return t.replace(/\{(\w+)\}('s\b)?/g, (_, k, pos, off) => {
    let w = String(v[k] ?? "");
    if (set.has(k)) w = theName(w);
    if (w && (off === 0 || /[.!?]["”]?\s+$/.test(t.slice(0, off)) || /^["“]$/.test(t.slice(Math.max(0, off - 1), off)))) w = w[0].toUpperCase() + w.slice(1);
    return pos ? (/^the .*s$/i.test(w) ? `${w}'` : `${w}'s`) : w;
  });
}

// Place names in prose (rules version 9). The map names some provinces by an adjective, in English ("Subcarpathian",
// "Pomeranian") or in the country's own tongue ("Plzeňský", "Zadarska"): fine on a map label, wrong in a sentence
// ("the docks of Pomeranian"). Prose says the land's own name where there is a usual one, and else "the ... region".
const PLACE = {
  Pomeranian: "Pomerania", "West Pomeranian": "West Pomerania", "Lower Silesian": "Lower Silesia", Silesian: "Silesia", Masovian: "Masovia", Podlachian: "Podlachia",
  "Warmian-Masurian": "Warmia and Masuria", "Kuyavian-Pomeranian": "Kuyavia and Pomerania", Subcarpathian: "the Subcarpathian region", "Świętokrzyskie": "the Holy Cross region",
  "Ústecký": "the Ústí region", "Plzeňský": "the Plzeň region", "Jihomoravský": "South Moravia", "Zlínský": "the Zlín region", "Olomoucký": "the Olomouc region", "Pardubický": "the Pardubice region",
  "Karlovarský": "the Karlovy Vary region", "Jihočeský": "South Bohemia", "Středočeský": "Central Bohemia", "Královéhradecký": "the Hradec Králové region", "Moravskoslezský": "Moravia-Silesia",
  "Bratislavský": "the Bratislava region", "Banskobystrický": "the Banská Bystrica region", "Žilinský": "the Žilina region", "Nitriansky": "the Nitra region", "Trenciansky": "the Trenčín region", "Trnavský": "the Trnava region", "Košický": "the Košice region",
  Moskovskaya: "the Moscow region",
};
// an adjective in the country's own tongue, by its ending: -ský, -cký, -ska, -ski, -sko... ("Zadarska" is "the Zadarska region")
const OWN_ADJ = /^[^\s()]+(?:sk[aáéiíoýy]|ck[ayý]|šk[aiy]|čk[aiy]|sk[iy]j|skaya|skoye)(?:\s*\(|$)/u;
/** A province's name as it reads in a sentence: "Pomerania", "the Subcarpathian region", "Lima". */
export function placeName(name) {
  const n = String(name || "");
  if (Object.hasOwn(PLACE, n)) return PLACE[n];
  const m = !/^(Alaska|Nebraska|Kentucky)$/.test(n) && n.match(OWN_ADJ);
  return m ? `the ${n.replace(/\s*\(.*\)$/, "")} region` : n;
}
/**
 * The town a turn's prose names for a province of a country: its chief town on the map; for the heartland with no
 * town of its own, the country's largest town (the capital, where the map has one); else the province by name.
 */
export const townName = (geo, id, c = "") => (id && geo.town?.(id)) || (c && id && id === geo.home?.(c) && geo.capital?.(c)) || placeName(geo.place?.(id)?.name || "");
