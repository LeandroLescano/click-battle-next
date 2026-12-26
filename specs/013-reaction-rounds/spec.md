# Resultados de Reaction

Quiero que después de una partida de Reaction con otra persona mi mejor tiempo pueda aparecer en el ranking, incluso si cierro la pestaña después de la revancha. Si la sala solo tiene un jugador, nadie reacciona o todos se adelantan, la ronda suma al historial pero no a la clasificación.

La medición y los puntos son casuales. El dispositivo mide y el anfitrión guarda el resumen al confirmar el final. El servidor proyecta campos públicos y descarta registros inconsistentes. No hay árbitro de tiempos en el servidor. La decisión de conservar el registro del lado del cliente (db7030e) reemplaza ese punto del plan 004.

Se mantiene el mínimo de la versión base y el tope de la ronda. No se recalifican registros históricos sin la marca de elegibilidad. Un empate usa el instante del clic y luego la clave del jugador tanto en el podio como en la lista.
