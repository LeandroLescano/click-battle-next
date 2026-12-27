# Validación

- [x] Compartir lecturas simultáneas, acotar la espera y permitir otra lectura tras error o agotamiento.
- [x] Distinguir resultados vacíos, parciales y totalmente indisponibles.
- [x] Comprobar en navegador el cambio de modo y la recuperación tras restablecer la base de datos.
- [x] Comprobar que se conservan el idioma, la navegación, la hora UTC y la privacidad de los datos.
- [x] Reproducir la caída de la compilación en la recolección de datos de páginas sin credenciales.
- [x] Cubrir fallos síncronos de inicialización, reintento y acceso desde un marcador anterior.
- [x] Compilar sin credenciales y verificar ambas rutas con y sin datos de demostración.
- [x] Reproducir el error de autenticación del cliente con una compilación sin variables públicas.
- [x] Comprobar las respuestas públicas, el acceso al test individual y los identificadores inválidos en esta configuración.

Con una compilación local limpia sin las variables de Firebase, ejecutar `node --test tests/integration/ranking-build.test.mjs`. El test levanta un servidor efímero en la interfaz local y comprueba el HTML que llega antes de que el navegador habilite los controles. Para la verificación de recuperación con sesión, usar el emulador de Firebase.
