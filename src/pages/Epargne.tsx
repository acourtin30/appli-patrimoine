import { useLiveQuery } from "dexie-react-hooks";
import { useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import {
  db,
  enregistrerLivret,
  nouvelId,
  rejouer,
  type Compte,
  type TypeCompte,
} from "../db";
import { lireMontant } from "../format";
import { Montant, useMasque } from "../components/Montant";
import { Courbe } from "../components/Courbe";
import {
  PanneauMouvement,
  type SensMouvement,
} from "../components/PanneauMouvement";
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
import { IcPlus } from "../components/Icones";
import {
  couleursComptes,
  emojiCompte,
  estEpargne,
  PALETTE_EPARGNE,
  TYPES_COMPTE,
} from "../epargne";

/** Modèles proposés à la création. Plafonds réglementaires (stables) ; les taux changent : ils restent à saisir. */
const MODELES: Record<TypeCompte, { nom: string; plafond?: number }[]> = {
  livret: [
    { nom: "Livret A", plafond: 22950 },
    { nom: "LDDS", plafond: 12000 },
    { nom: "LEP", plafond: 10000 },
    { nom: "Livret Jeune", plafond: 1600 },
  ],
  courant: [{ nom: "Compte courant" }, { nom: "Compte joint" }],
  plateforme: [
    { nom: "Trade Republic (espèces)" },
    { nom: "Kraken (euros)" },
    { nom: "PayPal" },
    { nom: "Revolut" },
  ],
};

/** Premier emoji d'un texte (gère les emojis composés : drapeaux, familles, tons de peau…). */
function premierEmoji(texte: string): string | undefined {
  const seg =
    typeof Intl !== "undefined" && "Segmenter" in Intl
      ? [
          ...new Intl.Segmenter("fr", { granularity: "grapheme" }).segment(
            texte,
          ),
        ].map((x) => x.segment)
      : [...texte];
  return seg.find((g) =>
    /\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(g),
  );
}

const EMOJIS = [
  "💶",
  "🤝",
  "🌱",
  "🏠",
  "🎒",
  "🐷",
  "🏦",
  "💳",
  "📱",
  "💼",
  "🪙",
  "💰",
  "🛟",
  "✈️",
  "🚗",
  "🎓",
  "🎁",
  "💍",
  "🏖️",
  "🩺",
  "🐶",
  "⭐",
];

export default function Epargne() {
  const { masque } = useMasque();
  const comptes = useLiveQuery(
    () => db.comptes.filter(estEpargne).toArray(),
    [],
  );
  const mouvements = useLiveQuery(
    () => db.mouvements.filter((m) => !m.deleted).toArray(),
    [],
  );
  const [creation, setCreation] = useState(false);
  const [mouvement, setMouvement] = useState<{
    compte: Compte;
    sens: SensMouvement;
  } | null>(null);

  // Courbe de l'épargne totale : chaque compte rejoué, sommé aux dates où quelque chose a bougé.
  const courbe = useMemo(() => {
    if (!comptes || !mouvements) return [];
    const parCompte = comptes.map((l) =>
      rejouer(mouvements.filter((m) => m.compteId === l.id)),
    );
    const dates = [...new Set(parCompte.flat().map((p) => p.date))].sort();
    return dates.map((date) => ({
      date,
      valeur: parCompte.reduce((tot, pts) => {
        const avant = pts.filter((p) => p.date <= date);
        return tot + (avant.length ? avant[avant.length - 1].solde : 0);
      }, 0),
    }));
  }, [comptes, mouvements]);

  if (!comptes) return null;
  const couleurs = couleursComptes(comptes);
  const total = comptes.reduce((a, c) => a + c.solde, 0);
  const interets = comptes.reduce(
    (a, c) => a + (c.solde * (c.taux ?? 0)) / 100,
    0,
  );
  const livrets = comptes
    .filter((c) => c.type === "livret")
    .sort((a, b) => b.solde - a.solde);
  const autres = comptes
    .filter((c) => c.type !== "livret")
    .sort((a, b) => b.solde - a.solde);
  const parts = [...comptes]
    .filter((c) => c.solde > 0)
    .sort((a, b) => b.solde - a.solde);
  const resume = [
    livrets.length &&
      `${livrets.length} livret${livrets.length > 1 ? "s" : ""}`,
    autres.length && `${autres.length} compte${autres.length > 1 ? "s" : ""}`,
  ]
    .filter(Boolean)
    .join(" · ");

  const carte = (c: Compte) => {
    const coul = couleurs.get(c.id)!;
    return (
      <section
        key={c.id}
        className="rounded-[26px] p-4 flex flex-col gap-3 border"
        style={{
          background: `linear-gradient(150deg, ${coul}1C, #131B2E 65%)`,
          borderColor: `${coul}30`,
        }}
      >
        <Link
          to={`/epargne/${c.id}`}
          className="flex items-center gap-3 no-underline text-texte"
        >
          <span
            className="w-11 h-11 rounded-[14px] flex items-center justify-center shrink-0 text-[21px]"
            style={{ background: `${coul}2B` }}
            aria-hidden="true"
          >
            {emojiCompte(c)}
          </span>
          <span className="flex-1 min-w-0 flex flex-col">
            <span className="text-[16px] font-semibold truncate">{c.nom}</span>
            <span className="text-xs truncate" style={{ color: `${coul}CC` }}>
              {[
                c.type !== "livret" ? TYPES_COMPTE[c.type].nom : null,
                c.etablissement,
                c.taux != null ? `${String(c.taux).replace(".", ",")} %` : null,
              ]
                .filter(Boolean)
                .join(" · ") || "Voir le détail"}
            </span>
          </span>
          <span className="font-titre font-bold text-[18px] whitespace-nowrap">
            <Montant valeur={c.solde} centimes />
          </span>
        </Link>
        {c.plafond ? (
          <div className="flex flex-col gap-1">
            <Jauge valeur={c.solde / c.plafond} couleur={coul} />
            <span className="text-[11px] text-doux">
              {Math.round((c.solde / c.plafond) * 100)} % du plafond (
              <Montant valeur={c.plafond} />)
            </span>
          </div>
        ) : null}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setMouvement({ compte: c, sens: "retrait" })}
            className="h-10 rounded-2xl bg-black/25 text-doux font-semibold text-[14px]"
            aria-label={`Retrait sur ${c.nom}`}
          >
            − Retrait
          </button>
          <button
            type="button"
            onClick={() => setMouvement({ compte: c, sens: "versement" })}
            className="h-10 rounded-2xl font-semibold text-[14px]"
            style={{ background: `${coul}26`, color: coul }}
            aria-label={`Versement sur ${c.nom}`}
          >
            + Versement
          </button>
        </div>
      </section>
    );
  };

  return (
    <Page
      titre="Épargne"
      retour
      action={
        <BoutonRond
          libelle="Ajouter un compte"
          onClick={() => setCreation(true)}
        >
          <IcPlus taille={20} />
        </BoutonRond>
      }
    >
      <section
        className="rounded-[28px] p-5 flex flex-col gap-1"
        style={{ background: "#10262B" }}
      >
        <span className="text-xs tracking-[0.06em] uppercase text-[#A7C9C4]">
          Épargne disponible{resume ? ` · ${resume}` : ""}
        </span>
        <span className="font-titre font-bold text-[34px] leading-tight">
          <Montant valeur={total} />
        </span>
        <span className="text-[13px] text-[#A7C9C4]">
          Intérêts estimés sur un an : <Montant valeur={interets} />
        </span>
        <div className="mt-2">
          <Courbe points={courbe} libelle="Épargne" />
        </div>
        {parts.length > 1 && total > 0 && (
          <div className="flex flex-col gap-1.5 mt-2">
            <div
              className="flex h-2.5 rounded-full overflow-hidden gap-[3px]"
              role="img"
              aria-label="Répartition entre les comptes"
            >
              {parts.map((c) => (
                <div
                  key={c.id}
                  style={{
                    width: `${(c.solde / total) * 100}%`,
                    background: couleurs.get(c.id),
                  }}
                />
              ))}
            </div>
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[#A7C9C4]">
              {parts.map((c) => (
                <span key={c.id} className="flex items-center gap-1">
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ background: couleurs.get(c.id) }}
                  />
                  {c.nom}{" "}
                  {masque ? "" : `${Math.round((c.solde / total) * 100)} %`}
                </span>
              ))}
            </div>
          </div>
        )}
      </section>

      {comptes.length === 0 ? (
        <Carte className="flex flex-col gap-3 p-5">
          <p className="m-0 text-[14px] text-doux leading-relaxed">
            Ajoute tes livrets et tes autres comptes (compte courant, espèces
            sur une plateforme…) à la main, ou importe ton relevé Banque Postale
            : le Livret A et le LEP seront créés et mis à jour automatiquement.
          </p>
          <Bouton onClick={() => setCreation(true)}>
            <IcPlus taille={18} /> Ajouter un compte
          </Bouton>
        </Carte>
      ) : (
        <>
          {livrets.length > 0 && (
            <div className="flex flex-col gap-2.5">
              {autres.length > 0 && (
                <h2 className="m-0 px-1 text-sm font-semibold text-doux">
                  Livrets
                </h2>
              )}
              {livrets.map(carte)}
            </div>
          )}
          {autres.length > 0 && (
            <div className="flex flex-col gap-2.5">
              <h2 className="m-0 px-1 text-sm font-semibold text-doux">
                Comptes
              </h2>
              {autres.map(carte)}
            </div>
          )}
        </>
      )}

      {creation && <PanneauLivret onFermer={() => setCreation(false)} />}
      {mouvement && (
        <PanneauMouvement
          compte={mouvement.compte}
          sens={mouvement.sens}
          onFermer={() => setMouvement(null)}
        />
      )}
    </Page>
  );
}

/** Création ou modification d'un compte d'épargne : livret, compte courant ou plateforme (le solde, lui, bouge avec + / −). */
export function PanneauLivret({
  compte,
  onFermer,
}: {
  compte?: Compte;
  onFermer: () => void;
}) {
  const tous = useLiveQuery(() => db.comptes.filter(estEpargne).toArray(), []);
  const [type, setType] = useState<TypeCompte>(
    compte && compte.type !== "courant" && compte.type !== "plateforme"
      ? "livret"
      : (compte?.type ?? "livret"),
  );
  const [nom, setNom] = useState(compte?.nom ?? "");
  const [etablissement, setEtablissement] = useState(
    compte?.etablissement ?? "",
  );
  const [solde, setSolde] = useState("");
  const [taux, setTaux] = useState(
    compte?.taux != null ? String(compte.taux).replace(".", ",") : "",
  );
  const [plafond, setPlafond] = useState(
    compte?.plafond != null ? String(compte.plafond) : "",
  );
  const [emoji, setEmoji] = useState<string | undefined>(compte?.emoji);
  const [couleur, setCouleur] = useState<string | undefined>(compte?.couleur);
  const valide = nom.trim() !== "" && (compte || solde.trim() !== "");

  // Couleur par défaut : celle déjà attribuée au compte, ou la première libre
  const couleurAuto = useMemo(() => {
    const liste = tous ?? [];
    if (compte) return couleursComptes(liste).get(compte.id);
    return couleursComptes([
      ...liste,
      { id: "￿", type, nom, solde: 0, updatedAt: 0 },
    ]).get("￿");
  }, [tous, compte, type, nom]);
  const coul = couleur ?? couleurAuto ?? PALETTE_EPARGNE[0];
  const emojiAffiche =
    emoji ?? emojiCompte({ nom: nom || TYPES_COMPTE[type].nom, type });

  const enregistrer = async (e: FormEvent) => {
    e.preventDefault();
    if (!valide) return;
    await enregistrerLivret(
      {
        id: compte?.id ?? nouvelId(),
        type,
        nom: nom.trim(),
        etablissement: etablissement.trim() || undefined,
        taux: taux.trim() ? lireMontant(taux) : undefined,
        plafond:
          type === "livret" && plafond.trim()
            ? lireMontant(plafond)
            : undefined,
        emoji,
        // À la création, on fige la couleur proposée pour qu'elle ne change pas quand d'autres comptes arrivent
        couleur: couleur ?? (compte ? undefined : coul),
      },
      compte ? undefined : lireMontant(solde),
    );
    onFermer();
  };

  return (
    <Panneau
      titre={compte ? "Modifier le compte" : "Nouveau compte"}
      ouvert
      onFermer={onFermer}
    >
      <form onSubmit={enregistrer} className="flex flex-col gap-4">
        <div
          className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-fond"
          role="group"
          aria-label="Type de compte"
        >
          {(Object.keys(TYPES_COMPTE) as TypeCompte[]).map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={type === t}
              onClick={() => setType(t)}
              className={`h-10 rounded-xl text-[13px] font-semibold ${type === t ? "bg-carte text-texte" : "text-doux"}`}
            >
              {TYPES_COMPTE[t].nom}
            </button>
          ))}
        </div>
        {!compte && (
          <div className="flex flex-wrap gap-2">
            {MODELES[type].map((m) => (
              <button
                key={m.nom}
                type="button"
                onClick={() => {
                  setNom(m.nom);
                  setPlafond(m.plafond ? String(m.plafond) : "");
                }}
                className="h-9 px-3.5 rounded-full text-[13px] font-medium"
                style={{ background: `${coul}1F`, color: coul }}
              >
                {m.nom}
              </button>
            ))}
          </div>
        )}

        <div className="flex items-center gap-3">
          <span
            className="w-14 h-14 rounded-[18px] flex items-center justify-center text-[28px] shrink-0"
            style={{ background: `${coul}2B` }}
            aria-hidden="true"
          >
            {emojiAffiche}
          </span>
          <div className="flex-1 min-w-0">
            <Champ libelle="Nom">
              <input
                className={classeSaisie}
                value={nom}
                onChange={(e) => setNom(e.target.value)}
                placeholder={
                  type === "livret"
                    ? "Livret A"
                    : type === "courant"
                      ? "Compte courant"
                      : "Trade Republic (espèces)"
                }
                required
              />
            </Champ>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <span className="text-[13px] text-doux">
            Emoji{emoji && !EMOJIS.includes(emoji) ? ` : ${emoji}` : ""}
          </span>
          <input
            className={classeSaisie}
            value=""
            onChange={(e) => {
              const x = premierEmoji(e.target.value);
              if (x) setEmoji(x);
            }}
            placeholder="Tape n’importe quel emoji (clavier 😀)…"
            aria-label="Emoji personnalisé"
            enterKeyHint="done"
          />
          <div
            className="grid grid-cols-8 gap-1.5"
            role="group"
            aria-label="Emoji du compte"
          >
            {EMOJIS.map((x) => (
              <button
                key={x}
                type="button"
                aria-pressed={emojiAffiche === x}
                onClick={() => setEmoji(emoji === x ? undefined : x)}
                className="h-10 rounded-xl text-[20px] transition-colors"
                style={{
                  background:
                    emojiAffiche === x ? `${coul}33` : "rgba(255,255,255,0.04)",
                  outline: emojiAffiche === x ? `2px solid ${coul}` : "none",
                }}
              >
                {x}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <span className="text-[13px] text-doux">Couleur</span>
          <div
            className="flex flex-wrap gap-2.5"
            role="group"
            aria-label="Couleur du compte"
          >
            {PALETTE_EPARGNE.map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={coul === c}
                aria-label={`Couleur ${c}`}
                onClick={() => setCouleur(c)}
                className="w-9 h-9 rounded-full transition-transform"
                style={{
                  background: c,
                  boxShadow:
                    coul === c ? `0 0 0 3px #0B1120, 0 0 0 5px ${c}` : "none",
                  transform: coul === c ? "scale(1.05)" : "none",
                }}
              />
            ))}
          </div>
        </div>

        <Champ libelle="Établissement">
          <input
            className={classeSaisie}
            value={etablissement}
            onChange={(e) => setEtablissement(e.target.value)}
            placeholder="Banque Postale, Trade Republic…"
          />
        </Champ>
        {!compte && (
          <Champ libelle="Solde actuel (€)">
            <input
              className={classeSaisie}
              inputMode="decimal"
              value={solde}
              onChange={(e) => setSolde(e.target.value)}
              placeholder="0,00"
              required
            />
          </Champ>
        )}
        <div
          className={`grid ${type === "livret" ? "grid-cols-2" : "grid-cols-1"} gap-3`}
        >
          <Champ
            libelle={
              type === "livret"
                ? "Taux (%)"
                : "Taux de rémunération (%), si le compte rapporte"
            }
          >
            <input
              className={classeSaisie}
              inputMode="decimal"
              value={taux}
              onChange={(e) => setTaux(e.target.value)}
              placeholder="ex. 2,4"
            />
          </Champ>
          {type === "livret" && (
            <Champ libelle="Plafond (€)">
              <input
                className={classeSaisie}
                inputMode="decimal"
                value={plafond}
                onChange={(e) => setPlafond(e.target.value)}
                placeholder="22950"
              />
            </Champ>
          )}
        </div>
        <Bouton type="submit" disabled={!valide}>
          Enregistrer
        </Bouton>
      </form>
    </Panneau>
  );
}
