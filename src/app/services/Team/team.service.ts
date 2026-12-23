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
        'https://avatars.githubusercontent.com/u/107479269?v=4',
        'Tyler',
        'https://github.com/td6904',
        'https://www.linkedin.com/in/tylerdurnion/'
      ),
      new Teams(
        'https://github.com/remy-rm.png',
        'Rémy',
        'https://github.com/remy-rm',
        ''
      ),

      new Teams(
        'assets/stock-photo.jpeg',
        'Daniel',
        '',
        'https://www.linkedin.com/in/daniel-ndoumbe-235aa5154'
      ),
    ];
  }

  getAllTeams(): Teams[] {
    return this.Teams;
  }
}
