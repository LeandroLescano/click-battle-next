# Escuchar al anfitrión de la sala actual

En el ensayo con emuladores quedaban 128 grupos de señales para una sola sala. Al entrar, el lobby de la web pedía la colección completa, aunque las demás salas ya no existieran. La app también necesita dejar de ofrecer partidas que ya vencieron.

- Seguir únicamente la sesión publicada para cada sala con reserva válida. No descargar la colección histórica de desconexiones.
- No reiniciar la escucha cuando cambian los puntos o se renueva la misma sesión. Ignorar valores y errores de una sesión anterior tras un relevo, una baja o el cierre de la pantalla.
- Una sesión sin renovar vence a los 90 segundos. Para una desconexión confirmada usar 30 segundos de gracia. Mantener la compatibilidad con salas antiguas. No borrar por una reserva inválida ni durante una reconexión legítima.
- La limpieza web necesita hora ajustada, señal inicial de la sesión, nueva lectura transaccional y aceptación del servidor. La app solo filtra la lista.
