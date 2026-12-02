# Turns src/i18n/table/*.tsv (English → ku, ar, tr, fa, de, fr) into src/i18n/strings/*.js and checks them.
# staff.tsv (staff page) has only ku and ar; the other languages show English there.
# Arabic may hold 5 forms split by | for numbers: 1 | 2 | 3–10 | 11–99 | 0, 100…
# Run: python scripts/build-i18n.py
import glob, json, os, re, sys
LANGS = ['ku', 'ar', 'tr', 'fa', 'de', 'fr']
rows, problems = {}, []
for f in sorted(glob.glob('src/i18n/table/*.tsv')):
    for n, line in enumerate(open(f, encoding='utf-8').read().splitlines(), 1):
        if not line.strip(): continue
        cols = line.split('\t')
        if f.endswith('staff.tsv') and len(cols) == 3: cols += [None] * 4
        if len(cols) != 7: problems.append(f'{f}:{n} has {len(cols)} columns'); continue
        key = cols[0]
        ph = sorted(re.findall(r'\{\w+\}', key))
        for lang, val in zip(LANGS, cols[1:]):
            if val is None: continue
            forms = val.split('|')
            if len(forms) not in (1, 5) or (len(forms) == 5 and lang != 'ar'): problems.append(f'{f}:{n} [{lang}] wrong number of forms: {key!r}')
            if sorted(re.findall(r'\{\w+\}', forms[-1])) != ph: problems.append(f'{f}:{n} [{lang}] placeholders differ: {key!r}')
        if key in rows and rows[key] != cols[1:]: problems.append(f'{f}:{n} duplicate key with different text: {key!r}')
        rows[key] = cols[1:]
# every customer string used in the code should have a row
pat = re.compile(r"""\bt\(\s*(['"])((?:\.|(?!\1)[^\n])*)\1""")
used = set()
for root, _, files in os.walk('src'):
    if 'strings' in root: continue
    for fn in files:
        if fn.endswith(('.js', '.jsx')) and fn != 'ComponentsPreview.jsx':
            for m in pat.finditer(open(os.path.join(root, fn), encoding='utf-8').read()):
                used.add(m.group(2).replace("\'", "'").replace('\\"', '"'))
missing = sorted(k for k in used if k not in rows)
for i, lang in enumerate(LANGS):
    d = {k: v[i] for k, v in rows.items() if v[i] is not None}
    with open(f'src/i18n/strings/{lang}.js', 'w', encoding='utf-8') as out:
        out.write('// Generated from src/i18n/table/*.tsv by scripts/build-i18n.py – edit the table, not this file.\n')
        out.write('export default ' + json.dumps(d, ensure_ascii=False, indent=1) + '\n')
print(f'{len(rows)} strings × {len(LANGS)} languages written')
print('Missing translations:', len(missing)); [print('  -', m) for m in missing]
print('Problems:', len(problems)); [print('  -', p) for p in problems]
sys.exit(1 if problems else 0)
