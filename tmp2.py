import json, collections, subprocess, sys, os
def run(*a, check=True):
    print('$',' '.join(a), flush=True)
    r=subprocess.run(a)
    if check and r.returncode: raise SystemExit(r.returncode)
    return r.returncode
run('git','checkout','--','package.json')
p=json.load(open('package.json'), object_pairs_hook=collections.OrderedDict)
ns=collections.OrderedDict()
for k,v in p['scripts'].items():
    ns[k]=v
    if k=='build:prod':
        ns['build:admin']='ng build admin --configuration production'
        ns['start:admin']='ng serve admin --port 4201'
assert 'build:admin' in ns
p['scripts']=ns
with open('package.json','w') as f:
    json.dump(p,f,indent=2,ensure_ascii=False); f.write('\n')
for f in ['package.json','angular.json','firebase.json','tsconfig.admin.json']:
    json.load(open(f)); print(f,'JSON OK')
run('node','--check','backend/server.js')
if not os.path.isdir('node_modules/@angular/cli'):
    run('npm','ci','--no-audit','--no-fund')
run('npm','run','build:admin')
run('npm','run','build')
print('dist/admin:', os.listdir('dist/admin'))
print('dist public exists:', os.path.isdir('dist'))
run('git','rm','-q','--ignore-unmatch','tmp2.py')
run('git','add','-A')
run('git','status','--short')
run('git','diff','--cached','--stat')
run('git','commit','-m','feat(admin): panneau séparé sur chefcompass.fr','-m','Projet Angular admin distinct (projects/admin), site Firebase chef-compass-admin (dist/admin, noindex), scripts build:admin/start:admin, CORS Render chefcompass.fr/www + localhost:4201 (+ domaines Firebase admin pour validation). /admin public conservé. Patch adapté à main actuel: build:firebase absent, scripts insérés après build:prod.')
run('git','push')
run('git','log','-1','--oneline')
