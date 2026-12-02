import { useLiveQuery } from "dexie-react-hooks";
import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { db, type Actif, type Transaction, type TypeTransaction } from "../db";
import {
  bilanEnveloppe,
  dateFiscalePea,
  PLAFOND_PEA,
  serieCours,
  serieEnveloppe,
  tempsRestant,
  TYPES_ENVELOPPE,
  type Position,
} from "../invest";
import { GraphiquePerf } from "../components/GraphiquePerf";
import { Courbe } from "../components/Courbe";
import {
  dateCourte,
  dateLongue,
  euros,
  eurosCentimes,
  pourcent,
} from "../format";
import { Montant, useMasque } from "../components/Montant";
import {
  PanneauActif,
  PanneauCours,
  PanneauEnveloppe,
  PanneauTransaction,
} from "../components/PanneauxInvest";
import { PanneauImport } from "../components/PanneauImport";
import { Carte, Jauge } from "../components/ui";
import { IcImporter, IcRetour } from "../components/Icones";
import {
  FLAT_TAX_CRYPTO,
  pieceCrypto,
  qteCrypto,
  SEUIL_CESSIONS_CRYPTO,
  symboleCrypto,
} from "../crypto";

const NOMS: Record<TypeTransaction, string> = {
  depot: "Dépôt",
  retrait: "Retrait",
  achat: "Achat",
  vente: "Vente",
  dividende: "Dividende",
  frais: "Frais",
};
const qte = (n: number) =>
  n.toLocaleString("fr-FR", { maximumFractionDigits: 5 });

export default function EnveloppeInvest() {
  const { id = "" } = useParams();
  const naviguer = useNavigate();
  const { masque } = useMasque();
  const env = useLiveQuery(() => db.enveloppes.get(id), [id]);
  const actifs = useLiveQuery(
    () =>
      db.actifs
        .where("enveloppeId")
        .equals(id)
        .filter((a) => !a.deleted)
        .toArray(),
    [id],
  );
  const transactions = useLiveQuery(
    () =>
      db.transactions
        .where("enveloppeId")
        .equals(id)
        .filter((t) => !t.deleted)
        .toArray(),
    [id],
  );
  const nb = useLiveQuery(() => db.enveloppes.count(), []);
  const [panneau, setPanneau] = useState<
    | { type: "transaction"; t?: Transaction; typeInitial?: TypeTransaction }
    | { type: "actif"; a: Actif; p?: Position }
    | { type: "modifier" }
    | { type: "import" }
    | { type: "cours" }
    | null
  >(null);

  const bilan = useMemo(
    () =>
      env && actifs && transactions
        ? bilanEnveloppe(env, actifs, transactions)
        : null,
    [env, actifs, transactions],
  );
  const serie = useMemo(
    () =>
      env && actifs && transactions
        ? serieEnveloppe(env, actifs, transactions)
        : [],
    [env, actifs, transactions],
  );

  if (env === undefined || !actifs || !transactions) return null;
  if (!env || env.deleted || !bilan) {
    return (
      <div className="flex flex-col gap-4">
        <p className="text-doux">Cette enveloppe n’existe plus.</p>
        <Link to="/investissements" className="text-menthe">
          Retour aux investissements
        </Link>
      </div>
    );
  }

  const t = TYPES_ENVELOPPE[env.type];
  const fiscal =
    env.type === "PEA" && env.ouverture ? dateFiscalePea(env.ouverture) : null;
  const parActif = new Map(actifs.map((a) => [a.id, a]));
  const historique = [...transactions].sort(
    (a, b) => b.date.localeCompare(a.date) || b.updatedAt - a.updatedAt,
  );
  const avecCibles = bilan.positions.some((p) => p.actif.cible != null);
  // Conseil de rééquilibrage : l'actif le plus en dessous de sa cible
  const enRetard = avecCibles
    ? [...bilan.positions]
        .filter((p) => p.actif.cible != null)
        .sort(
          (a, b) =>
            a.poids * 100 -
            (a.actif.cible ?? 0) -
            (b.poids * 100 - (b.actif.cible ?? 0)),
        )[0]
    : null;
  const coursAnciens = bilan.positions.some((p) => !p.coursSaisi);
  const crypto = env.type === "Crypto";
  const annee = new Date().getFullYear();
  const ventesAnnee = transactions
    .filter((x) => x.type === "vente" && x.date.startsWith(String(annee)))
    .reduce((a, x) => a + x.montant, 0);
  /** Libellé d'une quantité : « 0,0018 BTC » en crypto, « 3 parts » ailleurs */
  const libQte = (q: number, a?: Actif) =>
    crypto
      ? `${qteCrypto(q)} ${a ? symboleCrypto(a) : ""}`.trim()
      : `${qte(q)} part${q > 1 ? "s" : ""}`;

  const stats: [string, number, boolean?][] = crypto
    ? [
        ["Achats", bilan.achats],
        ["Ventes", bilan.ventes],
        ["Frais", bilan.frais, true],
      ]
    : !bilan.especesSuivies
      ? [
          ["Achats", bilan.achats],
          ["Ventes", bilan.ventes],
          ["Dividendes", bilan.dividendes, true],
          ["Frais", bilan.frais, true],
        ]
      : [
          ["Dépôts", bilan.depots],
          ["Achats", bilan.achats],
          ["Ventes", bilan.ventes],
          ["Frais", bilan.frais, true],
          ["Dividendes", bilan.dividendes, true],
          ["Liquidités", bilan.liquidites, true],
        ];

  return (
    <div className="flex flex-col gap-4">
      <header className="flex items-center gap-2 min-h-11">
        <Link
          to="/investissements"
          aria-label="Retour"
          className="w-11 h-11 -ml-2 rounded-full flex items-center justify-center text-doux active:bg-carte"
        >
          <IcRetour />
        </Link>
        <h1 className="flex-1 font-titre font-bold text-[26px] tracking-tight m-0 truncate">
          {env.nom}
        </h1>
        <button
          type="button"
          onClick={() => setPanneau({ type: "modifier" })}
          className="h-11 px-4 rounded-full bg-carte text-sm font-semibold"
        >
          Modifier
        </button>
      </header>

      <section
        className="rounded-[28px] p-5 flex flex-col gap-2 border"
        style={{
          background: `linear-gradient(150deg, ${t.couleur}2B, ${t.fond} 45%, #131B2E)`,
          borderColor: `${t.couleur}38`,
        }}
      >
        <span
          className="text-xs tracking-[0.06em] uppercase"
          style={{ color: t.couleur }}
        >
          {[t.nom, env.banque].filter(Boolean).join(" · ")}
        </span>
        <span className="font-titre font-bold text-[38px] leading-tight">
          <Montant valeur={bilan.valeur} centimes />
        </span>
        <div className="flex items-center gap-2 flex-wrap">
          <span
            className={`px-2.5 py-1 rounded-full text-[13px] font-semibold ${bilan.plusValue >= 0 ? "bg-menthe/12 text-menthe" : "bg-rouge/12 text-rouge"}`}
          >
            {masque ? "••" : pourcent(bilan.performance)}
          </span>
          <span className="text-[13px] text-doux">
            <Montant valeur={bilan.plusValue} signe /> sur{" "}
            <Montant valeur={bilan.investi} /> investis
          </span>
        </div>
        <div className="mt-1">
          <GraphiquePerf points={serie} couleur={t.couleur} />
        </div>
        <div
          className={`grid ${stats.length > 4 || stats.length === 3 ? "grid-cols-3" : "grid-cols-2"} gap-2 mt-2`}
        >
          {stats.map(([l, v, cts]) => (
            <div
              key={l}
              className="rounded-2xl py-2.5 px-2 bg-black/20 text-center"
            >
              <div className="font-titre font-semibold text-[15px]">
                <Montant valeur={v} centimes={cts} />
              </div>
              <div className="text-[11px] text-doux">{l}</div>
            </div>
          ))}
        </div>
        {crypto && (
          <div className="flex flex-col gap-1.5 mt-2">
            <span className="text-[13px]">
              {ventesAnnee <= SEUIL_CESSIONS_CRYPTO ? (
                <>
                  Ventes {annee} :{" "}
                  <strong>
                    <Montant valeur={ventesAnnee} />
                  </strong>{" "}
                  <span className="text-doux">
                    sur {euros(SEUIL_CESSIONS_CRYPTO)} : sous le seuil, pas
                    d’impôt
                  </span>
                </>
              ) : (
                <span className="text-ambre">
                  Ventes {annee} : <Montant valeur={ventesAnnee} />, au-dessus
                  de {euros(SEUIL_CESSIONS_CRYPTO)} : les plus-values de l’année
                  sont imposables (flat tax{" "}
                  {String(FLAT_TAX_CRYPTO * 100).replace(".", ",")} %).
                </span>
              )}
            </span>
            <Jauge
              valeur={ventesAnnee / SEUIL_CESSIONS_CRYPTO}
              couleur={
                ventesAnnee > SEUIL_CESSIONS_CRYPTO ? "#F87171" : t.couleur
              }
            />
            <span className="text-[11px] text-doux leading-relaxed">
              Seule une vente contre des euros compte ; un échange crypto contre
              crypto n’est pas imposable.
              {env.banque &&
              /kraken|binance|coinbase|bitpanda|bitstamp/i.test(env.banque)
                ? " Compte sur une plateforme étrangère : à déclarer chaque année (formulaire 3916-bis)."
                : ""}
            </span>
          </div>
        )}
        {fiscal && (
          <div className="flex flex-col gap-1.5 mt-2">
            <span className="text-[13px]">
              {tempsRestant(fiscal) === "atteint" ? (
                <span className="text-menthe">
                  Plus de 5 ans : gains exonérés d’impôt sur le revenu
                  (prélèvements sociaux seulement).
                </span>
              ) : (
                <>
                  Exonération d’impôt dans{" "}
                  <strong>{tempsRestant(fiscal)}</strong>{" "}
                  <span className="text-doux">({dateLongue(fiscal)})</span>
                </>
              )}
            </span>
            <Jauge valeur={bilan.depots / PLAFOND_PEA} couleur={t.couleur} />
            <span className="text-[11px] text-doux">
              Versements : <Montant valeur={bilan.depots} /> sur le plafond de{" "}
              {euros(PLAFOND_PEA)}
            </span>
          </div>
        )}
      </section>

      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() =>
            setPanneau({ type: "transaction", typeInitial: "achat" })
          }
          className="h-12 rounded-2xl font-semibold text-[15px]"
          style={{ background: `${t.couleur}26`, color: t.couleur }}
        >
          + Achat
        </button>
        <button
          type="button"
          onClick={() =>
            setPanneau({
              type: "transaction",
              typeInitial: !bilan.especesSuivies ? "vente" : "depot",
            })
          }
          className="h-12 rounded-2xl bg-carte font-semibold text-[15px]"
        >
          {!bilan.especesSuivies ? "Vente" : "+ Dépôt"}
        </button>
        <button
          type="button"
          onClick={() => setPanneau({ type: "import" })}
          className="h-12 rounded-2xl bg-carte font-semibold text-[15px] flex items-center justify-center gap-1.5"
        >
          <IcImporter taille={17} /> {crypto ? "Importer" : "PDF"}
        </button>
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex items-end justify-between px-1">
          <h2 className="m-0 text-sm font-semibold text-doux">Positions</h2>
          {bilan.positions.length > 0 && (
            <button
              type="button"
              onClick={() => setPanneau({ type: "cours" })}
              className={`text-[12px] font-semibold h-8 ${coursAnciens ? "text-ambre" : "text-doux"}`}
            >
              Mettre à jour les cours
            </button>
          )}
        </div>
        {bilan.positions.length === 0 ? (
          <Carte>
            <p className="m-0 text-sm text-doux">
              Aucune position. Ajoute un achat ou importe un relevé.
            </p>
          </Carte>
        ) : (
          <Carte className="!py-1">
            {bilan.positions.map((p, i) => (
              <button
                key={p.actif.id}
                type="button"
                onClick={() => setPanneau({ type: "actif", a: p.actif, p })}
                className={`w-full flex flex-col gap-1.5 py-3 text-left ${i < bilan.positions.length - 1 ? "border-b border-ligne" : ""}`}
              >
                <span className="flex items-start gap-3 w-full">
                  {crypto && <PastilleCrypto actif={p.actif} />}
                  <span className="flex-1 min-w-0 flex flex-col">
                    <span className="text-[15px] font-semibold truncate">
                      {p.actif.nom}
                      {crypto &&
                        symboleCrypto(p.actif) !==
                          p.actif.nom.toUpperCase() && (
                          <span className="text-doux font-normal text-xs">
                            {" "}
                            {symboleCrypto(p.actif)}
                          </span>
                        )}
                    </span>
                    <span className="text-xs text-doux">
                      {masque && crypto ? "••" : libQte(p.quantite, p.actif)} ·
                      PRU {masque ? "••" : eurosCentimes(p.pru)}
                    </span>
                  </span>
                  <span className="flex flex-col items-end">
                    <span className="font-titre font-semibold text-[15px]">
                      <Montant valeur={p.valeur} centimes />
                    </span>
                    <span
                      className={`text-xs font-semibold ${p.plusValue >= 0 ? "text-menthe" : "text-rouge"}`}
                    >
                      <Montant valeur={p.plusValue} signe /> (
                      {masque
                        ? "••"
                        : pourcent(p.cout ? p.plusValue / p.cout : 0)}
                      )
                    </span>
                  </span>
                </span>
                {!masque && serieCours(p.actif, transactions).length >= 2 && (
                  <div className="w-full pointer-events-none">
                    <Courbe
                      points={serieCours(p.actif, transactions)}
                      couleur={p.plusValue >= 0 ? "#5EEAD4" : "#F87171"}
                      hauteur={40}
                      libelle="Cours"
                      forme="monotone"
                    />
                  </div>
                )}
                <span className="text-[11px] text-doux">
                  {crypto ? `1 ${symboleCrypto(p.actif)} = ` : "Cours "}
                  {masque ? "••" : eurosCentimes(p.cours)}{" "}
                  {p.coursSaisi && p.coursDate
                    ? `au ${dateCourte(p.coursDate)}`
                    : "(dernier ordre)"}{" "}
                  · {Math.round(p.poids * 100)} % de l’enveloppe
                  {p.actif.cible != null ? ` · cible ${p.actif.cible} %` : ""}
                </span>
              </button>
            ))}
          </Carte>
        )}
      </div>

      {bilan.positions.length > 0 && (
        <div className="flex flex-col gap-2">
          <h2 className="m-0 text-sm font-semibold text-doux px-1">
            Stratégie
          </h2>
          <Carte className="flex flex-col gap-3">
            {avecCibles ? (
              <>
                {bilan.positions.map((p) => (
                  <div key={p.actif.id} className="flex flex-col gap-1">
                    <div className="flex justify-between text-[13px]">
                      <span className="truncate">{p.actif.nom}</span>
                      <span className="text-doux">
                        {Math.round(p.poids * 100)} %{" "}
                        <span className="text-xs">
                          / cible {p.actif.cible ?? 0} %
                        </span>
                      </span>
                    </div>
                    <div className="relative h-2 rounded-full bg-white/10">
                      <div
                        className="absolute inset-y-0 left-0 rounded-full"
                        style={{
                          width: `${p.poids * 100}%`,
                          background: t.couleur,
                        }}
                      />
                      {p.actif.cible != null && (
                        <div
                          className="absolute -top-1 -bottom-1 w-0.5 bg-texte"
                          style={{ left: `${Math.min(100, p.actif.cible)}%` }}
                          aria-hidden="true"
                        />
                      )}
                    </div>
                  </div>
                ))}
                {enRetard &&
                  enRetard.poids * 100 < (enRetard.actif.cible ?? 0) - 2 && (
                    <p className="m-0 text-[13px] text-doux">
                      Pour te rapprocher de ta stratégie, oriente tes prochains
                      achats vers{" "}
                      <strong className="text-texte">
                        {enRetard.actif.nom}
                      </strong>
                      .
                    </p>
                  )}
              </>
            ) : (
              <p className="m-0 text-[13px] text-doux">
                {crypto
                  ? "Touche une crypto pour fixer sa part visée (ex. 70 % Bitcoin, 20 % Ethereum, 10 % Solana)"
                  : "Touche une position pour fixer sa part visée (ex. 70 % S&P 500, 30 % Europe)"}{" "}
                : l’appli te dira où investir pour rester dans ta stratégie.
              </p>
            )}
          </Carte>
        </div>
      )}

      <div className="flex flex-col gap-2">
        <h2 className="m-0 text-sm font-semibold text-doux px-1">Historique</h2>
        {historique.length === 0 ? (
          <Carte>
            <p className="m-0 text-sm text-doux">Aucune opération.</p>
          </Carte>
        ) : (
          <Carte className="!py-1">
            {historique.map((x, i) => {
              const a = x.actifId ? parActif.get(x.actifId) : undefined;
              const entree =
                x.type === "depot" ||
                x.type === "vente" ||
                x.type === "dividende";
              return (
                <button
                  key={x.id}
                  type="button"
                  onClick={() => setPanneau({ type: "transaction", t: x })}
                  className={`w-full flex items-center gap-3 py-3 text-left ${i < historique.length - 1 ? "border-b border-ligne" : ""}`}
                >
                  {crypto && a && <PastilleCrypto actif={a} petite />}
                  <span className="flex-1 min-w-0 flex flex-col">
                    <span className="text-[14px] truncate">
                      {NOMS[x.type]}
                      {a ? ` · ${a.nom}` : ""}
                    </span>
                    <span className="text-xs text-doux truncate">
                      {dateLongue(x.date)}
                      {x.quantite
                        ? ` · ${masque && crypto ? "••" : libQte(x.quantite, a)} × ${masque ? "••" : eurosCentimes(x.cours ?? x.montant / x.quantite)}`
                        : ""}
                      {x.frais ? ` · frais ${eurosCentimes(x.frais)}` : ""}
                      {x.libelle ? ` · ${x.libelle}` : ""}
                    </span>
                  </span>
                  <span
                    className={`font-titre font-semibold text-[14px] whitespace-nowrap ${entree ? "text-menthe" : ""}`}
                  >
                    {masque
                      ? "•••• €"
                      : `${entree ? "+" : "−"}${eurosCentimes(x.montant)}`}
                  </span>
                </button>
              );
            })}
          </Carte>
        )}
      </div>

      {panneau?.type === "transaction" && (
        <PanneauTransaction
          enveloppe={env}
          actifs={actifs}
          transaction={panneau.t}
          typeInitial={panneau.typeInitial}
          onFermer={() => setPanneau(null)}
        />
      )}
      {panneau?.type === "actif" && (
        <PanneauActif
          actif={panneau.a}
          position={panneau.p}
          onFermer={() => setPanneau(null)}
        />
      )}
      {panneau?.type === "modifier" && (
        <PanneauEnveloppe
          enveloppe={env}
          nb={nb ?? 0}
          onFermer={() => setPanneau(null)}
          onSupprimee={() => naviguer("/investissements")}
        />
      )}
      {panneau?.type === "import" && (
        <PanneauImport ouvert onFermer={() => setPanneau(null)} />
      )}
      {panneau?.type === "cours" && (
        <PanneauCours
          actifs={actifs}
          transactions={transactions}
          onFermer={() => setPanneau(null)}
        />
      )}
    </div>
  );
}

/** Pastille ronde aux couleurs de la crypto (₿ orange pour Bitcoin…). */
function PastilleCrypto({ actif, petite }: { actif: Actif; petite?: boolean }) {
  const symbole = symboleCrypto(actif);
  const { couleur, signe } = pieceCrypto(symbole);
  return (
    <span
      className={`${petite ? "w-8 h-8 text-[15px]" : "w-10 h-10 text-[19px]"} rounded-full shrink-0 flex items-center justify-center font-bold text-white`}
      style={{ background: couleur, boxShadow: `0 0 0 3px ${couleur}33` }}
      aria-hidden="true"
    >
      {signe}
    </span>
  );
}
