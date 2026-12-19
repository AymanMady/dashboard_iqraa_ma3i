/* لوحة متابعة مكتبة اقرأ معي — TP 6 (Chemin B, 100 % local, RTL) */
(function () {
  "use strict";

  const PAGES = [
    { id: "synthese", label: "الملخص" },
    { id: "fonds", label: "الرصيد" },
    { id: "usage", label: "الاستخدام" },
    { id: "temps", label: "الإعارات عبر الزمن" },
    { id: "rayons", label: "الرفوف" },
    { id: "catalogue", label: "الفهرس" },
    { id: "qualite", label: "الجودة" },
  ];

  const FAMILY_COLORS = {
    "أدب": "#285e8c",
    "علوم شرعية": "#3a9a7e",
    "علوم إنسانية واجتماعية": "#c27c2c",
    "تنمية بشرية": "#a63d50",
    "كتب بلغات أجنبية": "#8e78bf",
    "مراجع ومتنوعات": "#8a96a3",
  };

  const SEQ_COLORS = ["#eef4f7", "#bfd7e3", "#6f9bb3", "#284a5d", "#0f2a38"];

  const NBSP = "\u00A0";

  // Noms comptés : [1, 2, 3–10, 11–99, 100…]
  const N = {
    nuskha: ["نسخة واحدة", "نسختان", "نسخ", "نسخة", "نسخة"],
    unwan: ["عنوان واحد", "عنوانان", "عناوين", "عنوانا", "عنوان"],
    kitab: ["كتاب واحد", "كتابان", "كتب", "كتابا", "كتاب"],
    iara: ["إعارة واحدة", "إعارتان", "إعارات", "إعارة", "إعارة"],
    yawm: ["يوم واحد", "يومان", "أيام", "يوما", "يوم"],
    qism: ["قسم واحد", "قسمان", "أقسام", "قسما", "قسم"],
    bitaqa: ["بطاقة واحدة", "بطاقتان", "بطاقات", "بطاقة", "بطاقة"],
    silsila: ["سلسلة واحدة", "سلسلتان", "سلاسل", "سلسلة", "سلسلة"],
    juz: ["جزء واحد", "جزآن", "أجزاء", "جزءا", "جزء"],
  };

  const TASHKIL_RE = /[\u0610-\u061A\u064B-\u065F\u0670\u0640]/g;
  const NON_WORD_RE = /[^\p{L}\p{N}_\s]/gu;

  const TABLES = [
    "chiffres_cles",
    "categories_usage",
    "familles",
    "langues",
    "auteurs_top",
    "prets_mois",
    "prets_jour",
    "prets_jour_semaine",
    "durees",
    "durees_tranches",
    "exemplaires",
    "exemplaires_distribution",
    "series",
    "catalogue",
    "anomalies",
    "anomalies_par_categorie",
    "journal_nettoyage",
  ];

  const state = {
    page: "synthese",
    famille: "",
    categorie: "",
    langue: "",
    titreQuery: "",
    auteurQuery: "",
    motif: "",
    anomQuery: "",
    anomCat: "",
    calYear: "2026",
    showAllEx: false,
    showAllAnomCat: false,
    seriesCat: "",
    catPage: 1,
    data: null,
    meta: null,
  };

  const appEl = document.getElementById("app");
  const navEl = document.getElementById("mainNav");
  const filterBarEl = document.getElementById("activeFilterBar");
  const tooltipEl = document.getElementById("tooltip");
  const footerMetaEl = document.getElementById("footerMeta");

  /* -------------------- Utilities -------------------- */
  function normaliser(texte) {
    if (texte === null || texte === undefined) return "";
    let s = String(texte).normalize("NFKC");
    s = s.replace(TASHKIL_RE, "");
    s = s.replace(/[أإآٱ]/g, "ا");
    s = s.replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/ؤ/g, "و").replace(/ئ/g, "ي");
    s = s.replace(NON_WORD_RE, " ");
    return s.replace(/\s+/g, " ").trim().toLowerCase();
  }

  function parseCSV(text) {
    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
    const rows = [];
    let row = [];
    let field = "";
    let inQuotes = false;

    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (inQuotes) {
        if (ch === '"') {
          if (text[i + 1] === '"') {
            field += '"';
            i++;
          } else {
            inQuotes = false;
          }
        } else {
          field += ch;
        }
      } else {
        if (ch === '"') {
          inQuotes = true;
        } else if (ch === ",") {
          row.push(field);
          field = "";
        } else if (ch === "\r") {
          if (text[i + 1] === "\n") i++;
          row.push(field);
          rows.push(row);
          row = [];
          field = "";
        } else if (ch === "\n") {
          row.push(field);
          rows.push(row);
          row = [];
          field = "";
        } else {
          field += ch;
        }
      }
    }
    if (field.length > 0 || row.length > 0) {
      row.push(field);
      rows.push(row);
    }
    if (rows.length === 0) return [];
    const header = rows[0].map((h) => h.trim());
    const out = [];
    for (let r = 1; r < rows.length; r++) {
      const vals = rows[r];
      if (vals.length === 1 && vals[0] === "") continue;
      const obj = {};
      for (let c = 0; c < header.length; c++) {
        obj[header[c]] = vals[c] !== undefined ? vals[c] : "";
      }
      out.push(obj);
    }
    return out;
  }

  function num(v) {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  }

  function lri(str) {
    return "\u2066" + str + "\u2069";
  }

  function fmtInt(v) {
    const n = Math.round(num(v));
    return lri((n < 0 ? "−" : "") + String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, NBSP));
  }

  function fmtDec(v, d = 1) {
    const n = num(v);
    const [ip, fp] = Math.abs(n).toFixed(d).split(".");
    const signe = n < 0 && Number(Math.abs(n).toFixed(d)) !== 0 ? "−" : "";
    const ent = ip.replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
    return lri(signe + (fp !== undefined ? ent + "," + fp : ent));
  }

  function fmtPct(v, d = 1) {
    return lri(fmtDec(num(v) * 100, d).replace(/[\u2066\u2069]/g, "") + NBSP + "%");
  }

  function fmtDateAr(iso) {
    const months = [
      "يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو",
      "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر",
    ];
    const parts = String(iso || "").split("-");
    if (parts.length !== 3) return iso;
    return `${parseInt(parts[2], 10)} ${months[parseInt(parts[1], 10) - 1]} ${parts[0]}`;
  }

  function esc(s) {
    return String(s === null || s === undefined ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function famColor(familleAr) {
    return FAMILY_COLORS[familleAr] || "#8a96a3";
  }

  function seqColor(val, maxVal) {
    if (val <= 0 || maxVal <= 0) return SEQ_COLORS[0];
    const ratio = val / maxVal;
    if (ratio <= 0.2) return SEQ_COLORS[1];
    if (ratio <= 0.45) return SEQ_COLORS[2];
    if (ratio <= 0.75) return SEQ_COLORS[3];
    return SEQ_COLORS[4];
  }

  function seqTextColor(val, maxVal) {
    if (val <= 0 || maxVal <= 0) return "#64748b";
    return val / maxVal > 0.45 ? "#ffffff" : "#0f2a38";
  }

  function showTooltip(evt, html) {
    tooltipEl.innerHTML = html;
    tooltipEl.hidden = false;
    moveTooltip(evt);
  }

  function moveTooltip(evt) {
    if (tooltipEl.hidden) return;
    const pad = 12;
    const w = tooltipEl.offsetWidth || 200;
    const h = tooltipEl.offsetHeight || 60;
    let x = evt.clientX + pad;
    let y = evt.clientY + pad;
    if (x + w > window.innerWidth - 8) x = evt.clientX - w - pad;
    if (y + h > window.innerHeight - 8) y = evt.clientY - h - pad;
    tooltipEl.style.left = Math.max(8, x) + "px";
    tooltipEl.style.top = Math.max(8, y) + "px";
  }

  function hideTooltip() {
    tooltipEl.hidden = true;
  }

  function bindTooltips(root) {
    root.querySelectorAll("[data-tip]").forEach((el) => {
      el.addEventListener("mouseenter", (e) => showTooltip(e, el.getAttribute("data-tip")));
      el.addEventListener("mousemove", moveTooltip);
      el.addEventListener("mouseleave", hideTooltip);
    });
  }

  function setState(patch) {
    Object.assign(state, patch);
    if ("page" in patch) {
      window.scrollTo({ top: 0, behavior: "instant" });
      history.replaceState(null, "", "#" + state.page);
    }
    render();
  }

  function toggleCategory(catAr) {
    const next = state.categorie === catAr ? "" : catAr;
    setState({ categorie: next, catPage: 1 });
  }

  function toggleFamily(famAr) {
    const next = state.famille === famAr ? "" : famAr;
    const patch = { famille: next, catPage: 1 };
    if (next && state.categorie) {
      const catRow = state.data.categories_usage.find((r) => r.categorie_ar === state.categorie);
      if (catRow && catRow.famille_ar !== next) patch.categorie = "";
    }
    setState(patch);
  }

  function computeMeta(d) {
    const cc = {};
    d.chiffres_cles.forEach((r) => { cc[r.indicateur] = r.valeur; });

    const totalLivres = d.categories_usage.reduce((s, r) => s + num(r.livres), 0);
    const totalPretsCat = d.categories_usage.reduce((s, r) => s + num(r.prets), 0);
    const avgPpl = totalLivres > 0 ? totalPretsCat / totalLivres : 0;

    const pmSorted = [...d.prets_mois].sort((a, b) => a.mois.localeCompare(b.mois));
    const completeMonths = pmSorted.filter((r) => r.mois_incomplet !== "True");
    const incomplet = pmSorted.find((r) => r.mois_incomplet === "True") || null;
    const maxMonth = completeMonths.reduce((best, r) => (num(r.prets) > num(best.prets) ? r : best), completeMonths[0]);
    const minMonth = completeMonths.reduce((best, r) => (num(r.prets) < num(best.prets) ? r : best), completeMonths[0]);

    const m2025 = num(cc.prets_mois_2025);
    const m2026 = num(cc.prets_mois_2026);
    const delta26 = m2025 > 0 ? (m2026 - m2025) / m2025 : 0;

    // 2026 contre 2025, aux mêmes mois : le début d'année, puis les mois complets suivants
    const somme = (an, de, a) =>
      completeMonths.filter((r) => r.annee === an && num(r.mois_num) >= de && num(r.mois_num) <= a).reduce((s, r) => s + num(r.prets), 0);
    const dernierMois = Math.max(...completeMonths.filter((r) => r.annee === "2026").map((r) => num(r.mois_num)), 0);
    const nomMois = (n) => (pmSorted.find((r) => num(r.mois_num) === n) || {}).mois_ar || "";
    const debut = { a26: somme("2026", 1, 4), a25: somme("2025", 1, 4), nom: `${nomMois(1)}–${nomMois(4)}` };
    const suite = { a26: somme("2026", 5, dernierMois), a25: somme("2025", 5, dernierMois), nom: `${nomMois(5)}–${nomMois(dernierMois)}` };

    const bestRot = [...d.categories_usage].sort((a, b) => num(b.prets_par_livre) - num(a.prets_par_livre))[0];
    const romans = d.categories_usage.find((r) => r.categorie_fr === "Romans") || d.categories_usage[0];

    const joursTries = [...d.prets_jour_semaine].sort(
      (a, b) => num(b.moyenne_par_jour_avec_pret) - num(a.moyenne_par_jour_avec_pret)
    );

    const anomCounts = {};
    d.anomalies.forEach((r) => {
      anomCounts[r.motif_ar] = (anomCounts[r.motif_ar] || 0) + 1;
    });
    const topMotif = Object.entries(anomCounts).sort((a, b) => b[1] - a[1])[0] || ["", 0];

    const famByCat = {};
    d.categories_usage.forEach((r) => { famByCat[r.categorie_ar] = r.famille_ar; });

    const dureesTot = d.durees.reduce((s, r) => s + num(r.prets), 0);
    const durGt30 = d.durees.filter((r) => num(r.jours) > 30).reduce((s, r) => s + num(r.prets), 0);
    const dur91 = d.durees.find((r) => num(r.jours) >= 91);

    return {
      cc, totalLivres, totalPretsCat, avgPpl, pmSorted, incomplet, maxMonth, minMonth, m2025, m2026, delta26,
      debut, suite, bestRot, romans, bestDay: joursTries[0], secondDay: joursTries[1], anomCounts, topMotif, famByCat,
      dureesTot, durGt30,
      dur91Count: dur91 ? num(dur91.prets) : 0,
      dateDonnees: cc.date_donnees || "2026-10-17",
      dateDonneesAr: fmtDateAr(cc.date_donnees || "2026-10-17"),
    };
  }

  /* -------------------- Outils partages -------------------- */
  function fmtSigne(v, d = 1) {
    const brut = fmtDec(v, d).replace(/[\u2066\u2069]/g, "");
    return lri((num(v) > 0 ? "+" : "") + brut);
  }

  // Accord du nom avec le nombre : 3 نسخ، 21 نسخة، 67 كتابا
  function compte(n, [un, deux, pluriel, accusatif, singulier]) {
    const v = Math.round(num(n));
    if (v === 1) return un;
    if (v === 2) return deux;
    const m = v % 100;
    const nom = m >= 3 && m <= 10 ? pluriel : m >= 11 ? accusatif : singulier;
    return `${fmtInt(v)}${NBSP}${nom}`;
  }

  // Le clavier arabe du téléphone écrit ٨٤٠٫١٠ : on ramène aux chiffres 0-9 avant de chercher
  function versLatin(texte) {
    return String(texte || "")
      .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660))
      .replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x06f0))
      .replace(/٫/g, ".");
  }

  function estTelephone() {
    return window.innerWidth <= 600;
  }

  // Largeur utile d'une carte, en pixels réels : les graphiques sont dessinés à cette largeur,
  // donc un texte de 13 px fait bien 13 px sur un écran de 360 px comme sur un ordinateur.
  function largeur(colonnes = 1) {
    const n = window.innerWidth > 820 ? colonnes : 1;
    const marge = estTelephone() ? 14 : 18;
    return Math.max(260, Math.floor(((appEl.clientWidth || 360) - 16 * (n - 1)) / n - 2 * marge - 2));
  }

  // Texte SVG en arabe : en rtl, text-anchor="start" colle le bord DROIT du texte à x
  function txt(x, y, contenu, o = {}) {
    const { align = "centre", taille = 13, gras = 500, couleur = "#020817", halo = false } = o;
    const ancre = align === "centre" ? "middle" : align === "droite" ? "start" : "end";
    const contour = halo ? ";paint-order:stroke;stroke:#fff;stroke-width:3.5px;stroke-linejoin:round" : "";
    return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" direction="rtl" text-anchor="${ancre}" class="svg-text" font-size="${taille}" font-weight="${gras}" style="fill:${couleur}${contour}">${esc(contenu)}</text>`;
  }

  const ctxMesure = document.createElement("canvas").getContext("2d");
  function mesure(texte, taille, gras = 500) {
    ctxMesure.font = `${gras} ${taille}px "IBM Plex Sans Arabic", Arial, sans-serif`;
    return ctxMesure.measureText(texte).width;
  }

  // categories.csv est un relevé figé : quand books.csv change, les livres par catégorie doivent suivre.
  // On recompte donc les cotes distinctes du catalogue (résultat identique à la table avec les données d'origine)
  // et on recalcule les rapports à partir des sommes, jamais en additionnant des rapports.
  function harmoniser(d) {
    const cotes = new Map();
    d.catalogue.forEach((r) => {
      if (!cotes.has(r.categorie_ar)) cotes.set(r.categorie_ar, new Set());
      cotes.get(r.categorie_ar).add(r.book_id);
    });
    const cats = d.categories_usage;
    const connues = new Set(cats.map((c) => c.categorie_ar));
    const livres = cats.reduce((s, c) => s + (cotes.get(c.categorie_ar) || new Set()).size, 0);
    const prets = cats.reduce((s, c) => s + num(c.prets), 0);
    const moyenne = livres ? prets / livres : 0;
    const noms = {};
    cats.forEach((c) => { noms[c.quadrant] = c.quadrant_ar; });
    const defaut = { "à renforcer": "يستحق التعزيز", pilier: "ركيزة", "à réévaluer": "يحتاج مراجعة", niche: "قسم صغير قليل الإعارة" };
    cats.forEach((c) => {
      const n = (cotes.get(c.categorie_ar) || new Set()).size;
      c.livres = n;
      c.prets_par_livre = n ? Math.round((num(c.prets) / n) * 100) / 100 : 0;
      c.part_fonds = livres ? n / livres : 0;
      c.part_prets = prets ? num(c.prets) / prets : 0;
      c.ecart_points = (c.part_prets - c.part_fonds) * 100;
      const haut = c.prets_par_livre >= moyenne;
      c.quadrant = haut ? (n < 100 ? "à renforcer" : "pilier") : n >= 100 ? "à réévaluer" : "niche";
      c.quadrant_ar = noms[c.quadrant] || defaut[c.quadrant];
    });
    d.familles.forEach((f) => {
      const siennes = cats.filter((c) => c.famille_ar === f.famille_ar);
      f.livres = siennes.reduce((s, c) => s + c.livres, 0);
      f.prets = siennes.reduce((s, c) => s + num(c.prets), 0);
      f.part_fonds = livres ? f.livres / livres : 0;
      f.part_prets = prets ? f.prets / prets : 0;
      f.prets_par_livre = f.livres ? f.prets / f.livres : 0;
    });
    d.catalogue.forEach((r) => {
      r._titre = normaliser(r.title);
      r._tout = `${r.recherche || normaliser(r.title + " " + r.auteur_reference)} ${normaliser(r.author)}`;
      r._auteur = normaliser(`${r.author} ${r.auteur_reference}`);
    });
    // Titres en plusieurs exemplaires, regroupés sur le titre normalisé (même règle que chiffres_cles)
    const groupes = new Map();
    d.catalogue.forEach((r) => {
      if (!r.title) return;
      const cle = `${normaliser(r.titre_oeuvre)}|${r.volume}|${r.categorie_ar}`;
      if (!groupes.has(cle)) groupes.set(cle, { titre: r.titre_oeuvre, volume: r.volume, categorie_ar: r.categorie_ar, auteur: r.auteur_reference, cotes: [] });
      groupes.get(cle).cotes.push(r.book_id);
    });
    d.multiples = [...groupes.values()].filter((g) => g.cotes.length >= 3).sort((a, b) => b.cotes.length - a.cotes.length);
    d.inconnues = [...cotes.keys()].filter((c) => !connues.has(c));
    d.livresInconnus = d.catalogue.filter((r) => !connues.has(r.categorie_ar)).length;
  }

  // Tout ce qui se clique se fait aussi au clavier
  function rendreActivable(el, action) {
    el.setAttribute("tabindex", "0");
    el.setAttribute("role", "button");
    el.addEventListener("click", action);
    el.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        action();
      }
    });
  }

  function estompe(c) {
    return Boolean(
      (state.famille && c.famille_ar !== state.famille) || (state.categorie && c.categorie_ar !== state.categorie)
    );
  }

  // Place une étiquette par point sans chevauchement : on essaie des positions autour du point,
  // de plus en plus loin, et on garde la moins gênante. Un trait relie l'étiquette éloignée à son point.
  function placerEtiquettes(points, cadre, taille, obstacles) {
    const haut = taille * 1.25;
    const aire = (a, b) =>
      Math.max(0, Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1)) * Math.max(0, Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1));
    const disques = points.map((p) => ({ x1: p.x - p.r - 1, x2: p.x + p.r + 1, y1: p.y - p.r - 1, y2: p.y + p.r + 1 }));
    const voisins = (p) => points.filter((q) => Math.hypot(q.x - p.x, (q.y - p.y) * 2) < 90).length;
    const ordre = points.map((p, i) => i).sort((a, b) => voisins(points[b]) - voisins(points[a]));
    const boites = new Array(points.length).fill(null);
    for (let tour = 0; tour < 4; tour++) {
      ordre.forEach((i) => {
        const p = points[i];
        const lw = p.largeur + 4;
        let mieux = null;
        [0, 8, 18, 30, 44, 60, 78, 98].forEach((d) => {
          for (let k = 0; k < 16; k++) {
            const a = (k * Math.PI) / 8;
            const cx = p.x + Math.cos(a) * (p.r + 3 + d + lw / 2);
            const cy = p.y + Math.sin(a) * (p.r + 3 + d + haut / 2);
            const b = { x1: cx - lw / 2, x2: cx + lw / 2, y1: cy - haut / 2, y2: cy + haut / 2, cx, cy, d };
            let cout = d * 1.1 + (k % 4 === 0 ? 0 : 2);
            if (b.x1 < cadre.x1 || b.x2 > cadre.x2 || b.y1 < cadre.y1 || b.y2 > cadre.y2) cout += 5000;
            disques.forEach((q) => { cout += aire(b, q) * 3; });
            obstacles.forEach((q) => { cout += aire(b, q) * 2; });
            boites.forEach((q, j) => { if (q && j !== i) cout += aire(b, q) * 6; });
            if (!mieux || cout < mieux.cout) mieux = { ...b, cout };
          }
        });
        boites[i] = mieux;
      });
    }
    return boites;
  }

  function joursDe(annee) {
    return state.data.prets_jour.filter((r) => String(r.annee) === String(annee));
  }

  // Bornes réelles de chaque teinte, pour que la légende dise combien de prêts elle représente
  function legendeSequentielle(maxV) {
    const bornes = [];
    for (let v = 0; v <= maxV; v++) {
      const c = seqColor(v, maxV);
      const der = bornes[bornes.length - 1];
      if (der && der.c === c) der.b = v;
      else bornes.push({ c, a: v, b: v });
    }
    return bornes
      .map((t) => `<span class="legend-item statique"><span class="legend-swatch" style="background:${t.c};border:1px solid #cbd5e1"></span>${t.a === t.b ? fmtInt(t.a) : lri(`${t.a}–${t.b}`)}</span>`)
      .join("");
  }

  // « الموافقات … 3 ـ 4 » : deux tomes reliés ensemble. prep.py ne lit que le dernier chiffre et croit
  // que les tomes 1 à 3 manquent. On le signale pour ne pas demander en don un livre déjà en rayon.
  function volumeDouble(s) {
    const r = /(\d{1,2})\s*[ـ\-–.,،و]\s*$/.exec(s.titre_oeuvre);
    const presents = String(s.volumes_presents).trim().split(/\s+/);
    return r && presents.length === 1 && Number(presents[0]) === Number(r[1]) + 1 ? [Number(r[1]), Number(presents[0])] : null;
  }

  function fichesFiltrees() {
    const q = normaliser(versLatin(state.anomQuery));
    return state.data.anomalies.filter((r) => {
      if (state.motif && r.motif_ar !== state.motif) return false;
      if (state.anomCat && r.categorie_ar !== state.anomCat) return false;
      if (state.categorie && r.categorie_ar !== state.categorie) return false;
      if (state.famille && state.meta.famByCat[r.categorie_ar] !== state.famille) return false;
      return !q || normaliser(`${r.id_unique} ${r.title} ${r.author} ${r.categorie_ar}`).includes(q);
    });
  }

  function lignesFiches(fiches) {
    return fiches.length
      ? fiches
          .map((r) => `<tr>
          <td data-label="الرقم"><span class="mono">${esc(r.id_unique)}</span></td>
          <td data-label="العنوان">${esc(r.title || "—")}</td>
          <td data-label="المؤلف">${esc(r.author || "—")}</td>
          <td data-label="القسم">${esc(r.categorie_ar)}</td>
          <td data-label="السبب"><span class="tag alert">${esc(r.motif_ar)}</span></td>
        </tr>`)
          .join("")
      : `<tr><td colspan="5" class="vide">لا بطاقات مطابقة.</td></tr>`;
  }

  /* -------------------- Shared Components -------------------- */
  function renderNav() {
    navEl.innerHTML = PAGES.map(
      (p) =>
        `<button type="button" class="nav-btn${state.page === p.id ? " active" : ""}"${state.page === p.id ? ' aria-current="page"' : ""} data-page="${p.id}">${p.label}</button>`
    ).join("");
    navEl.querySelectorAll(".nav-btn").forEach((btn) => {
      btn.addEventListener("click", () => setState({ page: btn.getAttribute("data-page") }));
    });
    // Sur téléphone la barre défile : on garde la page active visible
    const actif = navEl.querySelector(".active");
    if (actif && navEl.scrollWidth > navEl.clientWidth) {
      const ecart = actif.getBoundingClientRect().left - navEl.getBoundingClientRect().left - (navEl.clientWidth - actif.offsetWidth) / 2;
      navEl.scrollLeft += ecart;
    }
  }

  function renderFilterBar() {
    const pills = [];
    if (state.famille) {
      pills.push(
        `<span class="filter-pill">العائلة: ${esc(state.famille)} <button type="button" data-clear="famille" aria-label="إزالة فلتر العائلة">×</button></span>`
      );
    }
    if (state.categorie) {
      pills.push(
        `<span class="filter-pill">القسم: ${esc(state.categorie)} <button type="button" data-clear="categorie" aria-label="إزالة فلتر القسم">×</button></span>`
      );
    }
    if (state.langue) {
      pills.push(
        `<span class="filter-pill">اللغة: ${esc(state.langue)} <button type="button" data-clear="langue" aria-label="إزالة فلتر اللغة">×</button></span>`
      );
    }

    if (pills.length === 0) {
      filterBarEl.hidden = true;
      filterBarEl.innerHTML = "";
      return;
    }

    filterBarEl.hidden = false;
    filterBarEl.innerHTML = `
      <span>${["synthese", "temps"].includes(state.page) ? "الاختيار (لا يغير هذه الصفحة، فبياناتها غير مفصلة حسب القسم):" : "الاختيار:"}</span>
      ${pills.join("")}
      ${
        state.page !== "catalogue"
          ? `<button type="button" class="link-btn" id="jumpCatBtn">عرض كتب هذا الاختيار في الفهرس</button>`
          : ""
      }
      <button type="button" class="link-btn" id="clearAllFilters">مسح الكل</button>
    `;

    filterBarEl.querySelectorAll("[data-clear]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.getAttribute("data-clear");
        setState({ [key]: "", catPage: 1 });
      });
    });
    const jump = document.getElementById("jumpCatBtn");
    if (jump) jump.addEventListener("click", () => setState({ page: "catalogue", catPage: 1 }));
    document.getElementById("clearAllFilters").addEventListener("click", () => {
      setState({ famille: "", categorie: "", langue: "", catPage: 1 });
    });
  }

  function familyLegendHtml() {
    return `<div class="legend-row">
      ${state.data.familles
        .map((f) => {
          const inactive = state.famille && state.famille !== f.famille_ar ? " inactive" : "";
          return `<span class="legend-item${inactive}" data-fam="${esc(f.famille_ar)}" title="اضغط للتصفية حسب العائلة">
            <span class="legend-swatch" style="background:${famColor(f.famille_ar)}"></span>
            <span>${esc(f.famille_ar)}</span>
          </span>`;
        })
        .join("")}
    </div>`;
  }

  function bindFamilyClicks(root) {
    root.querySelectorAll("[data-fam]").forEach((el) => rendreActivable(el, () => toggleFamily(el.getAttribute("data-fam"))));
  }

  function bindCatClicks(root) {
    root.querySelectorAll("[data-cat]").forEach((el) => rendreActivable(el, () => toggleCategory(el.getAttribute("data-cat"))));
  }

  function sparklineSvg(pm) {
    const w = largeur(2);
    const h = 110;
    const maxV = Math.max(...pm.map((r) => num(r.prets)), 1);
    const pas = w / pm.length;
    const bars = pm
      .map((r, i) => {
        const val = num(r.prets);
        const bh = Math.max(3, (val / maxV) * (h - 8));
        const x = w - (i + 1) * pas + pas * 0.1;
        let fill = "#bfd7e3";
        if (r.mois_incomplet === "True") fill = "#b91c1c";
        else if (r.mois === state.meta.maxMonth.mois) fill = "#284a5d";
        const tip = `${esc(r.mois_ar)} ${esc(r.annee)}: <strong>${fmtInt(val)}</strong> إعارة${
          r.mois_incomplet === "True" ? " (شهر غير مكتمل)" : ""
        }`;
        return `<rect x="${x.toFixed(1)}" y="${(h - bh).toFixed(1)}" width="${(pas * 0.8).toFixed(1)}" height="${bh.toFixed(1)}" rx="2" fill="${fill}" data-tip="${esc(tip)}"/>`;
      })
      .join("");
    return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="تطور الإعارات الشهرية">${bars}</svg>`;
  }

  /* -------------------- Page 1: الملخص -------------------- */
  function renderSynthese() {
    const { cc, romans, bestRot, m2025, m2026, delta26, maxMonth, incomplet, debut, suite, dureesTot, durGt30, dateDonneesAr, avgPpl } = state.meta;
    const hausse = delta26 >= 0;
    const deltaLabel = `${hausse ? "↑" : "↓"} ${fmtPct(Math.abs(delta26), 1)}`;
    const anomPct = num(cc.exemplaires) > 0 ? num(cc.fiches_a_verifier) / num(cc.exemplaires) : 0;
    const titre = hausse
      ? "الإعارات ترتفع من جديد في 2026 بعد سنة 2025 أهدأ"
      : "الإعارات في 2026 أقل من 2025";
    const nuance = debut.a26 > debut.a25 && suite.a26 < suite.a25;

    return `
      <div class="page-head">
        <div class="toolbar" style="margin-bottom:0">
          <div>
            <h1>${titre}</h1>
            <p>نظرة سريعة على رصيد مكتبة اقرأ معي واستخدامه. البيانات حتى ${esc(dateDonneesAr)}.</p>
          </div>
          <button type="button" class="btn secondary small no-print" onclick="window.print()">طباعة الملخص (A4)</button>
        </div>
      </div>

      <div class="stack">
        <section class="grid-kpi">
          <div class="kpi-card is-primary">
            <div class="kpi-label">النسخ</div>
            <div class="kpi-value">${fmtInt(cc.exemplaires)}</div>
            <div class="kpi-context">موزعة على ${compte(cc.categories, N.qism)}، ${fmtPct(cc.part_arabe, 1)} منها بالعربية</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">العناوين المختلفة</div>
            <div class="kpi-value">${fmtInt(cc.titres)}</div>
            <div class="kpi-context">من أصل ${compte(cc.exemplaires, N.nuskha)}، ${fmtInt(cc.titres_3_exemplaires_plus)} منها في 3 نسخ أو أكثر</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">المؤلفون</div>
            <div class="kpi-value">${fmtInt(cc.auteurs)}</div>
            <div class="kpi-context">لـ ${compte(cc.titres, N.unwan)}، بعد توحيد كتابة الأسماء</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">الإعارات</div>
            <div class="kpi-value">${fmtInt(cc.prets_total_mois)}</div>
            <div class="kpi-context">منذ يناير 2024، أي ${fmtDec(avgPpl, 2)} إعارة لكل كتاب</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">الإعارات شهريا في 2026</div>
            <div class="kpi-value">${fmtDec(m2026, 1)}</div>
            <div class="kpi-context"><span class="kpi-delta">${deltaLabel}</span> مقابل ${fmtDec(m2025, 1)} في 2025</div>
          </div>
          <div class="kpi-card is-alert">
            <div class="kpi-label">بطاقات تحتاج مراجعة</div>
            <div class="kpi-value">${fmtInt(cc.fiches_a_verifier)}</div>
            <div class="kpi-context">${fmtPct(anomPct, 1)} من الفهرس، يصححها المتطوعون</div>
          </div>
        </section>

        <section class="grid-2">
          <div class="card">
            <h2 class="card-title">ثلاث خلاصات لاتخاذ القرار</h2>
            <ol class="takeaways">
              <li>قسم <strong>${esc(romans.categorie_ar)}</strong> يمثل ${fmtPct(romans.part_fonds, 1)} من الرصيد و<strong>${fmtPct(romans.part_prets, 1)} من الإعارات</strong>: نصف نشاط المكتبة في ربع رفوفها.</li>
              <li>قسم <strong>${esc(bestRot.categorie_ar)}</strong> هو الأكثر طلبا مقارنة بحجمه: ${fmtDec(bestRot.prets_par_livre, 2)} إعارة لكل كتاب مقابل ${fmtDec(avgPpl, 2)} في المتوسط، بـ ${compte(bestRot.livres, N.kitab)} فقط. <strong>هو أولوية الشراء.</strong></li>
              <li>نصف الكتب تعود خلال ${compte(cc.duree_mediane_jours, N.yawm)}، لكن <strong>${fmtPct(dureesTot ? durGt30 / dureesTot : 0, 1)} من الإعارات تتجاوز 30 يوما</strong>: التذكير بالإرجاع يعيد الكتب إلى الرفوف.</li>
            </ol>
          </div>

          <div class="card">
            <h2 class="card-title">${
              nuance
                ? `ارتفاع 2026 جاء من ${debut.nom}: ${fmtInt(debut.a26)} إعارة مقابل ${fmtInt(debut.a25)} قبل سنة`
                : `الذروة في ${esc(maxMonth.mois_ar)} ${esc(maxMonth.annee)} بـ ${compte(maxMonth.prets, N.iara)}`
            }</h2>
            <p class="card-sub">الإعارات شهرا بشهر، من اليمين (يناير 2024) إلى اليسار.</p>
            <div class="chart-wrap">${sparklineSvg(state.meta.pmSorted)}</div>
            <div class="legend-row">
              <span class="legend-item statique"><span class="legend-swatch" style="background:#284a5d"></span>الشهر القياسي: ${esc(maxMonth.mois_ar)} ${esc(maxMonth.annee)} (${fmtInt(maxMonth.prets)})</span>
              ${incomplet ? `<span class="legend-item statique"><span class="legend-swatch" style="background:#b91c1c"></span>${esc(incomplet.mois_ar)} ${esc(incomplet.annee)}: شهر غير مكتمل</span>` : ""}
            </div>
          </div>
        </section>

        <section class="grid-2">
          <div class="note-box">
            <strong>المصدر وحدود البيانات</strong>
            <p>المصدر: مكتبة اقرأ معي، نواكشوط · تاريخ البيانات: ${esc(dateDonneesAr)} · الترخيص: ${lri("CC BY 4.0")}.</p>
            <p>لا تقول البيانات شيئا عن المستعيرين (عددهم، أعمارهم، وفاؤهم). الإعارات معروفة <strong>حسب القسم، لا حسب العنوان</strong>. وسنة 2026 تتوقف عند ${esc(dateDonneesAr)}: نقارن السنوات بالمتوسط الشهري، لا بالمجموع.</p>
          </div>
          <div class="note-box">
            <strong>لماذا توجد ثلاثة مجاميع للإعارات؟</strong>
            <p><strong>${fmtInt(cc.prets_total_mois)}</strong> حسب الأشهر والأيام، و<strong>${fmtInt(cc.prets_total_categories)}</strong> حسب الأقسام، و<strong>${fmtInt(dureesTot)}</strong> حسب المدد. الأرجح أن ${compte(num(cc.prets_total_mois) - num(cc.prets_total_categories), N.iara)} لم تُربط بقسم، وأن الكتب التي لم تُرجع بعد لا مدة لها. لا نجمع هذه الجداول ولا نقارن بينها.</p>
          </div>
        </section>
      </div>
    `;
  }

  /* -------------------- Page 2: الرصيد -------------------- */
  function renderFonds() {
    const { cc, totalLivres } = state.meta;
    const cats = [...state.data.categories_usage].sort((a, b) => num(b.livres) - num(a.livres));
    const maxLivres = Math.max(...cats.map((c) => num(c.livres)), 1);
    const fams = [...state.data.familles].sort((a, b) => num(b.livres) - num(a.livres));
    const langs = [...state.data.langues].sort((a, b) => num(b.livres) - num(a.livres));
    const maxLang = Math.max(...langs.map((l) => num(l.livres)), 1);
    const authors = state.data.auteurs_top.slice(0, 15);
    const maxAuth = Math.max(...authors.map((a) => num(a.titres)), 1);
    const topFam = fams[0];
    const arLang = langs.find((l) => l.langue === "ar") || langs[0];
    const doublons = num(cc.exemplaires) - totalLivres - state.data.livresInconnus;

    const stackedSegs = fams
      .map((f) => {
        const part = num(f.part_fonds) * 100;
        const tip = `${esc(f.famille_ar)}: <strong>${compte(f.livres, N.kitab)}</strong> (${fmtPct(f.part_fonds, 1)})`;
        return `<div class="stacked-seg" style="width:${part.toFixed(2)}%;background:${famColor(f.famille_ar)}" data-fam="${esc(f.famille_ar)}" data-tip="${esc(tip)}" aria-label="${esc(f.famille_ar)}">${
          (part / 100) * largeur(1) > 44 ? fmtPct(f.part_fonds, 0) : ""
        }</div>`;
      })
      .join("");

    const catBars = cats
      .map((c) => {
        const isSel = state.categorie === c.categorie_ar;
        const tip = `${esc(c.categorie_ar)} (${esc(c.famille_ar)})<br>${compte(c.livres, N.kitab)} (${fmtPct(c.part_fonds, 1)}) · ${compte(c.prets, N.iara)}`;
        return `<div class="hbar-row${isSel ? " selected" : ""}${estompe(c) ? " dimmed" : ""}" data-cat="${esc(c.categorie_ar)}" data-tip="${esc(tip)}">
          <div class="hbar-label">${esc(c.categorie_ar)}</div>
          <div class="hbar-track"><div class="hbar-fill" style="width:${((num(c.livres) / maxLivres) * 100).toFixed(1)}%;background:${famColor(c.famille_ar)}"></div></div>
          <div class="hbar-val">${fmtInt(c.livres)}</div>
        </div>`;
      })
      .join("");

    const famBars = fams
      .map((f) => {
        const isSel = state.famille === f.famille_ar;
        const dimmed = state.famille && !isSel;
        const tip = `${esc(f.famille_ar)}: ${compte(f.livres, N.kitab)} · ${compte(f.prets, N.iara)} · ${fmtDec(f.prets_par_livre, 2)} إعارة لكل كتاب`;
        return `<div class="hbar-row${isSel ? " selected" : ""}${dimmed ? " dimmed" : ""}" data-fam="${esc(f.famille_ar)}" data-tip="${esc(tip)}">
          <div class="hbar-label">${esc(f.famille_ar)}</div>
          <div class="hbar-track"><div class="hbar-fill" style="width:${((num(f.livres) / Math.max(num(topFam.livres), 1)) * 100).toFixed(1)}%;background:${famColor(f.famille_ar)}"></div></div>
          <div class="hbar-val large">${fmtInt(f.livres)} <span class="hbar-part">${fmtPct(f.part_fonds, 1)}</span></div>
        </div>`;
      })
      .join("");

    const langBars = langs
      .map((l, i) => `<div class="hbar-row no-click">
          <div class="hbar-label">${esc(l.langue_ar)}</div>
          <div class="hbar-track"><div class="hbar-fill" style="width:${((num(l.livres) / maxLang) * 100).toFixed(1)}%;background:${i === 0 ? "#284a5d" : "#bfd7e3"}"></div></div>
          <div class="hbar-val large">${fmtInt(l.livres)} <span class="hbar-part">${fmtPct(l.part, 1)}</span></div>
        </div>`)
      .join("");

    const authorBars = authors
      .map((a, i) => {
        const tip = `<strong>${esc(a.auteur_reference)}</strong><br>${compte(a.titres, N.unwan)} · ${compte(a.exemplaires, N.nuskha)}<br>الصيغ الموحدة: ${esc(a.ecritures)}`;
        return `<div class="hbar-row no-click" data-tip="${esc(tip)}">
          <div class="hbar-label">${esc(a.auteur_reference)}<span class="hbar-sub">${esc(a.categorie_principale)}</span></div>
          <div class="hbar-track"><div class="hbar-fill" style="width:${((num(a.titres) / maxAuth) * 100).toFixed(1)}%;background:${i === 0 ? "#284a5d" : "#bfd7e3"}"></div></div>
          <div class="hbar-val">${fmtInt(a.titres)}</div>
        </div>`;
      })
      .join("");

    return `
      <div class="page-head">
        <h1>«${esc(topFam.famille_ar)}» أكبر عائلة بـ ${fmtPct(topFam.part_fonds, 1)} من الرصيد، و${fmtPct(arLang.part, 1)} من النسخ بالعربية</h1>
        <p>اضغط على قسم أو عائلة: يبقى اختيارك محددا في باقي الصفحات.</p>
      </div>

      <div class="stack">
        <div class="card">
          <h2 class="card-title">ثلاث عائلات تجمع ${fmtPct(fams.slice(0, 3).reduce((s, f) => s + f.part_fonds, 0), 0)} من الكتب: ${fams.slice(0, 3).map((f) => esc(f.famille_ar)).join("، ")}</h2>
          <p class="card-sub">عدد الكتب وحصة كل عائلة من العائلات ${fmtInt(fams.length)}.</p>
          <div class="stacked-bar" style="margin-bottom:14px">${stackedSegs}</div>
          <div class="hbar-list">${famBars}</div>
        </div>

        <div class="grid-2">
          <div class="card">
            <h2 class="card-title">قسم «${esc(cats[0].categorie_ar)}» وحده أكبر ${fmtDec(num(cats[0].livres) / Math.max(num(cats[1].livres), 1), 1)} مرات من القسم الذي يليه</h2>
            <p class="card-sub">عدد الكتب في كل قسم من الأقسام ${fmtInt(cats.length)}، واللون هو لون العائلة.</p>
            ${familyLegendHtml()}
            <div class="hbar-list" style="margin-top:12px">${catBars}</div>
            ${
              doublons > 0
                ? `<p class="card-note">نعد هنا ${fmtInt(totalLivres)} رقم تصنيف مختلف. الفرق مع ${compte(cc.exemplaires, N.nuskha)} في الملخص هو ${compte(doublons, ["رقم واحد مكرر", "رقمان مكرران", "أرقام مكررة", "رقما مكررا", "رقم مكرر"])}، تجدها في صفحة الجودة.</p>`
                : ""
            }
          </div>

          <div class="stack">
            <div class="card">
              <h2 class="card-title">${fmtDec(num(arLang.part) * 10, 0)} كتب من كل 10 بالعربية، والفرنسية تسبق الإنجليزية</h2>
              <p class="card-sub">عدد النسخ حسب اللغة (مستنتجة من العنوان ورقم التصنيف).</p>
              <div class="hbar-list">${langBars}</div>
            </div>

            <div class="card">
              <h2 class="card-title">${esc(authors[0].auteur_reference)} أكثر المؤلفين حضورا بـ ${compte(authors[0].titres, N.unwan)}، يليه ${esc(authors[1].auteur_reference)} بـ ${fmtInt(authors[1].titres)}</h2>
              <p class="card-sub">أول 15 مؤلفا حسب عدد العناوين. جُمعت الكتابات المختلفة للاسم الواحد (مثل أجاثا كريستي وأغاثا كريسي).</p>
              <div class="hbar-list">${authorBars}</div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  /* -------------------- Page 3: الاستخدام -------------------- */
  function buildDumbbellSvg(cats) {
    const sorted = [...cats].sort((a, b) => num(b.ecart_points) - num(a.ecart_points));
    const w = largeur(2);
    const tel = estTelephone();
    const t = tel ? 12.5 : 13.5;
    const rowH = 30;
    const labelW = Math.max(...sorted.map((c) => mesure(c.categorie_ar, t))) + 12;
    const valW = 46;
    const padTop = 28;
    const h = padTop + sorted.length * rowH + 6;
    const plotL = valW + 8;
    const plotR = w - labelW - 8;
    const maxP = Math.max(...sorted.flatMap((c) => [num(c.part_fonds), num(c.part_prets)]), 0.05) * 1.04;
    const xPos = (p) => plotR - (p / maxP) * (plotR - plotL);

    const pas = tel ? 0.25 : 0.1;
    const grid = [];
    for (let v = 0; v <= maxP; v += pas) {
      grid.push(`<line x1="${xPos(v).toFixed(1)}" y1="${padTop - 6}" x2="${xPos(v).toFixed(1)}" y2="${h - 6}" stroke="#e2e8f0"/>${txt(xPos(v), padTop - 12, fmtPct(v, 0), { taille: 12, couleur: "#64748b" })}`);
    }

    const rows = sorted
      .map((c, i) => {
        const y = padTop + i * rowH + rowH / 2;
        const xf = xPos(num(c.part_fonds));
        const xp = xPos(num(c.part_prets));
        const ec = num(c.ecart_points);
        const isSel = state.categorie === c.categorie_ar;
        const tip = `<strong>${esc(c.categorie_ar)}</strong><br>حصته من الرصيد: ${fmtPct(c.part_fonds, 1)}<br>حصته من الإعارات: ${fmtPct(c.part_prets, 1)}<br>الفارق: ${fmtSigne(ec, 1)} نقطة`;
        return `<g data-cat="${esc(c.categorie_ar)}" data-tip="${esc(tip)}" style="cursor:pointer;opacity:${estompe(c) ? 0.35 : 1}">
          <rect x="0" y="${y - rowH / 2}" width="${w}" height="${rowH}" rx="4" fill="${isSel ? "#bfd7e3" : "transparent"}"/>
          ${txt(w - 4, y + 4.5, c.categorie_ar, { align: "droite", taille: t, gras: isSel ? 700 : 500 })}
          <line x1="${xf.toFixed(1)}" y1="${y}" x2="${xp.toFixed(1)}" y2="${y}" stroke="${ec >= 0 ? "#284a5d" : "#94a3b8"}" stroke-width="2.5"/>
          <circle cx="${xf.toFixed(1)}" cy="${y}" r="5" fill="#ffffff" stroke="#64748b" stroke-width="1.6"/>
          <circle cx="${xp.toFixed(1)}" cy="${y}" r="5.5" fill="${famColor(c.famille_ar)}"/>
          ${txt(2, y + 4.5, fmtSigne(ec, 1), { align: "gauche", taille: t, gras: 700, couleur: ec >= 0 ? "#284a5d" : "#64748b" })}
        </g>`;
      })
      .join("");

    return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="حصة كل قسم من الرصيد مقابل حصته من الإعارات">${grid.join("")}${rows}</svg>`;
  }

  function buildMatrixSvg(cats, avgPpl) {
    const tel = estTelephone();
    const w = largeur(1);
    const h = tel ? 560 : 640;
    const m = { top: 30, right: 44, bottom: 50, left: tel ? 6 : 14 };
    const x1 = m.left;
    const x2 = w - m.right;
    const y1 = m.top;
    const y2 = h - m.bottom;

    const valides = cats.filter((c) => num(c.livres) > 0);
    const minX = Math.min(18, ...valides.map((c) => num(c.livres) * 0.85));
    const maxX = Math.max(...valides.map((c) => num(c.livres) * 1.3), 200);
    const maxY = Math.max(...valides.map((c) => num(c.prets_par_livre)), 1) * 1.13;
    // De droite à gauche : les petits rayons à droite, là où l'œil arabe commence
    const lg = Math.log10;
    const xScale = (v) => x2 - ((lg(Math.max(v, minX)) - lg(minX)) / (lg(maxX) - lg(minX))) * (x2 - x1);
    const yScale = (v) => y2 - 12 - (v / maxY) * (y2 - 12 - y1);
    const rx = xScale(100);
    const ry = yScale(avgPpl);

    const nomQ = (q) => (cats.find((c) => c.quadrant === q) || {}).quadrant_ar ||
      { "à renforcer": "يستحق التعزيز", pilier: "ركيزة", "à réévaluer": "يحتاج مراجعة", niche: "قسم صغير قليل الإعارة" }[q];
    const titres = [
      { q: "à renforcer", x: x2 - 8, y: y1 + 20, align: "droite" },
      { q: "pilier", x: x1 + 8, y: y1 + 20, align: "gauche" },
      { q: "niche", x: x2 - 8, y: ry + 22, align: "droite" },
      { q: "à réévaluer", x: x1 + 8, y: ry + 22, align: "gauche" },
    ];
    const tq = tel ? 13 : 15;
    const obstacles = titres.map((z) => {
      const l = mesure(nomQ(z.q), tq, 700) + 8;
      return { x1: z.align === "droite" ? z.x - l : z.x, x2: z.align === "droite" ? z.x : z.x + l, y1: z.y - tq - 2, y2: z.y + 6 };
    });

    const fonds = `
      <rect x="${rx}" y="${y1}" width="${x2 - rx}" height="${ry - y1}" fill="#eef4f7"/>
      <rect x="${x1}" y="${y1}" width="${rx - x1}" height="${ry - y1}" fill="#f8fafc"/>
      <rect x="${rx}" y="${ry}" width="${x2 - rx}" height="${y2 - ry}" fill="#ffffff"/>
      <rect x="${x1}" y="${ry}" width="${rx - x1}" height="${y2 - ry}" fill="#f8fafc"/>
      ${titres.map((z) => txt(z.x, z.y, nomQ(z.q), { align: z.align, taille: tq, gras: 700, couleur: "#284a5d" })).join("")}`;

    const xTicks = (tel ? [20, 50, 100, 300, 1000] : [20, 50, 100, 200, 500, 1000]).filter((t) => t >= minX && t <= maxX);
    const yTicks = [0, 0.3, 1, 1.3].filter((t) => t <= maxY);
    const axes = `
      ${xTicks.map((t) => `<line x1="${xScale(t).toFixed(1)}" y1="${y1}" x2="${xScale(t).toFixed(1)}" y2="${y2}" stroke="#e2e8f0"/>${txt(xScale(t), y2 + 18, fmtInt(t), { taille: 12.5, couleur: "#64748b" })}`).join("")}
      ${yTicks.map((t) => `<line x1="${x1}" y1="${yScale(t).toFixed(1)}" x2="${x2}" y2="${yScale(t).toFixed(1)}" stroke="#e2e8f0"/>${txt(x2 + 6, yScale(t) + 4, fmtDec(t, 1), { align: "gauche", taille: 12.5, couleur: "#64748b" })}`).join("")}
      <line x1="${rx.toFixed(1)}" y1="${y1}" x2="${rx.toFixed(1)}" y2="${y2}" stroke="#284a5d" stroke-width="1.5" stroke-dasharray="5 4"/>
      <line x1="${x1}" y1="${ry.toFixed(1)}" x2="${x2}" y2="${ry.toFixed(1)}" stroke="#284a5d" stroke-width="1.5" stroke-dasharray="5 4"/>
      ${txt(rx, y1 - 10, `${fmtInt(100)} كتاب`, { gras: 700, couleur: "#284a5d" })}
      ${txt(x2 + 6, ry + 4, fmtDec(avgPpl, 2), { align: "gauche", taille: 12.5, gras: 700, couleur: "#284a5d" })}
      ${txt((x1 + x2) / 2, h - 8, "عدد الكتب في الرف (مقياس لوغاريتمي)", { couleur: "#64748b" })}
      ${txt(w - 2, 12, tel ? "إعارة/كتاب" : "إعارة لكل كتاب", { align: "droite", taille: 12.5, couleur: "#64748b" })}`;

    const r = tel ? 6 : 7;
    const taille = tel ? 12 : 13.5;
    const points = valides.map((c) => {
      const texte = tel ? fmtInt(c._rang) : c.categorie_ar;
      return { c, texte, r, x: xScale(num(c.livres)), y: yScale(num(c.prets_par_livre)), largeur: mesure(texte, taille, 600) };
    });
    const boites = placerEtiquettes(points, { x1, x2, y1, y2 }, taille, obstacles);

    const dots = points
      .map((p, i) => {
        const { c } = p;
        const b = boites[i];
        const isSel = state.categorie === c.categorie_ar;
        const tip = `<strong>${esc(c.categorie_ar)}</strong> (${esc(c.quadrant_ar)})<br>${compte(c.livres, N.kitab)} · ${compte(c.prets, N.iara)} · ${fmtDec(c.prets_par_livre, 2)} إعارة لكل كتاب<br>شهريا: ${fmtDec(c.prets_mois_2024, 1)} في 2024، ${fmtDec(c.prets_mois_2025, 1)} في 2025، ${fmtDec(c.prets_mois_2026, 1)} في 2026`;
        const bx = Math.max(b.x1, Math.min(p.x, b.x2));
        const by = Math.max(b.y1, Math.min(p.y, b.y2));
        return `<g data-cat="${esc(c.categorie_ar)}" data-tip="${esc(tip)}" aria-label="${esc(c.categorie_ar)}" style="cursor:pointer;opacity:${estompe(c) ? 0.28 : 1}">
          ${b.d >= 8 ? `<line x1="${p.x.toFixed(1)}" y1="${p.y.toFixed(1)}" x2="${bx.toFixed(1)}" y2="${by.toFixed(1)}" stroke="#94a3b8"/>` : ""}
          <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${isSel ? r + 3 : r}" fill="${famColor(c.famille_ar)}" stroke="${isSel ? "#020817" : "#ffffff"}" stroke-width="${isSel ? 2.2 : 1.4}"/>
          ${txt(b.cx, b.cy + taille * 0.34, p.texte, { taille, gras: isSel ? 700 : tel ? 600 : 500, halo: true })}
        </g>`;
      })
      .join("");

    return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="مصفوفة القرار: عدد الكتب مقابل الإعارات لكل كتاب">${fonds}${axes}${dots}</svg>`;
  }

  function renderUsage() {
    const cats = state.data.categories_usage;
    const { avgPpl } = state.meta;
    const byRot = [...cats].sort((a, b) => num(b.prets_par_livre) - num(a.prets_par_livre) || num(b.livres) - num(a.livres));
    byRot.forEach((c, i) => { c._rang = i + 1; });
    const maxRot = Math.max(...byRot.map((c) => num(c.prets_par_livre)), 1);
    const refRight = (avgPpl / maxRot) * 100;
    const dessus = byRot.filter((c) => num(c.prets_par_livre) >= avgPpl);
    const sousPart = cats.filter((c) => num(c.ecart_points) < 0);
    const parEcart = [...cats].sort((a, b) => num(b.ecart_points) - num(a.ecart_points));
    const tete = parEcart[0];
    const top8 = [...cats].sort((a, b) => num(b.prets) - num(a.prets)).slice(0, 8);

    // Recommandations calculées : d'abord les petits rayons très demandés (quadrant « à renforcer »), puis les piliers
    const aRenforcer = byRot.filter((c) => c.quadrant === "à renforcer");
    const reinforce = [...aRenforcer, ...byRot.filter((c) => c.quadrant === "pilier")].slice(0, 3);
    const reeval = cats
      .filter((c) => c.quadrant === "à réévaluer")
      .sort((a, b) => num(a.ecart_points) - num(b.ecart_points))
      .slice(0, 3);
    const evolution = (c) => {
      const avant = num(c.prets_mois_2025);
      const apres = num(c.prets_mois_2026);
      const ecart = Math.abs(apres - avant) <= Math.max(avant, 0.1) * 0.05 ? 0 : apres - avant;
      return { avant, apres, mot: ecart > 0 ? "ارتفاع" : ecart < 0 ? "انخفاض" : "استقرار", fleche: ecart > 0 ? "↑" : ecart < 0 ? "↓" : "=" };
    };
    const plusFort = [...top8].sort((a, b) => num(b.prets_mois_2026) / Math.max(num(b.prets_mois_2025), 0.1) - num(a.prets_mois_2026) / Math.max(num(a.prets_mois_2025), 0.1))[0];
    const enHausse = top8.filter((c) => evolution(c).mot === "ارتفاع").length;

    const recoPlus = reinforce
      .map((c) => `<li><strong>${esc(c.categorie_ar)}</strong>: ${fmtDec(c.prets_par_livre, 2)} إعارة لكل كتاب (المتوسط ${fmtDec(avgPpl, 2)}) بـ ${compte(c.livres, N.kitab)}. ${
        c.quadrant === "à renforcer" ? "قسم صغير ومطلوب: نشتري أو نطلب التبرع أولا." : "قسم كبير ومطلوب: نضيف عناوين جديدة لا نسخا مكررة."
      }</li>`)
      .join("");
    const recoMoins = reeval
      .map((c) => {
        const e = evolution(c);
        return `<li><strong>${esc(c.categorie_ar)}</strong>: ${fmtDec(c.prets_par_livre, 2)} إعارة لكل كتاب بـ ${compte(c.livres, N.kitab)}، وحصته من الإعارات أقل من حصته في الرف بـ ${fmtDec(Math.abs(num(c.ecart_points)), 1)} نقطة. ${
          e.apres > e.avant * 1.5
            ? `لكن إعاراته ترتفع (من ${fmtDec(e.avant, 1)} إلى ${fmtDec(e.apres, 1)} شهريا): نبرزه ونراقبه قبل أن نقرر.`
            : "لا شراء جديد قبل إبرازه أو فرزه."
        }</li>`;
      })
      .join("");

    const rotBars = byRot
      .map((c) => {
        const isSel = state.categorie === c.categorie_ar;
        const tip = `${esc(c.categorie_ar)}<br>${fmtDec(c.prets_par_livre, 2)} إعارة لكل كتاب (${compte(c.prets, N.iara)} / ${compte(c.livres, N.kitab)})`;
        return `<div class="hbar-row${isSel ? " selected" : ""}${estompe(c) ? " dimmed" : ""}" data-cat="${esc(c.categorie_ar)}" data-tip="${esc(tip)}">
          <div class="hbar-label">${esc(c.categorie_ar)}</div>
          <div class="hbar-track">
            <div class="hbar-fill" style="width:${((num(c.prets_par_livre) / maxRot) * 100).toFixed(1)}%;background:${num(c.prets_par_livre) >= avgPpl ? "#284a5d" : "#bfd7e3"}"></div>
            <span class="ref-line" style="right:${refRight.toFixed(1)}%"></span>
          </div>
          <div class="hbar-val">${fmtDec(c.prets_par_livre, 2)}</div>
        </div>`;
      })
      .join("");

    const smCards = top8
      .map((c) => {
        const vals = [num(c.prets_mois_2024), num(c.prets_mois_2025), num(c.prets_mois_2026)];
        const mx = Math.max(...vals, 1);
        const w = 250;
        const h = 112;
        const xs = [215, 125, 35]; // 2024 à droite, 2026 à gauche
        const ys = vals.map((v) => 26 + (1 - v / mx) * 56);
        const e = evolution(c);
        const couleur = famColor(c.famille_ar);
        return `<div class="mini-carte${state.categorie === c.categorie_ar ? " selected" : ""}${estompe(c) ? " dimmed" : ""}" data-cat="${esc(c.categorie_ar)}">
          <div class="mini-tete"><strong>${esc(c.categorie_ar)}</strong><span class="tag">${e.fleche} ${e.mot}</span></div>
          <svg viewBox="0 0 ${w} ${h}" role="img" aria-label="تطور ${esc(c.categorie_ar)}">
            <line x1="12" y1="82" x2="238" y2="82" stroke="#e2e8f0"/>
            <path d="M${xs.map((x, i) => `${x},${ys[i].toFixed(1)}`).join(" L")}" fill="none" stroke="${couleur}" stroke-width="2.5"/>
            ${vals
              .map((v, i) => `<circle cx="${xs[i]}" cy="${ys[i].toFixed(1)}" r="4.5" fill="${couleur}"/>
              ${txt(xs[i], ys[i] - 10, fmtDec(v, 1), { taille: 14, gras: 700, halo: true })}
              ${txt(xs[i], h - 8, String(2024 + i), { taille: 13, couleur: "#64748b" })}`)
              .join("")}
          </svg>
        </div>`;
      })
      .join("");

    const listeQuadrants = ["à renforcer", "pilier", "niche", "à réévaluer"]
      .map((q) => {
        const membres = byRot.filter((c) => c.quadrant === q);
        if (!membres.length) return "";
        return `<div><strong>${esc(membres[0].quadrant_ar)}</strong><ul>${membres
          .map((c) => `<li data-cat="${esc(c.categorie_ar)}"><b style="background:${famColor(c.famille_ar)}">${c._rang}</b>${esc(c.categorie_ar)}</li>`)
          .join("")}</ul></div>`;
      })
      .join("");

    return `
      <div class="page-head">
        <h1>نشتري أولا في «${esc(reinforce[0].categorie_ar)}»، ونراجع «${esc((reeval[0] || parEcart[parEcart.length - 1]).categorie_ar)}» قبل أي شراء جديد</h1>
        <p>صفحة قرارات الشراء والتبرعات: أي الأقسام مطلوبة مقارنة بمكانها في الرفوف، وأيها نائمة؟</p>
      </div>

      <div class="stack">
        <div class="reco-grid">
          <div class="note-box">
            <strong>${fmtInt(reinforce.length)} أقسام نعززها</strong>
            <ul class="reco-list">${recoPlus}</ul>
          </div>
          <div class="note-box">
            <strong>${fmtInt(reeval.length)} أقسام نعيد تقييمها</strong>
            <ul class="reco-list">${recoMoins}</ul>
          </div>
        </div>

        <div class="card">
          <h2 class="card-title">${
            aRenforcer.length
              ? `أقل من 100 كتاب وإعارة فوق المتوسط: ${aRenforcer.map((c) => `«${esc(c.categorie_ar)}»`).join(" و")}`
              : "لا يوجد حاليا قسم صغير تفوق إعارته المتوسط"
          }</h2>
          <p class="card-sub">كل نقطة قسم: إلى اليسار كتب أكثر، وإلى الأعلى إعارات أكثر لكل كتاب. الخطان: 100 كتاب، والمتوسط ${fmtDec(avgPpl, 2)}. اضغط على نقطة لتحديد القسم.</p>
          ${familyLegendHtml()}
          <div class="chart-wrap" style="margin-top:8px">${buildMatrixSvg(cats, avgPpl)}</div>
          ${estTelephone() ? `<div class="cle-matrice">${listeQuadrants}</div>` : ""}
        </div>

        <div class="grid-2">
          <div class="card">
            <h2 class="card-title">«${esc(tete.categorie_ar)}»: ${fmtPct(tete.part_fonds, 0)} من الرصيد و${fmtPct(tete.part_prets, 0)} من الإعارات؛ ${compte(sousPart.length, N.qism)} دون حصتها</h2>
            <p class="card-sub">الدائرة البيضاء: الحصة من الرصيد. الملونة: الحصة من الإعارات. الرقم: الفارق بالنقاط.</p>
            <div class="chart-wrap">${buildDumbbellSvg(cats)}</div>
          </div>

          <div class="card">
            <h2 class="card-title">${compte(dessus.length, N.qism)} فقط من ${fmtInt(cats.length)} فوق متوسط المكتبة (${fmtDec(avgPpl, 2)} إعارة لكل كتاب)</h2>
            <p class="card-sub">الإعارات لكل كتاب في الرف. الخط العمودي: متوسط المكتبة.</p>
            <div class="hbar-list dense">${rotBars}</div>
          </div>
        </div>

        <div class="card">
          <h2 class="card-title">«${esc(plusFort.categorie_ar)}» الأسرع نموا: من ${fmtDec(plusFort.prets_mois_2025, 1)} إلى ${fmtDec(plusFort.prets_mois_2026, 1)} إعارة شهريا، و${fmtInt(enHausse)} من الأقسام ${fmtInt(top8.length)} الأولى ترتفع</h2>
          <p class="card-sub">المتوسط الشهري للإعارات في الأقسام الأكثر طلبا. نقارن بالمتوسط لأن سنة 2026 غير مكتملة. لكل مربع مقياسه الخاص.</p>
          <div class="grid-small-mult">${smCards}</div>
        </div>
      </div>
    `;
  }

  /* -------------------- Page 4: الإعارات عبر الزمن -------------------- */
  function buildMonthlySvg(pm, maxMonth, minMonth) {
    const tel = estTelephone();
    const w = largeur(1);
    const h = tel ? 300 : 350;
    const m = { top: 54, right: 36, bottom: 46, left: 4 };
    const pw = w - m.left - m.right;
    const ph = h - m.top - m.bottom;
    const maxV = Math.max(...pm.map((r) => num(r.prets)), 1);
    const step = pw / pm.length;
    const xCenter = (i) => w - m.right - (i + 0.5) * step; // le plus ancien à droite
    const yScale = (v) => m.top + ph - (v / maxV) * ph;

    const grid = [0, 50, 100, 150, 200]
      .filter((t) => t <= maxV)
      .map((t) => `<line x1="${m.left}" y1="${yScale(t).toFixed(1)}" x2="${w - m.right}" y2="${yScale(t).toFixed(1)}" stroke="#e2e8f0"/>${txt(w - m.right + 6, yScale(t) + 4, fmtInt(t), { align: "gauche", taille: 12.5, couleur: "#64748b" })}`)
      .join("");

    const pasEtiquette = tel ? 6 : 3;
    const bars = pm
      .map((r, i) => {
        const cx = xCenter(i);
        const val = num(r.prets);
        const y = yScale(val);
        const incomplet = r.mois_incomplet === "True";
        const fill = incomplet ? "#b91c1c" : r.mois === maxMonth.mois ? "#284a5d" : "#bfd7e3";
        const tip = `<strong>${esc(r.mois_ar)} ${esc(r.annee)}</strong><br>${compte(val, N.iara)}${
          incomplet ? "<br>شهر غير مكتمل" : `<br>متوسط 3 أشهر: ${fmtDec(r.moyenne_3_mois, 1)}`
        }`;
        const janvier = num(r.mois_num) === 1;
        const etiquette = (num(r.mois_num) - 1) % pasEtiquette === 0
          ? txt(cx, h - m.bottom + 18, janvier ? `${r.mois_ar} ${r.annee}` : r.mois_ar, { taille: 12, gras: janvier ? 700 : 500, couleur: "#64748b" })
          : "";
        return `<g data-tip="${esc(tip)}"><rect x="${(cx - step * 0.4).toFixed(1)}" y="${y.toFixed(1)}" width="${(step * 0.8).toFixed(1)}" height="${(m.top + ph - y).toFixed(1)}" rx="2" fill="${fill}"/>${etiquette}</g>`;
      })
      .join("");

    // La moyenne s'arrête au dernier mois qui ne touche pas le mois incomplet : sinon la ligne
    // plongerait et ferait croire à une chute qui n'existe pas.
    const iInc = pm.findIndex((r) => r.mois_incomplet === "True");
    const fin = iInc >= 0 ? iInc - 1 : pm.length;
    const ma = pm.slice(0, fin).map((r, i) => `${xCenter(i).toFixed(1)},${yScale(num(r.moyenne_3_mois)).toFixed(1)}`).join(" L");

    const repere = (mois, texte, yTexte) => {
      const i = pm.findIndex((r) => r.mois === mois.mois);
      const x = xCenter(i);
      const moitie = mesure(texte, 13, 700) / 2 + 4;
      const xt = Math.min(Math.max(x, m.left + moitie), w - moitie);
      return `<line x1="${x.toFixed(1)}" y1="${yTexte + 5}" x2="${x.toFixed(1)}" y2="${(yScale(num(mois.prets)) - 3).toFixed(1)}" stroke="#64748b" stroke-dasharray="3 3"/>${txt(xt, yTexte, texte, { gras: 700, couleur: "#284a5d", halo: true })}`;
    };
    const notes =
      repere(maxMonth, `الأعلى: ${fmtInt(maxMonth.prets)} في ${maxMonth.mois_ar} ${maxMonth.annee}`, 16) +
      repere(minMonth, `الأدنى: ${fmtInt(minMonth.prets)} في ${minMonth.mois_ar} ${minMonth.annee}`, 38) +
      (iInc >= 0
        ? txt(m.left, h - 6, `${pm[iInc].mois_ar} ${pm[iInc].annee}: ${fmtInt(pm[iInc].prets)} حتى يوم ${fmtInt(Number(state.meta.dateDonnees.slice(8)))} فقط`, { align: "gauche", gras: 700, couleur: "#b91c1c" })
        : "");

    return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="الإعارات شهرا بشهر">${grid}${bars}<path d="M${ma}" fill="none" stroke="#0f2a38" stroke-width="2.2"/>${notes}</svg>`;
  }

  function buildYearlyLinesSvg(pm) {
    const tel = estTelephone();
    const w = largeur(2);
    const h = 300;
    const m = { top: 16, right: 48, bottom: 30, left: 34 };
    const pw = w - m.left - m.right;
    const ph = h - m.top - m.bottom;
    const maxV = Math.max(...pm.map((r) => num(r.prets)), 1) * 1.04;
    const xPos = (mn) => w - m.right - ((mn - 1) / 11) * pw;
    const yPos = (v) => m.top + ph - (v / maxV) * ph;
    const annees = [...new Set(pm.map((r) => r.annee))].sort();
    const derniere = annees[annees.length - 1];
    const style = (an) =>
      an === derniere ? { c: "#284a5d", l: 3, d: "" } : an === annees[annees.length - 2] ? { c: "#6f9bb3", l: 2.2, d: "" } : { c: "#6f9bb3", l: 1.8, d: "2 4" };

    const grid = [0, 50, 100, 150, 200]
      .filter((t) => t <= maxV)
      .map((t) => `<line x1="${m.left}" y1="${yPos(t).toFixed(1)}" x2="${w - m.right}" y2="${yPos(t).toFixed(1)}" stroke="#e2e8f0"/>${txt(m.left - 6, yPos(t) + 4, fmtInt(t), { align: "droite", taille: 12.5, couleur: "#64748b" })}`)
      .join("");
    const noms = {};
    pm.forEach((r) => { noms[num(r.mois_num)] = r.mois_ar; });
    const xLabels = Object.keys(noms)
      .filter((n) => (tel ? (n - 1) % 3 === 0 : (n - 1) % 2 === 0))
      .map((n) => txt(xPos(Number(n)), h - 8, noms[n], { taille: 12.5, couleur: "#64748b" }))
      .join("");

    const lignes = annees
      .map((an) => {
        const rows = pm.filter((r) => r.annee === an).sort((a, b) => num(a.mois_num) - num(b.mois_num));
        const st = style(an);
        const pleins = rows.filter((r) => r.mois_incomplet !== "True");
        const inc = rows.find((r) => r.mois_incomplet === "True");
        const pt = (r) => `${xPos(num(r.mois_num)).toFixed(1)},${yPos(num(r.prets)).toFixed(1)}`;
        const tirets = inc && pleins.length
          ? `<path d="M${pt(pleins[pleins.length - 1])} L${pt(inc)}" stroke="#b91c1c" stroke-width="2" stroke-dasharray="3 3" fill="none"/>${txt(xPos(num(inc.mois_num)) - 8, yPos(num(inc.prets)) + 4, "غير مكتمل", { align: "droite", taille: 12.5, gras: 600, couleur: "#b91c1c", halo: true })}`
          : "";
        const points = rows
          .map((r) => {
            const tip = `${esc(r.mois_ar)} ${an}: ${compte(r.prets, N.iara)}${r.mois_incomplet === "True" ? " (غير مكتمل)" : ""}`;
            return `<circle cx="${xPos(num(r.mois_num)).toFixed(1)}" cy="${yPos(num(r.prets)).toFixed(1)}" r="${an === derniere ? 4 : 3}" fill="${r.mois_incomplet === "True" ? "#b91c1c" : st.c}" data-tip="${esc(tip)}"/>`;
          })
          .join("");
        return `<path d="M${pleins.map(pt).join(" L")}" fill="none" stroke="${st.c}" stroke-width="${st.l}"${st.d ? ` stroke-dasharray="${st.d}"` : ""}/>${tirets}${points}${
          pleins.length ? txt(xPos(num(pleins[0].mois_num)) + 9, yPos(num(pleins[0].prets)) + 5, an, { align: "gauche", taille: 13.5, gras: 700, couleur: an === derniere ? "#284a5d" : "#4b7388" }) : ""
        }`;
      })
      .join("");

    return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="الإعارات حسب الشهر، خط لكل سنة">${grid}${xLabels}${lignes}</svg>`;
  }

  function buildCalendarSvg(year) {
    const rows = joursDe(year);
    if (!rows.length) return "";
    const maxP = Math.max(...state.data.prets_jour.map((r) => num(r.prets)), 1);
    const tel = estTelephone();
    const jours = ["السبت", "الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة"];
    const courts = ["سبت", "أحد", "اثنين", "ثلاثاء", "أربعاء", "خميس", "جمعة"];
    // Semaines du samedi au vendredi, comme à la bibliothèque (la colonne « semaine » est ISO : lundi-dimanche)
    const rang = (iso) => (new Date(iso + "T00:00:00Z").getUTCDay() + 1) % 7;
    const decalage = rang(rows[0].date);
    const mois = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
    const w = largeur(1);
    const gap = 3;
    const bord = 58;
    const tete = 24;
    const nbSem = 53;
    const pasX = tel ? (w - bord) / 7 : (w - bord) / nbSem;
    const pasY = tel ? 17 : Math.min(26, Math.max(17, pasX));
    const h = tete + (tel ? Math.ceil((rows.length + decalage) / 7) : 7) * pasY + 4;

    let out = (tel ? courts : jours)
      .map((j, i) =>
        tel
          ? txt(w - bord - (i + 0.5) * pasX, 14, j, { taille: 12, couleur: "#64748b" })
          : txt(w - 2, tete + (i + 0.5) * pasY + 4, j, { align: "droite", taille: 13, couleur: "#64748b" })
      )
      .join("");

    rows.forEach((r, i) => {
      const sem = Math.floor((i + decalage) / 7);
      const j = (i + decalage) % 7;
      const x = tel ? w - bord - (j + 1) * pasX : w - bord - (sem + 1) * pasX;
      const y = tete + (tel ? sem : j) * pasY;
      const p = num(r.prets);
      if (r.date.slice(8) === "01") {
        const nom = mois[Number(r.date.slice(5, 7)) - 1];
        out += tel
          ? txt(w - 2, y + 12, nom, { align: "droite", taille: 12.5, couleur: "#64748b" })
          : txt(x + pasX, 15, nom, { align: "droite", taille: 13, couleur: "#64748b" });
      }
      const tip = `${j >= 0 ? jours[j] : ""} ${fmtDateAr(r.date)}: <strong>${p === 0 ? "بلا إعارة" : compte(p, N.iara)}</strong>`;
      out += `<rect x="${(x + gap / 2).toFixed(1)}" y="${y.toFixed(1)}" width="${(pasX - gap).toFixed(1)}" height="${(pasY - gap).toFixed(1)}" rx="2.5" fill="${seqColor(p, maxP)}"${p === 0 ? ' stroke="#cbd5e1"' : ""} data-tip="${esc(tip)}"/>`;
    });
    return `<svg viewBox="0 0 ${w} ${h.toFixed(0)}" width="${w}" height="${h.toFixed(0)}" role="img" aria-label="تقويم الإعارات اليومية لسنة ${year}">${out}</svg>`;
  }

  function buildDurationsSvg() {
    const { cc, dureesTot, durGt30 } = state.meta;
    const dur = [...state.data.durees].sort((a, b) => num(a.jours) - num(b.jours));
    const maxV = Math.max(...dur.map((r) => num(r.prets)), 1);
    const med = num(cc.duree_mediane_jours);
    const w = largeur(1);
    const h = 310;
    const m = { top: 48, right: 10, bottom: 46, left: 10 };
    const pw = w - m.left - m.right;
    const ph = h - m.top - m.bottom;
    const step = pw / dur.length;
    const xCenter = (i) => w - m.right - (i + 0.5) * step; // 0 jour à droite
    const yScale = (v) => m.top + ph - (v / maxV) * ph;
    const idx = (j) => dur.findIndex((r) => num(r.jours) === j);

    const bars = dur
      .map((r, i) => {
        const j = num(r.jours);
        const val = num(r.prets);
        const fill = j === 7 || j === 14 ? "#284a5d" : j >= 91 ? "#6f9bb3" : "#bfd7e3";
        const tip = j >= 91 ? `<strong>91 يوما أو أكثر</strong>: ${compte(val, N.iara)}` : `<strong>${j === 0 ? "في اليوم نفسه" : compte(j, N.yawm)}</strong>: ${compte(val, N.iara)}`;
        const tick = [0, 7, 14, 21, 30, 60, 91].includes(j)
          ? txt(xCenter(i), h - m.bottom + 18, j >= 91 ? lri("91+") : fmtInt(j), { taille: 12.5, couleur: "#64748b" })
          : "";
        return `<g data-tip="${esc(tip)}"><rect x="${(xCenter(i) - step * 0.42).toFixed(1)}" y="${yScale(val).toFixed(1)}" width="${(step * 0.84).toFixed(1)}" height="${(m.top + ph - yScale(val)).toFixed(1)}" fill="${fill}"/>${tick}</g>`;
      })
      .join("");

    const pic = (j) => {
      const i = idx(j);
      if (i < 0) return "";
      return txt(xCenter(i) - step * 0.5 - 4, yScale(num(dur[i].prets)) + 11, `${compte(j, N.yawm)}: ${compte(dur[i].prets, N.iara)}`, { align: "droite", gras: 700, couleur: "#284a5d", halo: true });
    };
    const xm = xCenter(Math.max(idx(med), 0));
    const i30 = idx(30);
    const x30 = i30 >= 0 ? xCenter(i30) - step / 2 : m.left;
    const i91 = dur.findIndex((r) => num(r.jours) >= 91);
    const y30 = m.top + ph * 0.36;

    return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="توزيع مدد الإعارة بالأيام">
      <line x1="${m.left}" y1="${m.top + ph}" x2="${w - m.right}" y2="${m.top + ph}" stroke="#e2e8f0"/>
      ${bars}
      <line x1="${xm.toFixed(1)}" y1="22" x2="${xm.toFixed(1)}" y2="${m.top + ph}" stroke="#0f2a38" stroke-width="1.5" stroke-dasharray="4 3"/>
      ${txt(xm, 15, `الوسيط: ${compte(med, N.yawm)}، نصف الكتب تعود قبلها`, { align: w - xm > 250 ? "centre" : "droite", gras: 700, couleur: "#0f2a38" })}
      ${pic(7)}${pic(14)}
      <line x1="${x30.toFixed(1)}" y1="${y30.toFixed(1)}" x2="${x30.toFixed(1)}" y2="${m.top + ph}" stroke="#64748b" stroke-dasharray="3 3"/>
      ${txt(x30 - 6, y30 + 10, `أكثر من 30 يوما: ${fmtPct(dureesTot ? durGt30 / dureesTot : 0, 1)}`, { align: "droite", gras: 700, couleur: "#284a5d", halo: true })}
      ${i91 >= 0 ? txt(m.left, yScale(num(dur[i91].prets)) - 7, `91 يوما أو أكثر: ${fmtInt(dur[i91].prets)}`, { align: "gauche", gras: 600, couleur: "#4b7388", halo: true }) : ""}
      ${txt(w / 2, h - 7, "مدة الإعارة بالأيام", { couleur: "#64748b" })}
    </svg>`;
  }

  function renderTemps() {
    const { pmSorted, maxMonth, minMonth, bestDay, secondDay, dureesTot, durGt30, dur91Count, delta26, debut, suite, incomplet, cc } = state.meta;
    const days = [...state.data.prets_jour_semaine].sort((a, b) => num(a.ordre) - num(b.ordre));
    const maxDayAvg = Math.max(...days.map((d) => num(d.moyenne_par_jour_avec_pret)), 1);
    const annees = [...new Set(state.data.prets_jour.map((r) => String(r.annee)))].sort().reverse();
    const jours = joursDe(state.calYear);
    const sansPret = jours.filter((r) => num(r.prets) === 0).length;
    const maxJour = jours.reduce((b, r) => (num(r.prets) > num(b.prets) ? r : b), jours[0]);
    const nuance = debut.a26 > debut.a25 && suite.a26 < suite.a25;

    const dayBars = days
      .map((d) => {
        const tip = `${esc(d.jour_ar)}: ${compte(d.prets, N.iara)} في ${compte(d.jours_avec_pret, N.yawm)} (من أصل ${fmtInt(d.jours)})`;
        return `<div class="hbar-row no-click" data-tip="${esc(tip)}">
          <div class="hbar-label">${esc(d.jour_ar)}</div>
          <div class="hbar-track"><div class="hbar-fill" style="width:${((num(d.moyenne_par_jour_avec_pret) / maxDayAvg) * 100).toFixed(1)}%;background:${d.jour_ar === bestDay.jour_ar ? "#284a5d" : "#bfd7e3"}"></div></div>
          <div class="hbar-val">${fmtDec(d.moyenne_par_jour_avec_pret, 2)}</div>
        </div>`;
      })
      .join("");

    const noms = { "0–7 j": "حتى 7 أيام", "8–14 j": "8 إلى 14 يوما", "15–30 j": "15 إلى 30 يوما", "31–60 j": "31 إلى 60 يوما", "61–90 j": "61 إلى 90 يوما", "91 j ou plus": "91 يوما أو أكثر" };
    const maxPart = Math.max(...state.data.durees_tranches.map((t) => num(t.part)), 0.01);
    const tranchesHtml = state.data.durees_tranches
      .map((t) => {
        const long = ["31–60 j", "61–90 j", "91 j ou plus"].includes(t.tranche);
        return `<div class="hbar-row no-click">
          <div class="hbar-label">${esc(noms[t.tranche] || t.tranche)}</div>
          <div class="hbar-track"><div class="hbar-fill" style="width:${((num(t.part) / maxPart) * 100).toFixed(1)}%;background:${long ? "#284a5d" : "#bfd7e3"}"></div></div>
          <div class="hbar-val">${fmtPct(t.part, 1)}</div>
        </div>`;
      })
      .join("");

    return `
      <div class="page-head">
        <h1>${
          delta26 >= 0
            ? `الإعارات في 2026 أعلى من 2025 بـ ${fmtPct(delta26, 0)} شهريا${nuance ? `، بفضل بداية السنة` : ""}`
            : `الإعارات في 2026 أقل من 2025 بـ ${fmtPct(-delta26, 0)} شهريا`
        }</h1>
        <p>هل ترتفع الإعارات؟ في أي يوم نعير أكثر؟ وكم يبقى الكتاب خارج الرف؟</p>
      </div>

      <div class="stack">
        <div class="card">
          <h2 class="card-title">بعد ذروة ${esc(maxMonth.mois_ar)} ${esc(maxMonth.annee)} وهدوء 2025، عادت الإعارات مع مطلع 2026</h2>
          <p class="card-sub">الأعمدة: إعارات كل شهر. الخط: متوسط 3 أشهر${incomplet ? `، ويتوقف قبل ${esc(incomplet.mois_ar)} ${esc(incomplet.annee)} لأن هذا الشهر غير مكتمل (ليس تراجعا)` : ""}.</p>
          <div class="chart-wrap">${buildMonthlySvg(pmSorted, maxMonth, minMonth)}</div>
        </div>

        <div class="grid-2">
          <div class="card">
            <h2 class="card-title">${
              nuance
                ? `${debut.nom} 2026: ${fmtInt(debut.a26)} إعارة مقابل ${fmtInt(debut.a25)} في 2025. ثم ${suite.nom}: ${fmtInt(suite.a26)} مقابل ${fmtInt(suite.a25)}`
                : `${debut.nom} 2026: ${fmtInt(debut.a26)} إعارة مقابل ${fmtInt(debut.a25)} في 2025`
            }</h2>
            <p class="card-sub">خط لكل سنة، من يناير (يمين) إلى ديسمبر.</p>
            <div class="chart-wrap">${buildYearlyLinesSvg(pmSorted)}</div>
          </div>

          <div class="card">
            <h2 class="card-title">${esc(bestDay.jour_ar)} أنشط الأيام (${fmtDec(bestDay.moyenne_par_jour_avec_pret, 2)} إعارة)، يليه ${esc(secondDay.jour_ar)} (${fmtDec(secondDay.moyenne_par_jour_avec_pret, 2)}): هنا نحتاج متطوعين أكثر</h2>
            <p class="card-sub">متوسط الإعارات في الأيام التي سُجلت فيها إعارة واحدة على الأقل.</p>
            <div class="hbar-list" style="margin-top:10px">${dayBars}</div>
          </div>
        </div>

        <div class="card">
          <div class="toolbar">
            <div>
              <h2 class="card-title" style="margin:0">في ${esc(state.calYear)}، ${fmtPct(jours.length ? sansPret / jours.length : 0, 0)} من الأيام بلا أي إعارة (${fmtInt(sansPret)} من ${fmtInt(jours.length)})</h2>
              <p class="card-sub" style="margin:2px 0 0">كل مربع يوم. أنشط يوم: ${esc(maxJour.jour_ar)} ${fmtDateAr(maxJour.date)} بـ ${compte(maxJour.prets, N.iara)}.</p>
            </div>
            <div class="seg-group">
              ${annees.map((y) => `<button type="button" class="seg-btn${state.calYear === y ? " active" : ""}" aria-pressed="${state.calYear === y}" data-cal-year="${y}">${y}</button>`).join("")}
            </div>
          </div>
          <div class="chart-wrap">${buildCalendarSvg(state.calYear)}</div>
          <div class="legend-row"><span>إعارات في اليوم:</span>${legendeSequentielle(Math.max(...state.data.prets_jour.map((r) => num(r.prets)), 1))}</div>
        </div>

        <div class="card">
          <h2 class="card-title">كثير من الكتب يعود بعد 7 أو 14 يوما بالضبط، لكن ${fmtPct(dureesTot ? durGt30 / dureesTot : 0, 1)} تتجاوز الشهر</h2>
          <p class="card-sub">${compte(dureesTot, N.iara)} معروفة المدة. ${compte(dur91Count, N.iara)} دامت 91 يوما أو أكثر، وهي مجموعة في العمود الأخير.</p>
          <div class="chart-wrap">${buildDurationsSvg()}</div>
          <div class="hbar-list" style="margin-top:14px">${tranchesHtml}</div>
        </div>
      </div>
    `;
  }

  /* -------------------- Page 5: الرفوف -------------------- */
  function renderRayons() {
    const garde = (cat) => (!state.categorie || cat === state.categorie) && (!state.famille || state.meta.famByCat[cat] === state.famille);
    const tous = state.data.multiples;
    const exAll = tous.filter((r) => garde(r.categorie_ar));
    const exShown = state.showAllEx ? exAll : exAll.slice(0, 15);
    const maxEx = Math.max(...exAll.map((r) => r.cotes.length), 1);

    const exBars = exShown
      .map((r, i) => {
        const n = r.cotes.length;
        const tip = `<strong>${esc(r.titre)}</strong><br>${esc(r.auteur)} · ${esc(r.categorie_ar)}<br>أرقام التصنيف: ${lri(esc(r.cotes.join(" · ")))}`;
        const cotes = n <= 4 ? r.cotes.join(" · ") : `${r.cotes[0]} … ${r.cotes[n - 1]}`;
        return `<div class="hbar-row large-label no-click" data-tip="${esc(tip)}">
          <div class="hbar-label">${esc(r.titre)}${r.volume ? ` (${esc(r.volume)})` : ""}<span class="hbar-sub">${lri(esc(cotes))}</span></div>
          <div class="hbar-track"><div class="hbar-fill" style="width:${((n / maxEx) * 100).toFixed(1)}%;background:${i === 0 ? "#284a5d" : "#bfd7e3"}"></div></div>
          <div class="hbar-val">${fmtInt(n)}</div>
        </div>`;
      })
      .join("");

    const dist = state.data.exemplaires_distribution;
    const totalTitres = dist.reduce((s, d) => s + num(d.titres), 0);
    const maxDist = Math.max(...dist.map((d) => num(d.titres)), 1);
    const distLbl = { 1: "نسخة واحدة", 2: "نسختان", 3: "3 نسخ", 4: "4 نسخ", "5 et plus": "5 نسخ أو أكثر" };
    const distBars = dist
      .map((d, i) => `<div class="hbar-row no-click">
          <div class="hbar-label">${esc(distLbl[d.exemplaires] || d.exemplaires)}</div>
          <div class="hbar-track"><div class="hbar-fill" style="width:${((num(d.titres) / maxDist) * 100).toFixed(1)}%;background:${i === 0 ? "#284a5d" : "#bfd7e3"}"></div></div>
          <div class="hbar-val">${fmtInt(d.titres)}</div>
        </div>`)
      .join("");

    const incompletes = state.data.series.filter((s) => s.complete === "False");
    const reliees = incompletes.filter(volumeDouble);
    const seriesCats = [...new Set(incompletes.map((s) => s.categorie_ar))];
    const choixCat = state.seriesCat && seriesCats.includes(state.seriesCat) ? state.seriesCat : "";
    const seriesRows = incompletes
      .filter((s) => garde(s.categorie_ar) && (!choixCat || s.categorie_ar === choixCat))
      .sort((a, b) => Boolean(volumeDouble(a)) - Boolean(volumeDouble(b)) || num(b.nb_manquants) - num(a.nb_manquants));

    const seriesTable = seriesRows
      .map((s) => {
        const double = volumeDouble(s);
        const presents = new Set(String(s.volumes_presents || "").split(/\s+/).filter(Boolean).map(Number));
        if (double) double.forEach((v) => presents.add(v));
        let boxes = "";
        for (let i = 1; i <= Math.min(num(s.dernier), 30); i++) {
          const la = presents.has(i);
          const etat = la ? "present" : double ? "doute" : "missing";
          boxes += `<span class="vol-box ${etat}" title="الجزء ${i}: ${la ? "موجود" : double ? "يجب التحقق" : "ناقص"}">${i}</span>`;
        }
        return `<tr>
          <td data-label="السلسلة"><strong>${esc(s.titre_oeuvre)}</strong><div class="sous-texte">${esc(s.auteur)}</div></td>
          <td data-label="القسم">${esc(s.categorie_ar)}</td>
          <td data-label="الأجزاء"><div class="vol-grid">${boxes}</div></td>
          <td data-label="الحالة">${
            double
              ? `<span class="tag">تحقق: جزآن في مجلد واحد (${lri(double.join("–"))})</span>`
              : `<span class="tag alert">${compte(s.nb_manquants, ["جزء ناقص", "جزآن ناقصان", "أجزاء ناقصة", "جزءا ناقصا", "جزء ناقص"])}</span>`
          }</td>
        </tr>`;
      })
      .join("");

    const top = tous[0];
    const pire = incompletes.filter((s) => !volumeDouble(s)).sort((a, b) => num(b.nb_manquants) - num(a.nb_manquants))[0];

    return `
      <div class="page-head">
        <h1>${compte(incompletes.length, N.silsila)} ناقصة نبحث عن أجزائها${top ? `، و«${esc(top.titre)}» وحده في ${compte(top.cotes.length, N.nuskha)}` : ""}</h1>
        <p>ماذا نسحب من الرفوف، وماذا نطلب في حملات التبرع؟</p>
      </div>

      <div class="stack">
        <div class="grid-2">
          <div class="card">
            <div class="toolbar">
              <div>
                <h2 class="card-title" style="margin:0">${top ? `«${esc(top.titre)}» ${top.cotes.length >= 2 * ((tous[1] || { cotes: [] }).cotes.length || 1) * 0.9 ? "بضعف نسخ العنوان الذي يليه تقريبا" : "الأكثر تكرارا"}، من بين ${compte(tous.length, N.unwan)} في 3 نسخ أو أكثر` : "لا عنوان في 3 نسخ أو أكثر"}</h2>
                <p class="card-sub" style="margin:2px 0 0">عدد النسخ، وتحت كل عنوان أرقام تصنيفه.</p>
              </div>
              ${exAll.length > 15 ? `<button type="button" class="btn secondary small" id="toggleExBtn">${state.showAllEx ? "أول 15 فقط" : `عرض الكل (${fmtInt(exAll.length)})`}</button>` : ""}
            </div>
            <div class="hbar-list">${exBars || `<p class="sous-texte">لا نتائج لهذا الاختيار.</p>`}</div>
          </div>

          <div class="stack">
            <div class="card">
              <h2 class="card-title">${fmtPct(totalTitres ? num(dist[0].titres) / totalTitres : 0, 0)} من العناوين في نسخة واحدة: التكرار استثناء</h2>
              <p class="card-sub">عدد العناوين (وكل جزء من سلسلة يُعد عنوانا) حسب عدد نسخها.</p>
              <div class="hbar-list">${distBars}</div>
            </div>
            <div class="note-box">
              <strong>قبل سحب نسخة أو طلب جزء</strong>
              <p>لا نعرف الإعارات حسب العنوان: كثرة النسخ لا تعني أنها غير مطلوبة. اسأل المتطوعين أولا.</p>
              ${reliees.length ? `<p>${compte(reliees.length, N.silsila)} من ${fmtInt(incompletes.length)} قد لا تكون ناقصة: عنوانها ينتهي بمثل «${lri("3 ـ 4")}»، أي جزآن في مجلد واحد. وضعناها في آخر الجدول للتحقق منها على الرف.</p>` : ""}
            </div>
          </div>
        </div>

        <div class="card">
          <div class="toolbar">
            <div>
              <h2 class="card-title" style="margin:0">${pire ? `«${esc(pire.titre_oeuvre)}» أكثر السلاسل نقصا: ${compte(pire.nb_manquants, N.juz)} من ${fmtInt(pire.dernier)}` : "لا سلاسل ناقصة"}</h2>
              <p class="card-sub" style="margin:2px 0 0"><span class="vol-box present">1</span> موجود <span class="vol-box missing">2</span> ناقص، نطلبه <span class="vol-box doute">3</span> نتحقق منه. ${compte(seriesRows.length, N.silsila)} من أصل ${fmtInt(state.data.series.length)} في الفهرس.</p>
            </div>
            <select id="seriesCatSel" class="choix" aria-label="تصفية السلاسل حسب القسم">
              <option value="">كل الأقسام</option>
              ${seriesCats.map((c) => `<option value="${esc(c)}"${choixCat === c ? " selected" : ""}>${esc(c)}</option>`).join("")}
            </select>
          </div>
          <div class="table-wrap">
            <table class="empilable">
              <thead><tr><th>السلسلة والمؤلف</th><th>القسم</th><th>الأجزاء</th><th>الحالة</th></tr></thead>
              <tbody>${seriesTable || `<tr><td colspan="4" class="vide">لا سلاسل ناقصة لهذا الاختيار.</td></tr>`}</tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  }

  /* -------------------- Page 6: الفهرس -------------------- */
  // Chaque mot tapé doit se retrouver dans la fiche, dans n'importe quel ordre.
  function filterCatalogue() {
    const brutTitre = versLatin(state.titreQuery).trim().toLowerCase();
    const brutAuteur = versLatin(state.auteurQuery).trim();
    const qTitre = normaliser(brutTitre);
    const qAuteur = normaliser(brutAuteur);
    const mots = (q) => q.split(" ").filter(Boolean);
    const estCote = /^\d+\.\d*(-b)?$/.test(brutTitre);
    const base = state.data.catalogue.filter(
      (r) =>
        (!state.famille || r.famille_ar === state.famille) &&
        (!state.categorie || r.categorie_ar === state.categorie) &&
        (!state.langue || r.langue_ar === state.langue) &&
        (!qAuteur || mots(qAuteur).every((m) => r._auteur.includes(m)))
    );
    if (!qTitre) return { lignes: base, elargi: false };

    let elargi = false;
    let lignes;
    if (estCote) lignes = base.filter((r) => r.book_id.startsWith(brutTitre));
    else {
      lignes = base.filter((r) => mots(qTitre).every((m) => r._titre.includes(m)));
      if (!lignes.length) {
        // Rien dans les titres : on cherche aussi dans l'auteur (« الايام طه حسين » tapé dans un seul champ)
        lignes = base.filter((r) => mots(qTitre).every((m) => r._tout.includes(m)));
        elargi = lignes.length > 0;
      }
    }
    const rang = (r) =>
      r.book_id === brutTitre || r._titre === qTitre ? 0 : normaliser(r.titre_oeuvre) === qTitre ? 1 : r._titre.startsWith(qTitre) ? 2 : 3;
    return { lignes: lignes.map((r, i) => [rang(r), i, r]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((t) => t[2]), elargi };
  }

  function renderCatalogue() {
    const { lignes: results, elargi } = filterCatalogue();
    const pageSize = estTelephone() ? 15 : 30;
    const totalPages = Math.max(1, Math.ceil(results.length / pageSize));
    const curPage = Math.min(state.catPage, totalPages);
    const slice = results.slice((curPage - 1) * pageSize, curPage * pageSize);
    const option = (v, choisi) => `<option value="${esc(v)}"${choisi === v ? " selected" : ""}>${esc(v)}</option>`;
    const cats = state.data.categories_usage
      .filter((c) => !state.famille || c.famille_ar === state.famille)
      .map((c) => c.categorie_ar)
      .sort((a, b) => a.localeCompare(b, "ar"));
    const ouverts = state.famille || state.categorie || state.langue;

    const tableRows = slice
      .map((r) => `<tr>
          <td><span class="mono">${esc(r.book_id)}</span></td>
          <td><strong>${esc(r.title || "—")}</strong>${r.a_verifier === "True" ? ` <span class="tag alert">${esc(r.motif_ar)}</span>` : ""}</td>
          <td>${esc(r.auteur_reference || "غير مذكور")}</td>
          <td><span class="tag bleu">${esc(r.categorie_ar)}</span></td>
          <td>${esc(r.langue_ar)}</td>
          <td>${fmtInt(r.exemplaires_du_titre)}</td>
        </tr>`)
      .join("");

    const mobileCards = slice
      .map((r) => `<div class="book-card">
          <div class="book-card-head">
            <div class="book-card-title">${esc(r.title || "—")}</div>
            <span class="cote">${esc(r.book_id)}</span>
          </div>
          <div>${esc(r.auteur_reference || "المؤلف غير مذكور")}</div>
          <div class="book-card-meta">
            <span class="tag bleu">${esc(r.categorie_ar)}</span>
            <span>${compte(r.exemplaires_du_titre, N.nuskha)}</span>
            ${r.a_verifier === "True" ? `<span class="tag alert">${esc(r.motif_ar)}</span>` : ""}
          </div>
        </div>`)
      .join("");
    const vide = "لا كتاب يطابق هذا البحث. جرّب كلمة واحدة من العنوان، أو امسح الفلاتر.";

    return `
      <div class="page-head">
        <h1>ابحث عن كتاب: بلا همزات ولا تشكيل، أو برقم التصنيف</h1>
        <p>جرّب مثلا «اجاثا كريستى» في المؤلف، أو «الايام» أو «840.10» في العنوان.</p>
      </div>

      <div class="stack">
        <form class="card" id="catSearchForm">
          <div class="search-panel">
            <div class="field">
              <label for="qTitre">العنوان أو رقم التصنيف</label>
              <input id="qTitre" type="search" enterkeyhint="search" value="${esc(state.titreQuery)}" placeholder="الايام">
            </div>
            <div class="field">
              <label for="qAuteur">المؤلف</label>
              <input id="qAuteur" type="search" enterkeyhint="search" value="${esc(state.auteurQuery)}" placeholder="طه حسين">
            </div>
            <details class="filtres"${ouverts || !estTelephone() ? " open" : ""}>
              <summary>الفلاتر: العائلة، القسم، اللغة</summary>
              <div class="filtres-champs">
                <div class="field">
                  <label for="qFam">العائلة</label>
                  <select id="qFam"><option value="">كل العائلات</option>${state.data.familles.map((f) => option(f.famille_ar, state.famille)).join("")}</select>
                </div>
                <div class="field">
                  <label for="qCat">القسم</label>
                  <select id="qCat"><option value="">كل الأقسام</option>${cats.map((c) => option(c, state.categorie)).join("")}</select>
                </div>
                <div class="field">
                  <label for="qLang">اللغة</label>
                  <select id="qLang"><option value="">كل اللغات</option>${state.data.langues.map((l) => option(l.langue_ar, state.langue)).join("")}</select>
                </div>
              </div>
            </details>
            <button type="submit" class="btn btn-recherche">بحث</button>
          </div>
        </form>

        <div class="toolbar resultats" id="resultats">
          <div aria-live="polite"><strong>${results.length ? compte(results.length, N.nuskha) : "لا نتائج"}</strong>${results.length === state.data.catalogue.length ? " في الفهرس" : results.length ? " تطابق البحث" : ""}${
      elargi ? " <span class=\"sous-texte\">(بحثنا في العنوان والمؤلف معا)</span>" : ""
    }</div>
          <button type="button" class="link-btn" id="resetCatSearch">مسح البحث</button>
        </div>

        <div class="desktop-table table-wrap">
          <table>
            <thead><tr><th>رقم التصنيف</th><th>العنوان</th><th>المؤلف</th><th>القسم</th><th>اللغة</th><th>نسخ العنوان</th></tr></thead>
            <tbody>${tableRows || `<tr><td colspan="6" class="vide">${vide}</td></tr>`}</tbody>
          </table>
        </div>

        <div class="mobile-cards">${mobileCards || `<div class="card vide">${vide}</div>`}</div>

        ${
          totalPages > 1
            ? `<div class="pagination">
                <button type="button" class="btn secondary small" id="prevCatPage"${curPage <= 1 ? " disabled" : ""}>السابق</button>
                <span>صفحة ${fmtInt(curPage)} من ${fmtInt(totalPages)}</span>
                <button type="button" class="btn secondary small" id="nextCatPage"${curPage >= totalPages ? " disabled" : ""}>التالي</button>
              </div>`
            : ""
        }
      </div>
    `;
  }

  /* -------------------- Page 7: الجودة -------------------- */
  function exportAnomaliesCsv(rows) {
    const header = ["id_unique", "categorie_ar", "motif_ar", "author", "title"];
    const escCsv = (v) => {
      const s = String(v === null || v === undefined ? "" : v);
      return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    const lines = [header.join(",")].concat(
      rows.map((r) => header.map((k) => escCsv(r[k])).join(","))
    );
    const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "fiches_a_verifier_iqraama3i.csv";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function renderQualite() {
    const { anomCounts, topMotif, cc } = state.meta;
    const totalEx = num(cc.exemplaires);
    const totalAn = state.data.anomalies.length;

    const motifEntries = Object.entries(anomCounts).sort((a, b) => b[1] - a[1]);
    const maxM = motifEntries.length ? motifEntries[0][1] : 1;
    const motifBars = motifEntries
      .map(([m, c], i) => `<div class="hbar-row${state.motif === m ? " selected" : ""}${state.motif && state.motif !== m ? " dimmed" : ""}" data-motif="${esc(m)}">
          <div class="hbar-label">${esc(m)}</div>
          <div class="hbar-track"><div class="hbar-fill" style="width:${((c / maxM) * 100).toFixed(1)}%;background:${i === 0 ? "#284a5d" : "#bfd7e3"}"></div></div>
          <div class="hbar-val">${fmtInt(c)}</div>
        </div>`)
      .join("");

    const motifCols = [
      { key: "auteur/titre décalés", ar: "المؤلف لا يطابق" },
      { key: "auteur manquant", ar: "بلا مؤلف" },
      { key: "volume dans le champ auteur", ar: "جزء في خانة المؤلف" },
      { key: "cote en double", ar: "رقم مكرر" },
      { key: "titre manquant", ar: "بلا عنوان" },
    ];
    let hmRows = state.data.anomalies_par_categorie.map((r) => ({ ...r, _sum: motifCols.reduce((s, col) => s + num(r[col.key]), 0) }));
    const touchees = hmRows.filter((r) => r._sum > 0).length;
    if (!state.showAllAnomCat) hmRows = hmRows.filter((r) => r._sum > 0);
    hmRows.sort((a, b) => b._sum - a._sum);
    const maxCell = Math.max(...hmRows.flatMap((r) => motifCols.map((col) => num(r[col.key]))), 1);
    const quatre = hmRows.slice(0, 4);
    const partQuatre = totalAn ? quatre.reduce((s, r) => s + r._sum, 0) / totalAn : 0;

    const hmBody = hmRows
      .map((r) => {
        const tds = motifCols
          .map((col) => {
            const v = num(r[col.key]);
            return `<td class="hm-cell" style="background:${seqColor(v, maxCell)};color:${seqTextColor(v, maxCell)}">${v > 0 ? fmtInt(v) : ""}</td>`;
          })
          .join("");
        return `<tr data-hm-cat="${esc(r.categorie_ar)}" class="${state.anomCat === r.categorie_ar ? "selected" : ""}"><td><strong>${esc(r.categorie_ar)}</strong></td>${tds}<td><strong>${fmtInt(r._sum)}</strong></td></tr>`;
      })
      .join("");

    const fiches = fichesFiltrees();
    const journal = state.data.journal_nettoyage;
    const regles = {
      R1: ["كلمة «ضمان» مقحمة قبل «مال»", "بقايا استبدال آلي قديم: «المالية» صارت «الضمان مالية»"],
      R2: ["فراغات زائدة", "لا تغير المعنى وتمنع البحث"],
      R3: ["مؤلف وهمي", "نقاط أو شرطة مكان الاسم: تُفرغ الخانة وتوضع البطاقة للمراجعة"],
    };
    const journalRows = journal
      .map((r) => {
        const [nom, raison] = regles[String(r.regle).slice(0, 2)] || [r.regle, ""];
        return `<tr>
          <td data-label="الرقم"><span class="mono">${esc(r.book_id)}</span></td>
          <td data-label="الخانة">${esc(r.champ === "title" ? "العنوان" : r.champ === "author" ? "المؤلف" : r.champ)}</td>
          <td data-label="قبل" class="avant">${esc(r.avant)}</td>
          <td data-label="بعد"><strong>${esc(r.apres || "(خانة فارغة)")}</strong></td>
          <td data-label="لماذا">${esc(nom)}${raison ? `<div class="sous-texte">${esc(raison)}</div>` : ""}</td>
        </tr>`;
      })
      .join("");
    const actif = state.motif || state.anomCat || state.anomQuery;

    return `
      <div class="page-head">
        <h1>${compte(totalAn, N.bitaqa)} تحتاج مراجعة، أغلبها (${fmtInt(topMotif[1])}) لأن ${esc(topMotif[0])}</h1>
        <p>قائمة عمل المتطوعين: اختر قسما، صدّر القائمة، ثم صحح الملف أمام الرف.</p>
      </div>

      <div class="stack">
        ${
          state.data.inconnues.length
            ? `<div class="note-box alert-note"><strong>${compte(state.data.livresInconnus, N.nuskha)} في قسم غير معروف</strong><p>الأقسام التالية في books.csv غير موجودة في قائمة الأقسام: ${state.data.inconnues.map((c) => `«${esc(c || "فارغ")}»`).join("، ")}. صحح كتابتها ليُحسب كل كتاب في قسمه.</p></div>`
            : ""
        }
        <div class="grid-tuile">
          <div class="kpi-card is-alert">
            <div class="kpi-label">بطاقات تحتاج مراجعة</div>
            <div class="kpi-value" style="font-size:2.6rem">${fmtInt(totalAn)}</div>
            <div class="kpi-context">أي ${fmtPct(totalEx ? totalAn / totalEx : 0, 1)} من ${compte(totalEx, N.nuskha)} في الفهرس</div>
          </div>
          <div class="card">
            <h2 class="card-title">${fmtPct(totalAn ? topMotif[1] / totalAn : 0, 0)} من البطاقات لها السبب نفسه: ${esc(topMotif[0])}</h2>
            <p class="card-sub">اضغط على سبب لتصفية القائمة. لا نصححها آليا: يجب فتح الكتاب للتأكد.</p>
            <div class="hbar-list">${motifBars}</div>
          </div>
        </div>

        <div class="card">
          <div class="toolbar">
            <div>
              <h2 class="card-title" style="margin:0">أربعة أقسام تجمع ${fmtPct(partQuatre, 0)} من البطاقات: ${quatre.map((r) => esc(r.categorie_ar)).join("، ")}</h2>
              <p class="card-sub" style="margin:2px 0 0">عدد البطاقات حسب القسم والسبب. كلما كان اللون أدكن كثرت الأخطاء. اضغط على قسم لعرض بطاقاته.</p>
            </div>
            <button type="button" class="btn secondary small" id="toggleHmBtn">${state.showAllAnomCat ? `الأقسام المعنية فقط (${fmtInt(touchees)})` : `كل الأقسام (${fmtInt(state.data.anomalies_par_categorie.length)})`}</button>
          </div>
          <div class="table-wrap">
            <table class="hm-table">
              <thead><tr><th>القسم</th>${motifCols.map((c) => `<th>${esc(c.ar)}</th>`).join("")}<th>المجموع</th></tr></thead>
              <tbody>${hmBody}</tbody>
            </table>
          </div>
        </div>

        <div class="card" id="listeFiches">
          <div class="toolbar">
            <div>
              <h2 class="card-title" style="margin:0"><span id="nbFiches">${compte(fiches.length, N.bitaqa)}</span> للتصحيح${state.motif ? `: ${esc(state.motif)}` : ""}${state.anomCat ? ` في «${esc(state.anomCat)}»` : ""}</h2>
              <p class="card-sub" style="margin:2px 0 0">يحتوي الملف المصدّر على البطاقات المعروضة هنا فقط، ويُفتح مباشرة في Excel.</p>
            </div>
            <button type="button" class="btn small" id="exportAnomBtn">تصدير القائمة (CSV)</button>
          </div>
          <div class="toolbar" style="justify-content:flex-start">
            <input id="anomSearch" class="choix" type="search" aria-label="بحث في البطاقات" value="${esc(state.anomQuery)}" placeholder="رقم التصنيف أو العنوان أو المؤلف">
            <button type="button" class="link-btn" id="clearAnomFilters"${actif ? "" : " hidden"}>عرض كل البطاقات</button>
          </div>
          <div class="table-wrap defile">
            <table class="empilable">
              <thead><tr><th>الرقم</th><th>العنوان الحالي</th><th>المؤلف الحالي</th><th>القسم</th><th>السبب</th></tr></thead>
              <tbody id="corpsFiches">${lignesFiches(fiches)}</tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <h2 class="card-title">صُححت ${compte(journal.length, ["خانة واحدة", "خانتان", "خانات", "خانة", "خانة"])} آليا دون خطر، وملف المكتبة الأصلي لم يتغير</h2>
          <p class="card-sub">ما الذي تغير، ولماذا.</p>
          <div class="table-wrap">
            <table class="empilable">
              <thead><tr><th>الرقم</th><th>الخانة</th><th>قبل</th><th>بعد</th><th>لماذا</th></tr></thead>
              <tbody>${journalRows}</tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  }

  /* -------------------- Render & Events -------------------- */
  function render() {
    // On garde le focus clavier sur le même élément après le redessin
    const a = document.activeElement;
    const cle = a && a.dataset ? ["page", "cat", "fam", "motif", "calYear", "hmCat"].find((k) => a.dataset[k] !== undefined) : null;
    const focus = cle ? { cle, val: a.dataset[cle], tag: a.tagName } : a && a.id && appEl.contains(a) ? { id: a.id } : null;

    renderNav();
    renderFilterBar();
    if (!state.data) return;

    const vues = { synthese: renderSynthese, fonds: renderFonds, usage: renderUsage, temps: renderTemps, rayons: renderRayons, catalogue: renderCatalogue, qualite: renderQualite };
    appEl.innerHTML = vues[state.page]();
    document.title = `${PAGES.find((p) => p.id === state.page).label} · Dashboard Iqraa Ma3i`;
    hideTooltip();
    bindTooltips(appEl);
    bindFamilyClicks(appEl);
    bindCatClicks(appEl);

    const el = (id) => document.getElementById(id);
    const clic = (id, f) => { if (el(id)) el(id).addEventListener("click", f); };

    appEl.querySelectorAll("[data-cal-year]").forEach((btn) => {
      btn.addEventListener("click", () => setState({ calYear: btn.getAttribute("data-cal-year") }));
    });
    clic("toggleExBtn", () => setState({ showAllEx: !state.showAllEx }));
    if (el("seriesCatSel")) el("seriesCatSel").addEventListener("change", (e) => setState({ seriesCat: e.target.value }));

    if (el("catSearchForm")) {
      const lire = () => ({
        titreQuery: el("qTitre").value, auteurQuery: el("qAuteur").value,
        famille: el("qFam").value, categorie: el("qCat").value, langue: el("qLang").value, catPage: 1,
      });
      el("catSearchForm").addEventListener("submit", (e) => {
        e.preventDefault();
        if (document.activeElement) document.activeElement.blur(); // ferme le clavier du téléphone
        setState(lire());
        if (estTelephone()) el("resultats").scrollIntoView({ block: "start" });
      });
      ["qFam", "qCat", "qLang"].forEach((id) => {
        el(id).addEventListener("change", () => {
          const patch = lire();
          const r = state.data.categories_usage.find((x) => x.categorie_ar === patch.categorie);
          if (id === "qFam" && patch.famille && r && r.famille_ar !== patch.famille) patch.categorie = "";
          setState(patch);
        });
      });
    }
    clic("resetCatSearch", () => setState({ titreQuery: "", auteurQuery: "", famille: "", categorie: "", langue: "", catPage: 1 }));
    const versPage = (p) => {
      setState({ catPage: p });
      el("resultats").scrollIntoView({ block: "start" });
    };
    clic("prevCatPage", () => versPage(Math.max(1, state.catPage - 1)));
    clic("nextCatPage", () => versPage(state.catPage + 1));

    appEl.querySelectorAll("[data-motif]").forEach((b) =>
      rendreActivable(b, () => setState({ motif: state.motif === b.dataset.motif ? "" : b.dataset.motif }))
    );
    appEl.querySelectorAll("[data-hm-cat]").forEach((b) =>
      rendreActivable(b, () => {
        setState({ anomCat: state.anomCat === b.dataset.hmCat ? "" : b.dataset.hmCat });
        if (state.anomCat) el("listeFiches").scrollIntoView({ block: "start", behavior: "smooth" });
      })
    );
    clic("toggleHmBtn", () => setState({ showAllAnomCat: !state.showAllAnomCat }));
    if (el("anomSearch")) {
      // On ne redessine que la liste : le champ garde le focus et le clavier arabe n'est pas interrompu
      el("anomSearch").addEventListener("input", (e) => {
        state.anomQuery = e.target.value;
        const fiches = fichesFiltrees();
        el("corpsFiches").innerHTML = lignesFiches(fiches);
        el("nbFiches").textContent = compte(fiches.length, N.bitaqa);
        el("clearAnomFilters").hidden = !(state.anomQuery || state.motif || state.anomCat);
      });
    }
    clic("clearAnomFilters", () => setState({ motif: "", anomCat: "", anomQuery: "" }));
    clic("exportAnomBtn", () => exportAnomaliesCsv(fichesFiltrees()));

    if (focus) {
      const cible = focus.id
        ? el(focus.id)
        : [...document.querySelectorAll(focus.tag)].find((x) => x.dataset[focus.cle] === focus.val);
      if (cible) cible.focus({ preventScroll: true });
    }
  }

  /* -------------------- Bootstrap -------------------- */
  async function init() {
    document.getElementById("brandHome").addEventListener("click", () => setState({ page: "synthese" }));

    const hash = (window.location.hash || "").replace("#", "");
    if (PAGES.some((p) => p.id === hash)) state.page = hash;
    renderNav();

    try {
      const entries = await Promise.all(
        TABLES.map(async (name) => {
          const res = await fetch(`./data/${name}.csv?v=${Date.now()}`);
          if (!res.ok) throw new Error(`تعذر تحميل الملف data/${name}.csv (${res.status})`);
          const text = await res.text();
          return [name, parseCSV(text)];
        })
      );
      const data = {};
      entries.forEach(([k, v]) => { data[k] = v; });
      state.data = data;
      harmoniser(data);
      state.meta = computeMeta(data);
      // Les étiquettes des graphiques sont mesurées : il faut la police avant de dessiner
      await Promise.all(["500", "600", "700"].map((g) => document.fonts.load(`${g} 13px "IBM Plex Sans Arabic"`, "اقرأ 0"))).catch(() => {});
      footerMetaEl.textContent = `البيانات: مكتبة اقرأ معي (نواكشوط) · محدثة حتى ${state.meta.dateDonneesAr} · الترخيص: CC BY 4.0`;
      render();
      let largeurVue = window.innerWidth;
      let minuterie = 0;
      window.addEventListener("resize", () => {
        if (window.innerWidth === largeurVue) return; // le clavier du téléphone ne change que la hauteur
        largeurVue = window.innerWidth;
        clearTimeout(minuterie);
        minuterie = setTimeout(() => {
          ["qTitre:titreQuery", "qAuteur:auteurQuery"].forEach((p) => {
            const [id, cle] = p.split(":");
            if (document.getElementById(id)) state[cle] = document.getElementById(id).value;
          });
          render();
        }, 150);
      });
      window.addEventListener("hashchange", () => {
        const p = window.location.hash.slice(1);
        if (p !== state.page && PAGES.some((x) => x.id === p)) setState({ page: p });
      });
    } catch (err) {
      appEl.innerHTML = `<div class="card note-box alert-note">
        <h2 class="card-title" style="color:#b91c1c">تعذر قراءة ملفات البيانات المحلية</h2>
        <p>${esc(err.message)}</p>
        <p>إذا فتحت الملف مباشرة عبر <span class="mono">file://</span> فإن المتصفح يمنع قراءة CSV. شغّل خادما محليا داخل المجلد <span class="mono">site/</span> عبر:</p>
        <p><span class="mono">python3 -m http.server 8000</span> ثم افتح <span class="mono">http://localhost:8000</span></p>
      </div>`;
    }
  }

  init();
})();
