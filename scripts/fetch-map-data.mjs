import fs from 'node:fs/promises';
import path from 'node:path';

const BASE_URL = 'https://geo.datav.aliyun.com/areas_v3/bound';
const OUT_DIR = path.resolve(process.cwd(), 'public/data');

// Direct-administered municipalities & SARs/Taiwan kept as single city-level units on the national city map
const SINGLE_UNIT_PROVINCES = new Set([
  '110000', // 北京市
  '120000', // 天津市
  '310000', // 上海市
  '500000', // 重庆市
  '710000', // 台湾省
  '810000', // 香港特别行政区
  '820000', // 澳门特别行政区
]);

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

function simplifyGeometry(geom) {
  if (!geom) return geom;
  if (geom.type === 'Polygon') {
    return {
      type: 'Polygon',
      coordinates: geom.coordinates
        .map(simplifyRing)
        .filter((ring) => ring.length >= 4),
    };
  }
  if (geom.type === 'MultiPolygon') {
    return {
      type: 'MultiPolygon',
      coordinates: geom.coordinates
        .map((poly) => poly.map(simplifyRing).filter((ring) => ring.length >= 4))
        .filter((poly) => poly.length > 0),
    };
  }
  if (geom.type === 'LineString') {
    return {
      type: 'LineString',
      coordinates: geom.coordinates.map((pt) => [roundCoord(pt[0]), roundCoord(pt[1])]),
    };
  }
  if (geom.type === 'MultiLineString') {
    return {
      type: 'MultiLineString',
      coordinates: geom.coordinates.map((line) =>
        line.map((pt) => [roundCoord(pt[0]), roundCoord(pt[1])])
      ),
    };
  }
  return geom;
}

async function fetchJson(url, retries = 3) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0',
        },
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} for ${url}`);
      }
      return await res.json();
    } catch (err) {
      if (attempt === retries) throw err;
      await new Promise((r) => setTimeout(r, 600 * attempt));
    }
  }
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });
  console.log('Fetching China provinces GeoJSON (100000_full.json)...');
  const chinaFull = await fetchJson(`${BASE_URL}/100000_full.json`);

  const provinceFeatures = [];
  const cityFeatures = [];
  const auxiliaryFeatures = [];
  const regions = [];

  for (const feat of chinaFull.features) {
    const props = feat.properties || {};
    const code = String(props.adcode ?? '');
    const name = props.name || '';

    if (!name || !/^\d{6}$/.test(code)) {
      // Ten-dash line / auxiliary border feature
      auxiliaryFeatures.push({
        type: 'Feature',
        properties: {
          code: code || 'AUX',
          name: '',
          isAuxiliary: true,
        },
        geometry: simplifyGeometry(feat.geometry),
      });
      continue;
    }

    const center = props.centroid || props.center || null;
    const shortName = name
      .replace(/省|市|壮族自治区|回族自治区|维吾尔自治区|自治区|特别行政区/g, '');

    const cleanProvinceFeature = {
      type: 'Feature',
      properties: {
        code,
        name,
        shortName,
        center: center ? [roundCoord(center[0]), roundCoord(center[1])] : null,
      },
      geometry: simplifyGeometry(feat.geometry),
    };
    provinceFeatures.push(cleanProvinceFeature);

    regions.push({
      code,
      name,
      shortName,
      center: cleanProvinceFeature.properties.center,
      isDirectUnit: SINGLE_UNIT_PROVINCES.has(code),
      cities: [],
    });
  }

  console.log(`Found ${provinceFeatures.length} provinces and ${auxiliaryFeatures.length} auxiliary features.`);

  // Fetch city-level features for each province
  for (const prov of regions) {
    if (prov.isDirectUnit) {
      const provFeat = provinceFeatures.find((f) => f.properties.code === prov.code);
      const cityObj = {
        code: prov.code,
        name: prov.name,
        shortName: prov.shortName,
        provinceCode: prov.code,
        provinceName: prov.name,
        center: prov.center,
      };
      prov.cities.push(cityObj);
      cityFeatures.push({
        type: 'Feature',
        properties: cityObj,
        geometry: provFeat.geometry,
      });
      continue;
    }

    console.log(`Fetching cities for ${prov.name} (${prov.code})...`);
    const provFull = await fetchJson(`${BASE_URL}/${prov.code}_full.json`);
    for (const cFeat of provFull.features) {
      const cProps = cFeat.properties || {};
      const cCode = String(cProps.adcode ?? '');
      const cName = cProps.name || '';
      if (!cName || !/^\d{6}$/.test(cCode)) continue;

      const cCenter = cProps.centroid || cProps.center || null;
      const cShortName = cName
        .replace(/市|地区|盟|自治州|林区/g, '');

      const cityObj = {
        code: cCode,
        name: cName,
        shortName: cShortName || cName,
        provinceCode: prov.code,
        provinceName: prov.name,
        center: cCenter ? [roundCoord(cCenter[0]), roundCoord(cCenter[1])] : null,
      };
      prov.cities.push(cityObj);
      cityFeatures.push({
        type: 'Feature',
        properties: cityObj,
        geometry: simplifyGeometry(cFeat.geometry),
      });
    }
  }

  // Check duplicate codes
  const cityCodes = new Set();
  const dedupedCityFeatures = [];
  for (const cf of cityFeatures) {
    if (!cityCodes.has(cf.properties.code)) {
      cityCodes.add(cf.properties.code);
      dedupedCityFeatures.push(cf);
    }
  }

  const provincesGeo = {
    type: 'FeatureCollection',
    features: [...provinceFeatures, ...auxiliaryFeatures],
  };

  const citiesGeo = {
    type: 'FeatureCollection',
    features: [...dedupedCityFeatures, ...auxiliaryFeatures],
  };

  const provPath = path.join(OUT_DIR, 'china-provinces.json');
  const cityPath = path.join(OUT_DIR, 'china-cities.json');
  const regPath = path.join(OUT_DIR, 'regions.json');

  await fs.writeFile(provPath, JSON.stringify(provincesGeo));
  await fs.writeFile(cityPath, JSON.stringify(citiesGeo));
  await fs.writeFile(regPath, JSON.stringify(regions, null, 2));

  const provSize = (await fs.stat(provPath)).size;
  const citySize = (await fs.stat(cityPath)).size;
  const regSize = (await fs.stat(regPath)).size;

  console.log(`Done!`);
  console.log(`- china-provinces.json: ${provinceFeatures.length} provinces (${(provSize / 1024).toFixed(1)} KB)`);
  console.log(`- china-cities.json: ${dedupedCityFeatures.length} cities (${(citySize / 1024).toFixed(1)} KB)`);
  console.log(`- regions.json: ${(regSize / 1024).toFixed(1)} KB`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
