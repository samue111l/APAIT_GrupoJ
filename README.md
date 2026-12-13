# APAIT – Grupo J

## Análisis de los incendios del sur de Ávila y Sierra Oeste (2026)

**Asignatura:** Teledetección – Ingeniería Informática – Universidad Politécnica de Madrid.

**Integrantes:** Samuel, Jorge y Yago.

## 1. Objetivo del proyecto

El objetivo del proyecto es estimar mediante técnicas de teledetección la superficie afectada por los incendios del sur de Ávila y Sierra Oeste durante julio y agosto de 2026.

El análisis se realiza en Google Earth Engine (GEE) utilizando imágenes Sentinel-2 anteriores y posteriores al incendio.

Se estudia la superficie total detectada, su distribución por severidad, provincia y cobertura del suelo, así como su comparación con las cifras oficiales y el producto MODIS de área quemada.

El área de estudio abarca zonas de Ávila, Madrid y Toledo, por lo que los resultados corresponden a un ámbito regional.

## 2. Datos y parámetros

### 2. Área de estudio y fechas

El AOI se define mediante las coordenadas `[-4.85, 40.20, -4.15, 40.55]`, expresadas en el orden oeste, sur, este y norte.

Se utilizan dos periodos de adquisición:

| Periodo | Fecha inicial | Fecha final incluida |
|---|---|---|
| PRE | 01/07/2026 | 15/07/2026 |
| POST | 16/08/2026 | 31/08/2026 |

En Google Earth Engine, la fecha final indicada en `filterDate()` es exclusiva.

### Datos utilizados

| Datos | Aplicación |
|---|---|
| Sentinel-2 L2A | Imágenes multiespectrales y cálculo del NBR y dNBR |
| Cloud Score+ | Filtrado de nubes|
| ESA WorldCover 2021 | Clasificación de coberturas del suelo |
| JRC Global Surface Water 1.4 | Exclusión de agua permanente |
| FAO GAUL 2015 | Límites provinciales |
| MODIS MCD64A1 v6.1 | Comparación de superficies quemadas |

### Parámetros principales

| Parámetro | Valor |
|---|---|
| Resolución espacial de análisis | 20 m |
| Sistema de referencia | EPSG:32630 |
| Umbral Cloud Score+ ('cs_cdf') | 0,60 |
| Composición temporal | Mediana |
| Umbral bibliográfico de dNBR | 0,10 |
| Umbral de Otsu obtenido | 0,27995 aproximadamente |
| Filtro de moda | 3 × 3 píxeles |
| Tamaño mínimo de agrupación | 25 píxeles (1 ha) |
| Conectividad | 8 vecinos |
| Agua permanente | Ocurrencia superior al 80 % |

## 3. Estructura del código

El archivo `GEE.js` contiene todo el procesamiento del proyecto. Está dividido en nueve apartados:

| Apartado | Descripción |
|---|---|
| 0. Parámetros | Definición del AOI, fechas y parámetros generales. |
| 1. Composites PRE y POST | Selección de imágenes, filtrado de nubes y composiciones RGB y SWIR. |
| 2. NBR y dNBR | Cálculo de los índices y porcentaje de píxeles válidos. |
| 3. Histograma y umbrales | Cálculo de Otsu y comparación con el umbral bibliográfico. |
| 4. Limpieza y máscaras | Filtro de moda, máscaras y eliminación de grupos pequeños. |
| 5. Severidad | Clasificación de la superficie detectada según el dNBR. |
| 6. Superficies | Cálculo de hectáreas por provincia, severidad y cobertura. |
| 7. Leyenda | Incorporación de la leyenda al mapa de severidad. |
| 8. Validación | Comparación con MODIS y bloques de validación independiente. |

Los apartados se ejecutan consecutivamente dentro del mismo script.

## 4. Instrucciones de ejecución

1. Acceder a Google Earth Engine: https://code.earthengine.google.com/
2. Copiar el contenido de `GEE.js` en un nuevo script.
3. Mantener las coordenadas, fechas y parámetros originales.
4. Pulsar **Run**.
5. Consultar los resultados numéricos y gráficos en **Console**.
6. Activar las capas correspondientes desde **Layers**.

No es necesario ejecutar otros scripts, instalar librerías ni importar assets propios para reproducir los resultados presentados.

## 5. Metodología

La detección de superficie quemada se realiza mediante el índice NBR:

**NBR = (B8 − B12) / (B8 + B12)**

Posteriormente se calcula la diferencia entre ambos periodos:

**dNBR = NBR_PRE − NBR_POST**

Se comparan el umbral bibliográfico de 0,10 y el obtenido mediante Otsu. Se utiliza inicialmente el mayor de ambos y se aplican las operaciones de limpieza.

Después del filtro de moda se mantiene 0,10 como límite inferior de dNBR, lo que permite conservar algunos píxeles incorporados por el filtro cuyo valor es inferior al umbral de Otsu.

La superficie resultante se clasifica en cuatro niveles de severidad:

| Severidad | Intervalo de dNBR |
|---|---|
| Baja | [0,10 – 0,27) |
| Moderada-baja | [0,27 – 0,44) |
| Moderada-alta | [0,44 – 0,66) |
| Alta | ≥ 0,66 |

## 6. Correspondencia con la presentación

Todos los resultados del procesamiento se obtienen mediante `GEE.js`. La carpeta [`resultados/`](resultados/) contiene las principales evidencias gráficas y numéricas del proyecto.

| Diapositiva | Apartados de GEE.js | Figuras y cifras | Capturas |
|---|---|---|---|
| 1. Contexto | 0, 1, 4 y 6 | AOI, límites provinciales y superficie total | [AOI](resultados/01_AOI.png) |
| 2. Datos | 1 y 2 | Composiciones SWIR, teselas, nubosidad y píxeles válidos | [PRE](resultados/02_PRE_SWIR.png), [POST](resultados/03_POST_SWIR.png) |
| 3. Umbrales | 2 y 3 | Histograma, Otsu, umbral bibliográfico y superficies iniciales | [Comparación](resultados/04_Comparacion_umbrales.png), [Histograma](resultados/08_Histograma_dNBR.png), [Consola](resultados/09_Resultados_consola.png) |
| 4. Limpieza | 4 | Superficies obtenidas tras cada operación y superficie detectada en el borde | [Limpieza](resultados/05_Limpieza.png), [Consola](resultados/09_Resultados_consola.png) |
| 5. Resultados | 5, 6 y 7 | Mapa de severidad y superficies por provincia, severidad y cobertura | [Severidad](resultados/06_Mapa_severidad.png) |
| 6. MODIS | 2 y 8c | Mapa dNBR y comparación de superficies | [dNBR](resultados/07_Mapa_dNBR.png), [MODIS](resultados/10_Comparacion_MODIS.png) |
| 7. Conclusiones | 4, 6 y 8 | Superficie total, porcentajes y limitaciones | Resultados anteriores |

Algunos mapas se han adaptado visualmente para su inclusión en la presentación. Los porcentajes y diferencias se calculan a partir de los resultados de la consola de GEE.

Las cifras oficiales utilizadas como contraste se identifican en la presentación.

## 7. Resultados principales

### Preprocesado

| Resultado | Valor |
|---|---:|
| Teselas Sentinel-2 PRE / POST | 22 / 22 |
| Días distintos de adquisición PRE / POST | 8 / 7 |
| Nubosidad media PRE / POST | 13,77 % / 23,13 % |
| Píxeles válidos | 99,994 % |
| Umbral de Otsu | 0,27995 |
| Superficie con umbral bibliográfico | 70.400,77 ha |
| Superficie con Otsu | 40.691,56 ha |
| Superficie tras filtro de moda | 40.717,41 ha |
| Superficie tras máscaras | 40.567,09 ha |
| *Superficie final detectada* | *39.953,11 ha* |
| Superficie MODIS | 59.528,65 ha |

### Distribución de la superficie

| Provincia | Superficie (ha) | Porcentaje |
|---|---:|---:|
| Ávila | 26.779,59 | 67,0 % |
| Madrid | 12.454,35 | 31,2 % |
| Toledo | 719,12 | 1,8 % |

| Severidad | Superficie (ha) |
|---|---:|
| Baja | 1.715,41 |
| Moderada-baja | 14.557,06 |
| Moderada-alta | 14.218,78 |
| Alta | 9.461,86 |

| Cobertura | Superficie (ha) |
|---|---:|
| Arbolado | 23.597,53 |
| Matorral | 2.836,64 |
| Pastizal | 13.447,55 |
| Cultivos | 71,39 |

La superficie total detectada es de *399,53 km²*, de los cuales el 23,7 % presenta severidad alta y el 59,1 % corresponde a cobertura arbórea.

## 8. Validación y limitaciones

MODIS detecta 59.528,65 ha dentro del mismo AOI, aproximadamente un 49 % más que nuestro procesamiento de Sentinel-2.

La Junta de Castilla y León publicó una estimación de 37.800 ha afectadas en Ávila. Nuestro procesamiento detecta 26.779,59 ha en la parte abulense del AOI, aunque ambas cifras no son directamente equivalentes sin comprobar el perímetro oficial.

El apartado 8 incluye los procedimientos necesarios para comparar un perímetro de referencia, calcular el IoU, generar una matriz de confusión y obtener métricas de exactitud.

Estos procedimientos permanecen pendientes de ejecución debido a la ausencia de perímetros y puntos fotointerpretados independientes. Las variables ASSET_PERIMETRO y ASSET_PUNTOS se mantienen vacías.

Las principales limitaciones del proyecto son:

- Ausencia de validación independiente.
- Posible influencia de la sequía estival y las sombras topográficas.
- Diferencias de resolución espacial y algoritmo entre Sentinel-2 y MODIS.
- Posible detección incompleta del perímetro debido a los límites del AOI.
- Antigüedad de las coberturas de WorldCover 2021.

La comparación con MODIS constituye un contraste entre productos, pero no una validación de la exactitud del mapa.

## 9. Fuentes y referencias

### Información sobre los incendios

- [Junta de Castilla y León – Información oficial sobre la superficie afectada](https://comunicacion.jcyl.es/web/jcyl/Comunicacion/es/Plantilla100Detalle/1284721258244/NotaPrensa/1285672687578/Comunicacion)
- [MITECO – Informe interactivo sobre los incendios forestales de 2026](https://www.miteco.gob.es/es/prensa/ultimas-noticias/2026/septiembre/el-miteco-habilita-un-informe-interactivo-con-los-datos-de-los-i.html)
- [Departamento de Seguridad Nacional – Incendios forestales](https://www.dsn.gob.es/en/node/32742)

### Datos de teledetección

- [Sentinel-2 Surface Reflectance Harmonized](https://developers.google.com/earth-engine/datasets/catalog/COPERNICUS_S2_SR_HARMONIZED)
- [Cloud Score+](https://developers.google.com/earth-engine/datasets/catalog/GOOGLE_CLOUD_SCORE_PLUS_V1_S2_HARMONIZED)
- [ESA WorldCover v200](https://developers.google.com/earth-engine/datasets/catalog/ESA_WorldCover_v200)
- [JRC Global Surface Water](https://developers.google.com/earth-engine/datasets/catalog/JRC_GSW1_4_GlobalSurfaceWater)
- [FAO GAUL 2015](https://developers.google.com/earth-engine/datasets/catalog/FAO_GAUL_2015_level2)
- [MODIS MCD64A1 v6.1](https://developers.google.com/earth-engine/datasets/catalog/MODIS_061_MCD64A1)

### Material de la asignatura

- [Repositorio APAIT 2026 – UPM](https://github.com/upm-classes/APAIT_2026)

El código del proyecto se ha desarrollado tomando como referencia los procedimientos y ejemplos trabajados durante las sesiones de la asignatura.
