"""Test de l'API sans lancer le serveur :  python test_api.py"""
from app import app

client = app.test_client()


def verifier(nom, reponse, code_attendu):
    ok = reponse.status_code == code_attendu
    print(f"[{'OK' if ok else 'ECHEC'}] {nom} : HTTP {reponse.status_code}")
    assert ok, reponse.get_data(as_text=True)


patient = {"age": 48, "bp": 70, "sg": 1.005, "al": 4, "su": 0, "sc": 3.8, "hemo": 11.2,
           "htn": "yes", "appet": "poor"}

verifier("page web", client.get("/"), 200)
verifier("santé", client.get("/health"), 200)
verifier("variables", client.get("/features"), 200)
reponse = client.post("/predict", json=patient)
verifier("prédiction", reponse, 200)
print(reponse.get_json())
verifier("corps non JSON", client.post("/predict", data="abc"), 400)
verifier("valeur invalide", client.post("/predict", json={**patient, "age": "abc"}), 422)
verifier("trop peu de variables", client.post("/predict", json={"age": 48}), 422)
print("Tous les tests sont passés.")
