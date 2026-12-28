# Primera partida en el historial de salas

El operador quiere distinguir una sala en la que solo se vio al anfitrión de una que recibió un rival y quedó sin partida terminada. El panel debe indicar qué evidencia existe cuando el registro está incompleto. Un registro sin partida no prueba que se haya abandonado la sala.

- Usar solo los registros guardados del período elegido y el permiso actual del panel.
- Agrupar las salas sin rondas terminadas por rival observado, una sola plaza observada y datos insuficientes. Las tres cantidades tienen que sumar el total sin ronda.
- Admitir un tiempo de espera válido, incluso cero, como prueba de llegada. El cupo configurado y la duración de la sala no son prueba de llegada.
- Distinguir un período sin registros de uno en el que todos llegaron a jugar. Mantener el resto de las métricas, incluidos los denominadores de repeticiones y de esperas medidas.
- No sustituir el límite configurado por el máximo de jugadores observados, ni al revés. La tabla tiene que distinguir datos faltantes y el gráfico tiene que indicar la cobertura de límites informados.
- Validar el pico que llega del almacenamiento antes de conservarlo. Una salida anterior al inicio o ilegible no debe aparecer como una duración medida. Excluir registros sin fecha de creación utilizable en los resúmenes por fecha.
- Una persona que navega con teclado o lector de pantalla tiene que identificar cada gráfico con datos y consultar sus valores por período. Una medición sin valor se distingue de un cero. La tabla sigue legible al cambiar el tema.
- Indicar la cantidad de llegadas medidas y cuántas salas quedan fuera del porcentaje a dos minutos. Distinguir singular y plural en los indicadores.
