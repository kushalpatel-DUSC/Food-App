#!/bin/sh
# Joins the parts in src/ into index.html, the one page the site serves.
# Run it after editing anything in src/:   sh build.sh
cd "$(dirname "$0")"
python3 - <<'PY'
import re
head = open('src/01-head.html').read()
head = head.replace('<meta name="viewport" content="width=device-width, initial-scale=1">', '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">')
head = head.replace('<title>Keel meal and habit planner</title>', '<title>Keel</title>')
head = re.sub(r'<meta name="claude:search" content="[^"]*">', '<meta name="description" content="Keel: a dairy-free pescatarian meal planner and daily habit log.">', head)
head = head.replace('<!--SITE_HEAD-->\n', open('src/site-head.html').read())
out = head + open('src/02-body.html').read()
for f in ['src/03-data.js', 'src/04-core.js', 'src/05-store.js', 'src/06-ui.js']:
    out += '<script>\n' + open(f).read() + '</script>\n'
out += '</body>\n</html>\n'
open('index.html', 'w').write(out)
print('index.html', len(out), 'bytes')
PY
