# Tiempo durante la ronda

Al recibir un desfase válido de Firebase, registrar la hora local y una referencia de tiempo transcurrido. Usar esa referencia para programar la ronda, revisar la fase, despertar la pantalla y validar cada pulsación. Mantener las horas de señal y pulsación en la misma escala. Al recibir otra muestra se sustituye la anterior. Si la escucha falla, conservar la espera por sincronización.

La adquisición de la hora depende del navegador. Las decisiones sobre fases continúan en la función de dominio existente. Las demás modalidades conservan su comportamiento.
