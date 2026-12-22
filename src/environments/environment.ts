// Configuration publique (aucun secret). useBackend=false = démo honnête, aucun appel API.
// Hébergement en dernier : renseigner apiBaseUrl + googleClientId, passer useBackend à true.
export const environment = {
  production: true,
  googleClientId: '',
  apiBaseUrl: '',
  useBackend: false
};
