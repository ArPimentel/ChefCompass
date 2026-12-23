// Configuration publique (aucun secret). API Render Free live, 0 €.
// googleClientId / recaptchaSiteKey : clés PUBLIQUES uniquement, vides tant
// qu'elles ne sont pas créées. Le front demande aussi GET /auth/config à
// l'API ; sans clé configurée, aucun bouton Google ni widget reCAPTCHA
// n'est affiché (mention honnête à la place).
export const environment = {
  production: true,
  googleClientId: '',
  recaptchaSiteKey: '6LcxSU8uAAAAAH0biF-Au5MWA--Dg1LFFppbGqDa',
  apiBaseUrl: 'https://chefcompass-api-upc4.onrender.com',
  useBackend: true,
  maintenanceBanner: true
};
