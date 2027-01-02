// What the sample account reads and studies. All of it is made up for the app:
// no real site, writer or study is behind any of it.

export const SITES = [
  { url: "https://slow-science.example/feed.xml", title: "Slow Science", description: "Findings, explained without hurry" },
  { url: "https://long-run-letter.example/feed.xml", title: "The Long Run Letter", description: "Training for people with jobs" },
  { url: "https://plain-money.example/feed.xml", title: "Plain Money", description: "Personal finance in plain words" },
];

/** `site` is a place in SITES and `ago` is days before today. */
export const ARTICLES: { site: number; ago: number; title: string; text: string[]; read?: boolean; starred?: boolean; later?: boolean }[] = [
  {
    site: 0,
    ago: 0,
    title: "Why testing yourself beats reading it again",
    text: [
      "Reading a page twice feels like learning. The words are familiar the second time, and familiar is easy to mistake for known.",
      "Trying to recall something without looking is harder and feels worse, and that is the point. Each time you pull a fact out of memory, the path to it gets a little stronger. Reading it again leaves the path alone.",
      "Timing matters as much as effort. Ask yourself too early and recall is free. Ask too late and there is nothing left to recall. The most useful moment is just before you would have forgotten, which is why the gaps between good reviews keep growing.",
      "You don't need a system to try this. Close the page and say what it was about. What you can't say is what you haven't learned yet.",
    ],
  },
  {
    site: 1,
    ago: 0,
    title: "The case for running most of your miles slowly",
    text: [
      "Most people who take up running do every run at the same pace: a bit too fast to recover from, a bit too slow to get faster.",
      "Slow running builds the things that take longest to build, such as the small blood vessels in your legs and the volume of blood your heart moves with each beat. It does that without the soreness that would cost you tomorrow's run.",
      "A simple test is whether you can talk. If you can say a full sentence without gulping for air, you are going easily enough. If you can sing, you can go a little faster.",
      "Keep one run a week for speed and one for distance. Let the rest be easy, and judge the plan by the month instead of the day.",
    ],
  },
  {
    site: 2,
    ago: 1,
    title: "A budget is a forecast, so let it be wrong",
    text: [
      "People give up on budgets because the numbers don't match. They were never going to. A budget is a guess about next month, made with last month's information.",
      "Treat it like a weather forecast. It is useful when it is roughly right, and it gets better when you look at where it missed.",
      "Start with three or four categories that move: eating out, groceries, transport, fun. Rent doesn't need watching. It is the same every month, whatever you do.",
      "Then look once a week, for a minute. A budget you look at is worth more than a perfect one you don't.",
    ],
  },
  {
    site: 0,
    ago: 1,
    title: "What a night of poor sleep does to the next day",
    text: [
      "One short night won't undo your training. It will make everything feel harder than it is.",
      "Reaction time and mood go first. Strength holds up surprisingly well, while long steady efforts suffer, mostly because they feel worse at the same pace.",
      "If the morning after is a hard session, move it by a day. If it is an easy one, go anyway and keep it easy. The habit is worth more than the session.",
    ],
    later: true,
  },
  {
    site: 1,
    ago: 2,
    title: "How to come back after two weeks off",
    text: [
      "You lose less than you fear. After two weeks without running, most of what you built is still there, and it returns faster than it came.",
      "Start at about half of your usual distance and add a little every few days. Your lungs will be ready before your tendons are, so let the tendons decide.",
      "By the third week you should be close to where you were. If something hurts in the same place twice, take that as the answer.",
    ],
  },
  {
    site: 2,
    ago: 3,
    title: "Why a fund that owns everything is hard to beat",
    text: [
      "Picking the best company is difficult. Picking it before everyone else has noticed is much harder, because the price already holds what everyone knows.",
      "A fund that owns a little of everything gives up on being clever. In return it is cheap, it never misses the winner, and it asks nothing of you on a bad day.",
      "That last part matters most. The gap between what a fund earns and what its owners earn is usually the days they sold.",
    ],
    read: true,
    starred: true,
  },
  {
    site: 0,
    ago: 4,
    title: "Learning a language in the gaps of a day",
    text: [
      "Ten minutes a day beats an hour on Sunday. A language is thousands of small facts, and small facts fade quickly when they are left alone for a week.",
      "Words come first. With the thousand most common ones you can follow the outline of most conversations, and grammar starts to make sense because you have something to hang it on.",
      "Say them out loud. It feels silly for a day or two and then it doesn't.",
    ],
    read: true,
  },
  {
    site: 1,
    ago: 6,
    title: "Two gym sessions a week is enough for a runner",
    text: [
      "You don't need to live in the gym to get what running can't give you. Two sessions of under an hour cover it.",
      "Pick a squat, a hinge, a push and a pull. Add a little weight when the last set feels tidy. Leave a repetition or two in reserve, because tomorrow you have a run.",
    ],
    read: true,
  },
];

/** The first is what the reading hours in Spanish are logged against. */
export const NOTES: { folder: number; title: string; text: string; tag: string | null; status: "inbox" | "reading" | "done" | "review" }[] = [
  {
    folder: 0,
    title: "Spanish: everyday words",
    tag: "Spanish",
    status: "reading",
    text: "# Everyday words\n\nTwenty minutes a day, then the cards.\n\n## What helps\n\n- Learn the article with the word: **la mesa**, not mesa.\n- Say it out loud before turning the card.\n- Put new verbs in a sentence about today.\n\n## This week\n\n- [x] Food and kitchen\n- [x] Getting around\n- [ ] Weather and small talk",
  },
  {
    folder: 0,
    title: "Ser or estar",
    tag: "Spanish",
    status: "review",
    text: "# Ser or estar\n\nBoth mean *to be*.\n\n- **Ser** for what something is: soy alta, es médico, son las tres.\n- **Estar** for how or where it is: estoy cansada, está en casa.\n\nA trick: *how you feel and where you are, always use estar*.",
  },
  {
    folder: 1,
    title: "Half-marathon plan",
    tag: "Running",
    status: "reading",
    text: "# Half-marathon plan\n\nThree runs a week: one easy, one quicker, one long.\n\n- [x] Long run of 14 km\n- [x] Quicker run at goal pace for 4 km\n- [ ] Long run of 16 km\n- [ ] Easy week before the race\n\nGoal: finish in 1 hour 50. That is 5:13 for each kilometre.",
  },
  {
    folder: 1,
    title: "Why easy runs work",
    tag: "Running",
    status: "done",
    text: "# Why easy runs work\n\nFrom *The Long Run Letter*.\n\n- They build small blood vessels and a stronger heart.\n- They don't leave me sore, so I can run again tomorrow.\n- Test: can I say a whole sentence?",
  },
  {
    folder: 2,
    title: "What to ask before buying anything big",
    tag: "Money",
    status: "inbox",
    text: "# Before buying anything big\n\n1. Would I still want it in a month?\n2. What would I give up for it?\n3. Can I borrow one first?",
  },
];
export const FOLDERS = ["Spanish", "Training", "Money"];
export const TAGS = ["Spanish", "Running", "Money"];

export const QUESTIONS: { note: number; question: string; answer: string }[] = [
  { note: 1, question: "Which verb says where something is: ser or estar?", answer: "Estar. *Está en casa.*" },
  { note: 1, question: "Which verb tells the time: ser or estar?", answer: "Ser. *Son las tres.*" },
  { note: 3, question: "How can you tell that a run is easy enough?", answer: "You can say a whole sentence without gulping for air." },
  { note: 3, question: "What do easy runs build?", answer: "Small blood vessels in the legs, and a heart that moves more blood with each beat." },
  { note: 3, question: "How many hard runs a week are enough?", answer: "One. One for distance too, and the rest easy." },
];

/** Spanish and English, for the cards. */
export const WORDS = `la casa|the house;la mesa|the table;la silla|the chair;la puerta|the door;la ventana|the window;la cocina|the kitchen;la cama|the bed;el baño|the bathroom;la llave|the key;la calle|the street;la ciudad|the city;el pueblo|the village;el mercado|the market;la tienda|the shop;el camino|the way;el puente|the bridge;la playa|the beach;el mar|the sea;el río|the river;la montaña|the mountain;el bosque|the forest;el árbol|the tree;la flor|the flower;el sol|the sun;la luna|the moon;la estrella|the star;la lluvia|the rain;la nieve|the snow;el viento|the wind;el cielo|the sky;el pan|the bread;el queso|the cheese;la leche|the milk;el huevo|the egg;el arroz|the rice;el pescado|the fish (food);la carne|the meat;la manzana|the apple;la naranja|the orange;la cebolla|the onion;el ajo|the garlic;la sal|the salt;el azúcar|the sugar;el agua|the water;el vino|the wine;la cuchara|the spoon;el tenedor|the fork;el cuchillo|the knife;el vaso|the glass;el plato|the plate;el desayuno|breakfast;la cena|dinner;el hambre|hunger;la sed|thirst;el amigo|the friend;la hermana|the sister;el hermano|the brother;la abuela|the grandmother;el hijo|the son;la vecina|the neighbour;el trabajo|work;la oficina|the office;la reunión|the meeting;la escuela|the school;el libro|the book;la página|the page;la palabra|the word;la pregunta|the question;la respuesta|the answer;el juego|the game;el dinero|money;la cuenta|the bill;el billete|the ticket;el tren|the train;el avión|the plane;el coche|the car;la bicicleta|the bicycle;el viaje|the journey;la maleta|the suitcase;el mapa|the map;la cabeza|the head;la mano|the hand;el pie|the foot;el ojo|the eye;la boca|the mouth;el corazón|the heart;la espalda|the back;el lunes|Monday;el jueves|Thursday;el domingo|Sunday;hoy|today;mañana|tomorrow;ayer|yesterday;siempre|always;nunca|never;a veces|sometimes;temprano|early;tarde|late;cerca|near;lejos|far;grande|big;pequeño|small;nuevo|new;viejo|old;fácil|easy;difícil|difficult;barato|cheap;caro|expensive;rápido|fast;lento|slow;caliente|hot;frío|cold;feliz|happy;cansado|tired;correr|to run;caminar|to walk;comer|to eat;beber|to drink;dormir|to sleep;leer|to read;escribir|to write;hablar|to speak;escuchar|to listen;entender|to understand;aprender|to learn;olvidar|to forget;recordar|to remember;buscar|to look for;encontrar|to find;comprar|to buy;vender|to sell;abrir|to open;cerrar|to close;empezar|to begin;terminar|to finish;ayudar|to help;esperar|to wait;llegar|to arrive;salir|to leave;volver|to return;traer|to bring;poner|to put`
  .split(";")
  .map((pair) => pair.split("|") as [string, string]);

/** Written as the app writes one. The numbers point at ARTICLES, counting from 1. */
export const BRIEF = `### Read now

**Testing yourself beats reading again.** Trying to recall something strengthens the memory in a way that a second reading doesn't, and the best moment is just before you would have forgotten [1]. That is how your flashcards are timed.

**Most of your running should be easy.** If you can say a full sentence, the pace is right. Keep one run a week for speed and one for distance [2].

### Worth a skim

A budget works better as a forecast than as a rule: watch three or four categories that move, once a week, and ignore the rent [3]. After a short night, move a hard session by a day and keep an easy one [4].

### Can wait

Two weeks off costs less fitness than it feels like. Start again at half of your usual distance [5].`;

/** `ago` is how many days ago one was finished: started a month before that, even if it isn’t finished yet. */
export const BOOKS = [
  { title: "One Hundred Years of Solitude", author: "Gabriel García Márquez", sourceKey: "/books/OL30448691M", coverId: 10454740, status: "reading", unit: "pages", total: 417, position: 168, ago: -18 },
  { title: "The Shadow of the Wind", author: "Carlos Ruiz Zafón", sourceKey: "/books/OL32141059M", coverId: 15148127, status: "finished", unit: "pages", total: 487, position: 487, ago: 52 },
  { title: "The Alchemist", author: "Paulo Coelho", sourceKey: "/books/OL7288233M", coverId: 15271736, status: "want", unit: "pages", total: null, position: 0, ago: null },
] as const;
