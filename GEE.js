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

// ===== 8. VALIDACIÓN =====
// Las rutas están al principio del script. Sin assets no hay validación real.

// 8a. Comparación con EFFIS o Copernicus EMS
if (ASSET_PERIMETRO) {
  var perimetro = ee.FeatureCollection(ASSET_PERIMETRO);
  var geomRef = perimetro.geometry();
  var haRefTotal = geomRef.area(1).divide(1e4);
  var haRefAOI = geomRef.intersection(aoi, 1).area(1).divide(1e4);
  print('Perímetro completo (ha geométricas):', haRefTotal);
  print('Perímetro fuera del AOI (ha geométricas):', haRefTotal.subtract(haRefAOI));
  var refCompleta = ee.Image(0).byte().paint(perimetro, 1).clip(aoi);
  var ref = refCompleta.updateMask(valido);
  var haRefRaster = ha(refCompleta);
  print('Perímetro con datos válidos PRE/POST (%):',
    ee.Number(ee.Algorithms.If(haRefRaster.gt(0),
      ha(ref).divide(haRefRaster.max(1e-9)).multiply(100), 0)));
  Map.addLayer(ee.Image().paint(perimetro, 0, 2), {palette: ['00ffff']}, 'Perímetro de referencia');
  print('Hectáreas de referencia en zona válida:', ha(ref));
  // El perímetro no se usa para limitar la detección: se conserva como referencia.
  var acuerdo = ha(afectado.and(ref));
  var soloMapa = ha(afectado.and(ref.not()));
  var soloRef = ha(afectado.not().and(ref));
  print('Hectáreas en acuerdo:', acuerdo);
  print('Hectáreas solo en nuestro mapa:', soloMapa);
  print('Hectáreas solo en referencia:', soloRef);

  // IoU: superficie de intersección dividida por la superficie de unión.
  var union = acuerdo.add(soloMapa).add(soloRef);
  print('IoU (%):', ee.Algorithms.If(union.gt(0),
    acuerdo.divide(union.max(1e-9)).multiply(100), 'No aplicable (unión vacía)'));

  // 1: solo nuestro mapa, 2: solo referencia, 3: ambos.
  var comparacionRef = afectado.add(ref.multiply(2)).selfMask();
  Map.addLayer(comparacionRef,
    {min: 1, max: 3, palette: ['ff9900', '00ffff', '008000']},
    'Validación: naranja solo mapa, cian solo referencia, verde ambos', false);
} else {
  print('Pendiente: asset del perímetro de referencia');
}

// 8b. Puntos independientes: clase 0 = no quemado, 1 = quemado
if (ASSET_PUNTOS) {
  var puntos = ee.FeatureCollection(ASSET_PUNTOS).filterBounds(aoi);
  var muestra = afectado.addBands(dNBR)
    .addBands(quemadoBiblio.rename('biblio').toByte())
    .addBands(quemadoOtsu.rename('otsu').toByte())
    .sampleRegions({collection: puntos, properties: ['clase'],
      projection: ee.Projection(CRS), scale: ESCALA, geometries: true});
  print('Puntos válidos por clase:', muestra.aggregate_histogram('clase'));
  print('Puntos descartados por falta de datos:', puntos.size().subtract(muestra.size()));
  var matriz = muestra.errorMatrix('clase', 'afectado', [0, 1]);
  print('Matriz de confusión:', matriz);
  print('Exactitud global:', matriz.accuracy());
  print('Exactitud del productor:', matriz.producersAccuracy());
  print('Exactitud del usuario:', matriz.consumersAccuracy());

  // Comparación de los tres métodos con los mismos puntos independientes.
  // No ajustar el umbral con estos puntos si se usan para la validación final.
  print('Matriz bibliografía sin limpieza:', muestra.errorMatrix('clase', 'biblio', [0, 1]));
  print('Matriz Otsu sin limpieza:', muestra.errorMatrix('clase', 'otsu', [0, 1]));

  // Falso positivo: no quemado en referencia, quemado en el mapa.
  var falsosPositivos = muestra.filter(ee.Filter.eq('clase', 0))
    .filter(ee.Filter.eq('afectado', 1));
  var falsosNegativos = muestra.filter(ee.Filter.eq('clase', 1))
    .filter(ee.Filter.eq('afectado', 0));
  print('Falsos positivos:', falsosPositivos.size());
  print('Falsos negativos:', falsosNegativos.size());
  Map.addLayer(falsosPositivos, {color: 'ff9900'}, 'Falsos positivos', false);
  Map.addLayer(falsosNegativos, {color: '00ffff'}, 'Falsos negativos', false);
  // Control de posibles cambios estacionales en los puntos no quemados.
  print('dNBR mediano en puntos no quemados:',
    muestra.filter(ee.Filter.eq('clase', 0))
      .reduceColumns(ee.Reducer.median(), ['dNBR']).get('median'));
} else {
  print('Pendiente: asset de puntos de validación fotointerpretados');
}

// 8c. MODIS MCD64A1: disponibilidad y superficie a su resolución nativa
var modis = ee.ImageCollection('MODIS/061/MCD64A1').filterBounds(aoi);
var julio = modis.filterDate('2026-07-01', '2026-08-01');
var agosto = modis.filterDate('2026-08-01', '2026-09-01');
print('MODIS - julio 2026:', julio.size());
print('MODIS - agosto 2026:', agosto.size());
var periodoModis = julio.merge(agosto).select('BurnDate');
// BurnDate es el día del año; 0 significa no quemado.
var primerDia = ee.Date(PRE[1]).getRelative('day', 'year').add(1);
var ultimoDia = ee.Date(POST[1]).getRelative('day', 'year').add(1);
periodoModis.size().evaluate(function (n, error) {
  if (error || !n) {
    print('MODIS no disponible o consulta fallida:', error || 'sin imágenes');
    return;
  }
  var proyMODIS = ee.Image(periodoModis.first()).projection();
  var quemadoMODIS = periodoModis.map(function (img) {
    return img.gte(primerDia).and(img.lt(ultimoDia));
  }).max().clip(aoi);
  var areaMODIS = quemadoMODIS.multiply(HA).rename('ha').reduceRegion({
    reducer: ee.Reducer.sum(), geometry: aoi, crs: proyMODIS,
    scale: proyMODIS.nominalScale(), maxPixels: 1e9
  }).get('ha');
  print('MODIS: ha detectadas en AOI (meses disponibles, resolución nativa):', areaMODIS);
  print('Sentinel-2: ha detectadas en AOI (20 m):', haTotal);
  Map.addLayer(quemadoMODIS.selfMask(), {palette: ['00ffff']}, 'MODIS área quemada', false);
});
