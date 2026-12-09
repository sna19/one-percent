#!/usr/bin/env python3
"""
Builds the food catalog of «Питание» from USDA FoodData Central SR Legacy (public domain, CC0):
  python3 scripts/food/build-catalog.py <unzipped FoodData_Central_sr_legacy_food_csv_2018-04 dir>
Writes src/lib/server/food/usda.json (every food: per 100 g nutrients and portions) and src/lib/server/food/ru.json
(the everyday foods with Russian names from scripts/food/catalog-ru.txt, each tied to a USDA food — or a dish of several,
«mix»: [[fdc, grams in 100 g]] — with their Hebrew names from scripts/food/catalog-he.txt).
Download: https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_sr_legacy_food_csv_2018-04.zip
"""
import csv, json, os, sys

# nutrient ids → our keys, in the order of the arrays in usda.json
KEYS = [('1008', 'kcal'), ('1003', 'p'), ('1004', 'f'), ('1005', 'c'), ('1079', 'fib'), ('2000', 'sug'), ('1258', 'sat'),
        ('1093', 'na'), ('1092', 'k'), ('1087', 'ca'), ('1089', 'fe'), ('1090', 'mg'), ('1162', 'vc'), ('1114', 'vd'),
        ('1178', 'b12'), ('1253', 'chol'), ('1018', 'alc')]
IDX = {nid: i for i, (nid, _) in enumerate(KEYS)}

def find(by_desc, q):
    """the USDA food of a description: exact, else the shortest that starts with it, else the shortest with every part"""
    return by_desc.get(q) or min((f for d, f in by_desc.items() if d.startswith(q)), key=lambda f: len(f[1]), default=None) \
        or min((f for d, f in by_desc.items() if all(t.strip() in d for t in q.split(','))), key=lambda f: len(f[1]), default=None)


def main(src, root):
    rd = lambda f: csv.DictReader(open(os.path.join(src, f), encoding='utf-8'))
    foods = {r['fdc_id']: [int(r['fdc_id']), r['description'], int(r['food_category_id'] or 0), [None] * len(KEYS), []] for r in rd('food.csv')}
    for r in rd('food_nutrient.csv'):
        i = IDX.get(r['nutrient_id'])
        if i is not None and r['fdc_id'] in foods and r['amount'] != '':
            foods[r['fdc_id']][3][i] = round(float(r['amount']), 3)
    units = {r['id']: r['name'] for r in rd('measure_unit.csv')}
    for r in rd('food_portion.csv'):
        f = foods.get(r['fdc_id'])
        if not f:
            continue
        u = units.get(r['measure_unit_id'], '')
        label = ' '.join(x for x in [r['amount'] if r['amount'] not in ('', '1', '1.0') else '', '' if u == 'undetermined' else u, r['modifier'], r['portion_description']] if x).strip()
        if label and float(r['gram_weight'] or 0) > 0:
            f[4].append([label[:60], round(float(r['gram_weight']), 1)])
    out = os.path.join(root, 'src', 'lib', 'server', 'food')
    json.dump({'keys': [k for _, k in KEYS], 'foods': list(foods.values())}, open(os.path.join(out, 'usda.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
    by_desc = {f[1].lower(): f for f in foods.values()}
    he = {}
    for line in open(os.path.join(root, 'scripts', 'food', 'catalog-he.txt'), encoding='utf-8'):
        if line.strip() and not line.startswith('#'):
            ru_name, names = line.split('|')
            he[ru_name.strip()] = [x.strip() for x in names.split(',') if x.strip()]
    ru, miss = [], []
    for line in open(os.path.join(root, 'scripts', 'food', 'catalog-ru.txt'), encoding='utf-8'):
        if not line.strip() or line.startswith('#'):
            continue
        g, name, al, q, por = [x.strip() for x in line.split('|')]
        # a dish of several foods: «cucumber, with peel, raw*50 + tomatoes, …*35» — grams in 100 g of it
        parts = [(x.rsplit('*', 1)[0].strip(), float(x.rsplit('*', 1)[1])) if '*' in x else (x.strip(), 100.0) for x in q.lower().split(' + ')]
        hits = [(find(by_desc, t), share) for t, share in parts]
        if not all(h for h, _ in hits):
            miss.append(name)
            continue
        food = {'g': g, 'name': name, 'al': [a.strip() for a in al.split(',') if a.strip()], 'he': he.pop(name, []), 'fdc': hits[0][0][0],
                'por': [[p.split('=')[0], float(p.split('=')[1])] for p in por.split(';') if p]}
        if len(hits) > 1:
            food['mix'] = [[h[0], share] for h, share in hits]
        ru.append(food)
    json.dump(ru, open(os.path.join(out, 'ru.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
    print(f'usda {len(foods)}, ru {len(ru)}, missing {miss}, without Hebrew {[r["name"] for r in ru if not r["he"]]}, Hebrew of no food {list(he)}')

if __name__ == '__main__':
    main(sys.argv[1], os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
