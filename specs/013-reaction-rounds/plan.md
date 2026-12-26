# Implementación

1. Definir en el core el criterio de elegibilidad de un resumen y cubrir los bordes. Hasta publicar la próxima versión usar una copia de compatibilidad en cada consumidor.
2. Reutilizar el guardado por sala y ronda. Mantener el recuento de intentos de la sala y el evento de fin del anfitrión separados de la clasificación.
3. Revalidar los registros al leerlos en servidor. Mantener la proyección pública sin correos, UID ni identificadores de sala. Conservar las partidas anteriores con marca explícita que cumplan el contrato anterior.
4. Verificar con emuladores la ruta desde las acciones de dos jugadores hasta el documento almacenado. Probar el ranking público con datos sintéticos y una caché local independiente.

En cada respuesta válida, adjuntar la elección de publicar solo si es afirmativa. No enviarla en una salida anticipada. El resumen del anfitrión requiere la elección del ganador y la validación del tiempo. Una versión de cliente sin la opción se interpreta como privada.
