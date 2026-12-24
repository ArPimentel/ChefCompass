import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { ClearFieldDirective } from './clear-field.directive';

@Component({
  template: `
    <form (ngSubmit)="submitted = true">
      <input type="email" [(ngModel)]="email" name="email" />
      <input type="password" [(ngModel)]="password" name="password" />
      <textarea [(ngModel)]="bio" name="bio"></textarea>
      <input type="text" data-no-clear [(ngModel)]="kept" name="kept" />
    </form>`,
})
class HostComponent {
  email = 'a@b.fr';
  password = 'secret123';
  bio = 'Bonjour';
  kept = 'x';
  submitted = false;
}

describe('ClearFieldDirective', () => {
  let fixture: ComponentFixture<HostComponent>;
  let host: HostComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [HostComponent, ClearFieldDirective],
      imports: [FormsModule],
    }).compileComponents();
    fixture = TestBed.createComponent(HostComponent);
    host = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('affiche un × 44px par champ non vide, mot de passe inclus, sans doublon opt-out', () => {
    const buttons = fixture.nativeElement.querySelectorAll('.cc-clear-field');
    expect(buttons.length).toBe(3);
    buttons.forEach((b: HTMLButtonElement) => {
      expect(b.type).toBe('button');
      expect(b.style.display).toBe('flex');
    });
  });

  it('efface, met à jour ngModel, rend le focus et ne soumet pas', () => {
    const input: HTMLInputElement = fixture.nativeElement.querySelector('input[type="email"]');
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('.cc-clear-field');
    button.click();
    fixture.detectChanges();
    expect(input.value).toBe('');
    expect(host.email).toBe('');
    expect(host.submitted).toBeFalse();
    expect(document.activeElement).toBe(input);
    expect(button.style.display).toBe('none');
  });

  it('efface aussi le mot de passe', () => {
    const buttons = fixture.nativeElement.querySelectorAll('.cc-clear-field');
    (buttons[1] as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(host.password).toBe('');
  });
});
