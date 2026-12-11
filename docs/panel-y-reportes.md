# Panel de inscripciones y reportes

`/admin/`: panel para la organización (isla Vue `src/components/admin/AdminDashboard.vue`).
Acceso con `ADMIN_PASSWORD`; en la demo, la contraseña es `demo`.

Todos los reportes salen de funciones puras en `src/lib/reports.ts`: el panel las calcula en el
navegador y la exportación CSV (`/api/admin/export`) usa exactamente las mismas.

## Alcance: «Pagadas + pendientes» o «Solo pagadas»

Arriba a la derecha. Cambia todos los reportes de logística:

- **Pagadas + pendientes** (en plazo): para **proyectar** (cuántas medallas o camisetas pedir si
  todos pagan).
- **Solo pagadas**: para el **pedido en firme** al proveedor.

## Secciones

### Resumen

- Cupos ocupados / totales, pagadas y pendientes, ingresos cobrados y por cobrar.
- **Últimos 7 días** y **proyección al cierre** (ritmo de la última semana × días que faltan,
  con tope en el cupo total). Sirve para decidir si abrir más cupo o reforzar la difusión.
- **Cupo por distancia**: pagadas, pendientes, libres y cobrado, con barra de ocupación.
- **Inscripciones por día**: barras con tooltip y la misma serie en tabla.

### Inscritos

Búsqueda (nombre, documento, código, correo, club), filtros por distancia y estado, 50 por
página. «Ver» abre el detalle con todos los datos, la evidencia de la exoneración (versión,
fecha, IP) y las acciones:

- **Marcar como pagada** con el número de comprobante (pago manual).
- **Cancelar**, **Reembolsada** y **Guardar nota**. Cada acción queda en la bitácora con fecha y
  usuario.

Descargas: **Exportar todo** (respaldo completo con todos los estados) y **Lista de entrega de
kits** (por apellido, con talla, menor de edad y casilla de firma).

### Medallas y camisetas

**Medallas por distancia**

- **Medallas de finalista** = inscritos × (1 + margen), redondeado hacia arriba. El margen
  (`event.logistics.medalMarginPct`, 5 % por defecto) cubre inscripciones tardías, invitados,
  reposición y fallas de fabricación. Se puede ajustar en el panel.
- **Premiación**: top `podium.general` (3) de la general por rama y top `podium.byAgeGroup` (3)
  por categoría de edad y rama. Solo cuenta los lugares que se pueden entregar: si en
  «Leyendas F» hay 2 inscritas, se necesitan 2 premios, no 3. Se muestra también el máximo
  posible (todas las categorías llenas), útil para cotizar antes de cerrar inscripciones.
- El cálculo supone que quien gana la general también recibe su premio por edad (caso más
  alto). Si tu reglamento no acumula premios, el total real es algo menor.
- CSV **medallas** (resumen) y **premiación** (detalle por categoría de edad y rama).

**Camisetas por talla y corte**

- Matriz **corte (dama / caballero) × talla**, en total o por distancia (si cada distancia tiene
  su color de camiseta).
- Fila «a pedir» con el margen por talla (`event.logistics.shirtMarginPct`), redondeado hacia
  arriba en cada talla.
- CSV **camisetas**: todas las distancias y el total, con y sin margen.

Los cortes se configuran en `event.registration.shirtCuts`. El formulario propone el corte
según la rama, pero el corredor puede cambiarlo (hay mujeres que prefieren corte caballero y al
revés). Si tu proveedor maneja tallas infantiles, agrégalas a `shirtSizes`.

### Participantes

- **Categorías de edad y rama** por distancia (planificación de la premiación).
- **Ciudad de residencia** y **extranjeros** por nacionalidad: suelen pedirlo patrocinadores,
  la alcaldía y turismo.
- **Clubes**: para premio por equipos y descuentos grupales. Los nombres se agrupan sin
  distinguir mayúsculas ni tildes.
- **Ritmo estimado**: distribución por ritmo (min/km) para armar corrales u oleadas de salida.
- **¿Cómo se enteraron?**: qué canales de difusión funcionan.

### Menores y salud (datos sensibles)

- **Menores de edad** con datos del tutor: para verificar la autorización firmada en la entrega
  de kits. CSV **menores**.
- **Condiciones médicas declaradas** con tipo de sangre y contacto de emergencia: para el equipo
  médico y la Cruz Roja o el servicio de ambulancias. CSV **medico**.
- **Tipos de sangre** (incluye «No indicado»).

## Otra información relevante para la organización

Ya cubierto en el panel o en los CSV:

| Necesidad | Dónde |
| --- | --- |
| Pedido de medallas y trofeos | Medallas por distancia + premiación |
| Pedido de camisetas por corte y talla | Camisetas |
| Entrega de kits | CSV «kits» |
| Lista para la aseguradora (póliza de accidentes) | CSV «inscritos»: nombre, documento, fecha de nacimiento |
| Equipo médico | Menores y salud + CSV «medico» |
| Corrales de salida | Ritmo estimado |
| Patrocinadores y alcaldía | Procedencia, clubes, totales por rama y edad |
| Ingresos y conciliación | Resumen + `payments` (ver `pasarela-de-pago.md`) |
| Ritmo de ventas | Inscripciones por día + proyección |

Ideas para siguientes versiones:

- **Asignación de dorsales** por rangos de distancia y exportación para la empresa de
  cronometraje (dorsal + chip + nombre + categoría).
- **Check-in en la entrega de kits** desde el panel (marcar entregado, con buscador por
  documento) en lugar de la lista impresa.
- **Avituallamiento**: estimar agua, bebida isotónica y fruta por puesto según inscritos por
  distancia y número de puestos de cada ruta (`waypoints` de `categories.ts`).
- **Cupones de descuento** (clubes, patrocinadores, preventa) con su reporte de uso.
- **Lista de espera** cuando una distancia se agota, que avise cuando se libera un cupo vencido.
- **Correo de confirmación** con el código y un QR para la entrega de kits.
- **Roles en el panel** (finanzas, logística, médico) para limitar quién ve los datos de salud.
