import { Component, EventEmitter, OnInit, Output } from '@angular/core';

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
    if (file) this.fileSelected.emit(file);
  }
}
