# Plan

1. Extender el cálculo de lib/game/adminRoomStats.ts en la misma pasada. Usar un criterio único para validar la espera y admitir filas históricas sin máximo observado.
2. Mostrar el desglose junto al tiempo de espera en el panel existente. Usar texto y cifras, con etiquetas explícitas y una columna en pantallas chicas.
3. Probar datos incompletos o contradictorios, cambios de fecha y acceso en emuladores. Mantener los documentos y las lecturas sin cambios.
4. Mantener separados el cupo configurado y el máximo observado en la lectura. Agrupar solo los cupos válidos en el mismo recorrido y comprobar cada cifra en el historial.
5. Verificar la lectura de las fechas históricas y el valor previo del pico de asistencia en el adaptador. Usar la misma validación de cantidades en el gráfico y en el historial.
6. Dar a los gráficos el nombre de su título y ofrecer una tabla desplegable desde los mismos datos que ya se consultaron. Verificar acceso por teclado, temas, anchos y cambios de período sin conservar valores viejos.
- Mantener el filtro por fecha de creación. Mostrar primero la fracción de llegadas válidas y, debajo, la cobertura sobre salas guardadas.
