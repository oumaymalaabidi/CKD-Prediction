# Prédiction de la maladie rénale chronique (CKD)

Mini-projet de Machine Learning : analyse de données, classification, API Flask et interface web.

> Projet pédagogique. Il ne remplace pas un avis médical.

## Données
[Chronic Kidney Disease, UCI Machine Learning Repository (ID 336)](https://archive.ics.uci.edu/dataset/336/chronic+kidney+disease) : 400 observations.
Le notebook les télécharge avec `ucimlrepo`. Sans internet, placez `chronic_kidney_disease.arff` dans `data/`.

## Installation et lancement
```bash
python -m venv .venv
.venv\Scripts\activate          # Windows (Linux/macOS : source .venv/bin/activate)
pip install -r requirements.txt
jupyter notebook CKD_Projet_ML.ipynb   # exécuter toutes les cellules : crée model/
python app.py
```
Ouvrez ensuite http://127.0.0.1:5000. Tests : `python test_api.py`.

## API
| Route | Méthode | Rôle |
|---|---|---|
| `/` | GET | Interface web |
| `/health` | GET | État de l'API |
| `/features` | GET | Variables attendues |
| `/predict` | POST | Prédiction à partir d'un objet JSON (au moins 5 variables) |

Exemple (Linux/macOS) :
```bash
curl -X POST http://127.0.0.1:5000/predict -H "Content-Type: application/json" \
  -d '{"age":48,"bp":70,"sg":1.005,"al":4,"sc":3.8,"hemo":11.2,"htn":"yes"}'
```
Exemple (PowerShell) :
```powershell
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:5000/predict -ContentType "application/json" -Body '{"age":48,"bp":70,"sg":1.005,"al":4,"sc":3.8,"hemo":11.2,"htn":"yes"}'
```
La réponse contient `prediction`, `probabilite_ckd`, `valeurs_manquantes` et `avertissements`.
Erreurs : 400 (JSON invalide), 422 (entrées invalides ou insuffisantes).

## Limites
Petit jeu de données, sans validation sur une population externe : les scores obtenus ne garantissent pas les performances en situation réelle.

## Auteure
Laabidi Oumayma
