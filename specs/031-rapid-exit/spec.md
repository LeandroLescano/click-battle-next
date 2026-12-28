# Una sola salida por ráfaga en Velocidad

Cuando alguien supera el límite actual de clics, sale una sola vez. El aviso
explica qué pasó y le permite volver a jugar sin atribuirle una intención.
El invitado libera únicamente su lugar. Si sale el anfitrión, los demás
vuelven al inicio y la sala se cierra. Una sesión reemplazada no puede
cerrar la sala recuperada ni escribir su historial.

Se conservan el límite web y el evento de Analytics para poder comparar
períodos. Cada ráfaga genera un evento sin datos de cuenta, jugador, sala
ni invitación. Se mantienen las reglas de puntuación, Reaction y el detector
compartido.
