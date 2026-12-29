import { Injectable } from '@angular/core';
import { Teams } from '../../models/team.model';

@Injectable({
  providedIn: 'root',
})
export class TeamService {
  private Teams: Teams[];

  constructor() {
    this.Teams = [
      new Teams(
        'assets/arturo.jpg',
        'Arturo Pimentel',
        'https://github.com/ArPimentel',
        'https://www.linkedin.com/in/arturo-pimentel/'
      ),
    ];
  }

  getAllTeams(): Teams[] {
    return this.Teams;
  }
}
