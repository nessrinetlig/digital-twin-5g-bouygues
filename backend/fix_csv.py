import pandas as pd

df = pd.read_csv('data/reseau_med_final.csv', low_memory=False, encoding='utf-8')

df['etat'] = df['etat'].replace({
    'Non exploité': 'Non exploite',
    'Démonté':      'Demonte',
    'Gelé':         'Gele',
})

df.to_csv('data/reseau_med_ascii.csv', index=False, encoding='ascii', errors='replace')
print("Fichier ASCII sauvegarde !")
print(df['etat'].unique())