import json, collections, subprocess, sys
def run(*a):
    r=subprocess.run(a, text=True, capture_output=True)
    print('$',' '.join(a)); print(r.stdout); print(r.stderr, file=sys.stderr)
    if r.returncode: raise SystemExit(r.returncode)
run('git','apply','--exclude=backend/server.js','--exclude=package.json','chefcompass-admin-separe-2026-12-25.patch')
p=json.load(open('package.json'), object_pairs_hook=collections.OrderedDict)
ns=collections.OrderedDict()
for k,v in p['scripts'].items():
    if k=='build:firebase':
        ns['build:admin']='ng build admin --configuration production'
        ns['start:admin']='ng serve admin --port 4201'
    ns[k]=v
p['scripts']=ns
with open('package.json','w') as f:
    json.dump(p,f,indent=2,ensure_ascii=False); f.write('\n')
t=open('backend/server.js').read()
old="'https://chef-compass-lille.web.app', 'https://arpimentel.github.io', 'http://localhost:4200'"
new="'https://chef-compass-lille.web.app', 'https://chefcompass.fr', 'https://www.chefcompass.fr', 'https://chef-compass-admin.web.app', 'https://chef-compass-admin.firebaseapp.com', 'https://arpimentel.github.io', 'http://localhost:4200', 'http://localhost:4201'"
assert old in t, 'CORS anchor not found'
assert 'chefcompass.fr' not in t
open('backend/server.js','w').write(t.replace(old,new,1))
run('git','rm','-q','chefcompass-admin-separe-2026-12-25.patch','chefcompass-admin-separe.zip','tmp-apply.py')
run('git','status','--short')
run('git','diff','--stat','HEAD')
print(open('firebase.json').read())
print(open('docs/ADMIN-SEPARE.md').read())
