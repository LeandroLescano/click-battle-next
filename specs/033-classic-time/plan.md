# Plan

Usar la misma muestra que entrega Firebase para obtener la hora local y
la del servidor. Entre muestras se suma el tiempo transcurrido según
performance.now(). Al llegar una muestra nueva se cambia de referencia.
El temporizador y el cierre usan la misma función, también después de un
cambio de visibilidad. Los observadores de sala ya existentes conservan la
referencia válida más reciente. No abrir una segunda suscripción.

Las pruebas usan dos identidades locales, solo cambian Date.now en una
página y comprueban la fase en la base emulada. El origen del reloj depende
del navegador. Las reglas de dominio del núcleo se mantienen.

Conservar una única muestra desde el listado hasta la partida. Probar un
evento de entrada encolado antes del siguiente tick y una marca de inicio
pendiente. Exponer la recuperación existente si faltan datos por cuatro
segundos y devolver el tablero si se completa la información.
