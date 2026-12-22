// Configuration publique (aucun secret). Renseigner googleClientId (Google Cloud OAuth Web)
// et apiBaseUrl quand le back sera deploye : verification du token Google, envoi e-mail
// de confirmation (token a expiration, renvoi, SMTP/Resend cote serveur uniquement).
export const environment = {
  production: true,
  googleClientId: '',
  apiBaseUrl: ''
};
