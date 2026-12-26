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
- `app/legacy/` conserva la interfaz anterior. Las salas antiguas sin modo siguen siendo compatibles con la interfaz actual.
- `tests/` contiene la cobertura por navegador, datos, autenticación y reglas. [Pruebas y publicación](TESTING.md) detalla el orden, variables, integraciones y límites.
- `specs/` registra alcance, plan y verificación de funcionalidades.

## Entrega

Usá una rama de trabajo. Verificá la vista previa y abrí el PR a `develop`. Probá la integración en [dev](https://dev.click-battle.com.ar/) antes de proponer el PR a `master`. Una vista previa puede usar servicios reales. Las pruebas que escriben necesitan emuladores o un proyecto de ensayo confirmado.
