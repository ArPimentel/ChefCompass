import subprocess
def run(*a):
    print('$',' '.join(a), flush=True)
    r=subprocess.run(a)
    if r.returncode: raise SystemExit(r.returncode)
run('bash','-lc','export NVM_DIR="$HOME/.nvm"; [ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh"; nvm install 18 && nvm use 18 && node -v && rm -rf node_modules && npm ci --no-audit --no-fund && npm run build:admin && npm run build && ls dist/admin && ls dist')
run('git','rm','-q','--ignore-unmatch','tmp2.py')
run('git','add','-A')
run('git','status','--short')
run('git','diff','--cached','--stat')
run('git','commit','-m','feat(admin): panneau séparé sur chefcompass.fr','-m','Projet Angular admin distinct (projects/admin), site Firebase chef-compass-admin (dist/admin, noindex), scripts build:admin/start:admin, CORS Render chefcompass.fr/www + localhost:4201 (+ domaines Firebase admin pour validation). /admin public conservé. Patch adapté à main actuel: build:firebase absent, scripts insérés après build:prod. Builds admin et public vérifiés sous Node 18.')
run('git','push')
run('git','log','-1','--oneline')
