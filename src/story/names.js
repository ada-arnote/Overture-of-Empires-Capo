// SPDX-License-Identifier: AGPL-3.0-or-later
// Names for people the rules make (rules version 7): advisers formed with no AI, a governor in an event card, a
// rival at court. Invented, drawn from the game's seed and a label, so the same game always names the same person.
// Pools of common given names and surnames, by the language of the country; any other country takes the mixed pool.
// Never a real person: a name is a common first name and a common surname, joined by the draw. On an invented world
// a name is made from the sounds of the player's own culture on the map, so it belongs beside the places there.
import { hash32 } from "./line.js";
import { dice, personName } from "../map/worldgen.js";
import { madeWorld } from "./settings.js";
import { SETTINGS } from "../map/worlds.js";

// Pools by language (plan 2.4; ruling 184: councillors stay invented, drawn from the right national pool): sixteen
// common given names and sixteen common surnames each, joined by the draw, so no name belongs to a real person but by
// chance. Polish apart from Czech, Russian and Ukrainian, and so on.
const POOLS = {
  spanish: [["Ana", "Lucía", "Marta", "Elena", "Carmen", "Inés", "Paula", "Rosa", "Diego", "Mateo", "Pablo", "Andrés", "Tomás", "Rafael", "Julio", "Hugo"], ["Ruiz", "Ortega", "Salas", "Navarro", "Vidal", "Campos", "Ferrer", "Molina", "Rivas", "Soto", "Varela", "Paredes", "Lozano", "Cordero", "Prieto", "Aguirre"]],
  portuguese: [["Ana", "Beatriz", "Joana", "Mariana", "Inês", "Rita", "Luísa", "Teresa", "João", "Tiago", "Rui", "Duarte", "Afonso", "Gonçalo", "Nuno", "Vasco"], ["Almeida", "Carvalho", "Teixeira", "Moreira", "Lopes", "Correia", "Pinto", "Nogueira", "Barros", "Fonseca", "Antunes", "Tavares", "Cardoso", "Lacerda", "Quintela", "Matos"]],
  italian: [["Giulia", "Chiara", "Francesca", "Elisa", "Silvia", "Marta", "Paola", "Lucia", "Marco", "Luca", "Matteo", "Paolo", "Stefano", "Davide", "Pietro", "Fabio"], ["Conti", "Greco", "Marino", "Bruno", "Gallo", "Rinaldi", "Lombardi", "Moretti", "Barbieri", "Fontana", "Caruso", "Ferri", "Serra", "Bellini", "Testa", "Galli"]],
  romanian: [["Ioana", "Elena", "Andreea", "Maria", "Ana", "Irina", "Cristina", "Raluca", "Andrei", "Mihai", "Ion", "Radu", "Bogdan", "Florin", "Vlad", "Sorin"], ["Popa", "Stan", "Dumitru", "Munteanu", "Ionescu", "Stoica", "Moldovan", "Barbu", "Lungu", "Neagu", "Dinu", "Toma", "Ursu", "Matei", "Preda", "Rusu"]],
  french: [["Claire", "Hélène", "Margaux", "Sophie", "Juliette", "Anne", "Camille", "Odile", "Luc", "Henri", "Mathieu", "Olivier", "Bastien", "Gilles", "Étienne", "Rémi"], ["Martel", "Rousseau", "Fabre", "Lemaire", "Garnier", "Perrin", "Chevalier", "Morel", "Fournier", "Brunet", "Lacroix", "Mercier", "Roche", "Vasseur", "Duval", "Collet"]],
  german: [["Anna", "Greta", "Lena", "Katrin", "Ute", "Ingrid", "Hanna", "Sabine", "Jonas", "Lukas", "Felix", "Stefan", "Matthias", "Dieter", "Ernst", "Karl"], ["Brandt", "Keller", "Vogel", "Hartmann", "Krause", "Lang", "Winter", "Schäfer", "Roth", "Becker", "Neumann", "Frank", "Haas", "Lorenz", "Sommer", "Ebert"]],
  dutch: [["Anouk", "Sanne", "Fleur", "Lotte", "Femke", "Eva", "Iris", "Marieke", "Daan", "Bram", "Joost", "Pieter", "Sander", "Ruben", "Wouter", "Thijs"], ["de Vries", "Bakker", "Visser", "Smit", "Meijer", "Mulder", "Bos", "Dekker", "Brouwer", "Vermeulen", "Kuipers", "Hendriks", "van Dijk", "Jansen", "de Graaf", "Prins"]],
  nordic: [["Ingrid", "Astrid", "Karin", "Sigrid", "Elin", "Maja", "Linnea", "Freja", "Erik", "Lars", "Nils", "Anders", "Magnus", "Henrik", "Olav", "Gustav"], ["Lund", "Berg", "Dahl", "Holm", "Strand", "Lindqvist", "Nyberg", "Sandberg", "Ekström", "Haugen", "Bakke", "Moen", "Nielsen", "Lindgren", "Aasen", "Viklund"]],
  finnish: [["Aino", "Elina", "Helmi", "Kaisa", "Liisa", "Sanna", "Tuuli", "Veera", "Antti", "Eero", "Ilkka", "Juha", "Mikko", "Pekka", "Timo", "Ville"], ["Laine", "Mäkinen", "Heikkinen", "Koskinen", "Salonen", "Lehtonen", "Niemi", "Rantanen", "Kallio", "Virta", "Saarinen", "Hakala", "Lahti", "Peltonen", "Tuominen", "Aalto"]],
  english: [["Alice", "Mary", "Helen", "Grace", "Ruth", "Clara", "Joan", "Emma", "James", "Thomas", "Edward", "Henry", "Arthur", "Owen", "Samuel", "Peter"], ["Hale", "Barrow", "Fletcher", "Marsh", "Whitlock", "Ashby", "Greaves", "Holt", "Pryor", "Lyle", "Kendall", "Rowe", "Ainsley", "Brook", "Dunmore", "Carver"]],
  polish: [["Anna", "Zofia", "Agnieszka", "Katarzyna", "Małgorzata", "Ewa", "Joanna", "Magdalena", "Piotr", "Tomasz", "Krzysztof", "Paweł", "Marcin", "Michał", "Jakub", "Wojciech"], ["Nowak", "Kowalczyk", "Wiśniewski", "Kamiński", "Lewandowski", "Zieliński", "Szymański", "Woźniak", "Dąbrowski", "Kozłowski", "Jankowski", "Mazur", "Krawczyk", "Piotrowski", "Grabowski", "Pawlak"]],
  czech: [["Jana", "Petra", "Lucie", "Tereza", "Kateřina", "Martina", "Eva", "Zuzana", "Jan", "Petr", "Tomáš", "Jakub", "Martin", "Lukáš", "Ondřej", "Michal"], ["Novák", "Svoboda", "Dvořák", "Černý", "Procházka", "Kučera", "Veselý", "Horák", "Němec", "Marek", "Pospíšil", "Hájek", "Král", "Jelínek", "Růžička", "Beneš"]],
  russian: [["Anna", "Olga", "Natalia", "Irina", "Tatiana", "Svetlana", "Yelena", "Marina", "Sergei", "Andrei", "Dmitri", "Alexei", "Pavel", "Nikolai", "Mikhail", "Yuri"], ["Smirnov", "Kuznetsov", "Popov", "Sokolov", "Lebedev", "Kozlov", "Novikov", "Morozov", "Volkov", "Solovyov", "Vasiliev", "Zaitsev", "Pavlov", "Semyonov", "Golubev", "Vinogradov"]],
  ukrainian: [["Oksana", "Olena", "Iryna", "Nataliya", "Halyna", "Larysa", "Khrystyna", "Daryna", "Oleksandr", "Andriy", "Taras", "Mykola", "Bohdan", "Yaroslav", "Ostap", "Vasyl"], ["Shevchuk", "Bondarenko", "Kovalenko", "Tkachenko", "Kravchenko", "Melnyk", "Lysenko", "Savchenko", "Rudenko", "Moroz", "Marchenko", "Hnatyuk", "Kostenko", "Pavlenko", "Ostapchuk", "Levchenko"]],
  southslavic: [["Ana", "Jelena", "Marija", "Ivana", "Milica", "Vesna", "Maja", "Tamara", "Marko", "Nikola", "Stefan", "Luka", "Ivan", "Dragan", "Milan", "Zoran"], ["Jovanović", "Petrović", "Horvat", "Kovačević", "Babić", "Marić", "Novak", "Pavlović", "Vuković", "Knežević", "Tomić", "Kralj", "Perić", "Lukić", "Popović", "Radić"]],
  bulgarian: [["Maria", "Ivanka", "Elena", "Desislava", "Gergana", "Radka", "Petya", "Yordanka", "Georgi", "Dimitar", "Ivan", "Stoyan", "Todor", "Nikolai", "Hristo", "Petar"], ["Ivanov", "Georgiev", "Dimitrov", "Petrov", "Stoyanov", "Todorov", "Kolev", "Angelov", "Marinov", "Iliev", "Hristov", "Popov", "Nikolov", "Yordanov", "Atanasov", "Vasilev"]],
  baltic: [["Rūta", "Ieva", "Laima", "Inga", "Daina", "Zane", "Ilze", "Agnė", "Jonas", "Tomas", "Mindaugas", "Darius", "Jānis", "Andris", "Mārtiņš", "Edgars"], ["Kazlauskas", "Petrauskas", "Jankauskas", "Žukauskas", "Vasiliauskas", "Butkus", "Paulauskas", "Urbonas", "Bērziņš", "Kalniņš", "Ozoliņš", "Liepiņš", "Krūmiņš", "Zariņš", "Balodis", "Vītols"]],
  hungarian: [["Anna", "Katalin", "Éva", "Zsófia", "Eszter", "Judit", "Réka", "Ildikó", "László", "Gábor", "Zoltán", "Péter", "Attila", "Tamás", "Balázs", "Csaba"], ["Nagy", "Kovács", "Szabó", "Horváth", "Varga", "Kiss", "Molnár", "Németh", "Farkas", "Balogh", "Papp", "Takács", "Juhász", "Mészáros", "Simon", "Fekete"]],
  greek: [["Maria", "Eleni", "Katerina", "Sofia", "Georgia", "Despina", "Anna", "Ioanna", "Giorgos", "Nikos", "Kostas", "Yannis", "Dimitris", "Panagiotis", "Vasilis", "Christos"], ["Papadopoulos", "Georgiou", "Nikolaidis", "Konstantinou", "Dimitriou", "Ioannou", "Vlachos", "Karras", "Antoniou", "Pappas", "Makris", "Alexiou", "Lambrou", "Stavrou", "Christodoulou", "Michailidis"]],
  turkish: [["Ayşe", "Elif", "Zeynep", "Fatma", "Emine", "Selin", "Merve", "Derya", "Mehmet", "Mustafa", "Emre", "Murat", "Kemal", "Burak", "Hakan", "Serkan"], ["Yılmaz", "Kaya", "Demir", "Şahin", "Çelik", "Yıldız", "Aydın", "Öztürk", "Arslan", "Doğan", "Kılıç", "Aslan", "Koç", "Kurt", "Özdemir", "Polat"]],
  caucasus: [["Nino", "Tamar", "Mariam", "Ani", "Lusine", "Anahit", "Gayane", "Ketevan", "Giorgi", "Levan", "Davit", "Irakli", "Aram", "Tigran", "Armen", "Vahe"], ["Beridze", "Kapanadze", "Gelashvili", "Lomidze", "Tsiklauri", "Maisuradze", "Abashidze", "Kvaratskhelia", "Petrosyan", "Hovhannisyan", "Harutyunyan", "Sargsyan", "Grigoryan", "Avetisyan", "Mkrtchyan", "Vardanyan"]],
  arabic: [["Amina", "Layla", "Salma", "Nour", "Huda", "Rania", "Yasmin", "Mariam", "Omar", "Karim", "Tariq", "Samir", "Yusuf", "Hassan", "Khalid", "Nabil"], ["Haddad", "Mansour", "Khoury", "Saleh", "Nasser", "Farah", "Aziz", "Rahman", "Bakr", "Qasim", "Halabi", "Sayed", "Darwish", "Hamdan", "Issa", "Jaber"]],
  hebrew: [["Noa", "Tamar", "Yael", "Michal", "Shira", "Ruth", "Maya", "Hila", "David", "Yosef", "Noam", "Eitan", "Avi", "Itai", "Ariel", "Uri"], ["Cohen", "Levi", "Mizrahi", "Peretz", "Biton", "Dahan", "Avraham", "Friedman", "Azoulay", "Katz", "Malka", "Amar", "Ohana", "Segal", "Golan", "Shapira"]],
  persian: [["Maryam", "Zahra", "Fatemeh", "Shirin", "Parisa", "Leila", "Nasrin", "Roya", "Ali", "Reza", "Hossein", "Mehdi", "Amir", "Dariush", "Kaveh", "Babak"], ["Ahmadi", "Hosseini", "Karimi", "Rezaei", "Moradi", "Mohammadi", "Rahimi", "Jafari", "Ebrahimi", "Sadeghi", "Kazemi", "Bagheri", "Nazari", "Shirazi", "Tehrani", "Farahani"]],
  turkic: [["Aigerim", "Dinara", "Gulnara", "Madina", "Aliya", "Zarina", "Saule", "Nilufar", "Nurlan", "Yerlan", "Bakhyt", "Timur", "Rustam", "Daniyar", "Azamat", "Sherzod"], ["Nurlanov", "Akhmetov", "Seitkali", "Abdullaev", "Karimov", "Yusupov", "Tursunov", "Rakhimov", "Omarov", "Sadykov", "Iskakov", "Bekov", "Ismailov", "Usmanov", "Zhumabaev", "Mamedov"]],
  chinese: [["Mei", "Lin", "Hui", "Jing", "Xiu", "Yan", "Lan", "Jia", "Wei", "Jun", "Tao", "Ming", "Hao", "Bo", "Qiang", "Jian"], ["Chen", "Wang", "Li", "Zhang", "Liu", "Zhao", "Huang", "Zhou", "Wu", "Xu", "Sun", "Ma", "Hu", "Guo", "He", "Lin"]],
  japanese: [["Yuki", "Hana", "Aiko", "Emi", "Keiko", "Naomi", "Sakura", "Mai", "Hiroshi", "Kenji", "Takeshi", "Haruto", "Daiki", "Kaito", "Ren", "Sota"], ["Tanaka", "Sato", "Suzuki", "Takahashi", "Watanabe", "Ito", "Yamamoto", "Nakamura", "Kobayashi", "Kato", "Yoshida", "Yamada", "Sasaki", "Mori", "Ishikawa", "Ogawa"]],
  korean: [["Ji-woo", "Seo-yeon", "Min-ji", "Soo-ah", "Ha-eun", "Eun-ji", "Yu-na", "Da-eun", "Min-jun", "Seo-jun", "Ji-ho", "Hyun-woo", "Do-yoon", "Jae-won", "Sung-min", "Tae-yang"], ["Kim", "Lee", "Park", "Choi", "Jung", "Kang", "Cho", "Yoon", "Jang", "Lim", "Han", "Oh", "Seo", "Shin", "Kwon", "Hwang"]],
  vietnamese: [["Lan", "Mai", "Hoa", "Linh", "Thu", "Hương", "Ngọc", "Trang", "Minh", "Tuấn", "Hùng", "Dũng", "Quang", "Nam", "Long", "Phong"], ["Nguyễn", "Trần", "Lê", "Phạm", "Hoàng", "Phan", "Vũ", "Đặng", "Bùi", "Đỗ", "Hồ", "Ngô", "Dương", "Lý", "Trương", "Đinh"]],
  mongolian: [["Oyuun", "Saraa", "Enkhjin", "Altantsetseg", "Narantuya", "Solongo", "Tsetseg", "Bolormaa", "Bat", "Ganbold", "Erdene", "Tömör", "Sükh", "Bayar", "Chuluun", "Odbayar"], ["Batbayar", "Ganzorig", "Enkhbold", "Tsogt", "Dorj", "Baatar", "Purev", "Altan", "Erdenebat", "Munkh", "Naran", "Ochir", "Damdin", "Jargal", "Sodnom", "Tseren"]],
  thai: [["Siriporn", "Malee", "Nittaya", "Pranee", "Ratana", "Sunee", "Kanya", "Ploy", "Somchai", "Somsak", "Anan", "Prasert", "Wichai", "Chaiwat", "Thanakorn", "Kittisak"], ["Srisuk", "Wongsa", "Chaiyaporn", "Boonmee", "Saetang", "Rattanakorn", "Thongchai", "Sukprasert", "Phromma", "Inthanon", "Kaewmanee", "Suwan", "Chanthara", "Phanich", "Sirikul", "Duangdee"]],
  malay: [["Siti", "Nur", "Dewi", "Putri", "Sri", "Ayu", "Lestari", "Rahmawati", "Budi", "Agus", "Hendra", "Rizal", "Ahmad", "Wahyu", "Arif", "Fajar"], ["Santoso", "Wijaya", "Hidayat", "Saputra", "Kusuma", "Pratama", "Nugroho", "Setiawan", "Hassan", "Ismail", "Rahman", "Abdullah", "Hakim", "Halim", "Gunawan", "Siregar"]],
  filipino: [["Maria", "Ana", "Liza", "Rosa", "Jasmine", "Angelica", "Cristina", "Grace", "Jose", "Juan", "Mark", "Paolo", "Ramon", "Carlo", "Miguel", "Rafael"], ["Santos", "Reyes", "Cruz", "Bautista", "Ocampo", "Garcia", "Mendoza", "Torres", "Tolentino", "Castillo", "Villanueva", "Ramos", "Aquino", "Dizon", "Manalo", "Pascual"]],
  south: [["Asha", "Priya", "Meera", "Leela", "Kavya", "Anjali", "Riya", "Sita", "Arjun", "Ravi", "Vikram", "Kiran", "Dev", "Rohan", "Sunil", "Amit"], ["Rao", "Mehta", "Iyer", "Nair", "Joshi", "Kapoor", "Das", "Menon", "Pillai", "Bose", "Shah", "Reddy", "Varma", "Sen", "Gill", "Kulkarni"]],
  urdu: [["Ayesha", "Fatima", "Sana", "Zainab", "Hina", "Mehwish", "Rabia", "Saima", "Imran", "Bilal", "Usman", "Faisal", "Asif", "Kamran", "Adnan", "Zubair"], ["Khan", "Qureshi", "Malik", "Chaudhry", "Butt", "Sheikh", "Mirza", "Siddiqui", "Hashmi", "Abbasi", "Raza", "Baig", "Javed", "Aslam", "Iqbal", "Anwar"]],
  bengali: [["Fatema", "Nasrin", "Sharmin", "Rumana", "Tania", "Shirin", "Moushumi", "Ruma", "Rahim", "Karim", "Sohel", "Rafiq", "Jamal", "Habib", "Arif", "Tanvir"], ["Hossain", "Rahman", "Islam", "Ahmed", "Chowdhury", "Uddin", "Akter", "Sarkar", "Miah", "Talukder", "Bhuiyan", "Mondal", "Sikder", "Haque", "Alam", "Kabir"]],
  swahili: [["Amani", "Neema", "Zawadi", "Rehema", "Imani", "Halima", "Upendo", "Wanjiku", "Juma", "Hamisi", "Baraka", "Kamau", "Otieno", "Mwangi", "Kiprono", "Musa"], ["Mwangi", "Otieno", "Kamau", "Njoroge", "Kimani", "Odhiambo", "Kariuki", "Mutua", "Kiptoo", "Mushi", "Massawe", "Mollel", "Okello", "Namukasa", "Ssempala", "Uwimana"]],
  ethiopian: [["Hiwot", "Selam", "Tigist", "Meron", "Bethlehem", "Almaz", "Mekdes", "Hana", "Dawit", "Yonas", "Abebe", "Tesfaye", "Bereket", "Getachew", "Solomon", "Henok"], ["Tadesse", "Bekele", "Haile", "Mengistu", "Alemu", "Girma", "Wolde", "Kebede", "Desta", "Asfaw", "Tekle", "Negash", "Ayele", "Gebre", "Mulugeta", "Berhane"]],
  somali: [["Hodan", "Faadumo", "Ifrah", "Sahra", "Ladan", "Hibo", "Asha", "Nimco", "Abdi", "Mahad", "Ayaan", "Guled", "Liban", "Omar", "Ismail", "Bashir"], ["Warsame", "Abdullahi", "Farah", "Hassan", "Jama", "Mohamud", "Ali", "Nur", "Aden", "Egal", "Duale", "Yusuf", "Osman", "Samatar", "Hersi", "Elmi"]],
  westafrica: [["Aminata", "Fatou", "Adjoa", "Akosua", "Ngozi", "Chiamaka", "Mariama", "Awa", "Kwame", "Kofi", "Moussa", "Ousmane", "Chidi", "Emeka", "Ibrahima", "Sekou"], ["Diallo", "Traoré", "Mensah", "Asante", "Okafor", "Eze", "Ndiaye", "Coulibaly", "Owusu", "Boateng", "Adeyemi", "Balogun", "Keita", "Camara", "Sow", "Danso"]],
  southernafrica: [["Thandi", "Nomsa", "Lerato", "Zanele", "Palesa", "Naledi", "Busisiwe", "Chipo", "Sipho", "Thabo", "Bongani", "Tendai", "Mandla", "Kagiso", "Lwazi", "Tatenda"], ["Dlamini", "Nkosi", "Ndlovu", "Mokoena", "Khumalo", "Mahlangu", "Moyo", "Sithole", "Mabaso", "Banda", "Phiri", "Mwale", "Chikwanha", "Molefe", "Zulu", "Tshabalala"]],
  mixed: [["Ada", "Nora", "Ines", "Sara", "Leah", "Mira", "Tess", "Lina", "Elias", "Noah", "Adam", "Ivan", "Leon", "Marco", "Oskar", "Teo"], ["Varga", "Lund", "Moreau", "Dahl", "Costa", "Berg", "Rossi", "Weber", "Silva", "Holm", "Laine", "Marin", "Kaya", "Ahmadi", "Okafor", "Mensah"]],
};
// countries by the pool their names come from; the rest take the mixed pool
const BY = {
  spanish: "ESP MEX ARG COL PER CHL VEN ECU BOL PRY URY CUB DOM GTM HND SLV NIC CRI PAN GNQ PRI AND",
  portuguese: "PRT BRA AGO MOZ CPV GNB STP TLS",
  italian: "ITA SMR VAT",
  romanian: "ROU MDA",
  french: "FRA BEL LUX MCO HTI MDG CMR GAB COG COD CAF TCD MLT",
  german: "DEU AUT CHE LIE",
  dutch: "NLD SUR",
  nordic: "DNK SWE NOR ISL GRL FRO",
  finnish: "FIN EST",
  english: "GBR IRL USA CAN AUS NZL JAM BHS BRB TTO BLZ GUY",
  polish: "POL",
  czech: "CZE SVK",
  russian: "RUS BLR",
  ukrainian: "UKR",
  southslavic: "SRB HRV SVN BIH MNE MKD XKX",
  bulgarian: "BGR",
  baltic: "LTU LVA",
  hungarian: "HUN",
  greek: "GRC CYP",
  turkish: "TUR AZE",
  caucasus: "GEO ARM",
  arabic: "EGY SAU IRQ SYR JOR LBN PSX PSE YEM OMN ARE QAT KWT BHR LBY TUN DZA MAR SDN MRT ESH",
  hebrew: "ISR",
  persian: "IRN AFG TJK",
  turkic: "KAZ UZB KGZ TKM",
  chinese: "CHN TWN SGP HKG MAC",
  japanese: "JPN",
  korean: "KOR PRK",
  vietnamese: "VNM",
  mongolian: "MNG",
  thai: "THA LAO KHM MMR",
  malay: "IDN MYS BRN",
  filipino: "PHL",
  south: "IND NPL LKA BTN",
  urdu: "PAK",
  bengali: "BGD",
  swahili: "KEN TZA UGA RWA BDI SSD",
  ethiopian: "ETH ERI",
  somali: "SOM DJI SOL",
  westafrica: "SEN MLI BFA NER GIN CIV BEN TGO GHA NGA LBR SLE GMB",
  southernafrica: "ZAF ZWE ZMB BWA NAM LSO SWZ MWI",
};
// the first eight given names of every pool are women's, the last eight men's: a surname that takes a woman's form
// in its language takes it after a woman's given name ("Anna Nowak", "Zofia Wiśniewska", "Olga Smirnova")
const FEM = {
  polish: [[/ski$/, "ska"], [/cki$/, "cka"], [/zki$/, "zka"]],
  czech: [[/ý$/, "á"], [/ek$/, "ková"], [/ec$/, "cová"], [/a$/, "ová"], [/(?<![áý])$/, "ová"]],
  russian: [[/(ov|ev|yov|in)$/, "$1a"]], bulgarian: [[/(ov|ev)$/, "$1a"]], turkic: [[/(ov|ev)$/, "$1a"]],
  baltic: [[/(as|us)$/, "ienė"], [/š$/, "a"], [/is$/, "e"], [/s$/, "a"]],
  greek: [[/idis$/, "idou"], [/os$/, "ou"], [/is$/, "i"], [/as$/, "a"]],
};
const POOL_OF = Object.fromEntries(Object.entries(BY).flatMap(([k, v]) => v.split(" ").map((c) => [c, k])));
const keyOf = (code) => POOL_OF[code] || "mixed";
export const poolOf = (code) => POOLS[keyOf(code)];
/** The pool a country's people are named from: its language's key ("polish"), or "mixed". */
export const poolKey = keyOf;
const womanOf = (key, last) => { for (const [re, to] of FEM[key] || []) if (re.test(last)) return last.replace(re, to); return last; };
const joined = (key, first, last, h) => { const i = h % first.length, l = last[(h >>> 8) % last.length]; return `${first[i]} ${i < 8 ? womanOf(key, l) : l}`; };

/**
 * A name made from an invented world's sounds (a culture's starts, vowels, closes and endings, src/map/worldgen.js):
 * a short given name and a surname shaped like the places beside it. The same seed and label, the same name.
 */
const madeOf = (sounds, seed, label) => personName(sounds, dice(`${seed}/person/${label}`));

/**
 * A full name for someone of `code`, drawn from the game's seed and a label: the same label, the same name. sounds:
 * the culture an invented world names its people from (soundsOf), or none for the country's language pool.
 */
export function nameFor(seed, code, label, taken = [], sounds = null) {
  const key = keyOf(code), [first, last] = POOLS[key], draw = (i) => (sounds ? madeOf(sounds, seed, `${label}:${i}`) : joined(key, first, last, hash32(seed, `name:${label}:${i}`)));
  // nobody shares a first name or a surname with someone already named, while the draw allows (a surname's woman's
  // form counts as the same surname: its first four letters)
  const stem = (n) => n.split(" ").pop().slice(0, 4);
  for (let i = 0; i < 8; i++) {
    const n = draw(i);
    if (!taken.some((t) => t === n || t.split(" ")[0] === n.split(" ")[0] || stem(t) === stem(n))) return n;
  }
  const n = sounds ? draw("last") : joined(key, first, last, hash32(seed, `name:${label}:last`));
  return taken.includes(n) ? `${n.split(" ")[0]} ${sounds ? draw("more").split(" ").pop() : last.find((l) => !taken.some((t) => t.endsWith(` ${l}`))) || last[0]}` : n;
}

/** The sounds a game's people are named from: on an invented world, the player's own culture on the map; else null. */
export function soundsOf(g) {
  if (!g?.world) return null;
  const m = madeWorld(g.world), realm = m?.data?.realms?.find((r) => r.code === g.player), s = g.world.setting;
  const cultures = (typeof s === "string" ? SETTINGS.find((x) => x.id === s) : s)?.cultures || [];
  return cultures[realm?.culture ?? 0] || cultures[0] || null;
}

// Country names in prose. The map names some countries in a form that takes "the" in a sentence ("the Netherlands",
// "the United Kingdom"); a name the player makes ("Kingdom of Asha") may take it too, and so does every form an
// invented world gives its countries ("the Regency of Deimere", "the Soelle League"). A name that already begins
// with "The" keeps it, in lower case inside a sentence.
const THE = /^(united |netherlands$|philippines$|czech republic$|dominican republic$|central african republic$|gambia$|maldives$|comoros$|seychelles$|ivory coast$|west bank$|vatican$|(marshall|solomon|cook|cayman|faroe|falkland|pitcairn|turks and caicos|virgin) islands$|(republic|democratic republic|kingdom|united kingdom|empire|federation|union|commonwealth|confederation|duchy|grand duchy|principality|sultanate|emirate|khanate|free state|league|state|regency|holy see|county|barony|free city|serene city|free port|chartered company|granary throne|caravan city|viceroyalty|prefecture|free habitats?|united provinces|dominion|house|city|port) of |.*sovereign base area$|.* (league|march|compact|admiralty|isles|host|clans|oasis|charter authority|combine|directorate|commons|station|township|works|confederacy|territory|nation)$)/i;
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
