import fs from 'fs';
import https from 'https';
import * as turf from '@turf/turf';

const MIN_ARTIFACT_AREA_M2 = 5 * 1_000_000;
const MERIDIAN_EPSILON = 1e-4;

const regions = [
    "Россия",
    "Донецкая область",
    "Луганская область",
    "Херсонская область",
    "Запорожская область",
    "Автономная Республика Крым",
    "Севастополь"
];

const fetchRegion = (query) => {
    return new Promise((resolve, reject) => {
        const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=json&polygon_geojson=1&polygon_threshold=0.005&limit=1&accept-language=ru`;

        https.get(url, { headers: { 'User-Agent': 'GeoViewerApp/1.0' } }, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                try {
                    const json = JSON.parse(data);
                    if (json && json.length > 0 && json[0].geojson) {
                        console.log(`Fetched ${query}`);
                        resolve({
                            type: "Feature",
                            properties: { name: query },
                            geometry: json[0].geojson
                        });
                    } else {
                        console.log(`Not found: ${query}`);
                        resolve(null);
                    }
                } catch (e) {
                    reject(e);
                }
            });
        }).on('error', reject);
    });
};

async function build() {
    console.log("Fetching and Unioning RF borders...");
    const features = [];

    for (const r of regions) {
        await new Promise(res => setTimeout(res, 1500));
        const feat = await fetchRegion(r);
        if (feat) {
            if (feat.geometry.type === 'Polygon' || feat.geometry.type === 'MultiPolygon') {
                features.push(feat);
            } else {
                console.log(`Skipping ${r} because it's not a polygon: ${feat.geometry.type}`);
            }
        }
    }

    if (features.length === 0) {
        console.log("No features to combine");
        return;
    }

    // Use turf.union to unite all regions
    let unionedFeature = features[0];

    try {
        for (let i = 1; i < features.length; i++) {
            unionedFeature = turf.union(turf.featureCollection([unionedFeature, features[i]]));
        }

        unionedFeature.properties = { name: "Russian Federation Borders (inc. New Territories)" };
        unionedFeature = removeTinyPolygonArtifacts(unionedFeature, MIN_ARTIFACT_AREA_M2) || unionedFeature;
        unionedFeature = nudgeAntimeridianLongitudes(unionedFeature);

        fs.writeFileSync('./public/rf_borders.geojson', JSON.stringify(unionedFeature));
        console.log("Saved united ./public/rf_borders.geojson successfully.");
    } catch (err) {
        console.error("Error during turf union:", err);
        // Fallback just saving as feature collection
        const fc = turf.featureCollection(features);
        fs.writeFileSync('./public/rf_borders.geojson', JSON.stringify(fc));
        console.log("Saved as pure FeatureCollection due to union error.");
    }
}

function removeTinyPolygonArtifacts(geoJson, minAreaM2) {
    if (!geoJson) return geoJson;

    const areaOf = (coordinates) => {
        try {
            return turf.area({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates } });
        } catch {
            return 0;
        }
    };

    const stripHoles = (coordinates) => {
        if (!Array.isArray(coordinates) || !coordinates.length) return coordinates;
        return [coordinates[0]];
    };

    if (geoJson.type === 'FeatureCollection') {
        const features = geoJson.features
            .map(feature => removeTinyPolygonArtifacts(feature, minAreaM2))
            .filter(Boolean);
        return { ...geoJson, features };
    }

    if (geoJson.type === 'Feature') {
        const geometry = geoJson.geometry;
        if (!geometry) return null;

        if (geometry.type === 'Polygon') {
            const coordinates = stripHoles(geometry.coordinates);
            return areaOf(coordinates) >= minAreaM2 ? { ...geoJson, geometry: { ...geometry, coordinates } } : null;
        }

        if (geometry.type === 'MultiPolygon') {
            const coordinates = geometry.coordinates
                .map(stripHoles)
                .filter(coords => areaOf(coords) >= minAreaM2);
            if (!coordinates.length) return null;
            return {
                ...geoJson,
                geometry: { ...geometry, coordinates }
            };
        }

        return geoJson;
    }

    if (geoJson.type === 'Polygon') {
        const coordinates = stripHoles(geoJson.coordinates);
        return areaOf(coordinates) >= minAreaM2 ? { ...geoJson, coordinates } : null;
    }

    if (geoJson.type === 'MultiPolygon') {
        const coordinates = geoJson.coordinates
            .map(stripHoles)
            .filter(coords => areaOf(coords) >= minAreaM2);
        if (!coordinates.length) return null;
        return { ...geoJson, coordinates };
    }

    return geoJson;
}

function nudgeAntimeridianLongitudes(geoJson, epsilon = MERIDIAN_EPSILON) {
    if (!geoJson) return geoJson;

    const nudgePoint = ([lon, lat]) => {
        if (lon >= 180 - epsilon) return [180 - epsilon, lat];
        if (lon <= -180 + epsilon) return [-180 + epsilon, lat];
        return [lon, lat];
    };

    const walk = (geometry) => {
        if (!geometry || !geometry.coordinates) return geometry;
        if (geometry.type === 'Polygon') {
            return { ...geometry, coordinates: geometry.coordinates.map(ring => ring.map(nudgePoint)) };
        }
        if (geometry.type === 'MultiPolygon') {
            return { ...geometry, coordinates: geometry.coordinates.map(poly => poly.map(ring => ring.map(nudgePoint))) };
        }
        if (geometry.type === 'LineString') {
            return { ...geometry, coordinates: geometry.coordinates.map(nudgePoint) };
        }
        if (geometry.type === 'MultiLineString') {
            return { ...geometry, coordinates: geometry.coordinates.map(line => line.map(nudgePoint)) };
        }
        return geometry;
    };

    if (geoJson.type === 'FeatureCollection') {
        return { ...geoJson, features: geoJson.features.map(feature => nudgeAntimeridianLongitudes(feature, epsilon)) };
    }
    if (geoJson.type === 'Feature') {
        return { ...geoJson, geometry: walk(geoJson.geometry) };
    }
    if (geoJson.type) {
        return walk(geoJson);
    }
    return geoJson;
}

build();
