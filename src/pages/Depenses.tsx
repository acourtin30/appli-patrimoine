import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  CAT_NON_CLASSE,
  emojiDe,
  libelleLisible,
  motCleSuggere,
  reclasserTout,
} from "../categories";
import {
  aujourdhui,
  db,
  nouvelId,
  type Categorie,
  type LigneBudget,
  type Operation,
} from "../db";
import {
  apprendreMotCle,
  enregistrerOperation,
  NOMS_SOURCES,
  supprimerOperation,
} from "../imports/importer";
import { euros, eurosCentimes, lireMontant } from "../format";
import { Montant, useMasque } from "../components/Montant";
import { PanneauImport } from "../components/PanneauImport";
import { useAjoutRapide } from "../components/AjoutRapide";
import {
  Bouton,
  BoutonRond,
  Carte,
  Champ,
  classeSaisie,
  Jauge,
  Page,
  Panneau,
} from "../components/ui";
import {
  IcChevron,
  IcFermer,
  IcImporter,
  IcPlus,
  IcRetour,
} from "../components/Icones";
import { Enveloppe, PanneauLigne } from "./Budget";
import { lignesDuMois } from "../budget";

const moisDe = (date: string) => date.slice(0, 7);
const libelleMois = (m: string) => {
  const s = new Date(`${m}-01T12:00:00`).toLocaleDateString("fr-FR", {
    month: "long",
    year: "numeric",
  });
  return s.charAt(0).toUpperCase() + s.slice(1);
};
const decalerMois = (m: string, n: number) => {
  const d = new Date(`${m}-01T12:00:00`);
  d.setMonth(d.getMonth() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};
const libelleJour = (date: string) => {
  const s = new Date(`${date}T12:00:00`).toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  return s.charAt(0).toUpperCase() + s.slice(1);
};

/** Dépenses du quotidien, rangées dans les enveloppes du budget. */
export default function Depenses() {
  const [params, setParams] = useSearchParams();
  const [mois, setMois] = useState(() => moisDe(aujourdhui()));
  const [vue, setVue] = useState<"quotidien" | "tout">("quotidien");
  const [filtre, setFiltre] = useState<string | null>(null);
  const [edition, setEdition] = useState<Operation | null>(null);
  const [enveloppe, setEnveloppe] = useState<LigneBudget | "nouvelle" | null>(
    null,
  );
  const { ouvrir: ouvrirAjout } = useAjoutRapide();
  const importOuvert = params.get("importer") === "1";
  const ouvrirImport = (o: boolean) =>
    setParams(o ? { importer: "1" } : {}, { replace: true });

  const categories = useLiveQuery(
    () => db.categories.filter((c) => !c.deleted).toArray(),
    [],
  );
  const operations = useLiveQuery(
    () => db.operations.filter((o) => !o.deleted && !o.fusionneDans).toArray(),
    [],
  );
  const lignes = useLiveQuery(
    () => db.budget.filter((l) => !l.deleted).toArray(),
    [],
  );

  // Tant que l'utilisateur n'a pas changé de mois lui-même, on se place sur le dernier mois qui contient des opérations.
  const moisChoisi = useRef(false);
  useEffect(() => {
    if (moisChoisi.current || !operations) return;
    if (operations.length && !operations.some((o) => moisDe(o.date) === mois)) {
      setMois(
        operations.reduce(
          (m, o) => (moisDe(o.date) > m ? moisDe(o.date) : m),
          "0000-00",
        ),
      );
    }
  }, [operations, mois]);
  const changerMois = (n: number) => {
    moisChoisi.current = true;
    setMois(decalerMois(mois, n));
  };

  const parId = useMemo(
    () => new Map((categories ?? []).map((c) => [c.id, c])),
    [categories],
  );
  const estQuotidien = (o: Operation) =>
    parId.get(o.categorieId)?.type === "depense";

  const duMois = useMemo(
    () => (operations ?? []).filter((o) => moisDe(o.date) === mois),
    [operations, mois],
  );
  const quotidien = useMemo(() => duMois.filter(estQuotidien), [duMois, parId]); // eslint-disable-line react-hooks/exhaustive-deps

  const enveloppes = useMemo(
    () =>
      lignesDuMois(lignes ?? [], mois)
        .filter((l) => l.groupe === "variable")
        .sort((a, b) => a.ordre - b.ordre),
    [lignes, mois],
  );
  const suivi = useMemo(() => {
    const parCat = new Map<string, number>();
    for (const o of quotidien)
      parCat.set(o.categorieId, (parCat.get(o.categorieId) ?? 0) - o.montant);
    const avecEnveloppe = new Set(enveloppes.map((l) => l.categorieId));
    const env = enveloppes.map((l) => ({
      ligne: l,
      reel: Math.max(0, parCat.get(l.categorieId ?? "") ?? 0),
      passe: false,
    }));
    const sans = [...parCat.entries()]
      .filter(([id, v]) => !avecEnveloppe.has(id) && v > 0.004)
      .sort((a, b) => b[1] - a[1]);
    const total = [...parCat.values()].reduce((a, v) => a + v, 0);
    const budget = enveloppes.reduce((a, l) => a + l.montant, 0);
    const dansEnveloppes = env.reduce((a, e) => a + e.reel, 0);
    return { env, sans, total, budget, dansEnveloppes };
  }, [quotidien, enveloppes]);

  const liste = useMemo(() => {
    const base = vue === "tout" ? duMois : quotidien;
    const ops = base
      .filter((o) => !filtre || o.categorieId === filtre)
      .sort((a, b) => b.date.localeCompare(a.date) || a.montant - b.montant);
    const groupes: { date: string; ops: Operation[] }[] = [];
    for (const o of ops) {
      const g = groupes[groupes.length - 1];
      if (g?.date === o.date) g.ops.push(o);
      else groupes.push({ date: o.date, ops: [o] });
    }
    return groupes;
  }, [duMois, quotidien, filtre, vue]);

  if (!categories || !operations || !lignes) return null;
  const rien = operations.length === 0;
  const estMoisCourant = mois === aujourdhui().slice(0, 7);
  const finMois = new Date(
    Number(mois.slice(0, 4)),
    Number(mois.slice(5, 7)),
    0,
  ).getDate();
  const joursRestants = finMois - new Date().getDate() + 1;
  const resteEnveloppes = suivi.budget - suivi.dansEnveloppes;

  return (
    <Page
      titre="Dépenses"
      retour
      action={
        <BoutonRond
          libelle="Importer un relevé"
          onClick={() => ouvrirImport(true)}
        >
          <IcImporter taille={20} />
        </BoutonRond>
      }
    >
      <div className="flex items-center justify-between -mt-2">
        <button
          type="button"
          aria-label="Mois précédent"
          onClick={() => changerMois(-1)}
          className="w-11 h-11 rounded-full flex items-center justify-center text-doux active:bg-carte"
        >
          <IcRetour />
        </button>
        <span className="font-titre font-semibold text-lg">
          {libelleMois(mois)}
        </span>
        <button
          type="button"
          aria-label="Mois suivant"
          onClick={() => changerMois(1)}
          className="w-11 h-11 rounded-full flex items-center justify-center text-doux active:bg-carte"
        >
          <IcChevron />
        </button>
      </div>

      <section
        className="rounded-[28px] p-5 flex flex-col gap-2"
        style={{
          background: "linear-gradient(150deg, #FF8A7A26, #131B2E 70%)",
          border: "1px solid #FF8A7A33",
        }}
      >
        <span className="text-xs tracking-[0.06em] uppercase text-[#E7B8B1]">
          Dépensé au quotidien
        </span>
        <span className="font-titre font-bold text-[36px] leading-tight">
          <Montant valeur={suivi.total} />
        </span>
        {suivi.budget > 0 ? (
          <>
            <Jauge
              valeur={suivi.dansEnveloppes / suivi.budget}
              couleur={resteEnveloppes < 0 ? "#F87171" : "#FF8A7A"}
            />
            <span className="text-[13px] text-[#E7B8B1]">
              <Montant valeur={suivi.dansEnveloppes} /> sur{" "}
              <Montant valeur={suivi.budget} /> d’enveloppes
              {estMoisCourant && resteEnveloppes > 0 && (
                <>
                  {" "}
                  · {euros(resteEnveloppes / Math.max(1, joursRestants))} par
                  jour jusqu’à la fin du mois
                </>
              )}
              {resteEnveloppes < 0 && (
                <>
                  {" "}
                  · dépassé de <Montant valeur={-resteEnveloppes} />
                </>
              )}
            </span>
          </>
        ) : (
          <span className="text-[13px] text-[#E7B8B1]">
            Crée des enveloppes pour savoir ce qu’il te reste à dépenser.
          </span>
        )}
      </section>

      <div className="flex flex-col gap-2">
        <h2 className="m-0 text-sm font-semibold text-doux px-1">Enveloppes</h2>
        <div className="grid grid-cols-2 min-[900px]:grid-cols-4 gap-2.5">
          {suivi.env.map((s) => (
            <div
              key={s.ligne.id}
              className={
                filtre === s.ligne.categorieId
                  ? "rounded-3xl outline outline-2 outline-[#FF8A7A]"
                  : ""
              }
            >
              <Enveloppe
                s={s}
                cat={parId.get(s.ligne.categorieId ?? "")}
                onClick={() =>
                  setFiltre(
                    filtre === s.ligne.categorieId
                      ? null
                      : (s.ligne.categorieId ?? null),
                  )
                }
              />
            </div>
          ))}
          <button
            type="button"
            onClick={() => setEnveloppe("nouvelle")}
            className="rounded-3xl border border-dashed border-ligne min-h-[132px] flex flex-col items-center justify-center gap-1 text-doux text-sm"
          >
            <IcPlus taille={20} /> Enveloppe
          </button>
        </div>
        {suivi.sans.length > 0 && (
          <div className="flex flex-col gap-1.5 mt-1">
            <span className="text-xs text-doux px-1">Sans enveloppe</span>
            <div className="flex flex-wrap gap-2">
              {suivi.sans.map(([id, v]) => {
                const c = parId.get(id);
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={filtre === id}
                    onClick={() => setFiltre(filtre === id ? null : id)}
                    className={`h-10 px-3 rounded-full text-[13px] border ${filtre === id ? "bg-ligne border-ligne" : "border-ligne"}`}
                  >
                    {emojiDe(c)} {c?.nom ?? "Autre"} · <Montant valeur={v} />
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 mt-1">
        <div
          className="flex p-1 rounded-full bg-carte"
          role="group"
          aria-label="Opérations affichées"
        >
          {(["quotidien", "tout"] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={vue === v}
              onClick={() => setVue(v)}
              className={`h-9 px-4 rounded-full text-[13px] font-semibold ${vue === v ? "bg-ligne text-texte" : "text-doux"}`}
            >
              {v === "quotidien" ? "Quotidien" : "Toutes les opérations"}
            </button>
          ))}
        </div>
        {filtre && (
          <button
            type="button"
            onClick={() => setFiltre(null)}
            className="h-9 px-3 rounded-full bg-ligne text-[13px] flex items-center gap-1.5 shrink-0"
          >
            {emojiDe(parId.get(filtre))} <IcFermer taille={14} />
          </button>
        )}
      </div>

      {rien ? (
        <Carte className="flex flex-col gap-3 p-5">
          <p className="m-0 font-titre font-bold text-lg">
            Aucune dépense pour l’instant
          </p>
          <p className="m-0 text-[14px] text-doux leading-relaxed">
            Ajoute une dépense avec le bouton +, ou importe ton export Dime et
            tes relevés PDF.
          </p>
          <Bouton onClick={() => ouvrirImport(true)}>
            <IcImporter taille={18} /> Importer un fichier
          </Bouton>
        </Carte>
      ) : liste.length === 0 ? (
        <p className="m-0 text-sm text-doux px-1">
          Aucune opération ce mois-ci.
        </p>
      ) : (
        liste.map((g) => (
          <div key={g.date} className="flex flex-col gap-1.5">
            <h3 className="m-0 text-xs font-semibold text-doux px-1">
              {libelleJour(g.date)}
            </h3>
            <Carte className="!py-1">
              {g.ops.map((o, i) => (
                <LigneOperation
                  key={o.id}
                  op={o}
                  cat={parId.get(o.categorieId)}
                  derniere={i === g.ops.length - 1}
                  onClick={() => setEdition(o)}
                />
              ))}
            </Carte>
          </div>
        ))
      )}

      <Link
        to="/categories"
        className="bg-carte rounded-3xl px-4 py-3.5 flex items-center gap-3 no-underline text-texte active:opacity-80"
      >
        <span className="flex-1 text-sm font-semibold">
          Gérer les catégories et le classement
        </span>
        <IcChevron taille={18} className="text-doux" />
      </Link>

      <button
        type="button"
        onClick={ouvrirAjout}
        aria-label="Ajouter une dépense"
        className="fixed right-5 bottom-[calc(96px+env(safe-area-inset-bottom))] min-[900px]:bottom-8 min-[900px]:right-10 z-40 w-16 h-16 rounded-full bg-[#FF8A7A] text-fond shadow-xl shadow-black/50 flex items-center justify-center active:scale-95 transition-transform"
      >
        <IcPlus taille={30} strokeWidth={2.6} />
      </button>

      <PanneauImport
        ouvert={importOuvert}
        onFermer={() => ouvrirImport(false)}
      />
      {edition && (
        <PanneauOperation
          op={edition}
          categories={categories}
          onFermer={() => setEdition(null)}
        />
      )}
      {enveloppe && (
        <PanneauLigne
          groupe="variable"
          ligne={enveloppe === "nouvelle" ? undefined : enveloppe}
          lignes={lignes}
          ops={operations}
          categories={categories}
          mois={mois}
          onFermer={() => setEnveloppe(null)}
        />
      )}
    </Page>
  );
}

function LigneOperation({
  op,
  cat,
  derniere,
  onClick,
}: {
  op: Operation;
  cat?: Categorie;
  derniere: boolean;
  onClick: () => void;
}) {
  const { masque } = useMasque();
  const transfert = cat?.type === "transfert";
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full flex items-center gap-3 py-3 text-left ${derniere ? "" : "border-b border-ligne"}`}
    >
      <span
        className="w-10 h-10 rounded-[14px] shrink-0 flex items-center justify-center text-[19px]"
        style={{
          background: `${cat?.couleur ?? "#64748B"}29`,
          color: cat?.couleur ?? "#94A3B8",
        }}
        aria-hidden="true"
      >
        {emojiDe(cat)}
      </span>
      <span className="flex-1 min-w-0 flex flex-col">
        <span className="text-[14px] truncate">
          {libelleLisible(op.libelle)}
        </span>
        <span className="text-xs text-doux truncate">
          {cat?.nom ?? "Non classé"} ·{" "}
          {op.source === "manuel" ? "Saisie" : op.compte}
          {op.note && op.source !== "dime" ? ` · ${op.note}` : ""}
        </span>
      </span>
      <span
        className={`font-titre font-semibold text-[14px] whitespace-nowrap ${transfert ? "text-doux" : op.montant > 0 ? "text-menthe" : ""}`}
      >
        {masque
          ? "•••• €"
          : `${op.montant > 0 ? "+" : "−"}${eurosCentimes(Math.abs(op.montant))}`}
      </span>
    </button>
  );
}

function PanneauOperation({
  op,
  categories,
  onFermer,
}: {
  op: Operation | null;
  categories: Categorie[];
  onFermer: () => void;
}) {
  const [libelle, setLibelle] = useState(op ? libelleLisible(op.libelle) : "");
  const [montant, setMontant] = useState(
    op ? String(Math.abs(op.montant)).replace(".", ",") : "",
  );
  const [entree, setEntree] = useState(op ? op.montant > 0 : false);
  const [date, setDate] = useState(op?.date ?? aujourdhui());
  const [categorieId, setCategorieId] = useState(
    op?.categorieId ?? CAT_NON_CLASSE,
  );
  const [note, setNote] = useState(
    op?.source === "dime" ? "" : (op?.note ?? ""),
  );
  const [apprendre, setApprendre] = useState(false);
  const [motCle, setMotCle] = useState(op ? motCleSuggere(op.libelle) : "");
  const [confirmer, setConfirmer] = useState(false);

  const importee = op && op.source !== "manuel" && op.source !== "dime";
  const categorieChangee = op && categorieId !== op.categorieId;
  const ORDRE_TYPES = { depense: 0, fixe: 1, revenu: 2, transfert: 3 };
  const triees = [...categories].sort(
    (a, b) => ORDRE_TYPES[a.type] - ORDRE_TYPES[b.type] || a.ordre - b.ordre,
  );
  const valide = libelle.trim() !== "" && lireMontant(montant) > 0;

  const enregistrer = async (e: FormEvent) => {
    e.preventDefault();
    if (!valide) return;
    const valeur = Math.abs(lireMontant(montant)) * (entree ? 1 : -1);
    await enregistrerOperation({
      id: op?.id ?? nouvelId(),
      // Un libellé importé reste intact (il sert au classement) sauf si l'utilisateur l'a réécrit.
      libelle:
        op && libelle === libelleLisible(op.libelle)
          ? op.libelle
          : libelle.trim(),
      montant: valeur,
      date,
      compte: op?.compte ?? "Saisie",
      categorieId,
      categorieManuelle: op
        ? op.categorieManuelle || categorieChangee || undefined
        : true,
      note: note.trim() || (op?.source === "dime" ? op.note : undefined),
    });
    if (apprendre && categorieChangee && motCle.trim()) {
      await apprendreMotCle(categorieId, motCle);
      await reclasserTout();
    }
    onFermer();
  };

  return (
    <Panneau
      titre={op ? "Opération" : "Nouvelle opération"}
      ouvert
      onFermer={onFermer}
    >
      <form onSubmit={enregistrer} className="flex flex-col gap-4">
        {op && (
          <p className="m-0 text-xs text-doux">
            {NOMS_SOURCES[op.source]}
            {op.source !== "manuel" && op.libelle !== libelleLisible(op.libelle)
              ? ` · « ${op.libelle} »`
              : ""}
          </p>
        )}
        <div
          className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-fond"
          role="group"
          aria-label="Sens"
        >
          {[false, true].map((v) => (
            <button
              key={String(v)}
              type="button"
              aria-pressed={entree === v}
              onClick={() => setEntree(v)}
              className={`h-11 rounded-xl text-sm font-semibold ${entree === v ? "bg-carte text-texte" : "text-doux"}`}
            >
              {v ? "Entrée d’argent" : "Dépense"}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-[1fr_auto] gap-3">
          <Champ libelle="Montant (€)">
            <input
              className={classeSaisie}
              inputMode="decimal"
              value={montant}
              onChange={(e) => setMontant(e.target.value)}
              placeholder="0,00"
              required
              autoFocus={!op}
            />
          </Champ>
          <Champ libelle="Date">
            <input
              className={`${classeSaisie} w-[150px]`}
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
            />
          </Champ>
        </div>
        <Champ libelle="Libellé">
          <input
            className={classeSaisie}
            value={libelle}
            onChange={(e) => setLibelle(e.target.value)}
            placeholder="Courses, essence…"
            required
          />
        </Champ>

        <div className="flex flex-col gap-2">
          <span className="text-[13px] text-doux">Catégorie</span>
          <div className="flex flex-wrap gap-2">
            {triees.map((c) => (
              <button
                key={c.id}
                type="button"
                aria-pressed={categorieId === c.id}
                onClick={() => setCategorieId(c.id)}
                className="h-9 px-3 rounded-full text-[13px] font-medium border"
                style={
                  categorieId === c.id
                    ? {
                        background: c.couleur,
                        color: "#0B1120",
                        borderColor: c.couleur,
                      }
                    : { borderColor: "#1E293B", color: "#CBD5E1" }
                }
              >
                {c.emoji ? `${c.emoji} ` : ""}
                {c.nom}
              </button>
            ))}
          </div>
        </div>

        {importee && categorieChangee && (
          <div className="flex flex-col gap-2 p-3 rounded-2xl bg-fond">
            <label className="flex items-center gap-3 text-sm">
              <input
                type="checkbox"
                checked={apprendre}
                onChange={(e) => setApprendre(e.target.checked)}
                className="w-5 h-5 accent-[#5EEAD4]"
              />
              Toujours classer ainsi les opérations contenant :
            </label>
            {apprendre && (
              <input
                className={classeSaisie}
                value={motCle}
                onChange={(e) => setMotCle(e.target.value)}
                aria-label="Mot-clé"
              />
            )}
          </div>
        )}

        <Champ libelle="Note (facultatif)">
          <input
            className={classeSaisie}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={
              op?.source === "dime" || op?.note
                ? op?.note
                : "Avec qui, pourquoi…"
            }
          />
        </Champ>

        <Bouton type="submit" disabled={!valide}>
          Enregistrer
        </Bouton>
        {op &&
          (confirmer ? (
            <div className="grid grid-cols-2 gap-2">
              <Bouton variante="secondaire" onClick={() => setConfirmer(false)}>
                Annuler
              </Bouton>
              <Bouton
                variante="danger"
                onClick={async () => {
                  await supprimerOperation(op.id);
                  onFermer();
                }}
              >
                Supprimer
              </Bouton>
            </div>
          ) : (
            <Bouton variante="danger" onClick={() => setConfirmer(true)}>
              Supprimer l’opération
            </Bouton>
          ))}
      </form>
    </Panneau>
  );
}
