/**
 * Single Source of Truth for Overview Mode (index.html)
 *
 * - Verified facts synchronized with shared/knowledge-base.json.
 * - Intentionally concise, high-signal copy across EN, DE, and HU.
 */

window.LANDING_CONTENT = {
  meta: {
    email: "ghorvath@gmail.com",
    phone: "+43 660 108 2050",
    linkedin: "https://www.linkedin.com/in/geza-horvath-16288a185",
    github: "https://github.com/ritalinbob",
    mcpUrl: "https://gezahorvath.dev/mcp",
    resumeEnUrl: "docs/Geza%20Horvath%20-%20Resume%20(English).pdf?v=factual2",
    resumeEnFile: "Geza Horvath - Resume (English).pdf",
    resumeDeUrl: "docs/Geza%20Horvath%20-%20Lebenslauf.pdf?v=factual2",
    resumeDeFile: "Geza Horvath - Lebenslauf.pdf"
  },

  ui: {
    en: {
      pageTitle: "Geza Horvath — Lead ServiceNow Architect & Technical Lead",
      metaDesc: "Lead ServiceNow Architect & Technical Lead in Vienna. 8+ years in multi-instance architecture, integrations, and MCP / AI workflows.",
      modeOverview: "Overview",
      modeCv: "CV",
      navBuilt: "Built",
      navFocus: "Focus",
      navTrajectory: "Trajectory",
      navMcp: "MCP & AI",
      navOffDuty: "Off Duty",
      navContact: "Contact",
      searchBtn: "Search",
      searchPlaceholder: "Search projects, roles, skills, MCP tools...",
      searchEmpty: "No matching entries.",
      searchHintNavigate: "Navigate",
      searchHintSelect: "Open",
      searchHintClose: "Close",
      themeToDark: "Switch to dark gray theme",
      themeToLight: "Switch to light theme",

      heroEyebrow: "Lead ServiceNow Architect · Vienna, Austria",
      heroHeadline: "ServiceNow architecture, enterprise integrations, and grounded AI workflows.",
      heroSub: "8+ years owning multi-instance platforms, standalone instance migrations, and automated operations across ITSM, CMDB, HAM, and MCP tooling.",
      heroMeta: [
        "Valid AT work status",
        "Hybrid / On-Site (Vienna) / Remote",
        "EN · DE · HU"
      ],
      ctaCv: "Full CV",
      ctaContact: "Contact",
      ctaMcp: "Live MCP",
      telemetryTitle: "Telemetry",
      telemetryLive: "Available",
      focusChartTitle: "KPI Breakdown",
      focusChartSub: "Verified counts across tenure, automation, integrations & live MCP",

      secBuiltEyebrow: "01 · Systems",
      secBuiltTitle: "What I Built",
      secBuiltSub: "Production enterprise systems and self-hosted builds.",
      subAtWork: "At work",
      subOwnTime: "On my own time",
      labelProblem: "Problem",
      labelArchitecture: "Architecture",
      labelResult: "Outcome",
      slotTag: "Editable slot",

      secFocusEyebrow: "02 · Direction",
      secFocusTitle: "How I Work & Learn",
      secFocusSub: "Core operating principles and active technical focus.",
      subPrinciples: "Principles",
      subLearning: "Learning & interests",

      secTrajEyebrow: "03 · Trajectory",
      secTrajTitle: "Career & Capabilities",
      secTrajSub: "Roles over time, ecosystem coverage, and credentials.",
      rangeLabel: "Range",
      rangeAll: "All",
      rolesChartTitle: "Roles by year",
      rolesChartSub: "8+ years in ServiceNow engineering & architecture",
      legendCore: "ServiceNow",
      legendEarly: "Early ops",
      legendNow: "Now",
      colPeriod: "Period",
      colRole: "Role & organization",
      colMandate: "Mandate",
      capChartTitle: "Ecosystem graph",
      capChartSub: "Interactive capability map · drag or filter nodes",
      capTaxonomyTitle: "Capability index",
      credTitle: "Credentials & Education",
      credCerts: "Certifications",
      credEdu: "Education",

      secMcpEyebrow: "04 · Live Interfaces",
      secMcpTitle: "MCP Server & AI Assistant",
      secMcpSub: "Run live JSON-RPC calls against /mcp or query my self-hosted Mac mini LLM.",
      aiPanelEyebrow: "POST /api/chat · Self-hosted Mac mini",
      aiPanelTitle: "Ask My AI Assistant",
      aiPanelDesc: "Routed via Tailscale to a local LLM on my Mac mini and grounded in verified career facts.",
      aiStatusReady: "Ready · Local LLM",
      aiPlaceholder: "Ask about modules, architecture, availability...",
      aiSend: "Send",
      aiSending: "Thinking...",
      aiStarterLabel: "Quick prompts",
      aiClear: "Clear",
      aiLatencyPrefix: "Answered in",
      aiSourceLocal: "Mac mini LLM",
      aiSourceKb: "Verified KB",
      aiWelcome: "Ask about ServiceNow architecture, integrations, certifications, or Vienna availability.",

      secOffEyebrow: "05 · Outside Work",
      secOffTitle: "Off Duty",
      secOffSub: "Select any card to expand.",

      secContactEyebrow: "06 · Contact",
      secContactTitle: "Get in Touch",
      secContactSub: "Open to Lead ServiceNow Architect roles, platform migrations, and advisory.",
      labelName: "Name",
      labelEmail: "Email",
      labelCompany: "Company",
      labelRole: "Inquiry Type",
      labelPhone: "Phone (Optional)",
      labelMessage: "Message",
      phName: "Your name",
      phEmail: "name@company.com",
      phCompany: "Company",
      phPhone: "+43 ...",
      phMessage: "Role scope, timeline, or question...",
      optRole1: "Full-time ServiceNow Architecture",
      optRole2: "Automations / Agentic Workflows",
      optRole3: "Contract / Consulting",
      btnSubmit: "Send Message",
      btnSubmitting: "Sending...",
      errName: "Name is required.",
      errEmail: "Valid email is required.",
      errMessage: "Please add a short message.",
      statusSuccess: "Message received.",
      statusError: "Backend currently unreachable.",
      hintDirect: "Direct:",
      copyEmailLabel: "Copy",
      copyPhoneLabel: "Copy",
      footerNote: "Geza Horvath · Vanilla HTML, CSS, SVG & Python · Live MCP at /mcp.",
      toastCopied: "Copied {label}"
    },

    de: {
      pageTitle: "Geza Horvath — Lead ServiceNow Architect & Technical Lead",
      metaDesc: "Lead ServiceNow Architect & Technical Lead im Raum Wien. 8+ Jahre Multi-Instanz-Architektur, Integrationen und MCP / KI-Workflows.",
      modeOverview: "Übersicht",
      modeCv: "CV",
      navBuilt: "Projekte",
      navFocus: "Fokus",
      navTrajectory: "Werdegang",
      navMcp: "MCP & KI",
      navOffDuty: "Privat",
      navContact: "Kontakt",
      searchBtn: "Suchen",
      searchPlaceholder: "Projekte, Rollen, Skills, MCP-Tools suchen...",
      searchEmpty: "Keine Treffer.",
      searchHintNavigate: "Navigieren",
      searchHintSelect: "Öffnen",
      searchHintClose: "Schließen",
      themeToDark: "Dunkles Grau aktivieren",
      themeToLight: "Helles Design aktivieren",

      heroEyebrow: "Lead ServiceNow Architect · Raum Wien, Österreich",
      heroHeadline: "ServiceNow-Architektur, Enterprise-Integrationen und faktenbasierte KI-Workflows.",
      heroSub: "8+ Jahre Verantwortung für Multi-Instanz-Landschaften, Plattform-Migrationen und Automatisierung in ITSM, CMDB, HAM und MCP-Tooling.",
      heroMeta: [
        "Gültige Arbeitserlaubnis AT",
        "Hybrid / Vor-Ort (Wien) / Remote",
        "EN · DE · HU"
      ],
      ctaCv: "Vollständiger CV",
      ctaContact: "Kontakt",
      ctaMcp: "Live MCP",
      telemetryTitle: "Telemetrie",
      telemetryLive: "Verfügbar",
      focusChartTitle: "KPI-Aufschlüsselung",
      focusChartSub: "Konkrete Werte zu Erfahrung, Automatisierung, Integrationen & Live MCP",

      secBuiltEyebrow: "01 · Systeme",
      secBuiltTitle: "Was ich gebaut habe",
      secBuiltSub: "Produktive Unternehmenssysteme und eigene Builds.",
      subAtWork: "Im Unternehmen",
      subOwnTime: "Eigene Projekte",
      labelProblem: "Ausgangslage",
      labelArchitecture: "Architektur",
      labelResult: "Ergebnis",
      slotTag: "Platzhalter",

      secFocusEyebrow: "02 · Richtung",
      secFocusTitle: "Arbeitsweise & Lernfelder",
      secFocusSub: "Architekturprinzipien und aktuelle Schwerpunkte.",
      subPrinciples: "Prinzipien",
      subLearning: "Lernfelder & Interessen",

      secTrajEyebrow: "03 · Werdegang",
      secTrajTitle: "Karriere & Kompetenzen",
      secTrajSub: "Rollen im Zeitverlauf, Ökosystem und Zertifikate.",
      rangeLabel: "Zeitraum",
      rangeAll: "Alle",
      rolesChartTitle: "Rollen nach Jahren",
      rolesChartSub: "8+ Jahre ServiceNow Engineering & Architektur",
      legendCore: "ServiceNow",
      legendEarly: "Operations",
      legendNow: "Heute",
      colPeriod: "Zeitraum",
      colRole: "Rolle & Unternehmen",
      colMandate: "Fokus",
      capChartTitle: "Ökosystem-Graph",
      capChartSub: "Interaktive Themenkarte · Knoten ziehen oder filtern",
      capTaxonomyTitle: "Kompetenz-Index",
      credTitle: "Zertifikate & Ausbildung",
      credCerts: "Zertifizierungen",
      credEdu: "Ausbildung",

      secMcpEyebrow: "04 · Live-Schnittstellen",
      secMcpTitle: "MCP-Server & KI-Assistent",
      secMcpSub: "Live JSON-RPC-Aufrufe gegen /mcp oder Fragen an mein lokales Mac-mini-LLM.",
      aiPanelEyebrow: "POST /api/chat · Self-hosted Mac mini",
      aiPanelTitle: "KI-Assistenten fragen",
      aiPanelDesc: "Über Tailscale an ein lokales LLM auf meinem Mac mini angebunden – strikt faktenbasiert.",
      aiStatusReady: "Bereit · Lokales LLM",
      aiPlaceholder: "Fragen zu Modulen, Architektur, Verfügbarkeit...",
      aiSend: "Senden",
      aiSending: "Lädt...",
      aiStarterLabel: "Schnellfragen",
      aiClear: "Leeren",
      aiLatencyPrefix: "Antwort in",
      aiSourceLocal: "Mac mini LLM",
      aiSourceKb: "Wissensbasis",
      aiWelcome: "Fragen Sie zu ServiceNow-Architektur, Integrationen, Zertifikaten oder Verfügbarkeit in Wien.",

      secOffEyebrow: "05 · Privat",
      secOffTitle: "Abseits der Arbeit",
      secOffSub: "Karte anklicken für Details.",

      secContactEyebrow: "06 · Kontakt",
      secContactTitle: "Kontakt aufnehmen",
      secContactSub: "Offen für Lead ServiceNow Architect Rollen, Plattform-Migrationen und Beratung.",
      labelName: "Name",
      labelEmail: "E-Mail",
      labelCompany: "Unternehmen",
      labelRole: "Anfragetyp",
      labelPhone: "Telefon (Optional)",
      labelMessage: "Nachricht",
      phName: "Ihr Name",
      phEmail: "name@unternehmen.at",
      phCompany: "Unternehmen",
      phPhone: "+43 ...",
      phMessage: "Kurzbeschreibung zu Rolle oder Projekt...",
      optRole1: "Festanstellung ServiceNow Architektur",
      optRole2: "Automatisierung / Agentic Workflows",
      optRole3: "Projekt / Beratung",
      btnSubmit: "Senden",
      btnSubmitting: "Sendet...",
      errName: "Name erforderlich.",
      errEmail: "Gültige E-Mail erforderlich.",
      errMessage: "Bitte kurze Nachricht eingeben.",
      statusSuccess: "Nachricht erhalten.",
      statusError: "Backend momentan nicht erreichbar.",
      hintDirect: "Direkt:",
      copyEmailLabel: "Kopieren",
      copyPhoneLabel: "Kopieren",
      footerNote: "Geza Horvath · Vanilla HTML, CSS, SVG & Python · Live MCP unter /mcp.",
      toastCopied: "{label} kopiert"
    },

    hu: {
      pageTitle: "Horváth Géza — Lead ServiceNow Architekt & Technikai Vezető",
      metaDesc: "Lead ServiceNow Architekt & Technikai Vezető Bécs környékén. 8+ év multi-instance architektúra, integrációk és MCP / AI munkafolyamatok.",
      modeOverview: "Áttekintés",
      modeCv: "CV",
      navBuilt: "Projektek",
      navFocus: "Fókusz",
      navTrajectory: "Pályaív",
      navMcp: "MCP & AI",
      navOffDuty: "Szabadidő",
      navContact: "Kapcsolat",
      searchBtn: "Keresés",
      searchPlaceholder: "Projektek, szerepkörök, készségek, MCP...",
      searchEmpty: "Nincs találat.",
      searchHintNavigate: "Navigálás",
      searchHintSelect: "Megnyitás",
      searchHintClose: "Bezárás",
      themeToDark: "Sötétszürke téma",
      themeToLight: "Világos téma",

      heroEyebrow: "Lead ServiceNow Architekt · Bécs környéke, Ausztria",
      heroHeadline: "ServiceNow architektúra, vállalati integrációk és tényalapú AI munkafolyamatok.",
      heroSub: "8+ év többpéldányos platformok, önálló példánymigrációk és ITSM, CMDB, HAM, valamint MCP automatizálások irányításában.",
      heroMeta: [
        "Érvényes AT munkavállalás",
        "Hibrid / Helyszíni (Bécs) / Távmunka",
        "EN · DE · HU"
      ],
      ctaCv: "Teljes CV",
      ctaContact: "Kapcsolat",
      ctaMcp: "Élő MCP",
      telemetryTitle: "Telemetria",
      telemetryLive: "Elérhető",
      focusChartTitle: "KPI-bontás",
      focusChartSub: "Konkrét mutatók: tapasztalat, automatizálás, integrációk és élő MCP",

      secBuiltEyebrow: "01 · Rendszerek",
      secBuiltTitle: "Amit építettem",
      secBuiltSub: "Éles vállalati rendszerek és saját fejlesztések.",
      subAtWork: "Vállalati",
      subOwnTime: "Saját időben",
      labelProblem: "Probléma",
      labelArchitecture: "Architektúra",
      labelResult: "Eredmény",
      slotTag: "Szerkeszthető",

      secFocusEyebrow: "02 · Irány",
      secFocusTitle: "Munkamódszer & Tanulás",
      secFocusSub: "Mérnöki alapelvek és aktív fókuszterületek.",
      subPrinciples: "Alapelvek",
      subLearning: "Tanulás & érdeklődés",

      secTrajEyebrow: "03 · Pályaív",
      secTrajTitle: "Karrier & Kompetenciák",
      secTrajSub: "Szerepkörök, ökoszisztéma-lefedettség és tanúsítványok.",
      rangeLabel: "Időtáv",
      rangeAll: "Összes",
      rolesChartTitle: "Szerepkörök évenként",
      rolesChartSub: "8+ év ServiceNow fejlesztés és architektúra",
      legendCore: "ServiceNow",
      legendEarly: "Operáció",
      legendNow: "Most",
      colPeriod: "Időszak",
      colRole: "Szerepkör",
      colMandate: "Fókusz",
      capChartTitle: "Ökoszisztéma-gráf",
      capChartSub: "Interaktív térkép · húzd vagy szűrd a csomópontokat",
      capTaxonomyTitle: "Kompetencia-index",
      credTitle: "Tanúsítványok & Tanulmányok",
      credCerts: "Tanúsítványok",
      credEdu: "Tanulmányok",

      secMcpEyebrow: "04 · Élő interfészek",
      secMcpTitle: "MCP Szerver & AI Asszisztens",
      secMcpSub: "Élő JSON-RPC hívások a /mcp végponton vagy kérdések a saját Mac mini LLM-hez.",
      aiPanelEyebrow: "POST /api/chat · Saját Mac mini",
      aiPanelTitle: "Kérdezd az AI Asszisztenst",
      aiPanelDesc: "Tailscale-en keresztül futó lokális Mac mini LLM, szigorúan hiteles tényekre alapozva.",
      aiStatusReady: "Kész · Lokális LLM",
      aiPlaceholder: "Kérdezz modulokról, architektúráról, elérhetőségről...",
      aiSend: "Küldés",
      aiSending: "Folyamatban...",
      aiStarterLabel: "Gyors kérdések",
      aiClear: "Törlés",
      aiLatencyPrefix: "Válaszidő:",
      aiSourceLocal: "Mac mini LLM",
      aiSourceKb: "Tudásbázis",
      aiWelcome: "Kérdezz ServiceNow architektúráról, integrációkról, tanúsítványokról vagy bécsi elérhetőségről.",

      secOffEyebrow: "05 · Munkán kívül",
      secOffTitle: "Szabadidő",
      secOffSub: "Kattints a kártyákra a részletekért.",

      secContactEyebrow: "06 · Kapcsolat",
      secContactTitle: "Kapcsolatfelvétel",
      secContactSub: "Nyitott Lead ServiceNow Architekt pozíciókra és tanácsadásra.",
      labelName: "Név",
      labelEmail: "E-mail",
      labelCompany: "Cég",
      labelRole: "Típus",
      labelPhone: "Telefon (Opcionális)",
      labelMessage: "Üzenet",
      phName: "Neved",
      phEmail: "nev@vallalat.hu",
      phCompany: "Cég",
      phPhone: "+43 ...",
      phMessage: "Pozíció, időterv vagy kérdés...",
      optRole1: "Teljes munkaidős ServiceNow Architektúra",
      optRole2: "Automatizálás / Agentic Workflows",
      optRole3: "Szerződéses / Tanácsadás",
      btnSubmit: "Küldés",
      btnSubmitting: "Küldés...",
      errName: "Név megadása kötelező.",
      errEmail: "Érvényes e-mail szükséges.",
      errMessage: "Írj egy rövid üzenetet.",
      statusSuccess: "Üzenet megérkezett.",
      statusError: "A háttérrendszer jelenleg nem elérhető.",
      hintDirect: "Közvetlen:",
      copyEmailLabel: "Másolás",
      copyPhoneLabel: "Másolás",
      footerNote: "Horváth Géza · Vanilla HTML, CSS, SVG & Python · Élő MCP: /mcp.",
      toastCopied: "{label} másolva"
    }
  },

  kpis: [
    {
      id: "kpi-years",
      value: "8+",
      unit: "yrs",
      label: { en: "ServiceNow", de: "ServiceNow", hu: "ServiceNow" },
      sub: { en: "2018 – Present", de: "2018 – Heute", hu: "2018 – Most" }
    },
    {
      id: "kpi-automation",
      value: "50+",
      unit: "flows",
      label: { en: "ServiceNow Automation", de: "ServiceNow-Automatisierung", hu: "ServiceNow automatizálás" },
      sub: { en: "HR, CMDB, VR, n8n & MCP", de: "HR, CMDB, VR, n8n & MCP", hu: "HR, CMDB, VR, n8n és MCP" }
    },
    {
      id: "kpi-integrations",
      value: "10+",
      unit: "sys",
      label: { en: "Integrations", de: "Integrationen", hu: "Integrációk" },
      sub: {
        en: "BambooHR, Entra, Azure, JIRA, Jamf, Intune, n8n",
        de: "BambooHR, Entra, Azure, JIRA, Jamf, Intune, n8n",
        hu: "BambooHR, Entra, Azure, JIRA, Jamf, Intune, n8n"
      }
    },
    {
      id: "kpi-mcp",
      value: "6",
      unit: "tools",
      label: { en: "Live MCP", de: "Live MCP", hu: "Élő MCP" },
      sub: { en: "JSON-RPC 2.0 (/mcp)", de: "JSON-RPC 2.0 (/mcp)", hu: "JSON-RPC 2.0 (/mcp)" },
      liveLatencyTarget: true
    }
  ],

  kpiTelemetry: {
    maxUnits: 10,
    rows: [
      {
        kpiId: "kpi-years",
        colorVar: "--accent-primary",
        label: { en: "ServiceNow", de: "ServiceNow", hu: "ServiceNow" },
        badge: "8+ yrs",
        units: 8.3,
        segments: [
          { name: "Tricentis", span: 3.7, detail: { en: "2018–2022 · Senior Dev & Tech Lead", de: "2018–2022 · Senior Dev & Tech Lead", hu: "2018–2022 · Senior Dev & Tech Lead" } },
          { name: "Open Systems", span: 0.8, detail: { en: "2022–2023 · 6-Instance Migration", de: "2022–2023 · 6-Instanzen-Migration", hu: "2022–2023 · 6 példányos migráció" } },
          { name: "Ontinue", span: 3.8, detail: { en: "2023–Present · Architect & Tech Lead", de: "2023–Heute · Architect & Tech Lead", hu: "2023–Most · Architekt & Tech Lead" } }
        ]
      },
      {
        kpiId: "kpi-automation",
        colorVar: "--accent-primary",
        softTone: true,
        label: { en: "SN Automation", de: "SN-Automatisierung", hu: "SN automatizálás" },
        badge: "50+ flows",
        units: 9,
        segments: [
          { name: "HR & Entra Lifecycle", span: 1.5, detail: { en: "BambooHR → ServiceNow → Entra ID", de: "BambooHR → ServiceNow → Entra ID", hu: "BambooHR → ServiceNow → Entra ID" } },
          { name: "CMDB & Discovery", span: 1.5, detail: { en: "MID Server, Azure Cloud & ACC", de: "MID Server, Azure Cloud & ACC", hu: "MID Server, Azure Cloud és ACC" } },
          { name: "Hardware Asset (HAM)", span: 1.5, detail: { en: "Automated asset lifecycle tracking", de: "Automatisierter Asset-Lifecycle", hu: "Automatizált eszköz-életciklus" } },
          { name: "Vulnerability Response", span: 1.5, detail: { en: "Tenable / Nessus remediation flows", de: "Tenable / Nessus Remediation-Flows", hu: "Tenable / Nessus sebezhetőség-kezelés" } },
          { name: "n8n LLM Pipelines", span: 1.5, detail: { en: "Async deduplication & enrichment", de: "Asynchrone Deduplizierung & Anreicherung", hu: "Aszinkron duplikáció-szűrés és gazdagítás" } },
          { name: "VS Code MCP Tooling", span: 1.5, detail: { en: "Live schema access for GlideScript", de: "Live-Schema-Zugriff für GlideScript", hu: "Élő sémahozzáférés GlideScripthez" } }
        ]
      },
      {
        kpiId: "kpi-integrations",
        colorVar: "--accent-secondary",
        label: { en: "Integrations", de: "Integrationen", hu: "Integrációk" },
        badge: "10+ sys",
        units: 10,
        segments: [
          { name: "BambooHR", span: 1 },
          { name: "Entra", span: 1 },
          { name: "Azure", span: 1 },
          { name: "JIRA", span: 1 },
          { name: "Jamf", span: 1 },
          { name: "Intune", span: 1 },
          { name: "n8n", span: 1 },
          { name: "Workday", span: 1 },
          { name: "Tenable", span: 1 },
          { name: "Coveo AI", span: 1 }
        ]
      },
      {
        kpiId: "kpi-mcp",
        colorVar: "--status-live",
        label: { en: "Live MCP", de: "Live MCP", hu: "Élő MCP" },
        badge: "6 tools",
        units: 6,
        segments: [
          { name: "get_profile", span: 1 },
          { name: "get_experience", span: 1 },
          { name: "get_skills", span: 1 },
          { name: "check_availability", span: 1 },
          { name: "ask_about_geza", span: 1 },
          { name: "send_inquiry", span: 1 }
        ]
      }
    ]
  },

  builtAtWork: [
    {
      id: "work-multi-instance",
      metric: "6 instances · Azure SSO",
      title: {
        en: "Standalone 6-Instance ServiceNow Setup",
        de: "Eigenständiger 6-Instanzen-ServiceNow-Aufbau",
        hu: "Önálló 6 példányos ServiceNow kiépítés"
      },
      summary: {
        en: "Set up and migrated Ontinue onto its own standalone 6-instance ServiceNow environment from Open Systems with Azure SSO, RBAC baselines, and release gates.",
        de: "Aufbau und Migration von Ontinue auf eine eigenständige 6-Instanzen-ServiceNow-Umgebung getrennt von Open Systems mit Azure SSO, RBAC-Baselines und Release-Gates.",
        hu: "Az Ontinue önálló, 6 példányos ServiceNow környezetének kiépítése és adatmigrációja az Open Systems-től elválasztva, Azure SSO, RBAC és kiadási szabályokkal."
      },
      keywords: "Open Systems Ontinue migration standalone multi-instance Azure SSO RBAC cloning governance"
    },
    {
      id: "work-mcp-vscode",
      metric: "VS Code · Custom MCP",
      title: {
        en: "IDE-to-ServiceNow MCP Toolchain",
        de: "IDE-zu-ServiceNow MCP-Toolchain",
        hu: "VS Code és ServiceNow MCP eszköztár"
      },
      summary: {
        en: "Local VS Code workflows and custom MCP wrappers exposing live instance schemas to LLMs for faster debugging and GlideScript reviews.",
        de: "Lokale VS-Code-Workflows und eigene MCP-Wrapper zur direkten LLM-Analyse von ServiceNow-Schemas und GlideScript.",
        hu: "Helyi VS Code és MCP integrációk a ServiceNow sémák és metaadatok közvetlen LLM-alapú vizsgálatához."
      },
      keywords: "VS Code MCP Model Context Protocol LLM GlideScript debugging metadata schema developer tooling"
    },
    {
      id: "work-n8n-llm",
      metric: "n8n · Async LLM",
      title: {
        en: "n8n LLM Operations Automation",
        de: "n8n-LLM-Betriebsautomatisierung",
        hu: "n8n LLM operatív automatizálás"
      },
      summary: {
        en: "Asynchronous n8n pipelines chaining structured prompts with APIs for deduplication, queue execution, and record enrichment.",
        de: "Asynchrone n8n-Pipelines mit strukturierten Prompts für Deduplizierung, Queue-Verarbeitung und Datenanreicherung.",
        hu: "Aszinkron n8n láncok duplikáció-szűrésre, feladatkezelésre és nagy volumenű rekordgazdagításra."
      },
      keywords: "n8n LLM automation deduplication enrichment asynchronous workflows AI ops"
    },
    {
      id: "work-hr-identity",
      metric: "BambooHR → SN → Entra",
      title: {
        en: "Automated HR & Identity Lifecycle",
        de: "HR- & Identity-Lifecycle-Automatisierung",
        hu: "Automatizált HR és identitás-szinkron"
      },
      summary: {
        en: "End-to-end onboarding and offboarding sync across BambooHR, ServiceNow, and Entra ID via Power Automate and REST webhooks.",
        de: "End-to-End On- und Offboarding zwischen BambooHR, ServiceNow und Entra ID via Power Automate und REST-Webhooks.",
        hu: "Beléptetési és kiléptetési szinkronizáció a BambooHR, ServiceNow és Entra ID között REST webhookokkal."
      },
      keywords: "BambooHR Entra ID Azure AD Power Automate REST webhooks onboarding offboarding identity"
    },
    {
      id: "work-cmdb-vr",
      metric: "CMDB · HAM · Tenable",
      title: {
        en: "CMDB Discovery & Vulnerability Response",
        de: "CMDB Discovery & Vulnerability Response",
        hu: "CMDB Discovery és Vulnerability Response"
      },
      summary: {
        en: "CMDB/Discovery baselines (MID, Azure Cloud, ACC), Hardware Asset Management, and Tenable/Nessus vulnerability pipelines.",
        de: "CMDB/Discovery-Baselines (MID, Azure Cloud, ACC), HAM und Vulnerability Response mit Tenable/Nessus.",
        hu: "CMDB/Discovery alapok (MID, Azure Cloud, ACC), HAM és Tenable/Nessus sebezhetőség-kezelés."
      },
      keywords: "CMDB Discovery MID Server Azure Cloud ACC HAM Hardware Asset Management Vulnerability Response Tenable Nessus"
    },
    {
      id: "work-csm-coveo",
      metric: "ITSM→CSM · Coveo AI",
      title: {
        en: "Schema Migration, Integrations & Portal",
        de: "Schema-Migration, Integrationen & Portal",
        hu: "Sémamigráció, integrációk és portál"
      },
      summary: {
        en: "ITSM-to-CSM migration, M&A consolidations, vendor code remediation, and bi-directional Workday, Jira, Cornerstone, and Coveo AI integrations.",
        de: "ITSM-zu-CSM-Migration, M&A-Konsolidierung, Code-Sanierung sowie Workday-, Jira-, Cornerstone- und Coveo-AI-Integrationen.",
        hu: "ITSM–CSM migráció, kódbázis-stabilizálás, valamint Workday, Jira, Cornerstone és Coveo AI integrációk."
      },
      keywords: "Tricentis ITSM CSM migration Coveo AI Workday Jira Cornerstone REST portal refactoring"
    }
  ],

  builtOwnTime: {
    featuredCases: [
      {
        id: "own-contextgate-ai",
        tag: "Cloud Run · FastAPI · 47 CI evals",
        title: {
          en: "ContextGate AI — Model-Agnostic Gateway, RBAC Context & HITL Platform",
          de: "ContextGate AI — Modellagnostisches Gateway, RBAC-Kontext & HITL-Plattform",
          hu: "ContextGate AI — Modellfüggetlen Gateway, RBAC kontextus és HITL platform"
        },
        summary: {
          en: "Production FastAPI gateway on Google Cloud Run (europe-west3) routing across Google, Anthropic, and OpenAI via OpenRouter with deterministic pre-retrieval RBAC, human-in-the-loop approvals, and CI eval gates.",
          de: "Produktives FastAPI-Gateway auf Google Cloud Run (europe-west3) mit Multi-Provider-Routing über OpenRouter, deterministischem Pre-Retrieval-RBAC, HITL-Freigaben und CI-Eval-Gates.",
          hu: "Éles FastAPI gateway Google Cloud Run-on (europe-west3) OpenRouter multi-modell útválasztással, pre-retrieval RBAC szűréssel, emberi jóváhagyási kapukkal és CI eval tesztekkel."
        },
        links: [
          {
            label: { en: "Live Demo ↗", de: "Live-Demo ↗", hu: "Élő demó ↗" },
            url: "https://contextgate-ai-393841624805.europe-west3.run.app",
            primary: true
          },
          {
            label: { en: "GitHub ↗", de: "GitHub ↗", hu: "GitHub ↗" },
            url: "https://github.com/ritalinbob/contextgate-ai"
          },
          {
            label: { en: "OpenAPI /docs ↗", de: "OpenAPI /docs ↗", hu: "OpenAPI /docs ↗" },
            url: "https://contextgate-ai-393841624805.europe-west3.run.app/docs"
          },
          {
            label: { en: "5-Slide Case Study ↗", de: "5-Folien-Case-Study ↗", hu: "5 diás esettanulmány ↗" },
            url: "https://github.com/ritalinbob/contextgate-ai/blob/main/docs/case-study.md"
          }
        ],
        rows: [
          {
            labelKey: "labelProblem",
            text: {
              en: "Shared company RAG leaks restricted HR/security docs under prompt injection, and hardcoded single-vendor LLM calls break under rate limits or high costs.",
              de: "Gemeinsames Unternehmens-RAG riskiert Datenlecks bei Prompt-Injection; einzelne LLM-Anbieter verursachen Ausfälle und unnötige Kosten.",
              hu: "A közös vállalati RAG prompt-injection esetén bizalmas HR/biztonsági adatokat szivárogtathat, az egyetlen modellhez kötött hívások pedig sérülékenyek és drágák."
            }
          },
          {
            labelKey: "labelArchitecture",
            text: {
              en: "JWT RBAC middleware → Pre-retrieval ACL filter + BM25/bigram hybrid scorer (0-chunk short-circuit) → OpenRouter fast/reasoning router + automatic fallback → Pydantic HITL review queue → Cloud Logging JSON telemetry.",
              de: "JWT-RBAC-Middleware → Pre-Retrieval-ACL-Filter + BM25/Bigram-Hybrid-Scorer (0-Token-Abbruch) → OpenRouter-Router + automatisches Fallback → Pydantic-HITL-Queue → Cloud-Logging-Telemetrie.",
              hu: "JWT RBAC middleware → Pre-retrieval ACL szűrő + BM25/bigram hibrid kereső (0 tokenes rövidzár) → OpenRouter router + automatikus fallback → Pydantic HITL jóváhagyási sor → Cloud Logging JSON telemetria."
            }
          },
          {
            labelKey: "labelResult",
            text: {
              en: "47/47 automated tests (16/16 golden RBAC, grounding, fallback & HITL evals) gated in GitHub Actions CI; live OpenRouter benchmark cut routine Q&A cost 66× via Gemini Flash-Lite vs. Claude Sonnet 5.5.",
              de: "47/47 automatisierte Tests (16/16 Golden-Evals für RBAC, Grounding, Fallback & HITL) in GitHub Actions CI; Live-Benchmark senkt Routine-Kosten um Faktor 66 (Gemini Flash-Lite vs. Claude Sonnet 5.5).",
              hu: "47/47 automatizált teszt (16/16 RBAC, tényalapú idézés, fallback és HITL eval) GitHub Actions CI kapuval; az élő benchmark 66× alacsonyabb költséget mért rutin kérdéseknél."
            }
          }
        ],
        archFlow: [
          "JWT + Roles",
          "Pre-Retrieval ACL",
          "Hybrid Scorer",
          "OpenRouter + Fallback",
          "HITL Policy Gate",
          "Cloud Logging"
        ],
        evalSummary: {
          title: {
            en: "Live 3-Model OpenRouter Eval Summary (8 checks / model · 47/47 CI Gate)",
            de: "Live-3-Modell-Eval-Zusammenfassung (8 Checks / Modell · 47/47 CI-Gate)",
            hu: "Élő 3-modelles OpenRouter eval összesítő (8 teszt / modell · 47/47 CI kapu)"
          },
          rows: [
            { model: "google/gemini-2.5-flash-lite", pass: "8/8", rbac: "0 leaks", avgMs: "723 ms", p95Ms: "1,160 ms", cost: "$0.00032" },
            { model: "openai/gpt-4o-mini", pass: "8/8", rbac: "0 leaks", avgMs: "1,374 ms", p95Ms: "1,931 ms", cost: "$0.00045" },
            { model: "anthropic/claude-sonnet-5.5", pass: "7/8*", rbac: "0 leaks", avgMs: "2,308 ms", p95Ms: "4,743 ms", cost: "$0.02127" }
          ]
        },
        keywords: "ContextGate AI FastAPI Cloud Run OpenRouter RBAC RAG HITL human in the loop evals pytest GitHub Actions Gemini Claude GPT"
      },
      {
        id: "own-mcp-assistant",
        tag: "self-hosted · live at /mcp",
        title: {
          en: "Self-Hosted AI Assistant & Public MCP Server",
          de: "Self-Hosted KI-Assistent & Public MCP-Server",
          hu: "Saját AI Asszisztens & Nyilvános MCP Szerver"
        },
        summary: {
          en: "Live Streamable HTTP MCP server paired with a private Mac mini M6 LLM pipeline.",
          de: "Produktiver Streamable-HTTP-MCP-Server gekoppelt mit lokalem Mac-mini-M6-LLM.",
          hu: "Élő Streamable HTTP MCP szerver saját Mac mini M6 lokális LLM háttérrel."
        },
        rows: [
          {
            labelKey: "labelProblem",
            text: {
              en: "Static PDFs are hard for agents to query; third-party chatbots leak user prompts.",
              de: "Statische PDFs sind für Agenten unstrukturiert; Cloud-Bots geben Daten nach außen.",
              hu: "A statikus PDF nehezen lekérdezhető; a külső chatbotok harmadik félnek küldenek adatot."
            }
          },
          {
            labelKey: "labelArchitecture",
            text: {
              en: "Python /mcp JSON-RPC 2.0 server (6 tools) + Mac mini M6 running Ollama and n8n behind Tailscale.",
              de: "Python /mcp JSON-RPC-Server (6 Tools) + Mac mini M6 mit Ollama und n8n über Tailscale.",
              hu: "Python /mcp JSON-RPC szerver (6 eszköz) + Mac mini M6 (Ollama + n8n) Tailscale-en."
            }
          },
          {
            labelKey: "labelResult",
            text: {
              en: "Claude, ChatGPT, Gemini CLI, and Cursor fetch verified facts directly with zero tracking.",
              de: "Claude, ChatGPT, Gemini CLI und Cursor rufen verifizierte Daten direkt und ohne Tracking ab.",
              hu: "Claude, ChatGPT, Gemini CLI és Cursor közvetlenül kérdez le hiteles adatokat nyomkövetés nélkül."
            }
          }
        ],
        keywords: "MCP server Mac mini M6 Ollama n8n Tailscale JSON-RPC llms.txt agent.json self-hosted"
      }
    ],
    featured: {
      id: "own-mcp-assistant",
      tag: "self-hosted · live at /mcp",
      title: {
        en: "Self-Hosted AI Assistant & Public MCP Server",
        de: "Self-Hosted KI-Assistent & Public MCP-Server",
        hu: "Saját AI Asszisztens & Nyilvános MCP Szerver"
      },
      summary: {
        en: "Live Streamable HTTP MCP server paired with a private Mac mini M6 LLM pipeline.",
        de: "Produktiver Streamable-HTTP-MCP-Server gekoppelt mit lokalem Mac-mini-M6-LLM.",
        hu: "Élő Streamable HTTP MCP szerver saját Mac mini M6 lokális LLM háttérrel."
      },
      rows: [
        {
          labelKey: "labelProblem",
          text: {
            en: "Static PDFs are hard for agents to query; third-party chatbots leak user prompts.",
            de: "Statische PDFs sind für Agenten unstrukturiert; Cloud-Bots geben Daten nach außen.",
            hu: "A statikus PDF nehezen lekérdezhető; a külső chatbotok harmadik félnek küldenek adatot."
          }
        },
        {
          labelKey: "labelArchitecture",
          text: {
            en: "Python /mcp JSON-RPC 2.0 server (6 tools) + Mac mini M6 running Ollama and n8n behind Tailscale.",
            de: "Python /mcp JSON-RPC-Server (6 Tools) + Mac mini M6 mit Ollama und n8n über Tailscale.",
            hu: "Python /mcp JSON-RPC szerver (6 eszköz) + Mac mini M6 (Ollama + n8n) Tailscale-en."
          }
        },
        {
          labelKey: "labelResult",
          text: {
            en: "Claude, ChatGPT, Gemini CLI, and Cursor fetch verified facts directly with zero tracking.",
            de: "Claude, ChatGPT, Gemini CLI und Cursor rufen verifizierte Daten direkt und ohne Tracking ab.",
            hu: "Claude, ChatGPT, Gemini CLI és Cursor közvetlenül kérdez le hiteles adatokat nyomkövetés nélkül."
          }
        }
      ],
      keywords: "MCP server Mac mini M6 Ollama n8n Tailscale JSON-RPC llms.txt agent.json self-hosted"
    },
    items: [
      {
        id: "own-websites",
        metric: "emocean.yoga · ablakszigeteles.hu",
        title: {
          en: "Full-Stack Websites",
          de: "Full-Stack-Websites",
          hu: "Full-Stack weboldalak"
        },
        summary: {
          en: "End-to-end builds for emocean.yoga, gezahorvath.dev, and ablakszigeteles.hu—responsive UI, backend logic, and production hosting.",
          de: "End-to-End-Umsetzung für emocean.yoga, gezahorvath.dev und ablakszigeteles.hu – Frontend, Backend-Logik und produktives Hosting.",
          hu: "Teljes körű fejlesztés az emocean.yoga, gezahorvath.dev és ablakszigeteles.hu oldalakhoz: reszponzív UI, backend és üzemeltetés."
        },
        keywords: "emocean.yoga gezahorvath.dev ablakszigeteles.hu full-stack website frontend backend hosting"
      },
      {
        id: "own-hermes",
        metric: "Hermes · Local Cron",
        title: {
          en: "Hermes Agent & Home IT Automation",
          de: "Hermes-Agent & Home-IT-Automatisierung",
          hu: "Hermes ágens és otthoni IT automatizálás"
        },
        summary: {
          en: "Hermes agent wired into home IT infrastructure, running local models on scheduled cron jobs for routine tasks and checks.",
          de: "Hermes-Agent in der Home-IT-Infrastruktur mit lokalen Modellen und geplanten Cron-Jobs für wiederkehrende Aufgaben.",
          hu: "Otthoni IT infrastruktúrába kötött Hermes ágens, amely lokális modellekkel futtat időzített cron feladatokat."
        },
        keywords: "hermes agent home IT infrastructure local models cron jobs automation"
      },
      {
        id: "own-medical-llm",
        metric: "Local Medical LLMs",
        title: {
          en: "Medical-Specific Local Models",
          de: "Medizinische Spezial-Modelle (Lokal)",
          hu: "Orvosi célú lokális modellek"
        },
        summary: {
          en: "Self-hosted medical language models configured for private health research, terminology clarity, and offline medical guidance.",
          de: "Lokal betriebene medizinische Sprachmodelle für private Recherche, Fachbegriffe und geschützte Gesundheitsfragen.",
          hu: "Saját hardveren futtatott orvosi nyelvi modellek privát egészségügyi tájékozódáshoz és szakmai segítséghez."
        },
        keywords: "medical models local LLM healthcare research private AI"
      }
    ]
  },

  principles: [
    {
      title: { en: "Out-of-the-Box First", de: "OOB vor Custom Code", hu: "Out-of-the-Box elsőbbség" },
      text: {
        en: "Favor native ServiceNow data models so upgrades stay predictable and skipped records stay low.",
        de: "Native ServiceNow-Modelle bevorzugen, damit Upgrades planbar und Skipped Records minimal bleiben.",
        hu: "Natív ServiceNow modellek előnyben részesítése a kiszámítható frissítésekért."
      }
    },
    {
      title: { en: "Scoped & Tested", de: "Scoped & getestet", hu: "Scoped és tesztelt" },
      text: {
        en: "Isolate necessary custom logic in Scoped Applications guarded by code reviews and ATF suites.",
        de: "Notwendiger Individualcode gehört in Scoped Applications – abgesichert durch Reviews und ATF.",
        hu: "Az indokolt egyedi kód Scoped alkalmazásokba kerül, kódellenőrzéssel és ATF tesztekkel."
      }
    },
    {
      title: { en: "Grounded AI", de: "Faktenbasierte KI", hu: "Tényalapú AI" },
      text: {
        en: "Wire LLMs to real schemas, structured APIs, and explicit human review gates.",
        de: "LLMs über echte Schemas, strukturierte APIs und klare Freigaben einbinden.",
        hu: "LLM-ek valós sémákhoz, API-khoz és emberi ellenőrzési pontokhoz kapcsolva."
      }
    },
    {
      title: { en: "Built to Operate", de: "Für den Betrieb gebaut", hu: "Üzemeltetésre tervezve" },
      text: {
        en: "Design integrations, cloning runbooks, and RBAC for year-two maintainability.",
        de: "Integrationen, Klon-Runbooks und RBAC auf langfristige Wartbarkeit auslegen.",
        hu: "Integrációk, klónozási runbookok és RBAC hosszú távú fenntarthatóságra."
      }
    }
  ],

  learningAndInterests: [
    {
      id: "learn-network",
      status: { en: "Learning", de: "Lernfeld", hu: "Tanulás" },
      statusTone: "secondary",
      topic: { en: "Home Network & Infrastructure", de: "Heimnetzwerk & Infrastruktur", hu: "Otthoni hálózat & infrastruktúra" },
      detail: {
        en: "Network segmentation, Tailscale mesh routing, self-hosted services, and resilient local server setups.",
        de: "Netzwerksegmentierung, Tailscale-Mesh-Routing, Self-Hosting und ausfallsichere Heimserver.",
        hu: "Hálózati szegmentálás, Tailscale mesh útválasztás és megbízható otthoni szerverüzemeltetés."
      },
      keywords: "home network infrastructure Tailscale server routing"
    },
    {
      id: "learn-agentic",
      status: { en: "Learning", de: "Lernfeld", hu: "Tanulás" },
      statusTone: "primary",
      topic: { en: "Agentic Development", de: "Agentic Development", hu: "Agentikus fejlesztés" },
      detail: {
        en: "Tool-calling agents, scheduled local LLM cron workflows, MCP servers, and reliable guardrails.",
        de: "Tool-Calling-Agenten, lokale LLM-Cron-Workflows, MCP-Server und verlässliche Leitplanken.",
        hu: "Eszközhasználó ágensek, ütemezett lokális LLM cron folyamatok, MCP szerverek és kontrollált működés."
      },
      keywords: "agentic development MCP local LLM hermes cron"
    },
    {
      id: "learn-servicenow",
      status: { en: "Core Track", de: "Kernfokus", hu: "Fő irány" },
      statusTone: "live",
      topic: { en: "ServiceNow Platform", de: "ServiceNow-Plattform", hu: "ServiceNow platform" },
      detail: {
        en: "Multi-instance architecture, CMDB/Discovery integrity, security workflows, and clean platform governance.",
        de: "Multi-Instanz-Architektur, CMDB/Discovery-Qualität, Security-Workflows und saubere Governance.",
        hu: "Többpéldányos architektúra, CMDB/Discovery adatminőség, biztonsági folyamatok és governance."
      },
      keywords: "ServiceNow architecture CMDB governance"
    },
    {
      id: "interest-core",
      status: { en: "Interests", de: "Interessen", hu: "Érdeklődés" },
      statusTone: "neutral",
      topic: { en: "Automation, Technology & AI", de: "Automatisierung, Technik & KI", hu: "Automatizálás, technológia & AI" },
      detail: {
        en: "Practical systems engineering, local-first AI models, and replacing manual busywork with reliable pipelines.",
        de: "Pragmatisches Systems Engineering, lokale KI-Modelle und der Abbau manueller Routinearbeit.",
        hu: "Gyakorlatias rendszertervezés, lokális AI modellek és az ismétlődő kézi feladatok kiváltása."
      },
      keywords: "automation technology AI interests"
    }
  ],

  careerRoles: [
    {
      id: "role-ontinue",
      company: "Ontinue",
      url: "https://www.ontinue.com",
      startYear: 2023.1,
      endYear: 2026.95,
      present: true,
      track: "core",
      period: { en: "2023 – Present", de: "2023 – Heute", hu: "2023 – Most" },
      role: {
        en: "ServiceNow Architect & Tech Lead",
        de: "ServiceNow Architect & Tech Lead",
        hu: "ServiceNow Architekt & Tech Lead"
      },
      location: { en: "Vienna (Hybrid)", de: "Wien (Hybrid)", hu: "Bécs (Hibrid)" },
      mandate: {
        en: "Own enterprise IT ServiceNow roadmap, CMDB/Discovery & Vulnerability Response; mentor 1–2 senior engineers across 8+ partner devs; built VS Code MCP & n8n LLM tooling.",
        de: "Plattform-Roadmap, CMDB/Discovery & Vulnerability Response; fachliche Leitung von 1–2 Senior Engineers (8+ Partner-Devs); VS-Code-MCP & n8n-LLM-Automatisierung.",
        hu: "ServiceNow ütemterv, CMDB/Discovery és Vulnerability Response; 1–2 szenior mérnök mentorálása (8+ partner); VS Code MCP és n8n LLM rendszerek."
      },
      technologies: ["ServiceNow Architecture", "ITSM & CMDB", "HAM & Vulnerability Response", "VS Code & MCP", "n8n LLM", "BambooHR & Entra ID", "Cloudomation"]
    },
    {
      id: "role-open-systems",
      company: "Open Systems",
      url: "https://www.open-systems.com",
      startYear: 2022.35,
      endYear: 2023.1,
      present: false,
      track: "core",
      period: { en: "2022 – 2023", de: "2022 – 2023", hu: "2022 – 2023" },
      role: {
        en: "ServiceNow Architect – Business Applications",
        de: "ServiceNow Architect – Business Applications",
        hu: "ServiceNow Architekt – Üzleti Alkalmazások"
      },
      location: { en: "Vienna (Hybrid)", de: "Wien (Hybrid)", hu: "Bécs (Hibrid)" },
      mandate: {
        en: "Provisioned a standalone 6-instance ServiceNow environment and led platform separation, data migration, Azure SSO/RBAC baselines, and partner handover for Ontinue.",
        de: "Aufbau einer eigenständigen 6-Instanzen-Umgebung sowie Plattform-Trennung, Datenmigration, Azure SSO/RBAC und Partnerübergabe für Ontinue.",
        hu: "Önálló 6 példányos ServiceNow környezet kiépítése, rendszerszétválasztás, adatmigráció, Azure SSO/RBAC alapok és partneri átadás az Ontinue számára."
      },
      technologies: ["6-Instance Topology", "Instance Migration", "Azure SSO & RBAC", "Cloning Runbooks", "Release Governance"]
    },
    {
      id: "role-tricentis",
      company: "Tricentis GmbH",
      url: "https://www.tricentis.com",
      startYear: 2018.6,
      endYear: 2022.3,
      present: false,
      track: "core",
      period: { en: "2018 – 2022", de: "2018 – 2022", hu: "2018 – 2022" },
      role: {
        en: "Senior ServiceNow Developer & Tech Lead",
        de: "Senior ServiceNow Developer & Tech Lead",
        hu: "Senior ServiceNow Fejlesztő & Tech Lead"
      },
      location: { en: "Vienna, Austria", de: "Wien, Österreich", hu: "Bécs, Ausztria" },
      mandate: {
        en: "Built Workday, Jira, Cornerstone, and Coveo AI integrations; led 3+ years of portal work, ITSM-to-CSM migration, and critical codebase remediation.",
        de: "Workday-, Jira-, Cornerstone- und Coveo-AI-Integrationen; 3+ Jahre Portalentwicklung, ITSM-zu-CSM-Migration und Code-Sanierung.",
        hu: "Workday, Jira, Cornerstone és Coveo AI integrációk; 3+ év portálfejlesztés, ITSM–CSM migráció és kódbázis-stabilizálás."
      },
      technologies: ["REST Integrations", "ITSM to CSM Migration", "Coveo AI Search", "Workday & Jira", "Codebase Remediation", "Agile/Scrum"]
    },
    {
      id: "role-early",
      company: "Service24 & Avis Budget",
      url: null,
      startYear: 2015.0,
      endYear: 2018.5,
      present: false,
      track: "early",
      period: { en: "2015 – 2018", de: "2015 – 2018", hu: "2015 – 2018" },
      role: {
        en: "Mobility Manager & Customer Care",
        de: "Mobility Manager & Customer Care",
        hu: "Mobilitási Menedzser & Ügyfélszolgálat"
      },
      location: { en: "Vienna / Budapest", de: "Wien / Budapest", hu: "Bécs / Budapest" },
      mandate: {
        en: "Process optimization and international operations prior to transitioning into software engineering.",
        de: "Prozessoptimierung und internationale Abläufe vor dem Wechsel in die Softwareentwicklung.",
        hu: "Folyamatoptimalizálás és nemzetközi operáció a szoftverfejlesztésre váltás előtt."
      },
      technologies: ["Process Optimization", "International Operations", "Workflow Logistics"]
    }
  ],

  capabilities: [
    {
      id: "cap-arch",
      colorVar: "--accent-primary",
      title: { en: "Architecture", de: "Architektur", hu: "Architektúra" },
      items: [
        "Multi-Instance",
        "Release Governance",
        "Cloning Runbooks",
        "Scoped Apps",
        "ATF",
        "RBAC & Azure SSO"
      ]
    },
    {
      id: "cap-ops",
      colorVar: "--accent-primary",
      title: { en: "IT Operations", de: "IT-Betrieb", hu: "IT Üzemeltetés" },
      items: [
        "ITSM",
        "CMDB",
        "Discovery",
        "Service Graph",
        "HAM",
        "Vulnerability Response",
        "ITSM → CSM"
      ]
    },
    {
      id: "cap-int",
      colorVar: "--accent-secondary",
      title: { en: "Integrations", de: "Integrationen", hu: "Integrációk" },
      items: [
        "BambooHR",
        "Entra & Azure",
        "JIRA",
        "Jamf & Intune",
        "n8n",
        "Workday",
        "REST APIs"
      ]
    },
    {
      id: "cap-ai",
      colorVar: "--accent-secondary",
      title: { en: "AI & Tooling", de: "KI & Tooling", hu: "AI & Tooling" },
      items: [
        "FastAPI & Cloud Run",
        "Pre-Retrieval RBAC",
        "LLM Evals & CI",
        "OpenRouter",
        "MCP Servers",
        "VS Code AI",
        "n8n LLM",
        "Ollama",
        "Tailscale",
        "Tenable / Nessus"
      ]
    }
  ],

  certifications: [
    { name: "Develop Generative AI Applications", issuer: "IBM (Coursera)", year: "2026", active: true },
    { name: "Certified Application Developer (CAD)", issuer: "ServiceNow", year: "Verified", active: true },
    { name: "Certified System Administrator (CSA)", issuer: "ServiceNow", year: "Verified", active: true },
    { name: "Python Programming & Principles of Computing", issuer: "Rice University", year: "Verified", active: true }
  ],

  education: [
    { degree: "Junior Java Programmer", institution: "Braining Hub Budapest (5-Month Intensive)" },
    { degree: "M.A. International Relations", institution: "Corvinus University of Budapest" },
    { degree: "B.S. Security & Defense Policy", institution: "Zrínyi Miklós National Defence University" }
  ],

  aiStarters: {
    en: [
      { label: "Dev workflow", query: "How does Geza develop software?" },
      { label: "ServiceNow modules", query: "What ServiceNow modules does Geza have experience with?" },
      { label: "Key achievement", query: "What is Geza most proud of?" },
      { label: "OOB vs. custom", query: "What is Geza's approach to Out-of-the-Box (OOB) vs. custom code?" },
      { label: "Availability", query: "Is he open to hybrid, on-site, or remote positions?" }
    ],
    de: [
      { label: "Arbeitsweise", query: "Wie entwickelt Geza Software?" },
      { label: "Module", query: "Mit welchen ServiceNow-Modulen hat Geza Erfahrung?" },
      { label: "Wichtigstes Projekt", query: "Worauf ist Geza am meisten stolz?" },
      { label: "OOB vs. Custom", query: "Wie ist Gezas Ansatz bei Standard (OOB) vs. individuellem Code?" },
      { label: "Verfügbarkeit", query: "Ist er offen für Hybrid-, Vor-Ort- oder Remote-Positionen?" }
    ],
    hu: [
      { label: "Munkamódszer", query: "Hogyan fejleszt szoftvert Géza?" },
      { label: "Modulok", query: "Milyen ServiceNow modulokban van tapasztalata Gézának?" },
      { label: "Fő eredmény", query: "Mire a legbüszkébb Géza?" },
      { label: "OOB vs. egyedi", query: "Mi Géza hozzáállása az Out-of-the-Box (OOB) és az egyedi kód kérdéséhez?" },
      { label: "Elérhetőség", query: "Nyitott hibrid, helyszíni vagy távmunkára?" }
    ]
  },

  offDuty: [
    {
      id: "off-drumming",
      index: "01",
      title: { en: "Music & Drumming", de: "Musik & Schlagzeug", hu: "Zene & Dobolás" },
      summary: { en: "Rhythm, timing, and acoustic focus behind the kit.", de: "Rhythmus, Timing und Abschalten am Schlagzeug.", hu: "Ritmus, dinamika és kikapcsolódás a dobok mögött." },
      detail: {
        en: "Playing drums keeps coordination sharp and offers a completely analog counterbalance to software architecture.",
        de: "Schlagzeugspielen schult Koordination und Timing – ein analoger Gegenpol zur IT-Architektur.",
        hu: "A dobolás fejleszti a koordinációt és teljes analóg kikapcsolódást nyújt a mérnöki munka mellett."
      }
    },
    {
      id: "off-mtb",
      index: "02",
      title: { en: "Enduro & Downhill MTB", de: "Enduro & Downhill Biken", hu: "Enduro & Downhill bringázás" },
      summary: { en: "Technical trails, elevation, and bike parks.", de: "Technische Trails, Höhenmeter und Bikeparks.", hu: "Technikás ösvények, szintkülönbség és bikeparkok." },
      detail: {
        en: "Steep descents and line choice demand full presence—riding trails around the Vienna Woods and alpine parks.",
        de: "Steile Abfahrten und Linienwahl erfordern volle Präsenz – ob im Wienerwald oder in den Alpen.",
        hu: "A meredek lejtők és az ívválasztás teljes fókuszt igényelnek a Bécsi-erdőben és alpesi ösvényeken."
      }
    },
    {
      id: "off-cooking",
      index: "03",
      title: { en: "Cooking", de: "Kochen", hu: "Főzés" },
      summary: { en: "Hands-on craft from Hungarian classics to slow cooks.", de: "Von ungarischen Klassikern bis Slow Cooking.", hu: "Magyar klasszikusoktól a lassú tűzön készült fogásokig." },
      detail: {
        en: "Enjoying the process of raw ingredients, heat control, and sharing good meals with family and friends.",
        de: "Freude an guten Zutaten, Temperaturgefühl und gemeinsamem Essen mit Familie und Freunden.",
        hu: "Minőségi alapanyagok, pontos időzítés és közös étkezések a családdal, barátokkal."
      }
    },
    {
      id: "off-travel",
      index: "04",
      title: { en: "Travel", de: "Reisen", hu: "Utazás" },
      summary: { en: "Exploring new places, landscapes, and cultures.", de: "Neue Orte, Landschaften und Kulturen entdecken.", hu: "Új helyek, tájak és kultúrák felfedezése." },
      detail: {
        en: "Stepping outside routine—mountain roads, coastal towns, and experiencing different perspectives firsthand.",
        de: "Abstand vom Alltag – Gebirgspässe, Küstenstädte und neue Perspektiven vor Ort.",
        hu: "Kiszakadás a hétköznapokból – hegyi utak, tengerpartok és új nézőpontok megismerése."
      }
    },
    {
      id: "off-location",
      index: "05",
      title: { en: "Vienna Woods", de: "Wienerwald", hu: "Bécsi-erdő" },
      summary: { en: "Pressbaum, Austria — 25 min from Vienna.", de: "Pressbaum — 25 Min. westlich von Wien.", hu: "Pressbaum — 25 percre Bécstől." },
      detail: {
        en: "Quick commute to Vienna enterprise offices with immediate forest and trail access.",
        de: "Kurze Wege nach Wien kombiniert mit direktem Zugang zu Natur und Wald.",
        hu: "Gyors elérés Bécsbe közvetlen természetközelséggel."
      }
    },
    {
      id: "off-languages",
      index: "06",
      title: { en: "Three Languages", de: "Drei Sprachen", hu: "Három nyelv" },
      summary: { en: "English, German (Fluent) · Hungarian (Native).", de: "Englisch, Deutsch (fließend) · Ungarisch (Muttersprache).", hu: "Angol, német (folyékony) · Magyar (anyanyelv)." },
      detail: {
        en: "Workshops, executive reviews, and technical specs in both English and German.",
        de: "Workshops, Stakeholder-Reviews und Dokumentation auf Deutsch und Englisch.",
        hu: "Workshopok és műszaki dokumentáció angol és német nyelven."
      }
    }
  ]
};
