"use strict";
/* Povratne letalske karte – spletni prikaz. Vse se izračuna v brskalniku iz podatki.json
   (pripravi ga izvozi_podatke.py); izračun je enak kot v namiznem programu analiza_cen.py. */

const DNEVI = ["ned", "pon", "tor", "sre", "čet", "pet", "sob"];
const MIN = 60e3, URA = 60 * MIN, DAN = 24 * URA;
const $ = id => document.getElementById(id);
const dve = n => String(n).padStart(2, "0");
const eur = x => x.toFixed(2) + " €";
const kart = n => `${n} ${n % 100 === 1 ? "karta" : n % 100 === 2 ? "karti" : [3, 4].includes(n % 100) ? "karte" : "kart"}`;
const cent = x => Math.round(x * 100) / 100;
const varno = s => String(s).replace(/[&<>"]/g, z => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"}[z]));

/* Časi so zapisani po slovenski uri; računamo z njimi kot z UTC, da nanje ne vplivata poletni čas
   in časovni pas obiskovalca. */
const cas = s => Date.parse(s.replace(" ", "T") + (s.length > 10 ? "Z" : "T00:00Z"));
const zdajSlo = () => cas(new Date().toLocaleString("sv-SE", {timeZone: "Europe/Ljubljana"}));
const dm = t => { const d = new Date(t); return `${dve(d.getUTCDate())}.${dve(d.getUTCMonth() + 1)}.`; };
const hm = t => { const d = new Date(t); return `${dve(d.getUTCHours())}:${dve(d.getUTCMinutes())}`; };
const danTedna = t => DNEVI[new Date(t).getUTCDay()];

// ------------------------------------------------------------------ izračun

/** Cena povratne karte ob vsaki spremembi: [{i, tja, nazaj, skupaj}]; i = zaporedna št. preverjanja.
    Ko let ni več na voljo (null), ostane zadnja znana cena. */
function potek(p, k) {
  const a = p.leti[k.kTja] || [], b = p.leti[k.kNazaj] || [], tocke = [];
  let ia = 0, ib = 0, tja = null, nazaj = null;
  while (ia < a.length || ib < b.length) {
    const i = Math.min(ia < a.length ? a[ia][0] : Infinity, ib < b.length ? b[ib][0] : Infinity);
    if (ia < a.length && a[ia][0] === i) tja = a[ia++][1] ?? tja;
    if (ib < b.length && b[ib][0] === i) nazaj = b[ib++][1] ?? nazaj;
    if (tja !== null && nazaj !== null) tocke.push({i, tja, nazaj, skupaj: cent(tja + nazaj)});
  }
  return tocke;
}

/** Od katerega preverjanja leta ni več na voljo (null, če je na voljo). */
function nedosegljivOd(zapisi) {
  const z = zapisi && zapisi[zapisi.length - 1];
  return z && z[1] === null ? z[0] : null;
}

/** Trend zadnjih dni: skozi cene ob vseh preverjanjih v tem času se položi premica (linearna regresija),
    trend je njen dvig ali padec v €. Vrne 0, če je manjši od praga ali če se ne ujema z dejansko razliko
    med prvo in zadnjo ceno. Enak izračun je v analiza_cen.py (Podatki._trend). */
const TREND = {dni: 3, prag: 3, delez: 0.05};
function trend(p, tocke) {
  const n = p.t.length, x = [], y = [];
  let j = 0;
  for (let i = 0; i < n; i++) {
    while (j < tocke.length && tocke[j].i <= i) j++;
    if (!j || p.t[i] < p.t[n - 1] - TREND.dni * DAN - URA) continue;
    x.push((p.t[i] - p.t[n - 1]) / DAN);
    y.push(tocke[j - 1].skupaj);
  }
  if (x.length < 4) return 0;
  const povp = a => a.reduce((s, v) => s + v, 0) / a.length, xm = povp(x), ym = povp(y);
  const naklon = x.reduce((s, v, i) => s + (v - xm) * (y[i] - ym), 0) / x.reduce((s, v) => s + (v - xm) ** 2, 0);
  const dvig = cent(naklon * (x[x.length - 1] - x[0])), razlika = y[y.length - 1] - y[0];
  return Math.abs(dvig) >= Math.max(TREND.prag, TREND.delez * ym) && dvig * razlika > 0 ? dvig : 0;
}

function pripravi(p) {
  p.t = p.casi.map(cas);
  const danes = new Date(zdajSlo()).toISOString().slice(0, 10);
  p.karte = p.karte.filter(x => x[3] > danes).map(([dest, od, cilj, danTja, nazajIz, nazajNa, danNazaj, dni, meja]) => {
    const k = {dest, od, cilj, danTja, nazajIz, nazajNa, danNazaj, dni, meja,
               kTja: `${od}-${cilj}|${danTja}`, kNazaj: `${nazajIz}-${nazajNa}|${danNazaj}`};
    k.id = k.kTja + "/" + k.kNazaj;
    k.linija = od !== nazajNa ? `${od}→${cilj}/${nazajIz}→${nazajNa}`
      : cilj === nazajIz ? `${od}↔${cilj}` : `${od}↔${cilj}/${nazajIz}`;
    const t = potek(p, k);
    k.zdaj = k.najnizja = k.najvisja = null;
    k.sprememba = 0;
    t.forEach((x, j) => {
      if (k.najnizja === null || x.skupaj < k.najnizja) [k.najnizja, k.iNajnizje] = [x.skupaj, x.i];
      if (k.najvisja === null || x.skupaj > k.najvisja) [k.najvisja, k.iNajvisje] = [x.skupaj, x.i];
      if (j && x.skupaj !== t[j - 1].skupaj) k.sprememba = cent(x.skupaj - t[j - 1].skupaj);
      k.zdaj = x.skupaj;
    });
    k.niTja = nedosegljivOd(p.leti[k.kTja]);
    k.niNazaj = nedosegljivOd(p.leti[k.kNazaj]);
    const ni = [k.niTja, k.niNazaj].filter(x => x !== null);
    k.niOd = ni.length ? Math.min(...ni) : null;
    k.trend = k.niOd === null ? trend(p, t) : 0;
    k.podMejo = k.niOd === null && k.zdaj !== null && k.zdaj <= k.meja;
    return k;
  });
  return p;
}

// ------------------------------------------------------------------ stanje in filtri

const STOLPCI = [
  {ime: "Linija", r: "k-linija", po: k => k.linija, namig: "Letališči: TRS↔PMO/CTA = tja v PMO, nazaj iz CTA"},
  {ime: "Termin", r: "k-termin", po: k => k.danTja + k.danNazaj, namig: "Datum leta tja in nazaj"},
  {ime: "Dni", r: "k-dni d", po: k => k.dni, namig: "Trajanje počitnic"},
  {ime: "Trenutna cena", r: "k-cena d", po: k => k.zdaj ?? Infinity, namig: "Trenutna cena povratne karte (tja + nazaj)"},
  {ime: "Trend", r: "k-spr s", po: k => k.trend, namig: "Trend cene v zadnjih 3 dneh"},
  {ime: "Najnižja", r: "k-naj d", po: k => k.najnizja ?? Infinity, namig: "Najnižja cena te kombinacije povratne karte od začetka beleženja"}];

let P = null;                       // podatki
let izbrana = null;                 // id izbrane karte
let vidne = [];
let razvrsti = {stolpec: 1, smer: 1};
const izkljucene = {dest: new Set(), izh: new Set()};
const ozko = matchMedia("(max-width: 1339px)");
const zaprte = new Set();           // zložene skupine (destinacije)
let prvic = true;

// Filtri se zapomnijo v obiskovalčevem brskalniku. Shranjeno je, kar je odkljukano, zato se
// destinacija, ki bo dodana kasneje, pokaže vsem.
function shraniFiltre() {
  try {
    localStorage.setItem("filtri", JSON.stringify({dest: [...izkljucene.dest], izh: [...izkljucene.izh],
      od: +$("dni-od").value, do: +$("dni-do").value, podMejo: $("pod-mejo").checked}));
  } catch {}
}

function obnoviFiltre() {
  let f = null;
  try { f = JSON.parse(localStorage.getItem("filtri")); } catch {}
  if (!f || typeof f !== "object") f = {};
  for (const kaj of ["dest", "izh"])
    if (Array.isArray(f[kaj])) f[kaj].filter(v => typeof v === "string").forEach(v => izkljucene[kaj].add(v));
  const [najmanj, najvec] = P.trajanje;
  const dni = (x, privzeto) => Math.min(Math.max(Number.isInteger(x) ? x : privzeto, najmanj), najvec);
  const od = dni(f.od, 6), do_ = Math.max(od, dni(f.do, 10));
  for (const [id, v] of [["dni-od", od], ["dni-do", do_]]) {
    [$(id).min, $(id).max] = P.trajanje;
    $(id).value = v;
  }
  $("pod-mejo").checked = f.podMejo === true;
}

function kvadratki(kam, mnozica, vrstice) {
  $(kam).innerHTML = vrstice.map(v => `<label class="izbira" title="${varno(v.namig)}">
    <input type="checkbox" value="${varno(v.k)}"${mnozica.has(v.k) ? "" : " checked"}>
    <span>${varno(v.napis)}</span><em>${varno(v.desno)}</em></label>`).join("");
  $(kam).onchange = e => { mnozica[e.target.checked ? "delete" : "add"](e.target.value); shraniFiltre(); izrisiSeznam(); };
}

function izrisiFiltre() {
  const prisotne = new Map();       // destinacija -> letališča na seznamu
  const izh = new Set();
  for (const k of P.karte) {
    if (!prisotne.has(k.dest)) prisotne.set(k.dest, new Set());
    prisotne.get(k.dest).add(k.cilj).add(k.nazajIz);
    izh.add(k.od).add(k.nazajNa);
  }
  P.vrstniRed = P.destinacije.filter(d => prisotne.has(d.ime));
  // destinacija, ki je v iskalniku ni več, a ima karte še na seznamu
  for (const d of prisotne.keys())
    if (!P.vrstniRed.some(x => x.ime === d)) P.vrstniRed.push({ime: d, letalisca: [...prisotne.get(d)], meja: null});
  kvadratki("f-dest", izkljucene.dest, P.vrstniRed.map(d => ({
    k: d.ime, napis: d.ime.endsWith(")") ? d.ime : `${d.ime} (${d.letalisca.filter(a => prisotne.get(d.ime).has(a)).join(", ")})`,
    desno: d.meja === null ? "" : `${d.meja} €`,
    namig: d.meja === null ? "" : `Karta pride na seznam, ko povratna cena (tja + nazaj) pade pod ${d.meja} €.`})));
  kvadratki("f-izh", izkljucene.izh, P.izhodisca.filter(a => izh.has(a.koda)).map(a => ({
    k: a.koda, napis: a.ime === a.koda ? a.koda : `${a.ime} (${a.koda})`, desno: "", namig: ""})));
}

function termin(k) {
  const a = cas(k.danTja), b = cas(k.danNazaj);
  return `${danTedna(a)} ${dm(a)} – ${danTedna(b)} ${dm(b)}`;
}

function izrisiSeznam() {
  const od = +$("dni-od").value, do_ = +$("dni-do").value, samoPod = $("pod-mejo").checked;
  $("trajanje").textContent = `${od}–${do_} dni`;
  const {stolpec, smer} = razvrsti, po = STOLPCI[stolpec].po;
  const primerjaj = (x, y) => (x < y ? -1 : x > y ? 1 : 0);
  vidne = P.karte.filter(k => !izkljucene.dest.has(k.dest)
      && (!izkljucene.izh.has(k.od) || !izkljucene.izh.has(k.nazajNa))
      && k.dni >= od && k.dni <= do_ && (!samoPod || k.podMejo))
    .sort((a, b) => smer * primerjaj(po(a), po(b)) || primerjaj(a.danTja + a.danNazaj, b.danTja + b.danNazaj));
  if (prvic) {
    prvic = false;
    if (ozko.matches) P.vrstniRed.forEach(d => zaprte.add(d.ime));   // na telefonu najprej le destinacije
  }
  const poDest = P.vrstniRed.map(d => [d.ime, vidne.filter(k => k.dest === d.ime)]).filter(([, s]) => s.length);
  if (!ozko.matches && !vidne.some(k => k.id === izbrana)) izbrana = poDest.length ? poDest[0][1][0].id : null;

  $("glava").innerHTML = STOLPCI.map((s, c) => `<th scope="col" class="${s.r.split(" ")[1] || ""}"${
    c === stolpec ? ` aria-sort="${smer > 0 ? "ascending" : "descending"}"` : ""}><button type="button" data-c="${c}" title="${
    varno(s.namig)}">${s.ime}${c === stolpec ? (smer > 0 ? " ↑" : " ↓") : ""}</button></th>`).join("");

  // seznam se ob razvrščanju in filtriranju ne premakne
  const drsnik = $("drsnik"), y = drsnik.scrollTop, stran = scrollY;
  const tabela = $("tabela");
  [...tabela.tBodies].forEach(b => b.remove());
  tabela.insertAdjacentHTML("beforeend", poDest.map(([dest, s]) => {
    const odprta = !zaprte.has(dest), pod = s.filter(k => k.podMejo).length;
    const naVoljo = s.filter(k => k.niOd === null && k.zdaj !== null), ni = s.filter(k => k.niOd !== null).length;
    return `<tbody data-dest="${varno(dest)}"><tr class="skupina"><th colspan="6" scope="rowgroup">
      <button type="button" aria-expanded="${odprta}"><span>${varno(dest)}</span><small>${kart(s.length)} · ${pod} pod mejo${
      ni ? ` · ${ni} ni na voljo` : ""}${naVoljo.length ? ` · od ${eur(Math.min(...naVoljo.map(k => k.zdaj)))}` : ""}</small></button></th></tr>${
      odprta ? s.map(vrstica).join("") : ""}</tbody>`;
  }).join(""));
  drsnik.scrollTop = y;
  if (ozko.matches) scrollTo(0, stran);

  $("sporocilo").hidden = vidne.length > 0;
  $("sporocilo").textContent = P.karte.length ? "Izbranim filtrom ne ustreza nobena karta."
    : "Seznam je trenutno prazen.\nKarta se doda, ko se pojavi povratna karta pod mejo.";
  $("stevec").textContent = `${kart(vidne.length)} · ${od}–${do_} dni`;
  izrisiKarto();
}

function vrstica(k) {
  const barva = k.niOd !== null ? "opozorilo" : k.podMejo ? "dobro" : "";
  const puscica = k.trend > 0 ? '<span class="slabo" title="Trend cene v zadnjih 3 dneh" role="img" aria-label="raste">▲</span>'
    : k.trend < 0 ? '<span class="dobro" title="Trend cene v zadnjih 3 dneh" role="img" aria-label="pada">▼</span>' : "";
  const cena = k.zdaj === null ? "—" : eur(k.zdaj), da = k.id === izbrana;
  return `<tr class="karta" data-id="${varno(k.id)}" tabindex="${da ? 0 : -1}" aria-selected="${da}"><td class="k-linija">${
    varno(k.linija)}</td><td class="k-termin">${termin(k)}<span class="dni-ozko"> · ${k.dni} dni</span></td><td class="k-dni d sek">${k.dni} dni</td><td class="k-cena d"><span class="${
    barva}">${cena}</span></td><td class="k-spr s">${puscica}</td><td class="k-naj d sek">${
    k.najnizja === null ? "—" : eur(k.najnizja)}</td></tr>`;
}

// ------------------------------------------------------------------ izbrana karta

const RYANAIR = "https://www.ryanair.com/gb/en/trip/flights/select?adults=1&teens=0&children=0&infants=0&discount=0&promoCode=";

function povezave(k) {
  if (k.od === k.nazajNa && k.cilj === k.nazajIz)
    return [["Odpri rezervacijo v Ryanairu", `${RYANAIR}&isReturn=true&originIata=${k.od}&destinationIata=${k.cilj}&dateOut=${k.danTja}&dateIn=${k.danNazaj}`]];
  const ena = (o, c, d) => `${RYANAIR}&isReturn=false&originIata=${o}&destinationIata=${c}&dateOut=${d}`;
  return [["Rezerviraj let tja", ena(k.od, k.cilj, k.danTja)], ["Rezerviraj let nazaj", ena(k.nazajIz, k.nazajNa, k.danNazaj)]];
}

function izrisiKarto() {
  const k = P.karte.find(x => x.id === izbrana);
  if (!k) {
    $("naslov").textContent = "Ni izbrane karte";
    $("podnaslov").textContent = vidne.length ? "Izberi karto na seznamu." : "";
    $("gumbi").innerHTML = $("ploscice").innerHTML = $("graf").innerHTML = "";
    return;
  }
  const ime = koda => (P.izhodisca.find(a => a.koda === koda) || {ime: koda}).ime;
  const polni = d => { const t = cas(d); return `${danTedna(t)} ${dm(t)}${d.slice(0, 4)}`; };
  $("naslov").textContent = k.od === k.nazajNa ? `${ime(k.od)} ↔ ${k.dest}` : `${ime(k.od)} → ${k.dest} → ${ime(k.nazajNa)}`;
  $("podnaslov").textContent = `tja ${polni(k.danTja)} · nazaj ${polni(k.danNazaj)} · ${k.dni} dni`;
  $("gumbi").innerHTML = povezave(k).map(([n, u]) => `<a href="${varno(u)}" target="_blank" rel="noopener noreferrer">${n} ↗</a>`).join("");

  const kdaj = i => `${dm(P.t[i])} ob ${hm(P.t[i])}`;
  const plosca = (naslov, vrednost, pod = "", barva = "") =>
    `<div><span>${naslov}</span><b>${vrednost}</b><span class="${barva}">${pod}</span></div>`;
  if (k.zdaj === null) {
    $("ploscice").innerHTML = plosca("Trenutna cena", "—");
  } else {
    const razlika = cent(k.meja - k.zdaj);
    const niKaj = [k.niTja !== null && "let tja", k.niNazaj !== null && "let nazaj"].filter(Boolean).join(" in ");
    $("ploscice").innerHTML =
      (k.niOd !== null ? plosca("Zadnja znana cena", eur(k.zdaj), `⚠ ${niKaj} ni več na voljo`, "opozorilo")
        : k.sprememba ? plosca("Trenutna cena", eur(k.zdaj), `${k.sprememba < 0 ? "▼" : "▲"} ${eur(Math.abs(k.sprememba))} od prejšnje cene`, k.sprememba < 0 ? "dobro" : "slabo")
        : plosca("Trenutna cena", eur(k.zdaj), "cena se ni spremenila"))
      + plosca("Najnižja", eur(k.najnizja), `<span style="color:var(--zvezda)">★</span> ${kdaj(k.iNajnizje)}`)
      + plosca("Najvišja", eur(k.najvisja), kdaj(k.iNajvisje))
      + plosca("Mejna cena, pri kateri je bil let uvrščen na seznam", `${Math.round(k.meja)} €`,
               razlika >= 0 ? `✓ ${eur(razlika)} pod mejo` : `✗ ${eur(-razlika)} nad mejo`, razlika >= 0 ? "dobro" : "slabo");
  }
  izrisiGraf(k);
}

// ------------------------------------------------------------------ graf (SVG)

function lepKorak(obseg, najvec, koraki) { return koraki.find(x => obseg / x <= najvec) || koraki[koraki.length - 1]; }

function izrisiGraf(k) {
  const graf = $("graf"), tocke = potek(P, k);
  if (!tocke.length) { graf.innerHTML = '<p class="sporocilo">Za to karto v zgodovini cen ni podatkov.</p>'; return; }
  graf.innerHTML = `<div class="legenda"><span><i style="color:var(--skupaj)"></i>povratna karta</span>
    <span><i style="color:var(--tja)"></i>tja ${varno(k.od)}→${varno(k.cilj)}</span>
    <span><i style="color:var(--nazaj)"></i>nazaj ${varno(k.nazajIz)}→${varno(k.nazajNa)}</span>
    <span><span style="color:var(--zvezda)">★</span> najnižja cena ${eur(k.najnizja)}</span>${
    k.niOd !== null ? '<span><i style="color:var(--besedilo2);border-top-style:dashed"></i>ni na voljo (zadnja znana cena)</span>' : ""}</div>
    <div class="platno"></div>`;
  const platno = graf.lastElementChild, W = platno.clientWidth, H = platno.clientHeight;
  if (W < 80 || H < 80) return;     // skrita plošča (telefon, dokler karta ni odprta)
  const L = 42, R = W - 10, Z = 14, S = H - 24;
  let t0 = P.t[tocke[0].i], t1 = P.t[P.t.length - 1];
  if (t1 - t0 < 2 * URA) { t0 -= 6 * URA; t1 += 6 * URA; }   // ena sama meritev
  const vrh = Math.max(k.najvisja, k.meja) * 1.12;
  const X = t => L + (t - t0) / (t1 - t0) * (R - L), Y = v => S - v / vrh * (S - Z);
  const f = x => x.toFixed(1);

  const stopnice = (kaj, od = -Infinity, do_ = Infinity) => {   // stopničasta črta od/do preverjanja
    let d = "", prej = null;
    for (const x of tocke) {
      if (x.i > do_) break;
      if (x.i <= od) { prej = x; d = `M${f(X(P.t[od]))} ${f(Y(x[kaj]))}`; continue; }
      d += (d ? `H${f(X(P.t[x.i]))}V` : `M${f(X(P.t[x.i]))} `) + f(Y(x[kaj]));
      prej = x;
    }
    return prej ? d + `H${f(X(P.t[Math.min(do_, P.t.length - 1)]))}` : "";
  };

  let svg = "";
  const ky = lepKorak(vrh, Math.max(3, (S - Z) / 45), [1, 2, 5, 10, 20, 25, 50, 100, 200, 500]);
  for (let v = 0; v <= vrh; v += ky)
    svg += `<line x1="${L}" x2="${R}" y1="${f(Y(v))}" y2="${f(Y(v))}" stroke="var(--${v ? "mreza" : "os"})"/><text x="${L - 6}" y="${f(Y(v) + 4)}" text-anchor="end">${v} €</text>`;
  const kt = lepKorak(t1 - t0, Math.max(2, (R - L) / 62), [2 * URA, 4 * URA, 6 * URA, 12 * URA, DAN, 2 * DAN, 3 * DAN, 7 * DAN, 14 * DAN, 28 * DAN]);
  for (let t = Math.ceil(t0 / kt) * kt; t <= t1; t += kt)
    svg += `<line x1="${f(X(t))}" x2="${f(X(t))}" y1="${S}" y2="${S + 4}" stroke="var(--os)"/><text x="${f(X(t))}" y="${S + 18}" text-anchor="middle">${kt < DAN && t % DAN ? hm(t) : dm(t)}</text>`;

  svg += `<line x1="${L}" x2="${R}" y1="${f(Y(k.meja))}" y2="${f(Y(k.meja))}" stroke="var(--besedilo2)" stroke-dasharray="5 4"/>
    <text x="${R - 2}" y="${f(Y(k.meja) - 5)}" text-anchor="end">meja ${Math.round(k.meja)} €</text>`;
  // do trenutka, ko leta ni več, polna črta; potem črtkana z zadnjo znano ceno
  const konec = k.niOd ?? Infinity, skupaj = stopnice("skupaj", -Infinity, konec);
  if (skupaj) svg += `<path d="${skupaj}V${f(S)}H${f(X(P.t[tocke[0].i]))}Z" fill="var(--skupaj)" opacity=".1"/>`;
  svg += `<path d="${stopnice("tja")}" fill="none" stroke="var(--tja)" stroke-width="1.5"/>
    <path d="${stopnice("nazaj")}" fill="none" stroke="var(--nazaj)" stroke-width="1.5"/>
    <path d="${skupaj}" fill="none" stroke="var(--skupaj)" stroke-width="2.4" stroke-linejoin="round"/>`;
  if (k.niOd !== null)
    svg += `<path d="${stopnice("skupaj", Math.max(k.niOd, tocke[0].i))}" fill="none" stroke="var(--besedilo2)" stroke-width="1.8" stroke-dasharray="4 3"/>
      <line x1="${f(X(P.t[k.niOd]))}" x2="${f(X(P.t[k.niOd]))}" y1="${Z}" y2="${S}" stroke="var(--slabo)" stroke-width="1.2"/>`;
  tocke.forEach((x, j) => {
    if (!j || x.skupaj !== tocke[j - 1].skupaj)
      svg += `<circle cx="${f(X(P.t[x.i]))}" cy="${f(Y(x.skupaj))}" r="3.5" fill="var(--skupaj)" stroke="var(--povrsina)" stroke-width="1.5"/>`;
  });
  svg += `<text x="${f(X(P.t[k.iNajnizje]))}" y="${f(Y(k.najnizja) + 6.5)}" text-anchor="middle" style="fill:var(--zvezda);font-size:19px;stroke:var(--povrsina);stroke-width:2px;paint-order:stroke">★</text>`;
  const opis = `Cena povratne karte skozi čas: zdaj ${eur(k.zdaj)}, najnižja ${eur(k.najnizja)}, najvišja ${eur(k.najvisja)}, meja ${Math.round(k.meja)} €.`;
  platno.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${opis}">${svg}<g id="lebdi"></g></svg><div class="oblacek" hidden></div>`;

  // miška ali prst na grafu: cene ob najbližjem preverjanju
  const prva = tocke[0].i, lebdi = platno.querySelector("#lebdi"), oblacek = platno.lastElementChild;
  platno.onpointermove = platno.onpointerdown = e => {
    const x = e.clientX - platno.getBoundingClientRect().left, t = t0 + (x - L) / (R - L) * (t1 - t0);
    let i = prva;
    for (let j = prva; j < P.t.length; j++) if (Math.abs(P.t[j] - t) < Math.abs(P.t[i] - t)) i = j;
    const v = tocke.filter(q => q.i <= i).pop(), xi = X(P.t[i]);
    lebdi.innerHTML = `<line x1="${f(xi)}" x2="${f(xi)}" y1="${Z}" y2="${S}" stroke="var(--besedilo2)" stroke-width=".8"/>`
      + ["nazaj", "tja", "skupaj"].map(n => `<circle cx="${f(xi)}" cy="${f(Y(v[n]))}" r="4.5" fill="var(--${n})" stroke="var(--povrsina)" stroke-width="1.5"/>`).join("");
    oblacek.innerHTML = `<b>${danTedna(P.t[i])} ${dm(P.t[i])}</b><strong>${eur(v.skupaj)}</strong>tja ${eur(v.tja)} · nazaj ${eur(v.nazaj)}`;
    oblacek.hidden = false;
    const sirina = oblacek.offsetWidth;
    oblacek.style.left = `${xi + 14 + sirina > W ? Math.max(0, xi - 14 - sirina) : xi + 14}px`;
    oblacek.style.top = `${Math.min(Math.max(0, Y(v.skupaj) - 40), H - oblacek.offsetHeight)}px`;
  };
  platno.onpointerleave = () => { lebdi.innerHTML = ""; oblacek.hidden = true; };
}

// ------------------------------------------------------------------ dogodki

function izberi(id, odpri) {
  for (const v of document.querySelectorAll('tr.karta[aria-selected="true"]')) { v.ariaSelected = "false"; v.tabIndex = -1; }
  izbrana = id;
  const v = document.querySelector(`tr.karta[data-id="${CSS.escape(id)}"]`);
  if (v) { v.ariaSelected = "true"; v.tabIndex = 0; }
  if (odpri && ozko.matches && !$("podrobno").classList.contains("odprto")) {
    $("podrobno").classList.add("odprto");
    document.body.style.overflow = "hidden";
    history.pushState({karta: true}, "");      // gumb »nazaj« na telefonu zapre karto
    $("naslov").focus({preventScroll: true});
  }
  izrisiKarto();
  return v;
}

function zapriKarto() {
  if (!$("podrobno").classList.contains("odprto")) return;
  $("podrobno").classList.remove("odprto");
  document.body.style.overflow = "";
  document.querySelector('tr.karta[aria-selected="true"]')?.focus({preventScroll: true});
}

$("tabela").addEventListener("click", e => {
  const glava = e.target.closest("thead button"), skupina = e.target.closest(".skupina button"), karta = e.target.closest("tr.karta");
  if (glava) {
    const c = +glava.dataset.c;
    razvrsti = {stolpec: c, smer: c === razvrsti.stolpec ? -razvrsti.smer : 1};
    izrisiSeznam();
    document.querySelector(`thead button[data-c="${c}"]`).focus({preventScroll: true});
  } else if (skupina) {
    const dest = skupina.closest("tbody").dataset.dest;
    zaprte[zaprte.has(dest) ? "delete" : "add"](dest);
    izrisiSeznam();
    [...$("tabela").tBodies].find(b => b.dataset.dest === dest).querySelector("button").focus({preventScroll: true});
  } else if (karta) izberi(karta.dataset.id, true)?.focus({preventScroll: true});
});
$("tabela").addEventListener("keydown", e => {
  const karta = e.target.closest("tr.karta");
  if (!karta) return;
  if (e.key === "Enter" || e.key === " ") { e.preventDefault(); izberi(karta.dataset.id, true); }
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    e.preventDefault();
    const vse = [...document.querySelectorAll("tr.karta")];
    const cilj = vse[vse.indexOf(karta) + (e.key === "ArrowDown" ? 1 : -1)];
    if (cilj) { izberi(cilj.dataset.id, false); cilj.focus({preventScroll: true}); cilj.scrollIntoView({block: "nearest"}); }
  }
});
for (const [ta, drugi, prekrizano] of [["dni-od", "dni-do", (a, b) => a > b], ["dni-do", "dni-od", (a, b) => a < b]])
  $(ta).addEventListener("input", () => {      // drsnika se ne prekrižata – drugi se premakne zraven
    if (prekrizano(+$(ta).value, +$(drugi).value)) $(drugi).value = $(ta).value;
    shraniFiltre();
    izrisiSeznam();
  });
$("pod-mejo").addEventListener("change", () => { shraniFiltre(); izrisiSeznam(); });
$("filtri").addEventListener("toggle", () => { if (!ozko.matches) $("filtri").open = true; });   // zlagajo se le na ozkem zaslonu
$("nazaj").addEventListener("click", () => history.back());
addEventListener("popstate", zapriKarto);

// vodič »Prvič tukaj?«: zapre ga gumb, Esc, klik zraven okna ali (na telefonu) gumb »nazaj«
const vodic = $("vodic");
function odpriVodic() {
  vodic.showModal();
  vodic.querySelector(".vodic-vsebina").scrollTop = 0;
  if (ozko.matches) history.pushState({vodic: true}, "");
}
$("prvic").addEventListener("click", odpriVodic);
$("vodic-zapri").addEventListener("click", () => vodic.close());
vodic.addEventListener("click", e => { if (e.target === vodic) vodic.close(); });
vodic.addEventListener("close", () => { if (history.state?.vodic) history.back(); });
addEventListener("popstate", () => { if (vodic.open) vodic.close(); });

// ob prvem obisku se vodič odpre sam; kjer si brskalnik tega ne more zapomniti, se ne, sicer bi se vsakič
let prviObisk = false;
try {
  prviObisk = !localStorage.getItem("vodic");
  if (prviObisk) localStorage.setItem("vodic", "viden");
} catch { prviObisk = false; }
if (prviObisk) odpriVodic();

addEventListener("keydown", e => { if (e.key === "Escape" && $("podrobno").classList.contains("odprto")) history.back(); });

$("tema").checked = document.documentElement.dataset.tema === "temna";
$("tema").addEventListener("change", e => {
  document.documentElement.dataset.tema = e.target.checked ? "temna" : "svetla";
  try { localStorage.setItem("tema", document.documentElement.dataset.tema); } catch {}
});

let bilo = ozko.matches;
addEventListener("resize", () => {
  if (!P) return;
  if (bilo !== ozko.matches) {                 // prehod med telefonsko in široko postavitvijo
    bilo = ozko.matches;
    if (!bilo) { $("filtri").open = true; zaprte.clear(); if (history.state?.karta) history.back(); }
    izrisiSeznam();
  }
  else izrisiKarto();
});

// ------------------------------------------------------------------ podatki in čas

function izrisiCas() {
  if (!P) return;
  const zdaj = zdajSlo(), polnoc = Math.floor(zdaj / DAN) * DAN, zadnje = P.t[P.t.length - 1];
  const dan = zadnje >= polnoc ? "danes" : `${danTedna(zadnje)} ${dm(zadnje)}`;
  $("zadnje").innerHTML = `<span class="le-ozko">Posodobitev cen · </span>Zadnje: ${dan} ob ${hm(zadnje)}`;
  const termini = [-1, 0, 1].flatMap(d => P.ure.map(u => polnoc + d * DAN + u * URA));
  const prej = Math.max(...termini.filter(t => t <= zdaj)), nasl = Math.min(...termini.filter(t => t > zdaj));
  $("napredek").value = (zdaj - prej) / (nasl - prej);
  $("naslednje").textContent = `Naslednje: ${nasl < polnoc + DAN ? "danes" : "jutri"} ob ${hm(nasl)}`;
}

let nalozeno = 0;
async function nalozi() {
  try {
    const r = await fetch("podatki.json", {cache: "no-cache"});
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const p = await r.json();
    nalozeno = Date.now();
    if (P && P.casi.length === p.casi.length && P.casi.at(-1) === p.casi.at(-1)) return;   // nič novega
    const prvo = !P;
    P = pripravi(p);
    if (prvo) {
      obnoviFiltre();
      if (ozko.matches) $("filtri").open = false;
    }
    izrisiFiltre();
    izrisiSeznam();
    izrisiCas();
  } catch (e) {
    console.error(e);
    if (!P) $("sporocilo").textContent = "Cen trenutno ni mogoče naložiti. Poskusi znova čez nekaj minut.";
  }
}
nalozi();
setInterval(izrisiCas, MIN);
setInterval(() => { if (!document.hidden) nalozi(); }, 15 * MIN);
document.addEventListener("visibilitychange", () => { if (!document.hidden && Date.now() - nalozeno > 5 * MIN) nalozi(); });
