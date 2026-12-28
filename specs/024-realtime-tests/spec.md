# Pruebas de sala con un lobby activo

En WebKit, el escenario de Classic en el que cambia el anfitrión falló al leer JSON en la posición 16 384. El SDK puede dividir un solo mensaje de Realtime Database en varios segmentos. La herramienta de ensayo confundió el comienzo de una actualización del lobby con un mensaje entero.

- Los ensayos locales deben observar y retener **mensajes completos**. No pueden alterar el contenido, el orden interno ni la cantidad de segmentos al liberarlos.
- Cada conexión y cada dirección tiene un estado independiente. Los mensajes de mantenimiento se reenvían. Un error de JSON en un mensaje completo sigue siendo un error del ensayo.
- Mantener las condiciones de los casos de juego, el uso de emuladores locales y las comprobaciones de resultado. Evitar que una prueba dependa de las salas que dejó otra.
- Los ensayos deben distinguir una sesión vencida sin señal de una desconexión reciente. El cierre de una pestaña por sí solo no demuestra que ya se aplicó su marca de desconexión.
