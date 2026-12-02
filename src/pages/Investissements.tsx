import { useLiveQuery } from "dexie-react-hooks";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { db } from "../db";
import {
  bilanEnveloppe,
  dateFiscalePea,
  serieEnveloppe,
  serieTotale,
  TYPES_ENVELOPPE,
} from "../invest";
import { GraphiquePerf } from "../components/GraphiquePerf";
import { Courbe } from "../components/Courbe";
import { dateLongue, pourcent } from "../format";
import { Montant, useMasque } from "../components/Montant";
import { PanneauCours, PanneauEnveloppe } from "../components/PanneauxInvest";
import { PanneauImport } from "../components/PanneauImport";
import { Bouton, BoutonRond, Carte, Page } from "../components/ui";
import { IcChevron, IcImporter, IcPlus } from "../components/Icones";

export default function Investissements() {
  const { masque } = useMasque();
  const enveloppes = useLiveQuery(
    () => db.enveloppes.filter((e) => !e.deleted).toArray(),
    [],
  );
  const actifs = useLiveQuery(
    () => db.actifs.filter((a) => !a.deleted).toArray(),
    [],
  );
  const transactions = useLiveQuery(
    () => db.transactions.filter((t) => !t.deleted).toArray(),
    [],
  );
  const [creation, setCreation] = useState(false);
  const [importer, setImporter] = useState(false);
  const [cours, setCours] = useState(false);

  const bilans = useMemo(
    () =>
      enveloppes && actifs && transactions
        ? [...enveloppes]
            .sort((a, b) => a.ordre - b.ordre)
            .map((e) => ({
              e,
              b: bilanEnveloppe(e, actifs, transactions),
              serie: serieEnveloppe(e, actifs, transactions),
            }))
        : null,
    [enveloppes, actifs, transactions],
  );
  const totale = useMemo(
    () =>
      enveloppes && actifs && transactions
        ? serieTotale(enveloppes, actifs, transactions)
        : [],
    [enveloppes, actifs, transactions],
  );
  if (!bilans) return null;

  const total = bilans.reduce((a, x) => a + x.b.valeur, 0);
  const investi = bilans.reduce((a, x) => a + x.b.investi, 0);
  const pv = total - investi;
  const frais = bilans.reduce((a, x) => a + x.b.frais, 0);

  return (
    <Page
      titre="Investissements"
      retour
      action={
        <BoutonRond
          libelle="Importer un relevé"
          onClick={() => setImporter(true)}
        >
          <IcImporter taille={20} />
        </BoutonRond>
      }
    >
      <section
        className="rounded-[28px] p-5 flex flex-col gap-1.5"
        style={{ background: "#0F2236" }}
      >
        <span className="text-xs tracking-[0.06em] uppercase text-[#A5BFD6]">
          Valeur des investissements
        </span>
        <span className="font-titre font-bold text-[38px] leading-tight">
          <Montant valeur={total} />
        </span>
        {investi > 0 && (
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className={`px-2.5 py-1 rounded-full text-[13px] font-semibold ${pv >= 0 ? "bg-menthe/12 text-menthe" : "bg-rouge/12 text-rouge"}`}
            >
              {masque ? "••" : pourcent(investi ? pv / investi : 0)}
            </span>
            <span className="text-[13px] text-[#A5BFD6]">
              <Montant valeur={pv} signe /> de plus-value · investi{" "}
              <Montant valeur={investi} />
              {frais > 0 && (
                <>
                  {" "}
                  · frais <Montant valeur={frais} centimes />
                </>
              )}
            </span>
          </div>
        )}
        <div className="mt-2">
          <GraphiquePerf points={totale} couleur="#38BDF8" />
        </div>
      </section>

      {bilans.length > 0 && (
        <button
          type="button"
          onClick={() => setCours(true)}
          className="h-12 rounded-2xl bg-carte font-semibold text-[15px]"
        >
          Mettre à jour les cours
        </button>
      )}

      {bilans.length === 0 ? (
        <Carte className="flex flex-col gap-3 p-5">
          <p className="m-0 font-titre font-bold text-lg">
            Ajoute tes enveloppes
          </p>
          <p className="m-0 text-[14px] text-doux leading-relaxed">
            Crée ton PEA et ton compte-titres, puis saisis tes dépôts et tes
            ordres. Tu peux aussi déposer ton relevé PDF Trade Republic : les
            ordres du plan d’investissement, les versements PEA et les
            dividendes se rangent tout seuls.
          </p>
          <Bouton onClick={() => setCreation(true)}>
            <IcPlus taille={18} /> Créer une enveloppe
          </Bouton>
          <Bouton variante="secondaire" onClick={() => setImporter(true)}>
            <IcImporter taille={18} /> Importer un relevé PDF
          </Bouton>
        </Carte>
      ) : (
        bilans.map(({ e, b, serie }) => {
          const t = TYPES_ENVELOPPE[e.type];
          const fiscal =
            e.type === "PEA" && e.ouverture
              ? dateFiscalePea(e.ouverture)
              : null;
          return (
            <Link
              key={e.id}
              to={`/investissements/${e.id}`}
              className="rounded-3xl p-4 flex flex-col gap-3 no-underline text-texte active:opacity-80 border"
              style={{
                background: `linear-gradient(150deg, ${t.couleur}24, #131B2E 68%)`,
                borderColor: `${t.couleur}38`,
              }}
            >
              <div className="flex items-center gap-3">
                <span
                  className="w-11 h-11 rounded-[14px] flex items-center justify-center text-[22px]"
                  style={{ background: `${t.couleur}29` }}
                  aria-hidden="true"
                >
                  {t.emoji}
                </span>
                <span className="flex-1 min-w-0 flex flex-col">
                  <span className="text-[16px] font-semibold truncate">
                    {e.nom}
                  </span>
                  <span
                    className="text-xs truncate"
                    style={{ color: `${t.couleur}` }}
                  >
                    {[
                      e.banque,
                      `${b.positions.length} ligne${b.positions.length > 1 ? "s" : ""}`,
                      `${b.nbOrdres} ordre${b.nbOrdres > 1 ? "s" : ""}`,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
                <IcChevron taille={18} className="text-doux" />
              </div>
              <div className="flex items-end justify-between gap-2">
                <span className="font-titre font-bold text-[26px] leading-none">
                  <Montant valeur={b.valeur} />
                </span>
                {b.investi > 0 && (
                  <span
                    className={`text-sm font-semibold ${b.plusValue >= 0 ? "text-menthe" : "text-rouge"}`}
                  >
                    <Montant valeur={b.plusValue} signe /> (
                    {masque ? "••" : pourcent(b.performance)})
                  </span>
                )}
              </div>
              {!masque && serie.length >= 2 && (
                <Courbe
                  points={serie.map((p) => ({
                    date: p.date,
                    valeur: p.valeur,
                  }))}
                  couleur={t.couleur}
                  hauteur={56}
                  libelle="Valeur"
                  forme="monotone"
                />
              )}
              <div className="grid grid-cols-3 gap-2 text-center">
                {(
                  [
                    [
                      !b.especesSuivies ? "Investi" : "Dépôts",
                      !b.especesSuivies ? b.investi : b.depots,
                    ],
                    ["Achats", b.achats],
                    ["Frais", b.frais],
                  ] as const
                ).map(([l, v]) => (
                  <div key={l} className="rounded-2xl py-2 bg-black/20">
                    <div className="font-titre font-semibold text-[14px]">
                      <Montant valeur={v} centimes={l === "Frais"} />
                    </div>
                    <div className="text-[11px] text-doux">{l}</div>
                  </div>
                ))}
              </div>
              {fiscal && (
                <span className="text-xs text-doux">
                  Exonération d’impôt sur les gains le {dateLongue(fiscal)}
                </span>
              )}
            </Link>
          );
        })
      )}

      {bilans.length > 0 && (
        <button
          type="button"
          onClick={() => setCreation(true)}
          className="rounded-3xl border border-dashed border-ligne h-14 flex items-center justify-center gap-2 text-doux text-sm"
        >
          <IcPlus taille={18} /> Ajouter une enveloppe (assurance-vie, crypto…)
        </button>
      )}

      {creation && (
        <PanneauEnveloppe
          nb={bilans.length}
          onFermer={() => setCreation(false)}
        />
      )}
      <PanneauImport ouvert={importer} onFermer={() => setImporter(false)} />
      {cours && actifs && transactions && (
        <PanneauCours
          actifs={actifs}
          transactions={transactions}
          onFermer={() => setCours(false)}
        />
      )}
    </Page>
  );
}
