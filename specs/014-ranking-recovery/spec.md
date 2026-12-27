# Recuperación del ranking público

Si falla o demora una lectura, quien visita el ranking puede ver la tabla que sí respondió, cambiar de modo, volver al inicio o reintentar sin perder el modo elegido.

- Una consulta correcta sin jugadores conserva su estado vacío y su hora de actualización.
- Una consulta fallida se distingue de una lista vacía. No muestra una hora inventada, un anuncio junto al error ni datos de la excepción.
- En un fallo de ambas tablas, los controles del ranking siguen disponibles. Un reintento consulta los datos otra vez.
- Un enlace con `?mode=reaction` abre esa tabla. Cambiar de pestaña conserva los demás parámetros y no agrega entradas al historial.
- Las filas públicas, el cálculo del puntaje, el orden y la ventana de caché de una respuesta válida permanecen iguales.
- Se puede compilar sin la clave de servicio de Firebase. Si falla la inicialización durante una visita, las dos versiones del ranking ofrecen volver y reintentar sin divulgar la causa privada. Cada lectura debe poder volver a inicializar el servicio tras recuperarse.
- Si falta la configuración pública de acceso, se conservan el ranking y las guías sin una sesión. El ingreso multijugador ofrece reintentar o ir al test individual. Una sala con un identificador inválido sigue devolviendo 404.
