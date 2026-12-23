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
      new Teams(
        'assets/tyler.jpg',
        'Tyler',
        'https://github.com/td6904',
        'https://www.linkedin.com/in/tylerdurnion/'
      ),
      new Teams(
        'assets/remy.jpg',
        'Rémy',
        'https://github.com/remy-rm',
        'https://www.linkedin.com/in/remy-marquis-38b114278/'
      ),

      new Teams(
        'assets/stock-photo.jpeg',
        'Daniel',
        'Undefined',
        'https://www.linkedin.com/in/daniel-ndoumbe-235aa5154'
      ),
    ];
  }

  getAllTeams(): Teams[] {
    return this.Teams;
  }
}
