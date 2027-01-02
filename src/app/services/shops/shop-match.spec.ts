import { findPlace, nearbyShops, pickCity, pickStreet, Shop } from './shop-match';

// Réponses réelles du service d'adresses, relevées le 2 janvier 2027 (positions simplifiées).
const hit = (type: string, name: string, postcode: string, city: string, lat = 50.63, lng = 3.06): any => ({
  geometry: { coordinates: [lng, lat] }, properties: { type, name, postcode, city, label: type === 'municipality' ? city : `${name} ${postcode} ${city}` },
});
const LILLE = { lat: 50.63, lng: 3.06 };
const shop = (name: string, city: string, lat: number, lng: number) => ({ name, city, lat, lng } as Shop);

describe('Where to find: address', () => {
  const gambetta = [
    hit('street', 'Rue Gambetta', '76170', 'Lillebonne', 49.52, 0.54),
    hit('street', 'Rue Léon Gambetta (Lille)', '59000', 'Lille'),
    hit('street', 'Rue Gambetta', '59350', 'Saint-André-lez-Lille'),
  ];

  it('keeps the street in the city that was typed', () => {
    expect(pickStreet('rue Gambetta, Lille', gambetta, LILLE)?.city).toBe('Lille');
    expect(pickStreet('Rue Gambetta Lillebonne', gambetta, LILLE)?.city).toBe('Lillebonne');
  });

  it('takes the closest street when no city is typed', () => {
    expect(pickStreet('rue gambetta', gambetta, LILLE)?.city).not.toBe('Lillebonne');
  });

  it('never replaces an unknown street with another one', () => {
    const hits = [hit('street', 'Rue de Roubaix', '44100', 'Nantes'), hit('street', 'Rue du Parc', '59100', 'Roubaix'), hit('street', 'Rue du Pays', '59100', 'Roubaix')];
    expect(pickStreet('rue de Paris, Roubaix', hits, LILLE)).toBeNull();
    expect(pickStreet('rue', hits, LILLE)).toBeNull();
  });

  it('accepts a house number, a short form and a small typing mistake', () => {
    const hits = [hit('street', 'Boulevard de la Liberté', '59800', 'Lille')];
    expect(pickStreet('12 bis bd de la liberte 59000 Lille', hits, LILLE)).not.toBeNull();
    expect(pickStreet('boulevard de la libertée lille', hits, LILLE)).not.toBeNull();
  });

  it('knows a street named after a city', () => {
    const hits = [hit('street', 'Rue de Lille', '59100', 'Roubaix'), hit('street', 'Rue Nationale', '59800', 'Lille')];
    expect(pickStreet('rue de Lille, Roubaix', hits, LILLE)?.city).toBe('Roubaix');
    expect(pickStreet('rue de Lille', hits, LILLE)?.label).toBe('Rue de Lille 59100 Roubaix');
  });

  it('accepts a city alone or a postcode', () => {
    const hits = [hit('municipality', 'Lille', '59000', 'Lille'), hit('municipality', 'Lillers', '62190', 'Lillers')];
    expect(pickCity('lille', hits)?.city).toBe('Lille');
    expect(pickCity('Lille 59800', hits)?.city).toBe('Lille');
    expect(pickCity('59000', hits)?.city).toBe('Lille');
    expect(pickCity("villeneuve d'ascq", [hit('municipality', 'Villeneuve-d’Ascq', '59491', "Villeneuve-d'Ascq")])?.city).toBe("Villeneuve-d'Ascq");
    expect(pickCity('Nationale Lille', [hit('municipality', 'Lessard-le-National', '71530', 'Lessard-le-National')])).toBeNull();
  });
});

describe('Where to find: address service', () => {
  const answer = (find: (q: string, cityOnly: boolean) => any[]) => {
    const real = globalThis.fetch;
    globalThis.fetch = (async (url: string) => {
      const asked = new URL(url).searchParams;
      return { ok: true, json: async () => ({ features: find(asked.get('q') || '', asked.get('type') === 'municipality') }) };
    }) as any;
    return () => { globalThis.fetch = real; };
  };

  it('finds the city of a secondary postcode', async () => {
    const restore = answer((q, cityOnly) => q === '59800' ? (cityOnly ? [] : [hit('street', 'Rue Nationale', '59800', 'Lille')])
      : [hit('municipality', 'Lille', '59000', 'Lille')]);
    try { expect(await findPlace('59800', LILLE)).toEqual(jasmine.objectContaining({ label: 'Lille', isCity: true })); } finally { restore(); }
  });

  it('finds the street when the postcode is the other one of the city', async () => {
    const restore = answer((q, cityOnly) => cityOnly ? [] : q.includes('59000') ? [hit('street', 'Rue de Lens', '59000', 'Lille')]
      : [hit('street', 'Boulevard de la Liberté', '59800', 'Lille')]);
    try { expect((await findPlace('bd de la liberté 59000 Lille', LILLE))?.label).toBe('Boulevard de la Liberté 59800 Lille'); } finally { restore(); }
  });
});

describe('Where to find: nearby shops', () => {
  const shops = [shop('Croix', 'Croix', 50.674841, 3.147871), shop('Molinel', 'Lille', 50.634011, 3.066684), shop('Gambetta', 'Lille', 50.626708, 3.047842)];
  const names = (lat: number, lng: number, city = '') => nearbyShops(shops, { lat, lng }, city).map((r) => r.shop.name);

  it('shows the closest first and nothing beyond 5 km', () => {
    expect(names(50.6365, 3.0635)).toEqual(['Molinel', 'Gambetta']);
    expect(names(50.7236, 3.1609)).toEqual([]); // Tourcoing : Croix est à 5,5 km
    expect(names(45.764, 4.8357)).toEqual([]); // Lyon
  });

  it('keeps every shop of the city that was searched', () => {
    expect(names(50.72, 3.16, 'croix')).toEqual(['Croix']);
  });
});
