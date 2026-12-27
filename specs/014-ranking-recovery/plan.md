# Plan

1. Esperar la solicitud antes de consultar ambas colecciones para evitar lecturas al compilar. Aplicar a las dos consultas públicas un límite de espera de cuatro segundos por lectura de Firestore. Compartir la operación pendiente por tabla y proceso. Una lectura agotada puede seguir en el SDK, pero su resultado tardío no debe sobrescribir un reintento.
2. Mantener los errores fuera de la caché de resultados. Resolver cada pestaña por separado en el servidor y entregar al navegador solo sus datos públicos o un estado de indisponibilidad.
3. Conservar las pestañas y el idioma durante la actualización. Ofrecer una acción de reintento que comunique el progreso. Ocultar publicidad si alguna tabla no está disponible.
4. Contrastar respuestas vacías, fallidas y lentas con datos locales. Los clientes que consumen solo Classic conservan el contrato de error.
