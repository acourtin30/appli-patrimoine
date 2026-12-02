import { useLiveQuery } from "dexie-react-hooks";
import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  aujourdhui,
  db,
  rejouer,
  supprimerCompte,
  supprimerMouvement,
  type Mouvement,
} from "../db";
import { dateLongue, eurosCentimes } from "../format";
import { Montant, useMasque } from "../components/Montant";
import { Courbe } from "../components/Courbe";
import {
  PanneauMouvement,
  type SensMouvement,
} from "../components/PanneauMouvement";
import { Bouton, Carte, Jauge, Panneau } from "../components/ui";
import { IcImporter, IcRetour } from "../components/Icones";
import { PanneauImport } from "../components/PanneauImport";
import { PanneauLivret } from "./Epargne";
import {
  couleursComptes,
  emojiCompte,
  estEpargne,
  TYPES_COMPTE,
} from "../epargne";

const LIBELLES: Record<Mouvement["type"], string> = {
  versement: "Versement",
  retrait: "Retrait",
  interets: "Intérêts",
  releve: "Solde",
};

export default function Livret() {
  const { id = "" } = useParams();
  const naviguer = useNavigate();
  const { masque } = useMasque();
  const compte = useLiveQuery(() => db.comptes.get(id), [id]);
  const tous = useLiveQuery(() => db.comptes.filter(estEpargne).toArray(), []);
  const mouvements = useLiveQuery(
    () =>
      db.mouvements
        .where("compteId")
        .equals(id)
        .filter((m) => !m.deleted)
        .toArray(),
    [id],
  );
  const [panneau, setPanneau] = useState<
    SensMouvement | "modifier" | "supprimer" | "import" | null
  >(null);
  const [aSupprimer, setASupprimer] = useState<Mouvement | null>(null);

  const points = useMemo(() => {
    const p = rejouer(mouvements ?? []).map((x) => ({
      date: x.date,
      valeur: x.solde,
    }));
    if (p.length && p[p.length - 1].date < aujourdhui())
      p.push({ date: aujourdhui(), valeur: p[p.length - 1].valeur });
    return p;
  }, [mouvements]);

  if (compte === undefined || !mouvements) return null;
  if (!compte || compte.deleted) {
    return (
      <div className="flex flex-col gap-4">
        <p className="text-doux">Ce compte n’existe plus.</p>
        <Link to="/epargne" className="text-menthe">
          Retour à l’épargne
        </Link>
      </div>
    );
  }

  const historique = [...mouvements].sort(
    (a, b) => b.date.localeCompare(a.date) || b.cree - a.cree,
  );
  const interets = (compte.solde * (compte.taux ?? 0)) / 100;
  const coul = couleursComptes(tous ?? [compte]).get(compte.id) ?? "#5EEAD4";

  return (
    <div className="flex flex-col gap-4">
      <header className="flex items-center gap-2 min-h-11">
        <Link
          to="/epargne"
          aria-label="Retour"
          className="w-11 h-11 -ml-2 rounded-full flex items-center justify-center text-doux active:bg-carte"
        >
          <IcRetour />
        </Link>
        <span
          className="w-10 h-10 rounded-[13px] flex items-center justify-center text-[20px] shrink-0"
          style={{ background: `${coul}2B` }}
          aria-hidden="true"
        >
          {emojiCompte(compte)}
        </span>
        <h1 className="flex-1 font-titre font-bold text-[26px] tracking-tight m-0 truncate">
          {compte.nom}
        </h1>
        <button
          type="button"
          onClick={() => setPanneau("modifier")}
          className="h-11 px-4 rounded-full bg-carte text-sm font-semibold"
        >
          Modifier
        </button>
      </header>

      <section
        className="rounded-[28px] p-5 flex flex-col gap-1.5 border"
        style={{
          background: `linear-gradient(150deg, ${coul}26, #131B2E 70%)`,
          borderColor: `${coul}33`,
        }}
      >
        <span
          className="text-xs tracking-[0.06em] uppercase"
          style={{ color: coul }}
        >
          {[
            compte.type !== "livret" ? TYPES_COMPTE[compte.type].nom : null,
            compte.etablissement,
          ]
            .filter(Boolean)
            .join(" · ") || "Solde"}
        </span>
        <span className="font-titre font-bold text-[38px] leading-tight">
          <Montant valeur={compte.solde} centimes />
        </span>
        <span className="text-[13px] text-doux">
          {compte.taux != null ? (
            <>
              {String(compte.taux).replace(".", ",")} % · environ{" "}
              <Montant valeur={interets} /> d’intérêts par an
            </>
          ) : (
            "Ajoute le taux (Modifier) pour estimer les intérêts"
          )}
        </span>
        {!masque && (
          <div className="mt-2">
            <Courbe points={points} hauteur={110} couleur={coul} />
          </div>
        )}
        {compte.plafond ? (
          <div className="flex flex-col gap-1 mt-1">
            <Jauge valeur={compte.solde / compte.plafond} couleur={coul} />
            <span className="text-[11px] text-doux">
              {Math.round((compte.solde / compte.plafond) * 100)} % du plafond ·
              encore{" "}
              <Montant valeur={Math.max(0, compte.plafond - compte.solde)} />{" "}
              possibles
            </span>
          </div>
        ) : null}
      </section>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setPanneau("retrait")}
          className="h-12 rounded-2xl bg-rouge/10 text-rouge font-semibold text-[15px]"
        >
          − Retrait
        </button>
        <button
          type="button"
          onClick={() => setPanneau("versement")}
          className="h-12 rounded-2xl bg-menthe/12 text-menthe font-semibold text-[15px]"
        >
          + Versement
        </button>
      </div>
      <button
        type="button"
        onClick={() => setPanneau("import")}
        className="h-12 rounded-2xl bg-carte font-semibold text-[15px] flex items-center justify-center gap-2"
      >
        <IcImporter taille={18} /> Mettre à jour avec un relevé PDF
      </button>
      <div className="flex justify-center gap-6 -mt-1">
        <button
          type="button"
          onClick={() => setPanneau("interets")}
          className="text-sm text-doux underline underline-offset-4 h-11"
        >
          Ajouter des intérêts
        </button>
        <button
          type="button"
          onClick={() => setPanneau("correction")}
          className="text-sm text-doux underline underline-offset-4 h-11"
        >
          Corriger le solde
        </button>
      </div>

      <div className="flex flex-col gap-2">
        <h2 className="m-0 text-sm font-semibold text-doux px-1">Historique</h2>
        <Carte className="!py-1">
          {historique.map((m, i) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setASupprimer(m)}
              className={`w-full flex items-center gap-3 py-3 text-left ${i < historique.length - 1 ? "border-b border-ligne" : ""}`}
            >
              <span className="flex-1 min-w-0 flex flex-col">
                <span className="text-[14px]">
                  {m.type === "releve"
                    ? (m.libelle ?? "Solde")
                    : LIBELLES[m.type]}
                </span>
                <span className="text-xs text-doux">
                  {dateLongue(m.date)}
                  {m.type !== "releve" && m.libelle ? ` · ${m.libelle}` : ""}
                </span>
              </span>
              <span
                className={`font-titre font-semibold text-[14px] ${m.type === "releve" ? "text-doux" : m.montant >= 0 ? "text-menthe" : "text-rouge"}`}
              >
                {masque
                  ? "•••• €"
                  : m.type === "releve"
                    ? `= ${eurosCentimes(m.montant)}`
                    : `${m.montant >= 0 ? "+" : "−"}${eurosCentimes(Math.abs(m.montant))}`}
              </span>
            </button>
          ))}
        </Carte>
      </div>

      <Bouton variante="danger" onClick={() => setPanneau("supprimer")}>
        Supprimer ce compte
      </Bouton>

      {panneau === "import" && (
        <PanneauImport ouvert onFermer={() => setPanneau(null)} />
      )}
      {(panneau === "versement" ||
        panneau === "retrait" ||
        panneau === "interets" ||
        panneau === "correction") && (
        <PanneauMouvement
          compte={compte}
          sens={panneau}
          onFermer={() => setPanneau(null)}
        />
      )}
      {panneau === "modifier" && (
        <PanneauLivret compte={compte} onFermer={() => setPanneau(null)} />
      )}
      {panneau === "supprimer" && (
        <Panneau
          titre="Supprimer ce compte ?"
          ouvert
          onFermer={() => setPanneau(null)}
        >
          <div className="flex flex-col gap-3">
            <p className="m-0 text-sm text-doux">
              Le compte et son historique disparaîtront de l’appli.
            </p>
            <Bouton
              variante="danger"
              onClick={async () => {
                await supprimerCompte(compte.id);
                naviguer("/epargne");
              }}
            >
              Supprimer
            </Bouton>
            <Bouton variante="secondaire" onClick={() => setPanneau(null)}>
              Annuler
            </Bouton>
          </div>
        </Panneau>
      )}
      {aSupprimer && (
        <Panneau
          titre="Supprimer ce mouvement ?"
          ouvert
          onFermer={() => setASupprimer(null)}
        >
          <div className="flex flex-col gap-3">
            <p className="m-0 text-sm text-doux">
              {aSupprimer.type === "releve"
                ? aSupprimer.libelle
                : LIBELLES[aSupprimer.type]}{" "}
              du {dateLongue(aSupprimer.date)} · le solde sera recalculé.
            </p>
            <Bouton
              variante="danger"
              onClick={async () => {
                await supprimerMouvement(aSupprimer.id);
                setASupprimer(null);
              }}
            >
              Supprimer
            </Bouton>
            <Bouton variante="secondaire" onClick={() => setASupprimer(null)}>
              Annuler
            </Bouton>
          </div>
        </Panneau>
      )}
    </div>
  );
}
