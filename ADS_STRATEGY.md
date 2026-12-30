# Publicidad en Click Battle

La prioridad es que el jugador pueda crear una sala, invitar, competir y repetir sin tocar publicidad por accidente. Las decisiones del servidor y del cliente usan la misma política en `lib/ads/placements.ts`.

## Dónde se carga

| Pantalla | Script de AdSense al abrir el enlace | Bloque manual |
| --- | --- | --- |
| Inicio | Sí, si el entorno lo permite | Uno en la lista de salas cuando el jugador tiene nombre. |
| Ranking | Sólo si las dos clasificaciones están disponibles | Uno para pantallas de al menos 1536 px. |
| Sala, cuenta regresiva, juego, resultados, práctica y versión anterior | No | Ninguno en Classic ni en Reaction. |
| Guía, prueba de velocidad, páginas legales y error | No | Ninguno. |

El sitio necesita una compilación de producción, `NEXT_PUBLIC_DEPLOYMENT_ENV=production`, el dominio canónico y un `NEXT_PUBLIC_ADSENSE_PUBLISHER_ID` válido. Verificá que el vendedor en `public/ads.txt` corresponda al de la cuenta. Para desactivar los bloques y la carga del script desde el sitio, compilá con `NEXT_PUBLIC_ADS_ENABLED=false`. Estos valores públicos se fijan al compilar.

## Qué configurar en la cuenta

El script que se cargó en inicio puede seguir activo al entrar a una sala sin recargar el documento. Si se usan anuncios automáticos, aplicá [exclusiones de sección](https://support.google.com/adsense/answer/9262311?hl=es) para `/game` y `/legacy`, incluidos sus descendientes. Revisá también la prueba de velocidad y el resto de superficies interactivas. Una coincidencia exacta de `/game` deja afuera de la exclusión a `/game/<id>`. Verificá tanto el acceso directo como el recorrido inicio → sala → revancha. El sitio no modifica la cuenta.

## Tamaño, estabilidad y diagnóstico

- El lobby reserva una fila debajo de todas las salas. A partir de 805 px el bloque fluido abarca dos columnas, con hasta 532 px de ancho útil y 180 px de alto inicial. Necesita al menos 250 px disponibles. En pantallas más chicas se usa el fijo de 149 × 63 px. El ranking conserva la unidad fluida de 120 px de alto inicial.
- El bloque lleva la etiqueta `Advertisements`. La lista puede ganar o perder salas sin volver a solicitar el bloque. Al rotar la pantalla se conserva el pedido. Si falta ancho se espera hasta que haya espacio. Un estado `unfilled` oculta la tarjeta vacía. Se respetan los bloqueos cosméticos.
- No agregues recargas periódicas, incentivos ni bloques junto a los controles. Revisá las [políticas de colocación](https://support.google.com/adsense/answer/1346295?hl=es).
- `ad_slot_lifecycle` distingue ubicación (`adPlacement`), formato (`adFormat`) y etapa (`adEvent`). En GA4 se registran `hidden_by_size`, `push`, `push_error`, `filled` y `unfilled` una vez por etapa y montaje. El montaje (`rendered`) queda en el diagnóstico de Sentry. Contabilizá impresiones e ingresos con AdSense. Un `push` sólo indica que se encoló un pedido.
- Al comparar períodos separá cambios de implementación y variaciones de cobertura. Revisá primero el Centro de políticas, las solicitudes, las que devuelven anuncios y las impresiones por sitio, día y unidad. Evitá generar tráfico de prueba con publicidad real.

## Muestras en preview

Las compilaciones con `VERCEL_ENV=preview` en `*.vercel.app`, `localhost` y `127.0.0.1` muestran una pieza ilustrativa rotulada en el idioma del jugador. Se puede cambiar el ancho de la ventana para ver las distintas ubicaciones. La pieza no acepta clics, no carga AdSense y no envía eventos de publicidad. El tamaño final de un anuncio fluido real depende del contenido que entregue el proveedor.

Para probar las muestras con los emuladores locales, iniciá Next y Playwright con `VERCEL_ENV=preview` y ejecutá `rtk npx playwright test tests/e2e/ad-preview.spec.ts`. Las pruebas usan la preparación de usuarios del proyecto.

## Verificación local

Corré `rtk npm run test:unit` para validar la política y los límites de ancho. En una compilación aislada con servicios simulados comprobá que el ranking parcial no cargue anuncios, que el listado mantenga un único pedido mientras cambia y que el bloque se oculte cuando no hay oferta. Probá en celular y escritorio con el proveedor bloqueado. No hagas clic sobre anuncios.
