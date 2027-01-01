/** Every word of the start page, in German and English. The pages in it are made up. */
import type { Language } from "./frame.ts";

/** What a page is about: picture, name, question, and what stands on the back. */
type Sheet = readonly [picture: string, name: string, question: string, answer: string];

interface Texts {
  readonly title: string;
  readonly description: string;
  readonly sections: readonly (readonly [string, string])[];
  readonly still: readonly [stop: string, go: string];
  readonly hero: {
    readonly heading: readonly [string, string];
    readonly lead: string;
    readonly start: string;
    readonly manual: string;
    readonly sky: readonly [night: string, day: string];
    readonly try: string;
    readonly good: string;
    readonly broken: string;
    readonly back: string;
    readonly version: string;
    readonly hint: string;
    /** `#` becomes the number of the version. */
    readonly said: Readonly<Record<"good" | "broken" | "back" | "end", string>>;
    readonly bins: readonly string[];
  };
  readonly name: {
    readonly heading: string;
    readonly words: readonly (readonly [word: string, meaning: string, more: string])[];
    readonly fold: readonly [page: string, house: string];
    readonly foldText: string;
    readonly together: string;
    readonly say: string;
  };
  readonly pages: {
    readonly heading: string;
    readonly lead: string;
    readonly end: string;
    readonly turn: string;
  };
  readonly sheets: readonly Sheet[];
  readonly how: {
    readonly heading: string;
    readonly steps: readonly (readonly [string, string])[];
    readonly file: string;
    readonly promises: readonly (readonly [string, string])[];
    readonly more: string;
  };
  readonly who: {
    readonly heading: string;
    readonly people: readonly (readonly [
      name: string,
      what: string,
      quote: string,
      text: string,
    ])[];
  };
  readonly look: {
    readonly heading: string;
    readonly lead: string;
    readonly pictures: readonly (readonly [file: string, alt: string, caption: string])[];
  };
  readonly start: {
    readonly heading: string;
    readonly lead: string;
    readonly label: string;
    readonly edit: string;
    readonly note: string;
    readonly setup: string;
    readonly first: string;
    readonly state: string;
  };
}

export const texts: Readonly<Record<Language, Texts>> = {
  de: {
    title: "DomusPagina: ein Haus voller Seiten",
    description:
      "Ein einziger Container für alle kleinen Webseiten deines Zuhauses. ZIP-Datei rein, Seite online. Geht etwas schief, bleibt die alte.",
    sections: [
      ["name", "Der Name"],
      ["pages", "Ideen"],
      ["how", "So geht’s"],
      ["who", "Für wen"],
      ["look", "Bilder"],
      ["start", "Loslegen"],
    ],
    still: ["Animationen anhalten", "Animationen abspielen"],
    hero: {
      heading: ["Ein Haus", "voller Seiten"],
      lead: "DomusPagina ist ein einziger Container für alle kleinen Webseiten deines Zuhauses. ZIP-Datei rein, Seite online. Geht etwas schief, bleibt die alte.",
      start: "Loslegen",
      manual: "Zum Handbuch",
      sky: ["Nacht machen", "Tag machen"],
      try: "Probier’s am Haus aus:",
      good: "Neue Fassung einwerfen",
      broken: "Kaputte ZIP einwerfen",
      back: "Eine Fassung zurück",
      version: "Fassung",
      hint: "Oder tipp auf ein Fenster.",
      said: {
        good: "Fassung # ist online.",
        broken: "Die ZIP-Datei ist kaputt. Fassung # bleibt online, niemand merkt etwas.",
        back: "Fassung # ist wieder da.",
        end: "Das war die allererste Fassung. Weiter zurück geht es nicht.",
      },
      bins: ["Morgen: Papier", "Morgen: Bio", "Morgen: Gelb", "Morgen: Restmüll"],
    },
    name: {
      heading: "Was heißt das eigentlich?",
      words: [
        [
          "Domus",
          "das Haus, das Zuhause",
          "Latein. Gemeint waren nicht nur die Mauern, sondern auch alle, die darin wohnten.",
        ],
        [
          "Pagina",
          "die Seite",
          "Auch Latein. Auf einer Schriftrolle war das eine Spalte Text. Und Winzer nannten so vier Reihen Reben im Quadrat.",
        ],
      ],
      fold: ["pagina", "domus"],
      foldText:
        "Nimm eine Seite mit Eselsohr, knick oben die Ecken um, und du hast ein Haus. Noch eine Markise davor, und fertig ist der Kiosk aus unserem Logo.",
      together:
        "Und zusammen? „Domus pagina“ lässt sich als „die Seite des Hauses“ lesen. Bei einer bleibt es erfahrungsgemäß nicht.",
      say: "Sprich: DO-mus PA-gi-na, mit einem g wie in „Garten“.",
    },
    pages: {
      heading: "Für alles, wofür eine App zu viel wäre",
      lead: "Früher hing so etwas am schwarzen Brett, am Kiosk oder an der Litfaßsäule. Eine Seite darf winzig sein. Sie muss nur eine Frage beantworten, die bei euch ständig jemand stellt.",
      end: "Alle Seiten hier sind ausgedacht. Deine kommen von dir, aus deinem Texteditor oder von einem KI-Assistenten.",
      turn: "Säule weiterdrehen",
    },
    sheets: [
      ["bin", "Müllkalender", "Welche Tonne kommt morgen raus?", "Morgen: Papier"],
      ["plant", "Pflanzen", "Wer hat wann gegossen?", "Ficus: heute dran"],
      ["pot", "Rezepte", "Was isst die Familie gern?", "Heute: Nudeln. Wieder."],
      ["dice", "Spieleabend", "Wer hat zuletzt gewonnen?", "Alex. Angeblich."],
      ["cake", "Geburtstage", "Wer wird als Nächstes gefeiert?", "Sam, in 12 Tagen"],
      ["cat", "Katze", "Hat sie wirklich noch nichts bekommen?", "Doch. Um sieben."],
      ["wifi", "Gäste-WLAN", "Wie war noch mal das Passwort?", ""],
      ["case", "Urlaub", "Wie oft müssen wir noch schlafen?", ""],
    ],
    how: {
      heading: "Ordner. ZIP. Online.",
      steps: [
        ["Ein Ordner", "Eine HTML-Datei und ein Zettel, auf dem steht, wie die Seite heißt."],
        [
          "Eine ZIP-Datei",
          "Rechtsklick, komprimieren, fertig. Kein Image bauen, nichts installieren.",
        ],
        [
          "Hineinwerfen",
          "Im Browser hochladen oder in den Eingangsordner legen. Kurz darauf hängt die Kachel da.",
        ],
      ],
      file: "Müllkalender",
      promises: [
        [
          "Erst prüfen, dann tauschen",
          "Hat eine Seite einen eigenen kleinen Server, übernimmt die neue Fassung erst, wenn sie antwortet.",
        ],
        [
          "Zehnmal Reue inklusive",
          "Die letzten zehn Fassungen bleiben. Ein Klick, und die alte ist zurück.",
        ],
        [
          "Nicht jeder sieht alles",
          "Eine Anmeldung für alle Seiten, und Rollen legen fest, wer welche öffnen darf.",
        ],
        [
          "Der KI-Assistent darf mitbauen",
          'Sag deinem KI-Assistenten, was du brauchst, und er baut die Seite und stellt sie online. Dafür ist <a href="https://web.custoshome.de/de/">CustosHome</a> gedacht: Es verbindet den KI-Assistenten mit DomusPagina und fragt dich vor jeder Änderung. So kommst du schneller zu deinen Seiten.',
        ],
      ],
      more: "So baust du deine erste Seite",
    },
    who: {
      heading: "Wer wohnt hier?",
      people: [
        [
          "Alex",
          "benutzt die Seiten",
          "Ich will nur schnell etwas nachsehen.",
          "Eine Adresse, eine Anmeldung, alle Seiten als Kacheln. Auch am Handy, im Vorbeigehen.",
        ],
        [
          "Sam",
          "betreibt das Ganze",
          "ZIP-Datei rein, Seite online. Wenn nicht, bleibt die alte.",
          "Ein Container statt zwanzig, ein Protokoll und verschlüsselte Sicherungen.",
        ],
        [
          "Dana",
          "baut die Seiten",
          "Ein Ordner, eine site.json, fertig.",
          "Eine Zeile ändern und sie kurz darauf online sehen. Wer mag, bekommt einen kleinen Node.js-Server mit Datenbank dazu.",
        ],
      ],
    },
    look: {
      heading: "Drinnen ist aufgeräumt",
      lead: "So bunt wie hier ist nur die Haustür. In DomusPagina selbst findest du alles auf Anhieb.",
      pictures: [
        [
          "apps-de.png",
          "Die Anwendungen in DomusPagina: Müllkalender, Spieleabend, Pflanzen und Rezepte als Kacheln",
          "Das sehen alle: jede Seite eine Kachel.",
        ],
        [
          "sites-de.png",
          "Der Bereich „Seiten“ in der Werkbank, eine Seite ist geöffnet",
          "Das sehen Admins: die Werkbank mit Seiten, Fassungen und Protokoll.",
        ],
      ],
    },
    start: {
      heading: "Zieh ein!",
      lead: "Du brauchst einen Rechner mit Docker, der immer läuft, zum Beispiel ein NAS.",
      label: "Befehle zum Starten",
      edit: "jetzt in der Datei deine Adresse und E-Mail-Adresse eintragen",
      note: "Öffne danach gleich die Adresse und leg dein Konto an: Wer sie zuerst öffnet, richtet DomusPagina ein.",
      setup: "Schritt für Schritt einrichten",
      first: "Die erste Seite bauen",
      state:
        "DomusPagina ist freie Software und kostet nichts. Alle Seiten teilen sich eine Adresse, veröffentliche deshalb nur Code, dem du vertraust.",
    },
  },
  en: {
    title: "DomusPagina: a house full of pages",
    description:
      "One single container for all the small web pages of your home. ZIP file in, page online. If something goes wrong, the old one stays.",
    sections: [
      ["name", "The name"],
      ["pages", "Ideas"],
      ["how", "How it works"],
      ["who", "For whom"],
      ["look", "Pictures"],
      ["start", "Start"],
    ],
    still: ["Stop the animations", "Play the animations"],
    hero: {
      heading: ["A house", "full of pages"],
      lead: "DomusPagina is one single container for all the small web pages of your home. ZIP file in, page online. If something goes wrong, the old one stays.",
      start: "Get started",
      manual: "Read the manual",
      sky: ["Make it night", "Make it day"],
      try: "Try it on the house:",
      good: "Throw in a new version",
      broken: "Throw in a broken ZIP",
      back: "Go back one version",
      version: "Version",
      hint: "Or tap a window.",
      said: {
        good: "Version # is online.",
        broken: "The ZIP file is broken. Version # stays online, nobody notices.",
        back: "Version # is back.",
        end: "That was the very first version. There is nothing before it.",
      },
      bins: ["Tomorrow: paper", "Tomorrow: organic", "Tomorrow: plastic", "Tomorrow: general"],
    },
    name: {
      heading: "So what does it mean?",
      words: [
        [
          "Domus",
          "the house, the home",
          "Latin. It meant more than the walls: everybody who lived inside belonged to it.",
        ],
        [
          "Pagina",
          "the page",
          "Latin again. On a scroll it was a column of text. And to winegrowers it was four rows of vines in a square.",
        ],
      ],
      fold: ["pagina", "domus"],
      foldText:
        "Take a page with a dog-ear, fold down the top corners, and you have a house. Add an awning, and there is the kiosk from our logo.",
      together:
        "And together? “Domus pagina” can be read as “the page of the house”. Experience shows it does not stay at one.",
      say: "Say it: DO-mus PA-gi-na, with a g as in “garden”.",
    },
    pages: {
      heading: "For everything an app would be too much for",
      lead: "It used to hang on the notice board, at the kiosk or on an advertising column. A page may be tiny. All it has to do is answer one question that somebody at home keeps asking.",
      end: "All the pages here are made up. Yours come from you, from your text editor or from an AI assistant.",
      turn: "Turn the column",
    },
    sheets: [
      ["bin", "Bin day", "Which bin goes out tomorrow?", "Tomorrow: paper"],
      ["plant", "Plants", "Who watered them, and when?", "Ficus: due today"],
      ["pot", "Recipes", "What does the family like to eat?", "Today: pasta. Again."],
      ["dice", "Game night", "Who won last time?", "Alex. Allegedly."],
      ["cake", "Birthdays", "Whose party is next?", "Sam, in 12 days"],
      ["cat", "The cat", "Has she really not been fed yet?", "She has. At seven."],
      ["wifi", "Guest Wi-Fi", "What was the password again?", ""],
      ["case", "Holidays", "How many more sleeps?", ""],
    ],
    how: {
      heading: "Folder. ZIP. Online.",
      steps: [
        ["A folder", "One HTML file and a note that says what the page is called."],
        ["A ZIP file", "Right-click, compress, done. No image to build, no tool to install."],
        [
          "Throw it in",
          "Upload it in the browser or drop it in the inbox. A moment later its tile is there.",
        ],
      ],
      file: "Bin day",
      promises: [
        [
          "Check first, then swap",
          "If a page has a small server of its own, the new version takes over only once it answers.",
        ],
        ["Ten regrets included", "The last ten versions stay. One click, and the old one is back."],
        [
          "Not everybody sees everything",
          "One sign-in for all pages, and roles decide who may open which one.",
        ],
        [
          "The AI assistant may help build",
          'Tell your AI assistant what you need, and it builds the page and puts it online. That is what <a href="https://web.custoshome.de/en/">CustosHome</a> is for: it connects the AI assistant with DomusPagina and asks you before every change. So you get to your pages faster.',
        ],
      ],
      more: "Build your first page",
    },
    who: {
      heading: "Who lives here?",
      people: [
        [
          "Alex",
          "uses the pages",
          "I just want to look something up.",
          "One address, one sign-in, every page a tile. On the phone too, in passing.",
        ],
        [
          "Sam",
          "runs the whole thing",
          "The ZIP file goes in, the page is up. If not, the old one stays.",
          "One container instead of twenty, one log and encrypted backups.",
        ],
        [
          "Dana",
          "builds the pages",
          "A folder, a site.json, done.",
          "Change one line and see it online a moment later. A small Node.js server with a database comes along for those who want one.",
        ],
      ],
    },
    look: {
      heading: "Inside, it is tidy",
      lead: "Only the front door is this colourful. In DomusPagina itself you find everything at once.",
      pictures: [
        [
          "apps-en.png",
          "The apps in DomusPagina, shown as tiles",
          "What everybody sees: every page is a tile.",
        ],
        [
          "sites-en.png",
          "The area “Sites” in the Workbench with one site open",
          "What admins see: the Workbench with pages, versions and the log.",
        ],
      ],
    },
    start: {
      heading: "Move in!",
      lead: "You need a computer with Docker that is always on, for example a NAS.",
      label: "Commands to start it",
      edit: "now put your address and email address into the file",
      note: "Then open the address right away and make your account: whoever opens it first sets DomusPagina up.",
      setup: "Set it up step by step",
      first: "Build the first page",
      state:
        "DomusPagina is free software and costs nothing. All pages share one address, so publish only code you trust.",
    },
  },
};
