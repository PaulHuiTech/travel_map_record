import fs from 'node:fs/promises';
import path from 'node:path';

const OUT_DIR = path.resolve(process.cwd(), 'public/data');
const SRC_DIR = process.env.WORLD_DATA_DIR || path.resolve(process.cwd(), 'tmp/world-src');

const MERGE_INTO_CHINA = new Set(['TWN', 'HKG', 'MAC']);

const COUNTRY_NAME_OVERRIDE = {
  CHN: '中国',
  USA: '美国',
  GBR: '英国',
  KOR: '韩国',
  PRK: '朝鲜',
  RUS: '俄罗斯',
  LAO: '老挝',
  IRN: '伊朗',
  SYR: '叙利亚',
  ARE: '阿联酋',
  COD: '刚果（金）',
  COG: '刚果（布）',
  CZE: '捷克',
  VAT: '梵蒂冈',
  IOA: '英属印度洋领地',
};

function roundCoord(val) {
  return Math.round(val * 1000) / 1000;
}

function simplifyRing(ring) {
  const out = [];
  for (let i = 0; i < ring.length; i++) {
    const pt = [roundCoord(ring[i][0]), roundCoord(ring[i][1])];
    const prev = out[out.length - 1];
    if (!prev || prev[0] !== pt[0] || prev[1] !== pt[1]) {
      out.push(pt);
    }
  }
  if (out.length >= 3) {
    const first = out[0];
    const last = out[out.length - 1];
    if (first[0] !== last[0] || first[1] !== last[1]) {
      out.push([first[0], first[1]]);
    }
  }
  return out;
}

function toMultiPolygon(geom) {
  if (!geom) return [];
  if (geom.type === 'Polygon') {
    const rings = geom.coordinates.map(simplifyRing).filter((ring) => ring.length >= 4);
    return rings.length ? [rings] : [];
  }
  if (geom.type === 'MultiPolygon') {
    return geom.coordinates
      .map((poly) => poly.map(simplifyRing).filter((ring) => ring.length >= 4))
      .filter((poly) => poly.length > 0);
  }
  return [];
}

function countryName(props) {
  const code = props.ADM0_A3;
  if (COUNTRY_NAME_OVERRIDE[code]) return COUNTRY_NAME_OVERRIDE[code];
  return props.NAME_ZH || props.NAME || code;
}

function shortCountryName(name) {
  return name
    .replace(/人民共和国|共和国|联邦|王国|苏丹国|酋长国|民主共和国/g, '')
    .replace(/（.*?）/g, '')
    .trim() || name;
}

async function readJson(filePath) {
  return JSON.parse(await fs.readFile(filePath, 'utf8'));
}

async function main() {
  const countriesSrc = path.join(SRC_DIR, 'ne_50m.geojson');
  const placesSrc = path.join(SRC_DIR, 'ne_10m_places.geojson');
  const chinaRegions = await readJson(path.join(OUT_DIR, 'regions.json'));
  const countriesGeo = await readJson(countriesSrc);
  const placesGeo = await readJson(placesSrc);

  const features = [];
  const chinaPolys = [];
  let chinaProps = null;

  for (const feat of countriesGeo.features) {
    const props = feat.properties || {};
    const code = String(props.ADM0_A3 || '');
    if (!code || code === '-99') continue;
    const polys = toMultiPolygon(feat.geometry);
    if (polys.length === 0) continue;

    if (code === 'CHN' || MERGE_INTO_CHINA.has(code)) {
      chinaPolys.push(...polys);
      if (code === 'CHN') chinaProps = props;
      continue;
    }

    const name = countryName(props);
    const center =
      Number.isFinite(props.LABEL_X) && Number.isFinite(props.LABEL_Y)
        ? [roundCoord(props.LABEL_X), roundCoord(props.LABEL_Y)]
        : null;

    features.push({
      type: 'Feature',
      properties: {
        code,
        name,
        shortName: shortCountryName(name),
        nameEn: props.NAME || props.ADMIN || code,
        iso2: props.ISO_A2 && props.ISO_A2 !== '-99' ? props.ISO_A2 : '',
        center,
      },
      geometry: { type: 'MultiPolygon', coordinates: polys },
    });
  }

  if (!chinaProps || chinaPolys.length === 0) {
    throw new Error('未找到中国地图轮廓');
  }

  features.unshift({
    type: 'Feature',
    properties: {
      code: 'CHN',
      name: '中国',
      shortName: '中国',
      nameEn: 'China',
      iso2: 'CN',
      center: [104.2, 35.8],
    },
    geometry: { type: 'MultiPolygon', coordinates: chinaPolys },
  });

  const countryByCode = new Map(features.map((f) => [f.properties.code, f.properties]));
  const regions = [];

  const chinaCities = [];
  for (const prov of chinaRegions) {
    for (const city of prov.cities) {
      chinaCities.push({
        code: city.code,
        name: city.name,
        shortName: city.shortName,
        nameEn: city.name,
        countryCode: 'CHN',
        countryName: '中国',
        center: city.center,
      });
    }
  }
  regions.push({
    code: 'CHN',
    name: '中国',
    shortName: '中国',
    nameEn: 'China',
    iso2: 'CN',
    center: [104.2, 35.8],
    cities: chinaCities,
  });

  const citiesByCountry = new Map();
  for (const feat of placesGeo.features) {
    const props = feat.properties || {};
    let countryCode = String(props.adm0_a3 || '');
    if (MERGE_INTO_CHINA.has(countryCode) || countryCode === 'CHN') {
      continue;
    }
    if (!countryByCode.has(countryCode)) continue;
    const nameEn = String(props.name || props.nameascii || '').trim();
    if (!nameEn) continue;
    const lng = Number(props.longitude);
    const lat = Number(props.latitude);
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) continue;
    const country = countryByCode.get(countryCode);
    const city = {
      code: `W-${props.ne_id}`,
      name: nameEn,
      shortName: nameEn,
      nameEn,
      countryCode,
      countryName: country.name,
      center: [roundCoord(lng), roundCoord(lat)],
      capital: Boolean(props.adm0cap),
      population: Number(props.pop_max) || 0,
    };
    const list = citiesByCountry.get(countryCode) ?? [];
    list.push(city);
    citiesByCountry.set(countryCode, list);
  }

  for (const feat of features) {
    const props = feat.properties;
    if (props.code === 'CHN') continue;
    const cities = (citiesByCountry.get(props.code) ?? [])
      .sort((a, b) => Number(b.capital) - Number(a.capital) || b.population - a.population || a.name.localeCompare(b.name))
      .map(({ capital, population, ...city }) => city);
    if (cities.length === 0 && props.center) {
      cities.push({
        code: `W-${props.code}-CAP`,
        name: props.name,
        shortName: props.shortName,
        nameEn: props.nameEn,
        countryCode: props.code,
        countryName: props.name,
        center: props.center,
      });
    }
    regions.push({
      code: props.code,
      name: props.name,
      shortName: props.shortName,
      nameEn: props.nameEn,
      iso2: props.iso2,
      center: props.center,
      cities,
    });
  }

  regions.sort((a, b) => {
    if (a.code === 'CHN') return -1;
    if (b.code === 'CHN') return 1;
    return a.name.localeCompare(b.name, 'zh-CN');
  });

  const worldGeo = { type: 'FeatureCollection', features };
  await fs.writeFile(path.join(OUT_DIR, 'world-countries.json'), JSON.stringify(worldGeo));
  await fs.writeFile(path.join(OUT_DIR, 'world-regions.json'), JSON.stringify(regions));

  const geoSize = (await fs.stat(path.join(OUT_DIR, 'world-countries.json'))).size;
  const regSize = (await fs.stat(path.join(OUT_DIR, 'world-regions.json'))).size;
  const cityCount = regions.reduce((sum, item) => sum + item.cities.length, 0);
  console.log(`world-countries.json: ${features.length} regions (${(geoSize / 1024).toFixed(1)} KB)`);
  console.log(`world-regions.json: ${regions.length} countries, ${cityCount} cities (${(regSize / 1024).toFixed(1)} KB)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
