<div align="center">
  <img src="docs/readme/hito-logo.webp" alt="Hito" width="145" />

  <h1>Hito</h1>
  <h3>Explora más. Vuelve seguro.</h3>

  <p>Plataforma de seguridad y gestión de excursionistas para parques y reservas naturales.</p>
  <p><strong>Offline-first · Trekking · Gestión de áreas naturales</strong></p>
</div>

---

## El desafío

En la montaña, la conectividad no siempre está disponible. El registro de visitantes en papel y la información dispersa pueden dificultar el seguimiento de quienes recorren un sendero, especialmente cuando ocurre un incidente o alguien no regresa a la hora prevista.

**Hito nace para acercar la tecnología a esos lugares donde más se necesita.**

Su objetivo es facilitar una experiencia de trekking más informada y contribuir a que los equipos de guardaparques cuenten con mejores herramientas para gestionar recorridos, detectar situaciones de riesgo y dar seguimiento a los incidentes.

El proyecto combina una aplicación móvil para excursionistas y un panel web para guardaparques bajo un mismo sistema, diseñado para las condiciones reales de las áreas naturales.

## Un poco de Hito

<div align="center">
  <table>
    <tr>
      <th>Exploración</th>
      <th>Senderos</th>
      <th>Trekking activo</th>
    </tr>
    <tr>
      <td><img src="docs/readme/explorar.webp" alt="Exploración de parques en Hito" width="230" /></td>
      <td><img src="docs/readme/senderos.webp" alt="Catálogo de senderos y estados de disponibilidad" width="230" /></td>
      <td><img src="docs/readme/trekking.webp" alt="Mapa de El Enladrillado durante un trekking activo" width="230" /></td>
    </tr>
    <tr>
      <td align="center">Descubre áreas naturales.</td>
      <td align="center">Conoce las rutas y su estado.</td>
      <td align="center">Consulta tu progreso en el recorrido.</td>
    </tr>
  </table>
  <sub>Capturas reales de la aplicación móvil Hito.</sub>
</div>

## Una experiencia pensada para el terreno

| Funcionalidad | Propósito |
| :--- | :--- |
| **Exploración y preparación** | Consultar parques, dificultad, distancia, duración estimada y disponibilidad de senderos. |
| **Seguimiento de recorridos** | Visualizar la ruta, registrar el avance y mantener un historial de la actividad. |
| **Checkpoints QR** | Registrar el paso por puntos de control, con validación de proximidad en los senderos de terreno. |
| **Reportes de incidentes** | Informar situaciones como derrumbes, lesiones, senderos bloqueados o personas extraviadas. |
| **Asistencia de emergencia** | Registrar solicitudes de rescate para su recepción y seguimiento cuando exista conectividad. |
| **Cobertura móvil** | Identificar sectores con cobertura referencial según la información disponible para cada operador. |

## Cobertura móvil en la montaña

Una de las características distintivas de Hito es la visualización de cobertura móvil sobre el propio trazado del sendero.

A partir de información geográfica de la **Subsecretaría de Telecomunicaciones de Chile (SUBTEL)**, con datos de diciembre de 2023, Hito representa sectores de cobertura referencial a lo largo de rutas incorporadas al catálogo. La aplicación permite consultar la información disponible por operador —Entel, Claro, Movistar y WOM— y complementarla con un indicador del estado de conectividad del dispositivo.

<div align="center">
  <table>
    <tr>
      <th>Entel · 4G referencial</th>
      <th>Claro · 4G referencial</th>
    </tr>
    <tr>
      <td><img src="docs/readme/cobertura-entel.webp" alt="Sectores referenciales de cobertura Entel 4G en El Enladrillado" width="255" /></td>
      <td><img src="docs/readme/cobertura-claro.webp" alt="Sectores referenciales de cobertura Claro 4G en El Enladrillado" width="255" /></td>
    </tr>
  </table>
  <sub>Sendero El Enladrillado · Reserva Nacional Altos de Lircay · Región del Maule.</sub>
</div>

Esta información busca ayudar a los excursionistas a anticipar sectores donde podría existir señal y a comprender las limitaciones de comunicación durante sus travesías.

> **Importante:** la cobertura es referencial, no una medición en tiempo real ni una garantía de señal. Las condiciones del terreno, el dispositivo y la red pueden modificar la disponibilidad efectiva.

## Seguridad incluso cuando no hay conexión

<table>
  <tr>
    <td width="62%" valign="top">
      <h3>Una arquitectura offline-first</h3>
      <p>Hito está diseñado para que la pérdida de conectividad no interrumpa el registro de las actividades esenciales de un recorrido preparado.</p>
      <ul>
        <li>Almacenamiento local de registros de trekking y checkpoints.</li>
        <li>Registro de reportes y solicitudes de asistencia pendientes de envío.</li>
        <li>Sincronización por lotes al recuperar conexión, con manejo individual de errores.</li>
        <li>Seguimiento de incidentes y solicitudes de rescate.</li>
      </ul>
      <p>La información puede quedar almacenada en el dispositivo hasta que sea posible enviarla al servidor.</p>
    </td>
    <td align="center" valign="top">
      <img src="docs/readme/asistencia.webp" alt="Pantalla de asistencia de emergencia durante una excursión" width="245" />
    </td>
  </tr>
</table>

> Hito es una herramienta de apoyo a la seguridad. No sustituye los protocolos oficiales de emergencia, no garantiza la entrega inmediata de una solicitud sin conexión y la disponibilidad de la cartografía base depende del servicio de mapas y de los datos previamente disponibles.

## Del sendero al guardaparque

El panel web centraliza la información sincronizada desde los dispositivos móviles para apoyar la gestión de las áreas naturales.

- **Control de excursionistas:** consulta de recorridos y grupos activos.
- **Trazabilidad:** revisión de avances y últimos puntos de control registrados.
- **Gestión de incidentes:** seguimiento de situaciones reportadas durante los recorridos.
- **Coordinación de solicitudes de rescate:** registro y actualización de estados.
- **Información operativa:** administración de senderos y disponibilidad según el alcance del sistema.

La propuesta apunta a reducir la dependencia de registros manuales y mejorar la comunicación entre visitantes y equipos responsables del parque. El seguimiento depende de la última información sincronizada; no se presenta como monitoreo en vivo sin cobertura.

## Tecnología detrás de Hito

| Capa | Tecnologías |
| :--- | :--- |
| **Aplicación móvil** | React Native · Expo · TypeScript · Expo Router |
| **Datos locales** | SQLite · AsyncStorage · SecureStore |
| **Backend y panel web** | Python · Django · Django REST Framework · Django Templates |
| **Base de datos** | MariaDB / MySQL |
| **Mapas y geolocalización** | Google Maps · react-native-maps · Expo Location · datos geográficos de SUBTEL |
| **Seguridad y API** | JWT / SimpleJWT · OpenAPI · Swagger · HTTPS |
| **Infraestructura de la demostración** | Render · Amazon RDS · Amazon S3 · Expo EAS Build |

El sistema utiliza almacenamiento persistente local, una API REST y una base de datos central. Los datos se sincronizan cuando el dispositivo cuenta con Internet, permitiendo al panel web consultar los registros recibidos.

## Nacido en Chile, pensado para la naturaleza

El catálogo de la demostración incluye rutas de la Reserva Nacional Altos de Lircay, el Parque Nacional Radal Siete Tazas y el Parque Nacional Torres del Paine, además de un circuito académico de validación.

Hito se desarrolló como proyecto de título de Ingeniería en Informática en INACAP Talca y se presentó como prototipo funcional en diciembre de 2026, con una aplicación Android distribuida mediante APK y un panel web desplegado para la demostración.

## Visión

El desafío va más allá de registrar una excursión. Hito busca contribuir a una cultura de prevención y uso responsable de los espacios naturales, acercando herramientas digitales a los excursionistas y a quienes cuidan estos territorios.

Los próximos pasos de evolución incluyen la validación en terreno, una eventual prueba piloto con administradores de áreas naturales, mejoras de cartografía y conectividad, y la preparación de la plataforma para una operación comercial sostenible.

Actualmente, Hito es un prototipo funcional con proyección hacia un modelo SaaS; no implica una implementación oficial ni una asociación con los parques mencionados.

---

<div align="center">
  <img src="docs/readme/hito-logo.webp" alt="Hito" width="75" />
  <p><strong>La aventura comienza con una mejor preparación.</strong></p>
  <sub>Hito Project · Chile · Propiedad exclusiva de Hito Project.</sub>
</div>
