# APAIT – Grupo J

## Análisis de los incendios del sur de Ávila y Sierra Oeste (2026)

**Asignatura:** Teledetección – Ingeniería Informática – Universidad Politécnica de Madrid.

**Integrantes:** Samuel, Jorge y Yago.

## 1. Objetivo del proyecto

El objetivo del proyecto es estimar mediante técnicas de teledetección la superficie afectada por los incendios del sur de Ávila y Sierra Oeste durante julio y agosto de 2026.

El estudio se realiza mediante Google Earth Engine (GEE), utilizando imágenes Sentinel-2 anteriores y posteriores al incendio.

Se calcula:

- Superficie total detectada como quemada.
- Superficie por nivel de severidad.
- Superficie afectada por provincia.
- Superficie afectada por tipo de cobertura del suelo.
- Comparación con las cifras oficiales y con el producto MODIS de área quemada.

El estudio considera un ámbito regional que incluye zonas de Ávila, Madrid y Toledo, en lugar de limitarse únicamente al incendio de Ávila.

## 2. Área de estudio y fechas

El área de estudio (AOI) se define mediante un rectángulo con las siguientes coordenadas:

`[-4.85, 40.20, -4.15, 40.55]`

Las coordenadas se expresan en el orden oeste, sur, este y norte.

Se utilizan dos periodos de adquisición:

| Periodo | Fecha inicial | Fecha final incluida |
|---|---|---|
| PRE | 01/07/2026 | 15/07/2026 |
| POST | 16/08/2026 | 31/08/2026 |

El periodo PRE se selecciona para representar el estado de la vegetación anterior a los incendios y el periodo POST para analizar el territorio una vez controlados.

En Google Earth Engine, la fecha final indicada en `filterDate()` es exclusiva.

## 3. Datos utilizados

| Datos | Aplicación |
|---|---|
| Sentinel-2 L2A | Imágenes multiespectrales y cálculo del NBR y dNBR |
| Cloud Score+ | Filtrado de nubes y píxeles de baja calidad |
| ESA WorldCover 2021 | Clasificación de coberturas del suelo |
| JRC Global Surface Water 1.4 | Exclusión de masas de agua permanente |
| FAO GAUL 2015 | Límites administrativos provinciales |
| MODIS MCD64A1 v6.1 | Comparación de superficies quemadas |

### Parámetros principales

| Parámetro | Valor |
|---|---|
| Resolución espacial de análisis | 20 m |
| Sistema de referencia | EPSG:32630 |
| Umbral Cloud Score+ (cs_cdf) | 0,60 |
| Composición temporal | Mediana |
| Umbral bibliográfico de dNBR | 0,10 |
| Umbral de Otsu obtenido | 0,27995 aproximadamente |
| Filtro de moda | Ventana de 3 × 3 píxeles |
| Tamaño mínimo de agrupación | 25 píxeles (1 ha) |
| Conectividad | 8 vecinos |
| Agua permanente | Ocurrencia superior al 80 % |

## 4. Estructura del código

El archivo `GEE.js` contiene todo el procesamiento necesario para reproducir los resultados del proyecto.

El código está dividido en los siguientes apartados:

| Apartado | Descripción |
|---|---|
| 0. Parámetros | Definición del AOI, fechas y parámetros generales. |
| 1. Composites PRE y POST | Selección de imágenes Sentinel-2, filtrado mediante Cloud Score+, composición temporal y visualización RGB y SWIR. |
| 2. NBR y dNBR | Cálculo de los índices y porcentaje de píxeles válidos. |
| 3. Histograma y umbrales | Cálculo del umbral de Otsu y comparación con el umbral bibliográfico. |
| 4. Limpieza y máscaras | Filtro de moda, exclusión de agua y coberturas no seleccionadas, y eliminación de grupos pequeños. |
| 5. Severidad | Clasificación de la superficie detectada según los valores de dNBR. |
| 6. Superficies | Cálculo de hectáreas por provincia, severidad y cobertura del suelo. |
| 7. Leyenda | Incorporación de la leyenda al mapa de severidad. |
| 8. Validación | Comparación con MODIS y bloques preparados para la validación mediante perímetro y puntos independientes. |

Los apartados se ejecutan consecutivamente dentro del mismo script, ya que cada fase utiliza los resultados de las anteriores.

## 5. Instrucciones de ejecución

1. Acceder a Google Earth Engine Code Editor: https://code.earthengine.google.com/
2. Abrir el archivo `GEE.js` de este repositorio.
3. Copiar todo su contenido en un nuevo script de Google Earth Engine.
4. Mantener los parámetros originales para reproducir los resultados de la presentación.
5. Pulsar el botón **Run**.
6. Consultar los resultados numéricos y gráficos en la pestaña **Console**.
7. Activar o desactivar las capas desde el apartado **Layers** del mapa.

No es necesario ejecutar otros scripts ni instalar librerías adicionales.

Los bloques de validación mediante perímetro y puntos independientes se ejecutan únicamente cuando se proporcionan las correspondientes rutas de assets. El resto del procesamiento funciona sin assets propios.

## 6. Metodología

Para detectar la superficie quemada se utiliza el índice NBR (Normalized Burn Ratio):

**NBR = (B8 − B12) / (B8 + B12)**

Donde B8 corresponde al infrarrojo cercano (NIR) y B12 al infrarrojo de onda corta (SWIR).

Posteriormente se calcula la diferencia entre ambos periodos:

**dNBR = NBR_PRE − NBR_POST**

Se comparan dos umbrales de detección: un umbral bibliográfico de 0,10 y un umbral automático obtenido mediante el algoritmo de Otsu.

El umbral aplicado es el máximo de ambos valores. A continuación, se realiza una limpieza mediante un filtro de moda, máscaras de agua y coberturas del suelo, y eliminación de agrupaciones inferiores a 25 píxeles.

Finalmente, los píxeles detectados se clasifican en cuatro niveles de severidad:

| Severidad | Intervalo de dNBR |
|---|---|
| Baja | 0,10 – inferior a 0,27 |
| Moderada-baja | 0,27 – inferior a 0,44 |
| Moderada-alta | 0,44 – inferior a 0,66 |
| Alta | Igual o superior a 0,66 |

La clasificación representa la severidad espectral estimada mediante dNBR y no el nivel de emergencia declarado por las autoridades.

## 7. Correspondencia con la presentación

Todas las cifras y datos cartográficos del análisis proceden del archivo `GEE.js`.

| Diapositiva | Apartados | Resultados que deben consultarse |
|---|---|---|
| 1. Contexto y área de estudio | 0, 1, 4 y 6 | Capa AOI, imagen PRE en color natural, límites GAUL y superficie total. |
| 2. Datos y preprocesado | 1 y 2 | Capas PRE y POST en falso color SWIR, número de teselas, días de adquisición, nubosidad y porcentaje de píxeles válidos. |
| 3. Método y umbrales | 2 y 3 | Histograma de dNBR, umbral bibliográfico, Otsu, superficies iniciales y capa de comparación de umbrales. |
| 4. Limpieza | 4 | Superficies antes y después de cada operación de limpieza, máscara inicial, capa Afectado final y superficie detectada en el borde. |
| 5. Resultados | 5, 6 y 7 | Mapa de severidad, leyenda y tablas de superficies por provincia, severidad y cobertura. |
| 6. Comparación con MODIS | 2 y 8c | Mapa dNBR, disponibilidad de MODIS y comparación de hectáreas detectadas. |
| 7. Conclusiones | 4, 6 y 8 | Superficie total, porcentajes y resultados de la comparación. |

Los mapas, tablas y gráficos de la presentación se han adaptado visualmente para facilitar su lectura. Los porcentajes y diferencias mostrados se calculan a partir de las superficies obtenidas en la consola de GEE.

## 8. Resultados

### Preprocesado

| Resultado | PRE | POST |
|---|---:|---:|
| Teselas Sentinel-2 | 22 | 22 |
| Días distintos de adquisición | 8 | 7 |
| Nubosidad media | 13,77 % | 23,13 % |

El porcentaje de píxeles válidos en ambos periodos es aproximadamente del 99,994 %.

### Detección y limpieza

| Fase | Superficie (ha) |
|---|---:|
| Umbral bibliográfico | 70.401 aprox. |
| Umbral de Otsu | 40.691,56 |
| Filtro de moda | 40.717,41 |
| Aplicación de máscaras | 40.567,09 |
| Eliminación de grupos pequeños | 39.953,11 |

La superficie total detectada es de **39.953,11 ha (399,53 km²)**.

### Superficie por provincia

| Provincia | Superficie (ha) |
|---|---:|
| Ávila | 26.779,59 |
| Madrid | 12.454,35 |
| Toledo | 719,12 |

La pequeña diferencia de 0,05 ha entre la suma provincial y el total regional se asocia a la discretización espacial y a las intersecciones con los límites administrativos.

### Superficie por severidad

| Severidad | Superficie (ha) |
|---|---:|
| Baja | 1.715,41 |
| Moderada-baja | 14.557,06 |
| Moderada-alta | 14.218,78 |
| Alta | 9.461,86 |
| **Total** | **39.953,11** |

### Superficie por cobertura del suelo

| Cobertura | Superficie (ha) |
|---|---:|
| Arbolado | 23.597,53 |
| Matorral | 2.836,64 |
| Pastizal | 13.447,55 |
| Cultivos | 71,39 |
| **Total** | **39.953,11** |

### Comparación con MODIS

| Producto | Resolución | Superficie (ha) |
|---|---|---:|
| Sentinel-2 | 20 m | 39.953,11 |
| MODIS MCD64A1 | Aproximadamente 500 m | 59.528,65 |

MODIS detecta 19.575,54 ha adicionales, aproximadamente un 49 % más que nuestro procesamiento de Sentinel-2.

## 9. Validación y limitaciones

Se ha realizado una comparación con MODIS MCD64A1 utilizando el mismo AOI y las fechas de quema comprendidas entre el 16 de julio y el 31 de agosto de 2026.

También se contrastan los resultados con las cifras publicadas por organismos oficiales, teniendo en cuenta que las correspondientes exclusivamente a Ávila no son directamente comparables con el total regional del proyecto.

El apartado 8 del script incluye el código necesario para realizar:

- Comparación con un perímetro de referencia.
- Cálculo de superficies coincidentes y discrepantes.
- Cálculo del índice IoU.
- Matriz de confusión.
- Exactitud global, del productor y del usuario.
- Identificación de falsos positivos y falsos negativos.

En la versión presentada no se han incorporado assets propios de perímetros ni puntos fotointerpretados, por lo que estos bloques permanecen pendientes de ejecución.

La comparación con MODIS no constituye por sí sola una validación de la exactitud del mapa.

Entre las principales limitaciones del estudio se encuentran la posible influencia de la sequía estival, las sombras topográficas, la resolución de los sensores, la delimitación del AOI y la antigüedad de las coberturas de WorldCover 2021.

## 10. Fuentes y referencias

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
