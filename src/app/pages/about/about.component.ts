import { INSTAGRAM_HANDLE, INSTAGRAM_URL } from '../../services/social';
import { Component } from '@angular/core';
import { Teams } from 'src/app/models/team.model';
import { TeamService } from 'src/app/services/team/team.service';
import { faFacebook, faGithub, faInstagram, faLinkedin } from '@fortawesome/free-brands-svg-icons';

@Component({
  selector: 'app-about',
  templateUrl: './about.component.html',
  styleUrls: ['./about.component.scss'],
})
export class AboutComponent {
  readonly instagramUrl = INSTAGRAM_URL;
  readonly instagramHandle = INSTAGRAM_HANDLE;
  teams: Teams[];

  constructor(private teamService: TeamService) {
    this.teams = this.teamService.getAllTeams();
  }
  faGithub = faGithub;
  faLinkedin = faLinkedin;
  faInstagram = faInstagram;
  faFacebook = faFacebook;
}
