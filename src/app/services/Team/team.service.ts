import { Injectable } from '@angular/core';
import { Teams } from '../../models/Team.model';

@Injectable({
  providedIn: 'root',
})
export class TeamService {
  private Teams: Teams[];

  constructor() {
    this.Teams = [
      new Teams(
        'assets/arturo.jpg',
        'Arturo',
        'https://github.com/ArPimentel',
        'https://www.linkedin.com/in/arturo-pimentel/'
      ),
    ];
  }

  getAllTeams(): Teams[] {
    return this.Teams;
  }
}
