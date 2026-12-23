import { Component } from '@angular/core';
import { environment } from '../../../environments/environment';
@Component({selector:'app-admin',templateUrl:'./admin.component.html',styleUrls:['./admin.component.scss']})
export class AdminComponent{
 token=sessionStorage.getItem('chefcompass-admin-token')||''; queue:any=null; users:any[]=[]; error=''; loading=false;
 private async req(path:string,method='GET',body?:any){const session=localStorage.getItem('chefcompass-token');const r=await fetch(environment.apiBaseUrl.replace(/\/$/,'')+path,{method,headers:{'Content-Type':'application/json',...(session?{Authorization:'Bearer '+session}:{}),...(this.token?{'X-Admin-Token':this.token}:{})},body:body?JSON.stringify(body):undefined});if(!r.ok)throw new Error('api-'+r.status);return r.json();}
 async load(){this.loading=true;this.error='';try{sessionStorage.setItem('chefcompass-admin-token',this.token);this.queue=await this.req('/admin/moderation/queue');if(this.queue.role==='admin')this.users=await this.req('/admin/users');}catch(e:any){this.error='Accès refusé : connecte-toi avec un compte admin/modérateur validé, ou saisis le token admin.';}finally{this.loading=false;}}
 async act(path:string){await this.req(path,'POST',{});await this.load();}
 async setRole(id:string,role:string){await this.req('/admin/users/'+id+'/role','PATCH',{role});await this.load();}
}
