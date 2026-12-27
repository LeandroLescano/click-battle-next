# Verificación de Click Battle

## Preparar el entorno

Usamos Node 22.22, Yarn Classic 1.22, Firebase CLI 13.4 y Java 21 para verificar este flujo en Windows. `.npmrc` toma `GITHUB_TOKEN` del entorno para resolver el núcleo privado. Usá un entorno local de pruebas sin credenciales ni conexiones productivas.

```sh
rtk yarn install --frozen-lockfile
rtk yarn playwright install chromium firefox webkit
rtk npm run check:static
```

El control estático incluye rutas de Next, TypeScript, ESLint, traducciones y pruebas de Node. Un fallo de TypeScript sobre archivos generados en `.next/types` durante el arranque puede ser una carrera con la regeneración de rutas. Terminá el arranque o detené esa instancia antes de repetir.

También se mantiene `package-lock.json`. Si usás npm, verificá en un checkout limpio con `rtk npm ci`. En Windows con npm 10.9.1 vimos que la instalación modifica el archivo secundario `yarn.lock` incluso con `--no-save`. Esto no cambia el archivo principal de npm. Registrá el estado inicial y revisá los cambios. No incluyas un cambio automático de Yarn en un PR de código. Para cambiar dependencias, validá ambos gestores por separado.

## Reglas e integración

Estos comandos levantan y cierran sus propios emuladores. Ejecutalos por separado con los puertos disponibles, antes de arrancar el entorno de navegación. Usan el prefijo de proyecto de prueba `demo-`.

```sh
rtk npm run test:rules
rtk npm run test:integration
```

Las reglas del repositorio se verifican en el emulador. Esta prueba no demuestra qué versión está en producción. La integración de consultas usa documentos sintéticos creados y eliminados por la propia prueba.

## Navegación con sesiones de prueba

En una terminal iniciá `rtk yarn dev`. Esperá a que estén listos Next y los emuladores de autenticación (9099), base de tiempo real (9000) y Firestore (8080). La UI del emulador suele usar el puerto 4000. En otra terminal corré, en orden, los comandos que necesites.

```sh
rtk npm run test:local
rtk npm run test:providers
rtk npm run test:cross
```

- Chromium, Firefox y WebKit tienen preparación de anfitrión e invitado antes del resto de los casos. Cada partida abre contextos aislados. El paralelismo se limita a un worker para impedir interferencias en la lista compartida.
- Para acotar la corrida, usá por ejemplo `rtk npm run test:local -- room-mobile.spec.ts` o `rtk npm run test:cross -- --project=webkit password-entry.spec.ts`. El proyecto de preparación se incluye automáticamente.
- Para otro puerto local, configurá `PLAYWRIGHT_BASE_URL` con el origen completo. Usá siempre el mismo nombre de host. Los casos con jugadores rechazan hosts remotos. Nunca apuntes la suite a producción. Un build con `next start` puede estar conectado a servicios reales aunque se abra en localhost.
- La prueba de proveedores depende de poder cargar el JavaScript público de Google. Los diálogos, cuentas y escrituras usan el emulador de Auth. Una prueba con un proveedor real necesita cuentas y un proyecto de ensayo específicos.
- Las pruebas no necesitan anuncios, correo ni eventos reales. Probá una vez los estados de carga, rechazo y reintento sin tocar servicios productivos. Revisá errores de consola y red. Evitá compartir trazas o capturas que puedan contener credenciales.

## Vistas y privacidad en Analytics

La aplicación envía la primera vista y cada cambio efectivo de ruta. El adaptador desactiva la vista inicial del SDK con `send_page_view: false`. En el flujo web de GA4 mantené desactivadas las vistas por cambios del historial al desplegar este código. Si se reactiva la medición mejorada, verificá ese ajuste antes de publicar. [Google documenta ambos mecanismos](https://developers.google.com/analytics/devguides/collection/ga4/views).

- En local y en las vistas previas, observá `clickbattle:analytics`. Corré `tests/e2e/navigation-metrics.spec.ts` con los emuladores y la preparación de cuentas habitual. `page_view` debe preceder a los eventos de interacción.
- Probá guía → inicio → atrás → adelante y una recarga. Esperá una vista por pantalla y la pantalla anterior en `page_referrer`. Un cambio de idioma, fragmento o parámetros por sí solo conserva la pantalla.
- Usá invitaciones sintéticas. Dos salas sucesivas deben generar dos vistas de `/game`. Inspeccioná que no aparezcan nombres de usuario, claves, identificadores ni enlaces privados en los parámetros. En una propiedad de prueba verificá también los eventos automáticos en [DebugView](https://developers.google.com/analytics/devguides/collection/ga4/single-page-applications).
- Como segunda protección revisá la [ocultación de datos en GA4](https://support.google.com/analytics/answer/13544947?hl=es) para correos y los parámetros `pwd` e `invite`. Esto no cubre identificadores en la ruta. Mantené el filtrado de la aplicación y verificá el destino de la etiqueta después de un cambio de flujo.
- Para publicidad consultá [la estrategia y las exclusiones](./ADS_STRATEGY.md). En GA4, compará cada etapa por separado y anotá cuándo se dejó de enviar el montaje inicial.

## Compilación y promoción

Detené Next dev antes de `rtk npm run build` en la misma carpeta. Comprobá tanto la configuración habitual como la de diagnóstico si se usa Sentry. Sin token de carga, la compilación de prueba no necesita subir mapas. Para Analytics y AdSense el código comprueba explícitamente despliegue y dominio. Validá la medición con datos sintéticos, sin hacer clic en anuncios.

1. En la vista previa comprobá HTML, idioma inicial, enlaces canónicos, `noindex`, guía, prueba de velocidad, ranking, páginas legales y 404. Confirmá el proyecto Firebase antes de cualquier escenario que cree o cambie datos.
2. En un entorno de ensayo repetí con dos dispositivos la creación, ingreso con clave, invitación, ambas modalidades, recuperación de conexión y revancha. Alterná anfitrión y visitante.
3. Integrá la rama por PR a `develop`. Repetí el recorrido en el sitio de desarrollo. Tras validar, abrí el PR a `master`. Registrá el commit, el entorno y la fecha de cada pasada.
4. Tras publicar, revisá errores, ingresos efectivos, primeras partidas, tráfico por hostname y cobertura publicitaria. Inspeccioná en Search Console el HTML que recibe Google después del siguiente rastreo.
