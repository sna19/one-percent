#!/usr/bin/env python3
"""
Builds the Israeli part of the food catalog of «Питание» (owner 9.12.2026: «найди мне все продукты и их калорийные
данные в Израиле на иврите и добавь для поиска»):

  python3 scripts/food/build-il.py <moh dir> <off dir>

<moh dir> — the national food composition database «צמרת» of the Israeli Ministry of Health (data.gov.il, dataset
d4f9c425-d657-4852-bd58-0cceb96a5f6d, open licence), fetched with the datastore API (the CSV links refuse scripts):
  foods.json  — datastore_search?resource_id=c3cb0630-0650-46c1-a068-82d575c094b2&limit=5000
  units.json  — datastore_search?resource_id=98fb46fe-e8de-4067-94d2-b0a8ea4269da&limit=500
  weights.json — datastore_search?resource_id=755d28c0-75f7-40e1-9c8c-ecdd106f9b2d&limit=32000
<off dir> — the products sold in Israel from Open Food Facts (ODbL), pages of
  https://search.openfoodfacts.org/search?q=countries:"en:israel"&page_size=100&page=N&fields=code,product_name_he,
  product_name,generic_name_he,brands,quantity,serving_quantity,nutriments

Writes src/lib/server/food/il.json: {keys, foods: [[ref, name, sub, [values per 100 g], [[portion, grams]], kind ('p' vegetables or fruit, 'l' a drink, ''), [other barcodes]?]]},
refs 'moh:<code>' and 'off:<barcode>'. Values are taken as published; a product with impossible numbers is left out.
"""
import glob, json, os, re, sys

KEYS = ['kcal', 'p', 'f', 'c', 'fib', 'sug', 'sat', 'na', 'k', 'ca', 'fe', 'mg', 'vc', 'vd', 'b12', 'chol', 'alc']
MOH = {'kcal': 'food_energy', 'p': 'protein', 'f': 'total_fat', 'c': 'carbohydrates', 'fib': 'total_dietary_fiber',
       'sug': 'total_sugars', 'sat': 'saturated_fat', 'na': 'sodium', 'k': 'potassium', 'ca': 'calcium', 'fe': 'iron',
       'mg': 'magnesium', 'vc': 'vitamin_c', 'b12': 'vitamin_b12', 'chol': 'cholesterol', 'alc': 'alcohol'}
# Open Food Facts keeps every amount in grams per 100 g: minerals to mg, B12 and D to µg
OFF = {'p': ('proteins_100g', 1), 'f': ('fat_100g', 1), 'c': ('carbohydrates_100g', 1), 'fib': ('fiber_100g', 1),
       'sug': ('sugars_100g', 1), 'sat': ('saturated-fat_100g', 1), 'na': ('sodium_100g', 1000),
       'k': ('potassium_100g', 1000), 'ca': ('calcium_100g', 1000), 'fe': ('iron_100g', 1000),
       'mg': ('magnesium_100g', 1000), 'vc': ('vitamin-c_100g', 1000), 'vd': ('vitamin-d_100g', 1e6),
       'b12': ('vitamin-b12_100g', 1e6), 'chol': ('cholesterol_100g', 1000)}
SKIP_UNITS = {'700', '2000'}  # «גרמים», «קילוגרם»: grams are always offered


def num(v):
    try:
        x = float(v)
    except (TypeError, ValueError):
        return None
    return x if x == x and x >= 0 else None


def plausible(vals):
    """a food with impossible numbers (a typo on the label or in the database) is left out"""
    kcal, p, f, c = (vals[KEYS.index(k)] for k in ('kcal', 'p', 'f', 'c'))
    macro = sum(x or 0 for x in (p, f, c))
    if kcal is None or kcal > 900 or any(x is not None and x > 100 for x in (p, f, c)) or macro > 105:
        return False
    if kcal == 0 and macro > 5:  # water, tea, diet drinks have 0; with grams of food, 0 kcal is a mistake
        return False
    return (vals[KEYS.index('na')] or 0) <= 40000


def moh(d):
    rd = lambda f: json.load(open(os.path.join(d, f), encoding='utf-8'))['result']['records']
    units = {u['smlmida']: re.sub(r'\s+', ' ', u['shmmida']).strip() for u in rd('units.json')}
    por = {}
    for w in rd('weights.json'):
        g = num(w['mishkal'])
        if w['mida'] in SKIP_UNITS or not g or w['mida'] not in units:
            continue
        lst = por.setdefault(str(w['mmitzrach']), [])
        if units[w['mida']] not in (x[0] for x in lst):
            lst.append([units[w['mida']], round(g, 1)])
    out = []
    for f in rd('foods.json'):
        vals = [None if k not in MOH else (round(num(f[MOH[k]]), 3) if num(f[MOH[k]]) is not None else None) for k in KEYS]
        name = re.sub(r'\s+', ' ', f['shmmitzrach'] or '').strip()
        if not name or not plausible(vals):
            continue
        out.append([f'moh:{f["Code"]}', name, (f.get('english_name') or '').strip() or None, vals, por.get(str(f['Code']), [])[:8], moh_kind(f['smlmitzrach'])])
    return out


def moh_kind(code):
    """the food group of the Ministry's code (USDA FNDDS style): 61 juices, 92-94 drinks → 'l'; other 6 fruit, 7 vegetables → 'p'"""
    c = str(code or '')
    if c[:2] in ('61', '92', '93', '94'):
        return 'l'
    return 'p' if c[:1] in ('6', '7') else ''


def is_drink(q):
    """a package in millilitres or litres"""
    return bool(re.match(r'\s*\d+(?:[.,]\d+)?\s*(מ"ל|מל|ml|ליטר|ל\b|l\b|cl)', (q or '').lower()))


def package(q):
    """«500 גרם», «1 ק"ג», «250 g», «1.5 ליטר» → grams (ml as grams)"""
    m = re.match(r'\s*(\d+(?:[.,]\d+)?)\s*(ק"ג|קג|kg|גרם|גר|g|מ"ל|מל|ml|ליטר|l)\b', (q or '').lower())
    if not m:
        return None
    x = float(m.group(1).replace(',', '.'))
    return x * 1000 if m.group(2) in ('ק"ג', 'קג', 'kg', 'ליטר', 'l') else x


def off(d):
    out, seen, groups = [], set(), {}
    for f in sorted(glob.glob(os.path.join(d, 'p*.json')), key=lambda x: int(re.sub(r'\D', '', os.path.basename(x)))):
        for h in json.load(open(f, encoding='utf-8')).get('hits', []):
            code = str(h.get('code') or '').strip()
            n = h.get('nutriments') or {}
            name = (h.get('product_name_he') or h.get('product_name') or h.get('generic_name_he') or '').strip()
            if not code or code in seen or not name:
                continue
            kcal = num(n.get('energy-kcal_100g'))
            if kcal is None and num(n.get('energy_100g')) is not None:
                kcal = num(n.get('energy_100g')) / 4.184
            vals = [None] * len(KEYS)
            vals[0] = round(kcal) if kcal is not None else None
            for k, (key, mult) in OFF.items():
                x = num(n.get(key))
                vals[KEYS.index(k)] = round(x * mult, 3) if x is not None else None
            if vals[KEYS.index('na')] is None and num(n.get('salt_100g')) is not None:
                vals[KEYS.index('na')] = round(num(n.get('salt_100g')) * 1000 / 2.54, 1)
            if vals[0] is None and any(vals[KEYS.index(k)] is not None for k in ('p', 'f', 'c')):
                vals[0] = round(4 * (vals[1] or 0) + 9 * (vals[2] or 0) + 4 * (vals[3] or 0))
            if not plausible(vals):
                continue
            seen.add(code)
            brands = h.get('brands') or []
            # OFF tags brands without a language as "xx:<name>"
            tags = [re.sub(r'^[a-z]{2}:', '', b).strip() for b in (brands if isinstance(brands, list) else [brands]) if b]
            brand = ', '.join(dict.fromkeys(t for t in tags if t))[:60] or None
            por = []
            s = num(h.get('serving_quantity'))
            if s and 0 < s <= 2000:
                por.append(['מנה', round(s, 1)])
            pk = package(h.get('quantity'))
            if pk and 0 < pk <= 5000 and pk != s:
                por.append(['אריזה', round(pk, 1)])
            # the same name with the same label values (other package size, entered twice, brand spelt
            # another way) is one food; the other barcodes stay searchable
            same = groups.setdefault(squash(name), [])
            food = next((x for x in same if close(x[3], vals)), None)
            if food:
                food[6].append(code)
                if brand:
                    have_b = [x.strip() for x in (food[2] or '').split(',') if x.strip()]
                    food[2] = ', '.join(dict.fromkeys(have_b + [x.strip() for x in brand.split(',')]))[:60]
                # a serving or a package the first one lacked; one of each, the grams typed cover the rest
                have = [l for l, _ in food[4]]
                food[4] += [x for x in por if x[0] not in have]
                continue
            food = [f'off:{code}', name[:100], brand, vals, por, 'l' if is_drink(h.get('quantity')) else '', []]
            same.append(food)
            out.append(food)
    for food in out:
        if not food[6]:
            food.pop()
        food[4] = food[4][:8]
    return out


def close(a, b):
    """Same label within rounding: kcal within 3%, protein, fat and carbs within 1 g."""
    if abs(a[0] - b[0]) > max(3, 0.03 * max(a[0], b[0])):
        return False
    return all(a[i] is None or b[i] is None or abs(a[i] - b[i]) <= 1 for i in (1, 2, 3))


def squash(s):
    s = re.sub(r'[\u0591-\u05C7\'"`’׳״]', '', s.lower())
    return re.sub(r'\s+', ' ', re.sub(r'[^\w%.]+', ' ', s)).strip()


def main(moh_dir, off_dir, root):
    a, b = moh(moh_dir), off(off_dir)
    path = os.path.join(root, 'src', 'lib', 'server', 'food', 'il.json')
    json.dump({'keys': KEYS, 'foods': a + b}, open(path, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print(f'moh {len(a)}, off {len(b)} → {path} ({os.path.getsize(path) // 1024} KB)')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2], os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
