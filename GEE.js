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

// ===== 3. HISTOGRAMA Y UMBRALES =====
print(ui.Chart.image.histogram({
  image: dNBR, region: aoi, scale: ESCALA, maxBuckets: 255,
  minBucketWidth: 0.01, maxPixels: 1e9
}).setOptions({title: 'Histograma de dNBR', hAxis: {title: 'dNBR'}}));

// Otsu: maximiza la varianza entre las dos clases
function otsu(histograma) {
  histograma = ee.Dictionary(histograma);
  var cuentas = ee.Array(histograma.get('histogram'));
  var medias = ee.Array(histograma.get('bucketMeans'));
  var n = medias.length().get([0]);
  var total = cuentas.reduce(ee.Reducer.sum(), [0]).get([0]);
  var suma = medias.multiply(cuentas).reduce(ee.Reducer.sum(), [0]).get([0]);
  var media = suma.divide(total);
  var varEntre = ee.List.sequence(1, n.subtract(1)).map(function (i) {
    var cA = cuentas.slice(0, 0, i);
    var nA = cA.reduce(ee.Reducer.sum(), [0]).get([0]);
    var mA = medias.slice(0, 0, i).multiply(cA)
      .reduce(ee.Reducer.sum(), [0]).get([0]).divide(nA.max(1));
    var nB = total.subtract(nA);
    var mB = suma.subtract(nA.multiply(mA)).divide(nB.max(1));
    return nA.multiply(mA.subtract(media).pow(2))
      .add(nB.multiply(mB.subtract(media).pow(2)));
  });
  // El corte se sitúa entre los centros de los dos intervalos contiguos.
  var cortes = medias.slice(0, 0, n.subtract(1))
    .add(medias.slice(0, 1, n)).divide(2);
  return cortes.sort(ee.Array(varEntre)).get([-1]);
}

var hist = dNBR.reduceRegion({
  reducer: ee.Reducer.histogram(255, 0.01), geometry: aoi,
  crs: CRS, scale: ESCALA, maxPixels: 1e10, tileScale: 4
}).get('dNBR');
// Sin histograma o con menos de dos intervalos, Otsu no es aplicable.
var h = ee.Dictionary(ee.Algorithms.If(hist, hist,
  {histogram: [], bucketMeans: []}));
var otsuValido = ee.List(h.get('histogram')).size().gte(2);
var hSeguro = ee.Dictionary(ee.Algorithms.If(otsuValido, h,
  {histogram: [1, 1], bucketMeans: [0, 0.2]}));
var umbral = ee.Number(ee.Algorithms.If(otsuValido, otsu(hSeguro), UMBRAL_BIBLIO));
print('Otsu disponible (si no, se usa bibliografía):', otsuValido);

// Superficie en hectáreas de una máscara binaria
var HA = ee.Image.pixelArea().divide(1e4);
function ha(mascara, region) {
  var area = mascara.unmask(0, false).clip(aoi).multiply(HA).rename('ha');
  var valor = area.reduceRegion({
    reducer: ee.Reducer.sum(), geometry: region || aoi,
    crs: CRS, scale: ESCALA, maxPixels: 1e10, tileScale: 4
  }).get('ha');
  return ee.Number(ee.Algorithms.If(valor, valor, 0));
}

var quemadoBiblio = dNBR.gte(UMBRAL_BIBLIO);
var quemadoOtsu = dNBR.gte(umbral);
print('Umbral bibliográfico:', UMBRAL_BIBLIO);
print('Umbral de Otsu:', umbral);
print('Hectáreas con bibliografía:', ha(quemadoBiblio));
print('Hectáreas con Otsu:', ha(quemadoOtsu));

// 1: solo bibliografía, 2: solo Otsu, 3: ambos
Map.addLayer(quemadoBiblio.add(quemadoOtsu.multiply(2)).selfMask(),
  {min: 1, max: 3, palette: ['ff9900', '0000ff', '008000']},
  'Umbrales: naranja bibliografía, azul Otsu, verde ambos', false);

// ===== 4. LIMPIEZA Y MÁSCARAS =====
// Límite inferior para que todo píxel quemado tenga clase de severidad.
// Confirmar esta decisión con el histograma y la validación.
var umbralFinal = umbral.max(UMBRAL_BIBLIO);
print('Umbral aplicado:', umbralFinal);
var bruta = dNBR.gte(umbralFinal).unmask(0).clip(aoi);
var moda = bruta.focalMode({radius: 1, kernelType: 'square', units: 'pixels'});

var aguaPerm = ee.Image('JRC/GSW1_4/GlobalSurfaceWater')
  .select('occurrence').gt(AGUA_PERMANENTE).unmask(0);
var wc = ee.ImageCollection('ESA/WorldCover/v200').first().select('Map').clip(aoi);
var combustible = wc.eq(10).or(wc.eq(20)).or(wc.eq(30)).or(wc.eq(40));

// Excluir agua, coberturas no seleccionadas y dNBR inferior a 0.10
var candidatos = moda.and(quemadoBiblio).and(aguaPerm.not())
  .and(combustible).and(valido).unmask(0).clip(aoi);

// Eliminar grupos de menos de 25 píxeles (1 ha a 20 m)
var tam = candidatos.selfMask().connectedPixelCount({maxSize: 100, eightConnected: true});
var afectado = candidatos.updateMask(tam.gte(MIN_PIXELES)).unmask(0)
  .updateMask(valido).rename('afectado').toByte().clip(aoi);

var haTotal = ha(afectado);
print('Hectáreas antes de limpiar:', ha(bruta));
print('Hectáreas tras filtro de moda (zona válida):', ha(moda.and(valido)));
print('Hectáreas tras máscaras:', ha(candidatos));
print('SUPERFICIE TOTAL AFECTADA (ha):', haTotal);
Map.addLayer(afectado.selfMask(), {palette: ['a50026']}, 'Afectado final', false);
// Si hay detecciones cerca del borde, revisar si el AOI corta la cicatriz.
var borde = aoi.difference(aoi.buffer(-100, 1), 1);
print('Hectáreas detectadas en los 100 m interiores del borde:', ha(afectado, borde));

// ===== 5. SEVERIDAD (USGS) =====
// Solo se clasifica la severidad de los píxeles detectados; Otsu puede
// excluir parte de la clase baja (y otras si su valor es mayor).
var severidad = dNBR.multiply(0)
  .where(dNBR.gte(0.10), 1).where(dNBR.gte(0.27), 2)
  .where(dNBR.gte(0.44), 3).where(dNBR.gte(0.66), 4)
  .updateMask(afectado).rename('severidad').toByte();
var PALETA = ['fee08b', 'fdae61', 'f46d43', 'a50026'];
var NOMBRES_SEV = ['Baja', 'Moderada-baja', 'Moderada-alta', 'Alta'];
Map.addLayer(severidad.selfMask(), {min: 1, max: 4, palette: PALETA}, 'Severidad');

// ===== 6. SUPERFICIES =====
function grafico(tabla, x, titulo) {
  print(tabla);
  print(ui.Chart.feature.byFeature(tabla, x, ['ha'])
    .setChartType('ColumnChart').setOptions({title: titulo,
      legend: {position: 'none'}, vAxis: {title: 'ha'}}));
}

var haSev = ee.FeatureCollection([1, 2, 3, 4].map(function (c) {
  return ee.Feature(null, {clase: NOMBRES_SEV[c - 1], ha: ha(severidad.eq(c))});
}));
grafico(haSev, 'clase', 'Hectáreas por severidad');

var CODIGOS_WC = [10, 20, 30, 40];
var NOMBRES_WC = ['Árboles', 'Matorral', 'Pastizal', 'Cultivos'];
var haWC = ee.FeatureCollection(CODIGOS_WC.map(function (c, i) {
  return ee.Feature(null, {cobertura: NOMBRES_WC[i], ha: ha(afectado.and(wc.eq(c)))});
}));
grafico(haWC, 'cobertura', 'Hectáreas por cobertura (WorldCover 2021)');

var provincias = ee.FeatureCollection('FAO/GAUL/2015/level2').filterBounds(aoi);
// El AOI ampliado puede tocar otras provincias: se muestran todas las intersectadas.
var haProv = provincias.map(function (f) {
  var region = f.geometry().intersection(aoi, 1);
  return ee.Feature(null, {provincia: f.get('ADM2_NAME'), ha: ha(afectado, region)});
});
grafico(haProv, 'provincia', 'Hectáreas por provincia');

print('Suma por severidad (ha):', haSev.aggregate_sum('ha'));
print('Suma por cobertura (ha):', haWC.aggregate_sum('ha'));
print('Suma por provincia (ha):', haProv.aggregate_sum('ha'));

// ===== 7. LEYENDA =====
var leyenda = ui.Panel({style: {position: 'bottom-left', padding: '8px 12px'}});
leyenda.add(ui.Label('Severidad (dNBR) - Sentinel-2 L2A', {fontWeight: 'bold'}));
leyenda.add(ui.Label('Resolución de análisis: ' + ESCALA + ' m'));
leyenda.add(ui.Label('PRE: ' + PRE.join(' a ') + ' (fin exclusivo)'));
leyenda.add(ui.Label('POST: ' + POST.join(' a ') + ' (fin exclusivo)'));
NOMBRES_SEV.forEach(function (nombre, i) {
  leyenda.add(ui.Panel([
    ui.Label('', {backgroundColor: '#' + PALETA[i], padding: '8px'}),
    ui.Label(nombre)
  ], ui.Panel.Layout.flow('horizontal')));
});
Map.add(leyenda);
