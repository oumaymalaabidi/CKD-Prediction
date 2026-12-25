"use strict";

/* Configuration de l'interface — le contrat API reste défini par app.py et /features */
const GROUPES = [
  { titre: "Informations générales", noms: ["age", "bp"] },
  { titre: "Analyses d'urine", noms: ["sg", "al", "su", "rbc", "pc", "pcc", "ba"] },
  { titre: "Analyses de sang", noms: ["bgr", "bu", "sc", "sod", "pot", "hemo", "pcv", "wbcc", "rbcc"] },
  { titre: "Antécédents et symptômes", noms: ["htn", "dm", "cad", "appet", "pe", "ane"] }
];
const MIN_RENSEIGNEES = 5; // affichage uniquement ; la validation est faite par /predict

const EXEMPLES = {
  sain: {
    age: 40, bp: 80, sg: 1.025, al: 0, su: 0, rbc: "normal", pc: "normal",
    pcc: "notpresent", ba: "notpresent", bgr: 100, bu: 30, sc: 0.9, sod: 140,
    pot: 4.5, hemo: 15, wbcc: 7000, rbcc: 5.5, htn: "no", dm: "no", cad: "no",
    appet: "good", pe: "no", ane: "no"
  },
  malade: {
    age: 48, bp: 70, sg: 1.005, al: 4, su: 0, rbc: "normal", pc: "abnormal",
    pcc: "present", ba: "notpresent", bgr: 117, bu: 56, sc: 3.8, sod: 111,
    pot: 2.5, hemo: 11.2, wbcc: 6700, rbcc: 3.9, htn: "yes", dm: "no", cad: "no",
    appet: "poor", pe: "yes", ane: "yes"
  }
};

const ICONS = {
  pulse: "M3 12h4l3-7 4 14 3-7h4",
  check: "M20 6 9 17l-5-5",
  alert: "M12 9v4M12 17h.01M10.3 3.9 2.4 17.5A2 2 0 0 0 4.1 20.5h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z",
  chart: "M3 3v18h18M7 15l4-4 3 3 5-6",
  clipboard: "M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 5a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2M9 5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2",
  chip: "M12 3v3M12 18v3M3 12h3M18 12h3M8 8h8v8H8z"
};

const SVG_NS = "http://www.w3.org/2000/svg";

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

function icon(name, className) {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  if (className) svg.setAttribute("class", className);
  const path = document.createElementNS(SVG_NS, "path");
  path.setAttribute("d", ICONS[name] || ICONS.chip);
  svg.appendChild(path);
  return svg;
}

function formatNombre(x) {
  const n = Number(x);
  return Number.isFinite(n) ? String(Number(n.toPrecision(4))) : "—";
}

const form = document.getElementById("formulaire");
const zoneErreur = document.getElementById("erreur");
const erreurTitre = document.getElementById("erreur-titre");
const erreurDetails = document.getElementById("erreur-details");
const zoneResultat = document.getElementById("resultat");
const resultatContenu = document.getElementById("resultat-contenu");
const resultatEtat = document.getElementById("resultat-etat");
const btnPredire = document.getElementById("btn-predire");
const completenessCount = document.getElementById("completeness-count");
const completenessBar = document.getElementById("completeness-bar");
const completenessFoot = document.getElementById("completeness-foot");
const kpiVariables = document.getElementById("kpi-variables");
const headMeta = document.getElementById("head-meta");
const footerMeta = document.getElementById("footer-meta");
const statusDot = document.getElementById("status-dot");
const statusText = document.getElementById("status-text");
const sidebar = document.getElementById("sidebar");
const backdrop = document.getElementById("backdrop");
const menuToggle = document.getElementById("menu-toggle");
const navLinks = Array.from(document.querySelectorAll("[data-nav]"));
const btnReferentiel = document.getElementById("btn-referentiel");
const referentielContenu = document.getElementById("referentiel-contenu");
const refRecherche = document.getElementById("ref-recherche");
const refTbody = document.getElementById("ref-tbody");
const refCompteur = document.getElementById("ref-compteur");

let variables = [];
let groupesDom = [];
let lignesReferentiel = [];
const champs = new Map();

/* ---------- Formulaire dynamique ---------- */

function creerChamp(v) {
  const div = el("div", "field");
  const label = el("label", "field-label");
  label.htmlFor = v.name;
  label.append(document.createTextNode(v.label));
  if (v.unit) label.append(el("span", "field-unit", `(${v.unit})`));

  let champ;
  if (v.type === "cat") {
    champ = el("select");
    const vide = el("option", "", "— non renseigné —");
    vide.value = "";
    champ.append(vide);
    (v.options || []).forEach(o => {
      const option = el("option", "", o.label);
      option.value = o.value;
      champ.append(option);
    });
  } else {
    champ = el("input");
    champ.type = "number";
    champ.step = "any";
    champ.inputMode = "decimal";
    champ.placeholder = `ex. ${formatNombre(v.median)}`;
  }
  champ.id = v.name;
  champ.name = v.name;
  champs.set(v.name, champ);

  const hint = v.type === "num"
    ? `Plage d'entraînement : ${formatNombre(v.min)} – ${formatNombre(v.max)}${v.unit ? " " + v.unit : ""}`
    : "Sélection facultative";
  div.append(label, champ, el("span", "field-hint", hint));
  return div;
}

function construireFormulaire() {
  form.replaceChildren();
  champs.clear();
  groupesDom = [];

  const connues = new Set(variables.map(v => v.name));
  const dejaPlacees = new Set();
  const groupes = GROUPES.map(g => ({
    titre: g.titre,
    noms: g.noms.filter(n => connues.has(n))
  }));
  groupes.forEach(g => g.noms.forEach(n => dejaPlacees.add(n)));
  const autres = variables.map(v => v.name).filter(n => !dejaPlacees.has(n));
  if (autres.length) groupes.push({ titre: "Autres variables", noms: autres });

  let numero = 1;
  for (const g of groupes) {
    if (!g.noms.length) continue;
    const index = numero++;
    const section = el("section", "form-group");
    section.setAttribute("role", "group");
    section.setAttribute("aria-labelledby", `groupe-titre-${index}`);
    const titre = el("h3", "group-legend");
    titre.id = `groupe-titre-${index}`;
    const compteur = el("span", "group-count", `0 / ${g.noms.length}`);
    titre.append(
      el("span", "group-num", String(index).padStart(2, "0")),
      el("span", "group-title", g.titre),
      compteur
    );

    const grille = el("div", "field-grid");
    g.noms.forEach(n => grille.append(creerChamp(variables.find(v => v.name === n))));
    section.append(titre, grille);
    form.append(section);
    groupesDom.push({ noms: g.noms, compteur });
  }
  mettreAJourCompletude();
}

function lireFormulaire() {
  const donnees = {};
  variables.forEach(v => {
    const valeur = champs.get(v.name).value.trim();
    donnees[v.name] = valeur === "" ? null : (v.type === "num" ? Number(valeur) : valeur);
  });
  return donnees;
}

function mettreAJourCompletude() {
  const total = variables.length;
  let renseignees = 0;
  champs.forEach((champ, nom) => {
    const plein = champ.value.trim() !== "";
    if (plein) renseignees += 1;
    champ.closest(".field").classList.toggle("is-filled", plein);
  });

  completenessCount.textContent = `${renseignees} / ${total}`;
  completenessBar.style.width = total ? `${(renseignees / total) * 100}%` : "0%";
  const pret = renseignees >= MIN_RENSEIGNEES;
  completenessBar.classList.toggle("is-ready", pret);
  completenessFoot.classList.toggle("is-ready", pret);
  completenessFoot.textContent = pret
    ? `Minimum atteint (${MIN_RENSEIGNEES} requis) — prêt pour la prédiction`
    : `Minimum requis : ${MIN_RENSEIGNEES} paramètres (${MIN_RENSEIGNEES - renseignees} restants)`;

  groupesDom.forEach(g => {
    const n = g.noms.filter(nom => champs.get(nom).value.trim() !== "").length;
    g.compteur.textContent = `${n} / ${g.noms.length}`;
  });
}

function remplir(valeurs) {
  variables.forEach(v => {
    const valeur = Object.prototype.hasOwnProperty.call(valeurs, v.name) ? valeurs[v.name] : "";
    champs.get(v.name).value = valeur === null || valeur === undefined ? "" : String(valeur);
  });
  effacerErreur();
  reinitialiserResultat();
  mettreAJourCompletude();
}

/* ---------- Messages d'erreur ---------- */

function effacerErreur() {
  zoneErreur.hidden = true;
  erreurTitre.textContent = "";
  erreurDetails.replaceChildren();
}

function afficherErreur(titre, details) {
  erreurTitre.textContent = titre;
  erreurDetails.replaceChildren();
  (details || []).forEach(d => erreurDetails.append(el("li", "", d)));
  zoneErreur.hidden = false;
}

/* ---------- Résultat ---------- */

function reinitialiserResultat() {
  resultatEtat.className = "badge badge-neutral";
  resultatEtat.textContent = "En attente";
  const vide = el("div", "empty-state");
  const icone = el("div", "empty-icon");
  icone.append(icon("chart"));
  vide.append(
    icone,
    el("h3", "", "Aucune analyse pour le moment"),
    el("p", "", "Renseignez au moins cinq paramètres puis lancez la prédiction pour afficher le score du modèle.")
  );
  const etapes = el("ul", "empty-steps");
  [["1", "Saisissez les résultats disponibles (ou chargez un exemple)"],
   ["2", "Lancez la prédiction"],
   ["3", "Consultez la probabilité et les avertissements"]].forEach(([n, texte]) => {
    const li = el("li");
    li.append(el("span", "step-num", n), el("span", "", texte));
    etapes.append(li);
  });
  vide.append(etapes);
  resultatContenu.replaceChildren(vide);
}

function afficherChargement() {
  resultatEtat.className = "badge badge-teal";
  resultatEtat.textContent = "Calcul en cours";
  const bloc = el("div", "loading-state");
  bloc.append(el("div", "loading-ring"), el("p", "", "Analyse des paramètres cliniques…"));
  resultatContenu.replaceChildren(bloc);
}

function creerDetail(titre, entrees, classeDetail) {
  const item = el("details", "detail-item");
  const summary = el("summary");
  summary.append(el("span", "", titre), el("span", "detail-count", String(entrees.length)));
  const corps = el("div", classeDetail ? `detail-body ${classeDetail}` : "detail-body");
  const liste = el("ul");
  entrees.forEach(t => liste.append(el("li", "", t)));
  corps.append(liste);
  item.append(summary, corps);
  return item;
}

function afficherResultat(d) {
  const malade = d.prediction === "ckd";
  const probabilite = Number(d.probabilite_ckd);
  const pct = (probabilite * 100).toFixed(1);

  resultatEtat.className = malade ? "badge badge-rose" : "badge badge-green";
  resultatEtat.textContent = "Analyse terminée";

  const frag = document.createDocumentFragment();

  const verdict = el("div", malade ? "verdict is-ckd" : "verdict is-notckd");
  const head = el("div", "verdict-head");
  const verIcon = el("div", "verdict-icon");
  verIcon.append(icon(malade ? "alert" : "check"));
  head.append(verIcon, el("h3", "", malade ? "Maladie rénale chronique probable" : "Pas de maladie rénale chronique détectée"));
  verdict.append(
    head,
    el("p", "", malade
      ? "Le score du modèle atteint ou dépasse le seuil de décision de 50 %."
      : "Le score du modèle reste sous le seuil de décision de 50 %.")
  );
  frag.append(verdict);

  // Jauge circulaire : P(ckd)
  const rayon = 44;
  const circonference = 2 * Math.PI * rayon;
  const jaugeWrap = el("div", "gauge-wrap");
  const jauge = el("div", "gauge");
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 104 104");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", `Probabilité de maladie rénale chronique : ${pct} %`);
  const track = document.createElementNS(SVG_NS, "circle");
  track.setAttribute("class", "gauge-track");
  track.setAttribute("cx", "52"); track.setAttribute("cy", "52"); track.setAttribute("r", String(rayon));
  const arc = document.createElementNS(SVG_NS, "circle");
  arc.setAttribute("class", `gauge-value ${malade ? "is-ckd" : "is-notckd"}`);
  arc.setAttribute("cx", "52"); arc.setAttribute("cy", "52"); arc.setAttribute("r", String(rayon));
  arc.setAttribute("stroke-dasharray", circonference.toFixed(2));
  arc.setAttribute("stroke-dashoffset", circonference.toFixed(2));
  svg.append(track, arc);
  const centre = el("div", "gauge-center");
  centre.append(el("span", "gauge-pct", `${pct} %`), el("span", "gauge-caption", "P(ckd)"));
  jauge.append(svg, centre);

  const info = el("div", "gauge-info");
  let niveau, classeNiveau;
  if (probabilite >= 0.5) { niveau = "Risque élevé selon le modèle"; classeNiveau = "badge-rose"; }
  else if (probabilite >= 0.2) { niveau = "Risque modéré selon le modèle"; classeNiveau = "badge-amber"; }
  else { niveau = "Risque faible selon le modèle"; classeNiveau = "badge-green"; }
  info.append(
    el("strong", "", "Probabilité estimée de CKD"),
    el("span", `badge ${classeNiveau}`, niveau),
    el("p", "threshold", "Seuil de classification : 50 % · indication statistique, non diagnostique.")
  );
  jaugeWrap.append(jauge, info);
  frag.append(jaugeWrap);

  const libelles = new Map(variables.map(v => [v.name, v.label]));
  const details = el("div", "result-details");
  const manquantes = d.valeurs_manquantes || [];
  if (manquantes.length) {
    details.append(creerDetail("Valeurs manquantes imputées",
      manquantes.map(n => `${libelles.get(n) || n} (${n})`)));
  }
  const avertissements = d.avertissements || [];
  if (avertissements.length) {
    details.append(creerDetail("Avertissements", avertissements, "detail-warn"));
  }
  const ignorees = d.variables_ignorees || [];
  if (ignorees.length) {
    details.append(creerDetail("Variables ignorées", ignorees.map(n => `${libelles.get(n) || n} (${n})`)));
  }
  frag.append(details);
  frag.append(el("p", "result-note", d.note || "Outil pédagogique : ne remplace pas un avis médical."));

  resultatContenu.replaceChildren(frag);
  requestAnimationFrame(() => {
    arc.setAttribute("stroke-dashoffset", (circonference * (1 - Math.max(0, Math.min(1, probabilite)))).toFixed(2));
  });

  const reduit = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  resultatContenu.scrollIntoView({ behavior: reduit ? "auto" : "smooth", block: "nearest" });
}

async function predire() {
  effacerErreur();
  afficherChargement();
  const label = btnPredire.querySelector(".btn-label");
  btnPredire.disabled = true;
  if (label) label.textContent = "Analyse en cours…";
  try {
    const rep = await fetch("/predict", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(lireFormulaire())
    });
    const data = await rep.json().catch(() => ({}));
    if (!rep.ok) {
      afficherErreur(data.erreur || `Erreur de l'API (HTTP ${rep.status})`, data.details || []);
      reinitialiserResultat();
      return;
    }
    afficherResultat(data);
  } catch (e) {
    afficherErreur("Impossible de joindre l'API",
      ["Vérifiez que le serveur Flask est lancé (python app.py)."]);
    reinitialiserResultat();
  } finally {
    btnPredire.disabled = false;
    if (label) label.textContent = "Lancer la prédiction";
  }
}

/* ---------- Référentiel ---------- */

function construireReferentiel() {
  refTbody.replaceChildren();
  lignesReferentiel = [];
  variables.forEach(v => {
    const tr = el("tr");
    const tdType = el("td");
    tdType.append(el("span", v.type === "cat" ? "type-pill is-cat" : "type-pill",
      v.type === "cat" ? "Catégorielle" : "Numérique"));
    tr.append(
      el("td", "ref-code", v.name),
      el("td", "", v.label),
      tdType,
      el("td", "", v.type === "cat"
        ? (v.options || []).map(o => o.label).join(" · ")
        : (v.unit || "—")),
      el("td", "", v.type === "num"
        ? `${formatNombre(v.min)} – ${formatNombre(v.max)} (méd. ${formatNombre(v.median)})`
        : "—")
    );
    refTbody.append(tr);
    lignesReferentiel.push({ node: tr, texte: `${v.name} ${v.label} ${v.unit || ""}`.toLowerCase() });
  });
  filtrerReferentiel();
}

function filtrerReferentiel() {
  const q = refRecherche.value.trim().toLowerCase();
  let visibles = 0;
  lignesReferentiel.forEach(l => {
    const ok = !q || l.texte.includes(q);
    l.node.hidden = !ok;
    if (ok) visibles += 1;
  });
  refCompteur.textContent = `${visibles} / ${variables.length} variables`;
  const vide = refTbody.querySelector(".ref-empty");
  if (!visibles && !vide) {
    const tr = el("tr", "ref-empty");
    const td = el("td", "", "Aucune variable ne correspond à cette recherche.");
    td.colSpan = 5;
    tr.append(td);
    refTbody.append(tr);
  } else if (visibles && vide) {
    vide.remove();
  }
}

/* ---------- Navigation & état API ---------- */

function fermerMenu() {
  sidebar.classList.remove("is-open");
  backdrop.classList.remove("is-open");
  menuToggle.setAttribute("aria-expanded", "false");
}

async function chargerSante() {
  try {
    const rep = await fetch("/health");
    if (!rep.ok) throw new Error("health");
    const etat = await rep.json();
    statusDot.className = "status-dot is-ok";
    statusText.textContent = `API opérationnelle · ${etat.n_variables} variables`;
  } catch (e) {
    statusDot.className = "status-dot is-ko";
    statusText.textContent = "API injoignable";
  }
}

async function initialiser() {
  try {
    const rep = await fetch("/features");
    if (!rep.ok) throw new Error("features");
    const meta = await rep.json();
    variables = Array.isArray(meta.features) ? meta.features : [];
    construireFormulaire();
    construireReferentiel();
    reinitialiserResultat();

    kpiVariables.textContent = String(variables.length);
    [["variables attendues"], [`≥ ${MIN_RENSEIGNEES} requis`], ["seuil 50 %"]].forEach(([texte]) => {
      const chip = el("span", "head-chip");
      chip.append(icon("chip"), el("span", "", texte));
      headMeta.append(chip);
    });
    if (meta.sklearn_version) {
      footerMeta.textContent = `Outil pédagogique · scikit-learn ${meta.sklearn_version} · Ne remplace pas un avis médical`;
    }
  } catch (e) {
    afficherErreur("Impossible de charger la description des variables",
      ["Vérifiez que le serveur Flask est lancé (python app.py)."]);
  }
  chargerSante();
}

/* ---------- Événements ---------- */

form.addEventListener("input", mettreAJourCompletude);
form.addEventListener("change", mettreAJourCompletude);

btnPredire.addEventListener("click", predire);
document.getElementById("btn-exemple-sain").addEventListener("click", () => remplir(EXEMPLES.sain));
document.getElementById("btn-exemple-malade").addEventListener("click", () => remplir(EXEMPLES.malade));
document.getElementById("btn-vider").addEventListener("click", () => remplir({}));

btnReferentiel.addEventListener("click", () => {
  const ouvert = referentielContenu.hidden;
  referentielContenu.hidden = !ouvert;
  btnReferentiel.setAttribute("aria-expanded", String(ouvert));
  btnReferentiel.textContent = ouvert ? "Masquer le référentiel" : "Afficher le référentiel";
});
refRecherche.addEventListener("input", filtrerReferentiel);

menuToggle.addEventListener("click", () => {
  const ouvert = !sidebar.classList.contains("is-open");
  sidebar.classList.toggle("is-open", ouvert);
  backdrop.classList.toggle("is-open", ouvert);
  menuToggle.setAttribute("aria-expanded", String(ouvert));
});
backdrop.addEventListener("click", fermerMenu);
document.addEventListener("keydown", e => { if (e.key === "Escape") fermerMenu(); });
navLinks.forEach(lien => lien.addEventListener("click", () => {
  navLinks.forEach(l => l.classList.toggle("is-active", l === lien));
  fermerMenu();
}));

initialiser();

