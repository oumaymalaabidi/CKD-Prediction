"""API Flask de prédiction de la maladie rénale chronique (CKD).

Lancer :  python app.py   puis ouvrir http://127.0.0.1:5000
Le modèle (model/ckd_model.joblib) est créé en exécutant le notebook CKD_Projet_ML.ipynb.
"""
import json
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from flask import Flask, jsonify, request, send_from_directory

BASE = Path(__file__).resolve().parent
app = Flask(__name__, static_folder=str(BASE / "static"), static_url_path="/static")

try:
    modele = joblib.load(BASE / "model" / "ckd_model.joblib")
    meta = json.loads((BASE / "model" / "ckd_meta.json").read_text(encoding="utf-8"))
except FileNotFoundError as erreur:
    raise SystemExit("Modèle introuvable : exécutez d'abord le notebook CKD_Projet_ML.ipynb "
                     f"pour créer le dossier model/. ({erreur})")

VARIABLES = {v["name"]: v for v in meta["features"]}
AVERTISSEMENT = "Outil pédagogique : ne remplace pas un avis médical."
MIN_RENSEIGNEES = 5   # en dessous, la prédiction n'aurait pas de sens


@app.get("/")
def accueil():
    return send_from_directory(app.static_folder, "index.html")


@app.get("/health")
def sante():
    return jsonify({"status": "ok", "n_variables": len(VARIABLES)})


@app.get("/features")
def variables():
    """Description des variables attendues (utilisée par le formulaire web)."""
    return jsonify(meta)


@app.post("/predict")
def predire():
    donnees = request.get_json(silent=True)
    if not isinstance(donnees, dict):
        return jsonify({"erreur": "Le corps de la requête doit être un objet JSON."}), 400

    ligne, erreurs, avertissements = {}, [], []
    for nom, v in VARIABLES.items():
        valeur = donnees.get(nom)
        if valeur is None or (isinstance(valeur, str) and valeur.strip() == ""):
            ligne[nom] = np.nan                      # valeur manquante : imputée par le pipeline
            continue
        if v["type"] == "num":
            try:
                x = float(valeur)
            except (TypeError, ValueError):
                erreurs.append(f"{nom} : nombre attendu, reçu {valeur!r}")
                continue
            if not np.isfinite(x):
                erreurs.append(f"{nom} : valeur non finie")
                continue
            if x < v["min"] or x > v["max"]:
                avertissements.append(f"{nom}={x:g} est hors de la plage observée à l'entraînement "
                                      f"[{v['min']:g} ; {v['max']:g}]")
            ligne[nom] = x
        else:
            texte = str(valeur).strip().lower()
            permises = [o["value"] for o in v["options"]]
            if texte not in permises:
                erreurs.append(f"{nom} : valeur permise parmi {permises}, reçu {valeur!r}")
                continue
            ligne[nom] = texte

    if erreurs:
        return jsonify({"erreur": "Entrées invalides", "details": erreurs}), 422

    renseignees = sum(1 for x in ligne.values() if not (isinstance(x, float) and np.isnan(x)))
    if renseignees < MIN_RENSEIGNEES:
        return jsonify({"erreur": "Entrées insuffisantes",
                        "details": [f"Renseignez au moins {MIN_RENSEIGNEES} variables ({renseignees} reçue(s))."]}), 422

    X = pd.DataFrame([ligne], columns=list(VARIABLES))
    for nom, v in VARIABLES.items():
        X[nom] = X[nom].astype(float) if v["type"] == "num" else X[nom].astype(object)

    proba = float(modele.predict_proba(X)[0, 1])
    etiquette = int(proba >= 0.5)
    return jsonify({
        "prediction": "ckd" if etiquette else "notckd",
        "label": etiquette,
        "probabilite_ckd": round(proba, 4),
        "valeurs_manquantes": [n for n, x in ligne.items() if isinstance(x, float) and np.isnan(x)],
        "variables_ignorees": sorted(set(donnees) - set(VARIABLES)),
        "avertissements": avertissements,
        "note": AVERTISSEMENT,
    })


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=False)
