// APAIT - Proyecto GEE - Grupo J
// Incendios de Burgohondo y Sierra Oeste (incluido Almorox), julio-agosto de 2026


// ===== 0. PARÁMETROS =====
// AOI ampliado provisionalmente; confirmar con el perímetro de referencia.
var aoi = ee.Geometry.Rectangle([-4.85, 40.20, -4.15, 40.55]);
var PRE = ['2026-07-01', '2026-07-16'];
var POST = ['2026-08-16', '2026-09-01'];
var ESCALA = 20;
var CRS = 'EPSG:32630';
var CLOUD_SCORE = 0.60;
var MIN_PIXELES = 25;
var UMBRAL_BIBLIO = 0.10;
var AGUA_PERMANENTE = 80;
var ASSET_PERIMETRO = ''; // Perímetro del conjunto de incendios, no de uno solo
var ASSET_PUNTOS = '';    // Puntos independientes: clase 0 o 1

Map.centerObject(aoi, 10);
Map.addLayer(ee.Image().paint(aoi, 0, 2),
  {palette: ['yellow']}, 'AOI');

// ===== 1. COMPOSITES PRE Y POST =====
var S2 = ee.ImageCollection('COPERNICUS/S2_SR_HARMONIZED');
var CS = ee.ImageCollection('GOOGLE/CLOUD_SCORE_PLUS/V1/S2_HARMONIZED');

function preparar(img) {
  return img.select(['B2', 'B3', 'B4', 'B8', 'B12'])
    .divide(10000)
    .updateMask(img.select('cs_cdf').gte(CLOUD_SCORE));
}

function composite(fechas) {
  return S2.filterBounds(aoi)
    .filterDate(fechas[0], fechas[1])
    .linkCollection(CS, ['cs_cdf'])
    .map(preparar).median().clip(aoi);
}

// Número de escenas y nubosidad media
[PRE, POST].forEach(function (f) {
  var col = S2.filterBounds(aoi).filterDate(f[0], f[1]);
  print('Escenas (teselas) ' + f[0] + ' a ' + f[1], col.size());
  var dias = col.aggregate_array('system:time_start').map(function (t) {
    return ee.Date(t).format('YYYY-MM-dd');
  }).distinct();
  print('Días distintos de adquisición:', dias.size());
  print('Nubosidad media (%)',
    col.aggregate_mean('CLOUDY_PIXEL_PERCENTAGE'));
});

var pre = composite(PRE);
var post = composite(POST);

var RGB = {bands: ['B4', 'B3', 'B2'], min: 0, max: 0.3};
Map.addLayer(pre, RGB, 'PRE - Color natural', false);
Map.addLayer(post, RGB, 'POST - Color natural', false);

// Falso color SWIR: destaca las zonas quemadas y ayuda a fotointerpretar.
var SWIR = {bands: ['B12', 'B8', 'B4'], min: 0, max: 0.4};
Map.addLayer(pre, SWIR, 'PRE - Falso color SWIR', false);
Map.addLayer(post, SWIR, 'POST - Falso color SWIR', false);

// ===== 2. NBR Y dNBR =====
function nbr(img) {
  var nir = img.select('B8');
  var swir = img.select('B12');
  var suma = nir.add(swir);
  return nir.subtract(swir).divide(suma).updateMask(suma.neq(0));
}
var nbrPre = nbr(pre);
var nbrPost = nbr(post);

var dNBR = nbrPre.subtract(nbrPost).rename('dNBR')
  .reproject({crs: CRS, scale: ESCALA});

// Comprobación de píxeles válidos en ambas fechas
var valido = dNBR.mask().unmask(0, false)
  .gt(0).rename('valido').clip(aoi);

var porcentajeValido = valido.reduceRegion({
  reducer: ee.Reducer.mean(),
  geometry: aoi,
  crs: CRS,
  scale: ESCALA,
  maxPixels: 1e10
}).get('valido');

print('Píxeles válidos en ambas fechas (%)',
  ee.Number(porcentajeValido).multiply(100));

Map.addLayer(dNBR, {
  min: -0.2, max: 0.8,
  palette: ['1a9850', 'ffffbf', 'fdae61', 'd73027', '7b3294']
}, 'dNBR');
