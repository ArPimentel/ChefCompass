import { Component, OnInit } from '@angular/core';
import { ApiService } from 'src/app/services/api/api.service';
@Component({selector:'app-my-profile',templateUrl:'./my-profile.component.html',styleUrls:['./my-profile.component.scss']})
export class MyProfileComponent implements OnInit{
 bio=''; specialties=''; photo=''; currentPhoto=''; message=''; error='';
 constructor(private api:ApiService){}
 async ngOnInit(){try{const p=await this.api.profile();this.bio=p.bio||'';this.specialties=(p.specialties||[]).join(', ');this.currentPhoto=p.photo||'';if(p.photoPending)this.message='Photo pending moderation, current photo stays visible';}catch{this.error='Connecte-toi avec un profil validé pour compléter ton profil.';}}
 onPhoto(e:any){const f=e.target.files?.[0];if(!f)return;if(!['image/jpeg','image/png','image/webp'].includes(f.type)||f.size>5*1024*1024){this.error='JPG/PNG/WebP, 5 Mo max';return;}const r=new FileReader();r.onload=()=>this.photo=String(r.result);r.readAsDataURL(f);}
 async save(){this.error='';try{const p=await this.api.updateProfile({bio:this.bio,specialties:this.specialties.split(',').map(x=>x.trim()).filter(Boolean),...(this.photo?{photo:this.photo}:{})});this.currentPhoto=p.photo||this.currentPhoto;this.message=p.photoPending?'Photo pending moderation, current photo stays visible':'Profile saved';}catch{this.error='Profil non validé ou erreur serveur.';}}
}
