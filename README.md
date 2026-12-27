# Click Battle · web

Partidas cortas multijugador de velocidad y reacción, con [prueba de clics](https://www.click-battle.com.ar/click-speed-test), clasificación e instrucciones. La web usa Next.js App Router, React, TypeScript y Firebase. Las reglas de juego reutilizables viven en el paquete privado `@leandrolescano/click-battle-core`. La app móvil y el núcleo tienen sus propios repositorios.

## Desarrollo local

Usá la versión de Node de `.nvmrc`, Yarn Classic, Firebase CLI y Java. El acceso al paquete privado requiere `GITHUB_TOKEN` con lectura de paquetes, configurado en el entorno del proceso. Mantenelo fuera de archivos versionados y de variables públicas de Next.

```sh
rtk yarn install --frozen-lockfile
rtk yarn dev
```

Abrí [localhost:3000](http://localhost:3000). El modo de desarrollo conecta Auth, Realtime Database y Firestore al proyecto sintético `demo-click-battle-rules`. El proyecto arranca vacío. Las pruebas crean los datos necesarios. No hace falta descargar ni importar usuarios o salas reales.

## Dónde trabajar

- `app/` contiene las páginas y las rutas del servidor. La portada y las salas usan `components-new/`.
- `hooks/` y `lib/game/` coordinan la partida con el núcleo. `services/` y `contexts/` conectan los clientes con Firebase.
- `app/legacy/` conserva el lobby y el ranking anteriores. Los enlaces de sala usan una redirección temporal a `/game/[gameID]`, también para salas sin modo o sin sesión de anfitrión. Así comparten la reconexión y el cierre confirmado.
- `tests/` contiene la cobertura por navegador, datos, autenticación y reglas. [Pruebas y publicación](TESTING.md) detalla el orden, variables, integraciones y límites.
- `specs/` registra alcance, plan y verificación de funcionalidades.

## Panel de salas

El panel en `/admin` agrupa las salas guardadas por fecha local de creación. La tasa de primera partida usa todas las salas guardadas como base. La de revancha usa las que terminaron al menos una partida. Los cierres sin confirmar quedan fuera del promedio de duración.

El panel comprueba la sesión, su [revocación](https://firebase.google.com/docs/auth/admin/manage-sessions) y el estado de la cuenta antes de mostrar datos. Antes de desplegar, asigná el [atributo personalizado](https://firebase.google.com/docs/auth/admin/custom-claims) `clickBattleAdmin: true` a los operadores y comprobá que puedan acceder tras renovar su sesión. Durante la transición, también podés configurar `CLICK_BATTLE_ADMIN_EMAILS` solo en el servidor con direcciones verificadas separadas por comas. Sin esa variable o con un valor vacío, solo el atributo autoriza el acceso. La entrada al panel y las reglas de lectura de Firestore se validan por separado.

El control del panel es independiente de las reglas de Firestore. Comprobá los permisos de lectura de las colecciones por separado, teniendo en cuenta los clientes móviles instalados.

## Entrega

Usá una rama de trabajo. Verificá la vista previa y abrí el PR a `develop`. Probá la integración en [dev](https://dev.click-battle.com.ar/) antes de proponer el PR a `master`. Una vista previa puede usar servicios reales. Las pruebas que escriben necesitan emuladores o un proyecto de ensayo confirmado.
