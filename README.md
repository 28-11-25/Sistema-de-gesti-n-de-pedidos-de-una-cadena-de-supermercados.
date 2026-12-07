# SuperGestión — Evaluación 3

Prototipo funcional para la Evaluación 3 del sistema de gestión de pedidos. Incluye acceso por perfil, inventario y el ciclo de ingreso y revisión de pedidos.

## Cómo abrir

Abre `index.html` en un navegador actualizado. No requiere instalación ni dependencias externas.

## Accesos de demostración

- Administrador: `admin` / `1234`
- Usuario: `user` / `1234`

Tras tres intentos fallidos para un mismo nombre de usuario, el acceso queda bloqueado durante 15 minutos. La sesión se cierra al cerrar el navegador; el bloqueo queda guardado en ese navegador.

## Etapas

- [x] Estructura común adaptable, navegación por perfil, login y cierre de sesión.
- [x] Alta, edición, habilitación y deshabilitación de productos (perfil administrador).
- [x] Revisión de pedidos pendientes, registro de visto bueno y derivación a Producción o Bodega (perfil administrador).
- [x] Ingreso, guardado, consulta, edición y eliminación de pedidos (perfil usuario).
- [x] Búsqueda de productos por nombre, validación de pedido, total automático y borrado confirmado.
- [x] Selección de producto para editar o eliminar desde el inventario, con reglas de estado y precio.

Los datos se guardan en el almacenamiento local del navegador donde se utiliza el prototipo. Cada navegador mantiene su propio catálogo y sus pedidos. Para probar el procesamiento, ingresa un pedido con el perfil de usuario, cierra sesión, entra como administrador y abre “Procesamiento de Pedido”. Al registrar el visto bueno y el destino, el pedido pasa al historial de procesados.




