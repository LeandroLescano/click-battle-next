# Plan

Usar la evaluación de vigencia compartida del núcleo con un adaptador temporal para el paquete publicado. La lectura de Firebase y la cancelación de escuchas pertenecen al cliente. Conservar el contrato de las reglas desplegadas.

En el lobby, actualizar las escuchas al recibir la lista de salas. Consultar la ruta de la sesión y reutilizar la escucha entre renovaciones. Verificar las rutas antes de usarlas. Liberar escuchas y temporizadores al cambiar de cuenta o salir. En el móvil tratar la pérdida de foco y el retorno desde segundo plano.

En el laboratorio registrar cuántas suscripciones se abren, qué ocurre entre dos sesiones y qué información se transfiere al abrir un lobby con registros antiguos. Las cifras del laboratorio no describen la base de producción.
