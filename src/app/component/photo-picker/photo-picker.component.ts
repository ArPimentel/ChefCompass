import { Component, ElementRef, EventEmitter, Input, OnInit, Output, ViewChild } from '@angular/core';

/**
 * Choix de la source d'une photo, partagé par Ajouter une recette et
 * les profils. Deux entrées fichier distinctes :
 * - « Prendre une photo » porte capture="environment" : sur téléphone,
 *   le système propose l'appareil photo arrière ;
 * - « Choisir dans la galerie » n'a pas d'attribut capture : le système
 *   ouvre le sélecteur de fichiers/galerie habituel.
 * Aucune permission n'est demandée par le site : c'est le navigateur et
 * le système qui gèrent l'accès, seulement après le tap de l'utilisateur.
 * Le composant ne valide ni ne compresse : il émet le fichier et chaque
 * écran applique sa validation/compression existante.
 */
@Component({
  selector: 'app-photo-picker',
  templateUrl: './photo-picker.component.html',
  styleUrls: ['./photo-picker.component.scss'],
})
export class PhotoPickerComponent implements OnInit {
  @Output() fileSelected = new EventEmitter<File>();
  /** Ratio du cadre de découpe : 16/10 recette, 1 photo de profil. */
  @Input() aspect = 16 / 10;
  // Découpe avant publication : zoom + déplacement, aperçu exact (canvas).
  cropping = false;
  confirming = false; // anti double tap : un seul envoi de la photo découpée
  zoom = 1;
  private cropImg: HTMLImageElement | null = null;
  private cropName = 'photo.jpg';
  private offX = 0; private offY = 0; // -1..1, part du jeu disponible
  private drag: { x: number; y: number } | null = null;
  @ViewChild('cropCanvas') cropCanvas?: ElementRef<HTMLCanvasElement>;
  /** Caméra seulement téléphone/tablette : pointeur tactile grossier
      + caméra détectée sans demander de permission. Desktop : galerie seule. */
  showCamera = false;
  async ngOnInit(): Promise<void> {
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    const touch = navigator.maxTouchPoints > 0;
    if (!coarse || !touch) { this.showCamera = false; return; }
    try {
      const devices = await navigator.mediaDevices?.enumerateDevices();
      this.showCamera = !devices || devices.some((d) => d.kind === 'videoinput');
    } catch { this.showCamera = true; }
  }

  onChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    // Réinitialiser permet de re-choisir le même fichier après un refus.
    input.value = '';
    if (file) this.openCrop(file);
  }

  private openCrop(file: File): void {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      this.confirming = false;
      this.cropImg = img; this.cropName = file.name.replace(/\.[^.]+$/, '') + '.jpg';
      this.zoom = 1; this.offX = 0; this.offY = 0; this.cropping = true;
      setTimeout(() => this.drawCrop(), 0);
    };
    // Format non décodable ici (HEIC selon navigateur) : fichier d'origine,
    // la validation de l'écran décide, comme avant.
    img.onerror = () => { URL.revokeObjectURL(url); this.fileSelected.emit(file); };
    img.src = url;
  }

  private cropRect(): { sx: number; sy: number; sw: number; sh: number } {
    const img = this.cropImg!;
    let sw = Math.min(img.width, img.height * this.aspect);
    let sh = sw / this.aspect;
    sw /= this.zoom; sh /= this.zoom;
    const cx = img.width / 2 + this.offX * (img.width - sw) / 2;
    const cy = img.height / 2 + this.offY * (img.height - sh) / 2;
    return { sx: cx - sw / 2, sy: cy - sh / 2, sw, sh };
  }

  drawCrop(): void {
    const canvas = this.cropCanvas?.nativeElement;
    if (!canvas || !this.cropImg) return;
    const targetW = this.aspect >= 1.5 ? 800 : 512; // profil 512, recette 800 : encodage rapide
    const targetH = Math.round(targetW / this.aspect);
    if (canvas.width !== targetW || canvas.height !== targetH) { canvas.width = targetW; canvas.height = targetH; }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const r = this.cropRect();
    ctx.drawImage(this.cropImg, r.sx, r.sy, r.sw, r.sh, 0, 0, canvas.width, canvas.height);
  }

  onZoom(event: Event): void {
    this.zoom = Number((event.target as HTMLInputElement).value) || 1;
    this.drawCrop();
  }
  onDragStart(event: PointerEvent): void {
    this.drag = { x: event.clientX, y: event.clientY };
    (event.target as HTMLElement).setPointerCapture?.(event.pointerId);
  }
  onDragMove(event: PointerEvent): void {
    if (!this.drag || !this.cropImg) return;
    const canvas = this.cropCanvas?.nativeElement;
    const rect = canvas?.getBoundingClientRect();
    if (!rect) return;
    const r = this.cropRect();
    const slackX = Math.max(1, this.cropImg.width - r.sw);
    const slackY = Math.max(1, this.cropImg.height - r.sh);
    this.offX = Math.max(-1, Math.min(1, this.offX - (event.clientX - this.drag.x) / rect.width * 2 * r.sw / slackX));
    this.offY = Math.max(-1, Math.min(1, this.offY - (event.clientY - this.drag.y) / rect.height * 2 * r.sh / slackY));
    this.drag = { x: event.clientX, y: event.clientY };
    this.drawCrop();
  }
  onDragEnd(): void { this.drag = null; }

  cancelCrop(): void { if (this.confirming) return; this.cropping = false; this.cropImg = null; }

  /** Tap dès pointerdown : feedback immédiat, le click suivant est ignoré. */
  onConfirmPointerDown(event: PointerEvent): void {
    event.preventDefault();
    this.confirmCrop();
  }
  confirmCrop(): void {
    if (this.confirming) return; // double tap : un seul envoi
    const canvas = this.cropCanvas?.nativeElement;
    if (!canvas) { this.cropping = false; this.cropImg = null; return; }
    this.confirming = true; // bouton désactivé + « Enregistrement… » tout de suite
    // Le canvas affiche déjà l'aperçu exact : aucun redessin, encodage direct.
    canvas.toBlob((blob) => {
      this.cropping = false; this.cropImg = null; this.confirming = false;
      if (blob) this.fileSelected.emit(new File([blob], this.cropName, { type: 'image/jpeg' }));
    }, 'image/jpeg', 0.82);
  }
}
