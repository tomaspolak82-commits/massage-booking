// All user-facing texts live here (spec.md, architecture principle 6).
export const texts = {
  app: {
    title: "Rezervace masáží",
    description: "Ukázkový rezervační systém pro masáže.",
    demoNotice: "Ukázkový projekt – rezervace nejsou skutečné.",
    loading: "Načítám…",
  },
  booking: {
    heading: "Objednat masáž",
    servicesHeading: "Služba",
    minutes: "min",
    currency: "Kč",
    service: "Služba",
    day: "Den",
    time: "Čas",
    timeHint: "Požadovaný termín. Zda je volný, potvrdíme telefonicky.",
    name: "Jméno a příjmení",
    phone: "Telefon",
    submit: "Odeslat rezervaci",
    sending: "Odesílám…",
    noServices: "Momentálně nenabízíme žádnou službu.",
    confirmationHeading: "Děkujeme, rezervaci jsme přijali",
    pending: "Rezervace čeká na potvrzení, ozveme se vám telefonicky.",
    cancelContact: "Zrušení nebo změna termínu na telefonu",
    // Fictional contact (spec ch. 8); moves to the settings stored in the database in phase 4.
    contactPhone: "+420 123 456 789",
    summary: { service: "Služba", when: "Termín", name: "Jméno", phone: "Telefon" },
  },
  admin: {
    heading: "Správa rezervací",
    loginHeading: "Přihlášení",
    password: "Heslo",
    login: "Přihlásit",
    logout: "Odhlásit",
    empty: "Zatím žádné rezervace.",
    columns: { when: "Termín", name: "Jméno", phone: "Telefon", status: "Stav", action: "Akce" },
    confirm: "Potvrdit",
  },
  status: {
    pending: "čeká na potvrzení",
    confirmed: "potvrzená",
    cancelled: "zrušená",
  },
  errors: {
    INVALID_INPUT: "Zkontrolujte prosím jméno a telefon.",
    TIME_NOT_OFFERED: "Tento termín nelze vybrat. Zvolte prosím jiný den nebo čas.",
    SERVICE_NOT_FOUND: "Tuto službu už nenabízíme.",
    LOGIN_FAILED: "Nesprávné heslo.",
    LOGIN_LOCKED: "Příliš mnoho pokusů. Zkuste to prosím znovu za 15 minut.",
    FOREIGN_REQUEST: "Formulář se nepodařilo ověřit. Načtěte prosím stránku znovu.",
    UNEXPECTED: "Něco se pokazilo. Zkuste to prosím znovu.",
  },
} as const;

export type ErrorCode = keyof typeof texts.errors;
