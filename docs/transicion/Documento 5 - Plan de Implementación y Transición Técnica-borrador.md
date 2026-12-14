# Documento 5 - Plan de Implementación y Transición Técnica

**SPORTEXA**

*Borrador consolidado - IUX-11C3 cerrado con UAT humana aprobada; IUX-11C4A/C4B/C4C/C4D cerrados técnicamente en local; C4R y habilitación productiva pendientes - 14 de diciembre de 2026*

> Fuente Markdown operativa recuperada del PDF consolidado. Incorpora la ejecución posterior de las Etapas 0, 1 y 2. El PDF de FASE 2 permanece como antecedente histórico hasta una publicación documental posterior.

El presente archivo Markdown es la fuente editable, versionada y canónica del Documento 5. Toda
modificación futura deberá realizarse sobre esta fuente y cualquier PDF posterior deberá generarse a
partir de ella.


# Estado del documento

Este borrador conserva el contenido aprobado hasta la FASE 2 del Documento 5 y actualiza su estado
operativo con el cierre de la Etapa 2, la evidencia local de E3-01 a E3-10 y la incorporación acotada
de la interetapa IUX entre E3 y E4.
Incluye:
- Capítulo 1 - Propósito y alcance;
- Capítulo 2 - Estado inicial y activos reutilizables;
- Capítulo 3 - Estado objetivo normativo y fuentes de verdad;
- Capítulo 4 - Principios de transición;
- Capítulo 5 - Gobierno, trazabilidad y criterios comunes;
- Ficha de Incremento Implementable;
- Capítulo 6 - Etapa 0;
- roadmap revisado y mapa consolidado de etapas;
- línea transversal de encapsulación;
- registro de decisiones aprobadas;
- decisiones abiertas no bloqueantes;
- cierre consolidado de la Etapa 0;
- detalle operativo y cierre consolidado de las Etapas 1 y 2;
- mapa implementable y decisiones de salida de la Etapa 2;
- roadmap general de las Etapas 3 a 9 y la interetapa IUX sin renumeración.

Estado operativo del plan:

- `ETAPA 0 CERRADA`;
- `ETAPA 1 CERRADA`;
- `ETAPA 2 CERRADA CON RIESGO RESIDUAL ACEPTADO`;
- `ETAPA 3 ABIERTA — ALCANCE FUNCIONAL Y TÉCNICO LOCAL COMPLETO; E3-09 Y E3-10 CON HABILITACIÓN PRODUCTIVA PENDIENTE`;
- `INTERETAPA IUX ENTRE E3 Y E4 — IUX-01, IUX-03, IUX-04 E IUX-05 CERRADOS TÉCNICAMENTE EN LOCAL; IUX-06A/B/C1/C2-P01/C2-P02/D INTEGRADOS EN DEV CON UAT COMPLEMENTARIA PENDIENTE EN A/B/C1; IUX-07, IUX-08 E IUX-09 CERRADOS E INTEGRADOS EN DEV CON UAT HUMANA APROBADA; IUX-10 CERRADO; IUX-11A/A.1, IUX-11B E IUX-11C3 CERRADOS LOCALMENTE CON UAT HUMANA APROBADA, C0–C2, C4A/C4B/C4C/C4D Y C4R1 CERRADOS TÉCNICAMENTE, C4R REMOTO Y HABILITACIÓN PRODUCTIVA PENDIENTES SEGÚN D5-088–D5-098; REVERSIÓN DE FUSIONES FUERA DE ALCANCE; CORREO EXTERNO/DIRECTORIO AMPLIADO FUERA DE ALCANCE; IUX-02A/B INTEGRADOS EN LOCAL E IUX-02 SIN HABILITACIÓN PRODUCTIVA`;
- Etapas 4 a 9 conservadas a nivel de roadmap.

El detalle de cada incremento permanece en su Ficha de Incremento Implementable, informe y cierre.
Documento 5 registra resultados y decisiones de nivel etapa sin convertirse en un historial duplicado
de commits o implementaciones.
Los Documentos 1, 1.5, 2, 3 y 4 permanecen congelados y constituyen la fuente normativa superior.
El informe de auditoría técnica constituye evidencia sobre el repositorio actual, pero no modifica la
arquitectura aprobada.


# 1. Propósito y alcance

## 1.1 Objetivo

El Documento 5 - Plan de Implementación y Transición Técnica de SPORTEXA establece la estrategia
mediante la cual el sistema actualmente implementado evolucionará hacia la arquitectura normativa
aprobada.
Su propósito consiste en transformar:
- la arquitectura de producto y dominio;
- el modelo conceptual;
- los procesos funcionales y casos de uso;
- la arquitectura funcional y técnica;
- el diseño de la arquitectura de software;
- el estado real del repositorio;
- sus activos reutilizables;
- sus contradicciones y brechas;
en una secuencia de implementación progresiva, verificable y recuperable.
El Documento 5 determina:
- qué componentes actuales pueden conservarse;
- cuáles requieren adaptación, encapsulación, reemplazo o retiro;
- en qué orden podrán realizarse los cambios;
- qué dependencias deben satisfacerse;
- qué actividades pueden avanzar en paralelo;
- qué condiciones deben cumplirse antes de iniciar cada incremento;
- qué evidencias permiten considerarlo finalizado;
- cuándo puede retirarse una estructura anterior;
- cómo impedir la coexistencia de fuentes de verdad incompatibles;
- qué capacidades nuevas podrán incorporarse una vez satisfechas sus dependencias.
El Documento 5 constituye un plan de transición técnica. No redefine el dominio ni sustituye los
documentos arquitectónicos aprobados.


## 1.2 Relación con los Documentos 1-4

Los Documentos 1, 1.5, 2, 3 y 4 constituyen la fuente normativa congelada de SPORTEXA.
Su jerarquía dentro de este plan es la siguiente:
  1. arquitectura del producto y decisiones de dominio;
  2. modelo conceptual;
  3. comportamiento funcional y casos de uso;
  4. arquitectura funcional y responsabilidades técnicas;
  5. diseño de software, contratos, persistencia, seguridad y pruebas;
  6. decisiones de transición contenidas en el presente documento;
  7. decisiones físicas de implementación.
El Documento 5 deberá aplicar las decisiones aprobadas en los Documentos 1-4 y no podrá:
- redefinir Entidades;
- crear nuevos Agregados;
- modificar Aggregate Roots;
- alterar ownership;
- cambiar límites de Bounded Contexts;
- reinterpretar procesos funcionales;
- utilizar una necesidad técnica para modificar una decisión del dominio.
Cuando una necesidad de implementación no pueda resolverse sin alterar la arquitectura
congelada, deberá registrarse como una propuesta arquitectónica separada. No podrá incorporarse
silenciosamente como parte de la transición.


## 1.3 Relación con la auditoría técnica

El informe de auditoría técnica describe el estado del repositorio correspondiente a la línea base
auditada.
Su función dentro del Documento 5 consiste en aportar evidencia sobre:
- tecnologías utilizadas;
- estructura del frontend y backend;
- persistencia existente;
- contratos implícitos;
- flujos actualmente implementados;
- activos reutilizables;
- contradicciones con la arquitectura objetivo;
- riesgos de seguridad;
- estado de pruebas y calidad;
- componentes que deberán adaptarse o retirarse.
La auditoría no modifica la arquitectura normativa.
La ausencia de una capacidad en el repositorio no constituye por sí misma una contradicción. Las
capacidades no implementadas deberán tratarse como alcance futuro y priorizarse según valor de
producto y dependencias arquitectónicas.
La auditoría tampoco demuestra por sí sola la configuración efectivamente desplegada ni el
contenido actual de los proyectos Firebase. Esas condiciones deberán verificarse durante la Etapa 0.


## 1.4 Estado operativo adoptado

SPORTEXA no posee actualmente usuarios activos ni información relevante que deba conservarse.
En consecuencia:
- no será necesario mantener la plataforma disponible durante la transición;
- podrá utilizarse una ventana completa de mantenimiento;
- no se requiere migración en vivo;
- no se requiere compatibilidad multiversión para usuarios activos;
- no se requiere doble escritura entre el modelo anterior y el nuevo;
- Firestore podrá reinicializarse después de verificar el ambiente y obtener autorización explícita;


- las cuentas de Firebase Authentication podrán descartarse si una verificación separada confirma
    que tampoco deben conservarse.
Esta simplificación se aplica a la migración física de los datos actuales.
No elimina la obligación de corregir:
- ownership incorrecto;
- fuentes de verdad duplicadas;
- dependencias directas;
- autorización global;
- límites de Agregados;
- unidades transaccionales compartidas;
- reglas distribuidas entre UI, aplicación e infraestructura.


## 1.5 Alcance

El Documento 5 comprende:
- estabilización inicial;
- contención de riesgos de seguridad;
- verificación del proyecto y ambiente;
- preparación de una reinicialización controlada;
- separación de Usuario y Persona;
- sustitución del rol global por autorización contextual;
- implementación de Grupo, Membresía, Solicitud y Temporada conforme a sus límites;
- implementación de Pago como fuente de verdad independiente;
- separación de Partido y Torneo en CU-075;
- alineación de Estadísticas, Rendimiento y Actividad;
- recuperabilidad de procesos funcionalmente obligatorios;
- encapsulación progresiva de accesos a persistencia;
- retiro de estructuras anteriores por flujo;
- incorporación priorizada de Comercial;
- incorporación posterior de Entrenamiento y Seguimiento Deportivo;
- incorporación posterior de Club;
- estrategia de pruebas, observabilidad, checkpoints y cierre.


## 1.6 Exclusiones

El Documento 5 no deberá:
- rediseñar el dominio;
- repetir íntegramente los Documentos 1-4;
- definir cada clase o función futura;
- fijar prematuramente nombres de colecciones;
- definir DTO concretos antes de necesitar sus contratos;
- seleccionar nuevas tecnologías sin una necesidad comprobada;
- imponer microservicios;
- imponer mensajería distribuida;
- exigir despliegue sin interrupciones;
- diseñar coexistencia productiva prolongada;
- conservar datos sin valor por precaución abstracta;
- convertir el roadmap en un backlog exhaustivo;
- determinar precios o contenido comercial definitivo;
- exigir cobertura total o lint en cero para iniciar la transición;
- ejecutar modificaciones técnicas o acciones destructivas.


## 1.7 Transición estructural y capacidades nuevas

El plan distingue dos clases de trabajo.

### Transición estructural


Corrige contradicciones ya presentes en la implementación:


- Usuario mezclado con Persona, roles y Rendimiento;
- Membresía y Solicitud embebidas en Grupo;
- Pago embebido o duplicado;
- resultado de Partido y estado de Torneo compartiendo transacción;
- acceso directo a Firestore;
- reglas funcionales distribuidas;
- información derivada alojada o utilizada incorrectamente;
- procesos sin recuperación suficiente.

### Capacidades nuevas


Incorpora funcionalidad aprobada pero todavía ausente, según esta prioridad de producto:
  1. Dominio Comercial;
  2. Entrenamiento y Seguimiento Deportivo;
  3. Club.
Una capacidad nueva no podrá utilizarse para postergar una contradicción estructural de la que
dependa. Tampoco será necesario cerrar toda la transición deportiva antes de comenzar Comercial
cuando sus dependencias mínimas ya se encuentren satisfechas.


## 1.8 Criterio de éxito

La transición se considerará exitosa cuando, para el alcance implementado:
- cada estado original posea una única fuente de verdad;
- los Agregados conserven sus límites y Aggregate Roots;
- ningún módulo modifique directamente información perteneciente a otro;
- la UI no escriba directamente la persistencia de los flujos migrados;
- autorización funcional, habilitación comercial y validez de dominio permanezcan separadas;
- las proyecciones derivadas no sustituyan fuentes originales;
- los procesos obligatorios dispongan de recuperación acorde con su riesgo;
- las estructuras anteriores no conserven lectores o escritores necesarios;
- la deuda restante se encuentre identificada y aceptada;
- existan pruebas y evidencias suficientes para detectar regresiones;
- el sistema pueda habilitarse nuevamente sobre una base coherente con la arquitectura
    aprobada.


# 2. Estado inicial y activos reutilizables

## 2.1 Propósito

Este capítulo establece el estado técnico desde el cual comienza la transición de SPORTEXA.
Su función consiste en:
- identificar las capacidades actualmente implementadas;
- distinguir activos reutilizables de estructuras contradictorias;
- registrar las fuentes de verdad existentes;
- delimitar los riesgos que deben corregirse;
- establecer qué elementos pueden conservarse, adaptarse, reemplazarse o retirarse;
- impedir que la implementación futura parta de supuestos no verificados.
La descripción del estado inicial se basa en el informe de auditoría técnica del repositorio. Dicha
auditoría constituye evidencia técnica, pero no modifica las decisiones normativas de los Documentos
1-4.


## 2.2 Línea base auditada

La auditoría técnica examinó la rama dev en el commit:
b005564cca6ebc4743f52e5723bad879201fc08b


La línea base contenía:
- frontend Next.js y React;
- Firebase Authentication;
- Cloud Firestore;
- Firebase Functions;
- reglas e índices Firestore;
- emuladores de Authentication, Firestore, Functions y Emulator UI;
- flujos de Grupos;
- partidos sociales;
- Torneos;
- inscripciones;
- fixture;
- fases;
- standings;
- ranking;
- generación de equipos;
- alertas;
- correo;
- notificaciones push;
- callables utilizados como contratos implícitos.
La auditoría no verificó:
- contenido real de los proyectos Firebase;
- correspondencia entre reglas versionadas y reglas desplegadas;
- contenido de archivos de entorno;
- comportamiento completo contra emuladores;
- información administrada fuera del repositorio.
Posteriormente se confirmó como decisión de producto que:
- no existen usuarios activos;
- no existe información relevante que deba conservarse;
- no existen fuentes externas autoritativas;
- Firestore puede reinicializarse;
- las cuentas de Firebase Authentication pueden descartarse si una verificación separada
    confirma que tampoco deben conservarse.
Estas decisiones simplifican la transición física de datos, pero no alteran la evaluación arquitectónica
del código.


## 2.3 Organización técnica actual

### Frontend


El frontend utiliza Next.js, React, TypeScript, Tailwind CSS y Firebase Web SDK.
Sus responsabilidades actuales incluyen:
- presentación;
- navegación;
- autenticación;
- composición de vistas;
- consultas a Firestore;
- invocación de Functions;
- algunas mutaciones directas;
- parte de la autorización visual;
- cálculos y decisiones operativas localizadas en servicios o componentes.
Esta organización contiene activos reutilizables, pero no materializa todavía de manera consistente
la separación entre Presentación, Aplicación, Dominio e Infraestructura.

### Backend


El backend utiliza Firebase Functions y Firebase Admin SDK.


Contiene:
- callables;
- controladores HTTP;
- triggers;
- procesos programados;
- servicios operativos;
- acceso a Firestore;
- notificaciones;
- correo;
- push;
- procesamiento de Torneos;
- ranking;
- generación de equipos;
- cierres y alertas.
Los servicios backend concentran lógica útil, pero combinan en distintos grados coordinación de
casos de uso, reglas funcionales, acceso a persistencia, transformación de datos y efectos de
infraestructura.
La transición deberá separar estas responsabilidades por incremento, sin reestructurar todo el
backend como condición previa.


## 2.4 Capacidades actualmente implementadas


| Área | Estado inicial | Evaluación |
|---|---|---|
| Autenticación | Login con Firebase Authentication | Reutilizable |
| Alta de Usuario | Trigger crea documento users | Adaptable |
| Onboarding | Registra rol global y datos deportivos | Contradictorio |
| Grupos | Creación, edición, integrantes, administradores y solicitudes | Parcialmente reutilizable |
| Partidos sociales | Convocatoria, ranking, pagos, equipos, reemplazos y cierre | Parcialmente reutilizable |
| Torneos | Formatos, fases, inscripciones, fixture, standings, avance y podio | Activo reutilizable de alto valor |
| Resultado de torneo | Administrado dentro de Torneos junto con consecuencias competitivas | Contradictorio |
| Pago deportivo | Campos embebidos en participaciones, inscripciones y equipos | Contradictorio |
| Estadísticas | groupStats, standings y contadores | Reutilizables como proyecciones |
| Rendimiento | Ranking y compromiso mezclados con Usuario y participación | Parcial/contradictorio |
| Historial | Composición de fuentes operativas desde el frontend | Reutilizable como comportamiento |
| Actividad | Vistas y alertas, sin modelo histórico explícito | Parcial |
| Notificaciones | Correo y Web Push | Reutilizable |
| Eventos | EventEmitter en memoria | Reutilizable sólo para efectos tolerantes a pérdida |
| Temporada | No implementada | Capacidad pendiente en Organización |
| Persona | No implementada independientemente | Brecha estructural |
| Membresía | Representada mediante arrays de Grupo | Contradictorio |
| Solicitud | Embebida en Grupo | Contradictorio |
| Entrenamiento | No implementado | Capacidad futura |
| Observación Técnica | No implementada | Capacidad futura |
| Comercial | Plan y Suscripción no implementados | Capacidad futura |
| Club | No implementado | Capacidad futura |


## 2.5 Fuentes de verdad actuales

La siguiente tabla describe la autoridad técnica existente antes de la transición. No implica
aprobación normativa.

| Información | Fuente actual | Problema |
|---|---|---|
| Identidad digital | Firebase Auth y users | Se mezcla con Persona, rol y Rendimiento |
| Datos deportivos personales | users | Ownership incorrecto |
| Rol general | users.roles | Autoridad global incompatible |
| Grupo | groups | Incluye relaciones ajenas |
| Pertenencia y administración grupal | arrays en groups | Membresía no existe como Agregado |
| Solicitud de ingreso | arrays en groups | Solicitud no posee fuente independiente |
| Partido social | matches | Reutilizable, pero incompleto frente al modelo objetivo |
| Participación | participations | Mezcla participación, ranking y Pago |
| Pago de partido | campos de participations | Pago embebido |
| Torneo | tournaments y estructuras auxiliares | Núcleo reutilizable |
| Resultado de Partido de Torneo | tournamentMatches bajo Torneos | Partido no conserva una fuente original independiente |
| Estado competitivo | Torneo, fases y standings | Válido si permanece separado del resultado original |
| Pago de torneo | inscripciones y equipos | Duplicado y sin identidad propia |
| Estadísticas | groupStats, standings y contadores | Válidas como derivación, no como autoridad |
| Alertas | pendingAlerts | Proyección reutilizable |
| Suscripción comercial | No existe | Capacidad pendiente |


Una misma estructura física puede contener información perteneciente a responsabilidades distintas.
Esto constituye una condición del legado y no una autorización para conservar esas fronteras.


## 2.6 Contradicciones estructurales confirmadas

La transición deberá corregir las siguientes contradicciones:
 1. Usuario mezcla identidad digital, Persona, autorización global y Rendimiento.
 2. La autopromoción permite que un usuario autenticado se conceda administración.
 3. Las reglas permiten lectura pública excesiva.
 4. Membresía y Solicitud están embebidas en Grupo.
 5. Pago está embebido o duplicado en otras estructuras.
 6. Torneo modifica el resultado original de Partido y su propio estado competitivo dentro de una
    misma transacción.
 7. La UI y servicios acceden directamente a Firestore en flujos que requieren coordinación de
    aplicación.
 8. Existen reglas operativas duplicadas entre frontend y backend.
 9. No existe una suite automatizada suficiente.
10. El lint no proporciona actualmente una línea base limpia.
11. Algunos procesos programados no poseen recuperación suficiente.
12. La información derivada puede confundirse con estado original por su ubicación o utilización.
La ausencia de Temporada, Comercial, Entrenamiento, Seguimiento Deportivo o Club no constituye
una contradicción del legado. Representa funcionalidad aún no implementada.


## 2.7 Riesgos críticos de seguridad

Los siguientes riesgos bloquean el inicio de la Etapa 1:
- autopromoción a administrador;
- lectura pública excesiva de información personal, económica u operativa.
Para cerrar la Etapa 0, las correcciones deberán estar:
- implementadas;
- versionadas;
- revisadas;
- verificadas mediante emuladores o pruebas equivalentes;
- acompañadas por evidencia reproducible.
No será suficiente diseñar el parche, redactar reglas futuras, registrar una decisión o dejar la
corrección como tarea posterior.
El despliegue sobre un proyecto remoto podrá coordinarse con la futura habilitación de la plataforma,
pero el código y las pruebas deberán estar finalizados antes de iniciar la Etapa 1.


## 2.8 Estado de calidad y pruebas

La línea base auditada presenta:
- ausencia de archivos de prueba;
- script de pruebas backend sin implementación real;
- typecheck exitoso con limitaciones;
- sintaxis backend válida;
- lint con errores y advertencias;
- ausencia de CI versionado;
- emuladores configurados pero no utilizados como suite automatizada.
La Etapa 0 deberá convertir los emuladores en una red de seguridad mínima.
No se exige cobertura total, lint en cero, CI completo ni reescritura del código para volverlo testeable.
Sí se exige:
- pruebas de los riesgos críticos;
- caracterización de los primeros flujos que serán modificados;
- baseline que permita detectar errores nuevos;
- ejecución reproducible.


## 2.9 Activos reutilizables


Activo                 Valor                                                  Condición de reutilización

Next.js y React         Navegación, layouts, páginas y componentes existentes Adaptar el flujo afectado a contratos de aplicación
Firebase Authentication Autenticación técnica                                 Separar Usuario de Persona y retirar autoridad global
Firestore               Persistencia compatible con la arquitectura           Diseñar cada estructura física según el incremento
Firebase Functions      Backend operativo y desplegable                       Separar coordinación, dominio e infraestructura progresivamente
Emuladores              Entorno seguro local                                  Incorporarlos a pruebas reproducibles
Callables               Contratos públicos implícitos                         Formalizar entrada, salida, errores y autorización
Flujos de Grupo         Comportamiento conocido                               Sustituir arrays por Membresía y Solicitud
Partido social          Convocatoria, cierre, equipos y participación         Separar Pago, Rendimiento y Temporada
Núcleo de Torneos       Fases, fixture, standings y avance                    Separar Partido, Pago y autorización
Generador de equipos Algoritmo funcional existente                            Mantener Equipo como concepto subordinado
Ranking y reemplazos Comportamiento deportivo utilizado                       Tratar resultados como derivados
Standings               Proyección competitiva útil                           Mantener reconstruibilidad desde resultados
Alertas                 Proyección para dashboard                             No convertirlas en fuente operativa
Correo y push           Integraciones técnicas existentes                     Agregar recuperabilidad sólo cuando sea necesaria
Historial compuesto     Comportamiento de consulta                            Mantener fuentes originales en módulos propietarios
Reglas e índices        Punto de partida técnico                              Sustituir política pública y rol global


La reutilización deberá evaluarse por componente y caso de uso. No se conservará código
únicamente porque ya exista.


## 2.10 Componentes a intervenir


Clasificación Componentes

Conservar    Stack Next.js/Firebase, navegación, emuladores y activos de presentación útiles
Encapsular   Accesos directos a Firestore, callables implícitos y servicios con dependencias físicas
Adaptar      Autenticación, Grupos, partidos, Torneos, ranking, equipos, alertas y notificaciones
Reemplazar   Autopromoción, autorización global, reglas públicas y transacción compartida de CU-075
Retirar      Arrays sustituidos, campos de Pago embebidos, autoridad deportiva en users, documentación obsoleta y residuos sin consumidor
Incorporar   Persona, Membresía, Solicitud, Temporada, Pago, Suscripción y capacidades futuras priorizadas


## 2.11 Estado de los datos

La transición adopta como hecho aprobado que los datos actuales carecen de valor que justifique
una migración.
Por lo tanto:
- no se diseñará un backfill general;
- no se reconciliarán pagos históricos;
- no se reconstruirán Membresías históricas;
- no se inventarán Temporadas;
- no se conservará compatibilidad productiva;
- no se utilizará doble escritura.
Antes de descartar cualquier dato deberán ejecutarse las salvaguardas de la Etapa 0.
La decisión sobre Firestore no incluye automáticamente Firebase Authentication.


## 2.12 Readiness inicial

El sistema se encuentra:
- listo para ejecutar una Etapa 0 controlada;
- no listo para iniciar la Etapa 1;
- no listo para habilitarse públicamente;
- no listo para operar con las reglas de seguridad actuales;
- técnicamente apto para evolución incremental;
- suficientemente documentado para preparar incrementos implementables.
La Etapa 1 sólo podrá comenzar cuando la salida consolidada de la Etapa 0 se encuentre verificada,
incluyendo la implementación y prueba efectiva de las correcciones de seguridad.


# 3. Estado objetivo normativo y fuentes de verdad

## 3.1 Propósito

Este capítulo identifica las condiciones normativas que deberá satisfacer la implementación objetivo.
No describe colecciones Firestore definitivas, campos persistentes completos, DTO concretos, índices,
nombres de carpetas, clases ni componentes visuales.
Esas decisiones se tomarán mediante la Ficha de Incremento Implementable cuando el caso de uso
correspondiente esté próximo a programarse.


## 3.2 Autoridad normativa

El estado objetivo se encuentra determinado por los Documentos 1-4.
El Documento 5 no podrá reinterpretar:
- significado de las Entidades;
- ownership;
- Agregados;
- Aggregate Roots;
- Bounded Contexts;
- módulos propietarios;
- casos de uso;
- reglas funcionales aprobadas;
- separación entre dominios.
Cuando un caso de uso no posea suficiente definición funcional para programarse, la implementación
deberá detenerse únicamente en ese punto e identificar la decisión faltante. No deberá completar el
vacío inventando una regla fundamental.


## 3.3 Principios estructurales del estado objetivo

La implementación deberá preservar:
 1. El Grupo como unidad operativa principal.
 2. Usuario como identidad digital.
 3. Persona como identidad deportiva permanente.
 4. Membresía como relación Persona-Grupo.
 5. Temporada como Agregado independiente dentro del Módulo Grupos.
 6. Pago deportivo separado de cualquier cobro comercial.
 7. Partido como propietario del resultado deportivo original.
 8. Torneo como propietario de su estado competitivo.
 9. Entrenamiento independiente de Partido.
10. Observación Técnica independiente de Persona, Membresía y Entrenamiento.
11. Suscripción como relación comercial entre Usuario y Plan.
12. Información derivada separada de las fuentes originales.
13. Autorización funcional separada de habilitación comercial y validez de dominio.
14. Una unidad de consistencia por instancia de Agregado.
15. Contratos públicos para la colaboración entre módulos.
16. Dominio independiente de la infraestructura.


## 3.4 Inventario normativo de Agregados

El inventario de Agregados se encuentra cerrado.

| Agregado | Aggregate Root | Responsabilidad principal |
|---|---|---|
| Usuario | Usuario | Identidad digital y configuración de cuenta |
| Persona | Persona | Identidad deportiva permanente |
| Membresía | Membresía | Relación Persona-Grupo |
| Grupo | Grupo | Unidad organizativa deportiva |
| Temporada | Temporada | Ciclo operativo temporal de un Grupo |
| Club | Club | Organización superior que agrupa Grupos |
| Torneo | Torneo | Organización y estado competitivo |
| Partido | Partido | Encuentro y resultado deportivo original |
| Entrenamiento | Entrenamiento | Sesión deportiva y datos originales |
| Observación Técnica | Observación Técnica | Observación individual sobre una Persona |
| Pago | Pago | Operación económica deportiva |
| Solicitud | Solicitud | Proceso que requiere aprobación |
| Suscripción | Suscripción | Relación comercial Usuario-Plan |


Cada instancia posee identidad, Aggregate Root homónimo, invariantes propias, ciclo de vida cuando
corresponda y unidad de consistencia independiente.
La pertenencia al mismo módulo o Bounded Context no implica una transacción común.


## 3.5 Conceptos que no son Agregados

No constituyen Agregados:
- Plan;
- Equipo;
- Fixture;
- Movimiento;
- Caja;
- Estadística;
- Actividad;
- Seguimiento Deportivo.
Por lo tanto, no deberán recibir Aggregate Root ni Repositorio de Agregado por conveniencia técnica.
Esto no impide que posean estructuras internas, almacenamiento técnico, modelos de lectura,
servicios de consulta, proyecciones, componentes de aplicación o contratos públicos.

## 3.6 Fuentes de verdad objetivo


| Estado o información | Fuente de verdad objetivo | Referencias externas posibles | No debe convertirse en autoridad |
|---|---|---|---|
| Identidad digital | Usuario | Persona vinculada, Suscripción | Persona, Membresía o Plan |
| Identidad deportiva | Persona | Usuario vinculado | Usuario o Membresía |
| Pertenencia Persona-Grupo | Membresía | Persona, Grupo, Temporada | arrays en Grupo |
| Grupo | Grupo | Club y Temporada activa cuando corresponda | Membresía o Suscripción |
| Ciclo operativo | Temporada | Grupo | Grupo como contenedor transaccional |
| Organización superior | Club | Grupos asociados | Grupo como estado interno de Club |
| Torneo | Torneo | Grupo organizador, Equipos y Partidos referenciados | Partido o Suscripción |
| Resultado deportivo original | Partido | Torneo cuando corresponda | Torneo, standings o Estadísticas |
| Estado competitivo | Torneo | Resultados confirmados de Partidos | Partido |
| Sesión de práctica | Entrenamiento | Grupo, Temporada y Membresías | Partido |
| Observación individual | Observación Técnica | Persona, Membresía y origen deportivo | Persona, Membresía o Entrenamiento |
| Operación económica deportiva | Pago | Grupo, Membresía, Equipo u obligación | Participación o inscripción |
| Solicitud | Solicitud | Persona, Grupo, Torneo u otros contextos | arrays dentro del recurso solicitado |
| Relación comercial | Suscripción | Usuario y Plan | Usuario o recurso deportivo |
| Definición comercial | Plan | Catálogo comercial | Suscripción como contenedor del Plan |
| Estadísticas | Fuentes originales de módulos propietarios | Partidos, Entrenamientos, Torneos y Membresías | Proyección materializada |
| Rendimiento | Información derivada de fuentes deportivas | Persona y Membresías como contexto | Usuario |
| Actividad | Hechos relevantes producidos por propietarios | Agregados productores | Registro histórico |
| Standings | Resultados confirmados y reglas de Torneo | Partido y Torneo | Standings materializado |
| Alertas | Estado operativo que las origina | Usuarios y recursos | Alerta persistida |


## 3.7 Una fuente original y múltiples representaciones

La arquitectura permite conservar proyecciones, índices, vistas, resúmenes, contadores, standings,
estadísticas materializadas, registros de Actividad y datos preparados para presentación.
Estas representaciones no deberán:
- sustituir la fuente original;
- modificar el Agregado propietario;
- participar obligatoriamente en su transacción;
- impedir que la operación original finalice;
- asumir ownership;
- convertirse en una copia autoritativa alternativa.
Cuando una representación sea derivada, la Ficha de Incremento deberá identificar fuente original,
mecanismo de generación, posibilidad de reconstrucción, tolerancia a desactualización y respuesta
ante fallo.


## 3.8 Agregado y persistencia física

El Agregado determina:
- ownership;
- invariantes;
- operaciones válidas;
- Aggregate Root;
- unidad de consistencia;
- frontera transaccional.
No determina automáticamente:
- nombre de colección;
- cantidad de documentos;
- denormalizaciones;
- índices;
- forma de DTO;
- modelos de lectura;
- consultas necesarias;
- estructura del frontend.
La persistencia física deberá diseñarse considerando conjuntamente:
- Agregado;
- casos de uso;
- contratos;
- consultas;
- autorización;
- reglas Firestore;
- proyecciones;
- concurrencia;
- límites técnicos;
- necesidad de lectura eficiente.
Una colección Firestore no equivale automáticamente a un Agregado. Un Agregado tampoco exige
necesariamente una única colección o un único documento físico.
La infraestructura deberá permitir reconstruir y persistir el Aggregate Root sin debilitar sus límites.


## 3.9 Servicios de Aplicación

Cada caso de uso modificador deberá poseer un responsable de Aplicación identificable.
El Servicio de Aplicación deberá:
  1. recibir y validar el contrato de entrada;
  2. identificar al actor;
  3. verificar autorización funcional;
  4. verificar habilitación comercial cuando corresponda;


 5. consultar referencias externas mediante contratos públicos;
 6. recuperar el Aggregate Root propietario;
 7. invocar su comportamiento;
 8. persistirlo mediante su Repositorio;
 9. coordinar efectos posteriores;
10. producir una respuesta adecuada para Presentación.
No deberá:
- implementar invariantes del Agregado;
- acceder directamente a Repositorios de otros módulos;
- convertir varias referencias en una unidad de consistencia común;
- modificar modelos internos ajenos;
- confundir autorización con Plan;
- utilizar Firestore como lenguaje del contrato público.


## 3.10 Contratos públicos

Los módulos colaborarán mediante contratos que expongan únicamente la información o capacidad
necesaria.
Los contratos no deberán exponer Aggregate Roots ajenos, documentos Firestore, colecciones,
snapshots, consultas propias de Firebase, estructuras internas completas, permisos derivados del
Plan ni mecanismos de almacenamiento.
Los contratos deberán definir entrada, salida, errores, compatibilidad, información mínima y
semántica funcional.


## 3.11 Autorización y visibilidad

El estado objetivo aplicará privado por defecto.

### Visitante


Sólo podrá acceder a recursos publicados explícitamente conforme a sus reglas funcionales.

### Usuario autenticado


Podrá acceder a:
- su identidad;
- su Plan y Suscripción;
- sus capacidades comerciales;
- información pública;
- recursos para los que posea autorización contextual.

### Owner, administrador e integrante


Su acceso dependerá de:
- ownership;
- Membresía;
- rol;
- cargo;
- permisos contextuales;
- reglas del recurso.
La autenticación no concede acceso general. El Plan no concede permisos internos.


## 3.12 Habilitación comercial

El Dominio Comercial podrá determinar capacidades disponibles, límites, cantidad de recursos
permitidos, funciones incluidas y condición comercial de una operación.
No podrá:


- administrar Grupos;
- modificar Torneos;
- inactivar recursos deportivos directamente;
- otorgar administración sobre recursos ajenos;
- reemplazar Membresía;
- decidir invariantes deportivas.
Cuando una condición comercial exija modificar un recurso deportivo, la operación deberá ejecutarse
mediante el módulo deportivo propietario.


## 3.13 Frontend objetivo

El frontend forma parte de cada incremento.
Deberá:
- presentar las acciones disponibles;
- capturar datos de entrada;
- mostrar estados y errores;
- invocar contratos de Aplicación;
- reflejar la diferencia entre rechazo de autorización, límite comercial y regla de dominio;
- evitar escrituras directas sobre persistencia en los flujos migrados;
- no duplicar reglas del dominio;
- no inferir permisos únicamente desde datos controlados por el cliente.
El Documento 5 no exige rediseñar toda la interfaz.
Cada Ficha de Incremento deberá determinar qué pantallas, acciones, estados y feedback cambian
en el mismo incremento que modifica el backend.


## 3.14 Estado objetivo y diseño físico diferido

El estado objetivo se considera normativamente definido aunque no se hayan decidido todavía todos
los campos Firestore.
No deberán diseñarse anticipadamente todas las colecciones porque:
- los casos de uso poseen necesidades de lectura diferentes;
- la seguridad condiciona la forma de exposición;
- los contratos determinan datos intercambiados;
- las proyecciones pueden requerir almacenamiento separado;
- Firestore favorece decisiones físicas que deben evaluarse con consultas concretas.
La definición física se realizará incremento por incremento mediante la Ficha de Incremento
Implementable.


## 3.15 Verificación del estado objetivo

Un incremento se considerará alineado cuando pueda demostrarse que:
- modifica únicamente los Agregados autorizados;
- aplica las invariantes aprobadas;
- utiliza contratos públicos;
- no expone persistencia interna;
- mantiene una única fuente de verdad;
- aplica autorización contextual;
- separa habilitación comercial;
- incluye frontend y feedback;
- posee pruebas suficientes;
- retira estructuras anteriores sustituidas;
- produce evidencia reproducible.


# 4. Principios de transición

## 4.1 Implementación incremental

La transición deberá realizarse mediante incrementos funcionales verificables.
Cada incremento deberá:
- corresponder a una fuente de verdad o caso de uso identificable;
- declarar sus dependencias;
- preservar los límites normativos;
- incorporar pruebas suficientes;
- producir evidencia de cierre;
- retirar o desactivar las estructuras sustituidas cuando ya no sean necesarias.
La implementación incremental no implica mantener indefinidamente el modelo anterior y el nuevo
en producción.


## 4.2 Una fuente de verdad por estado original

Cada estado original del dominio deberá poseer una única fuente de verdad.
En particular:
- Usuario administra identidad digital;
- Persona administra identidad deportiva;
- Membresía administra la relación Persona-Grupo;
- Pago administra la información económica deportiva original;
- Partido administra el resultado deportivo original;
- Torneo administra su estado competitivo;
- Entrenamiento administra la información original de la sesión;
- Observación Técnica administra la observación técnica individual;
- Suscripción administra la relación comercial del Usuario.
Las representaciones derivadas, históricas, estadísticas o de lectura no deberán convertirse en
autoridades alternativas.


## 4.3 Reinicialización controlada de Firestore

Firestore podrá reinicializarse debido a la inexistencia de información relevante que deba
conservarse.
La posibilidad de reinicialización no constituye autorización automática para borrar datos.
Antes de cualquier eliminación deberán cumplirse las salvaguardas definidas en la Etapa 0.
La reinicialización deberá ejecutarse únicamente durante una intervención técnica autorizada.


## 4.4 Ausencia de migración en vivo

El plan no requiere una migración en vivo.
No será obligatorio diseñar:
- doble lectura;
- doble escritura;
- sincronización bidireccional;
- compatibilidad multiversión prolongada;
- despliegues sin interrupciones;
- coexistencia productiva indefinida.
Estos mecanismos sólo podrán incorporarse posteriormente si aparece una necesidad concreta y
demostrada.


## 4.5 Ventana de mantenimiento

La transición podrá utilizar una ventana completa de mantenimiento antes de habilitar nuevamente
la plataforma.
Durante esa ventana podrán coordinarse como una unidad compatible frontend, Firebase Functions,
reglas Firestore, índices necesarios, configuración y estructura inicial de persistencia.
La existencia de una ventana de mantenimiento no autoriza una reescritura big bang. El desarrollo
y la verificación continuarán realizándose incrementalmente.


## 4.6 Respaldo y acciones destructivas

Toda operación destructiva deberá:
- resolver objetivos mediante identificadores explícitos;
- evitar destinos inferidos o comandos amplios;
- diferenciar emuladores y proyectos remotos;
- registrar el estado previo;
- decidir expresamente si corresponde un respaldo;
- obtener aprobación inmediatamente antes de ejecutar;
- registrar el resultado;
- comprobar el alcance posterior.
El rollback del código y la recuperación de datos son mecanismos diferentes.


## 4.7 Evolución por caso de uso y fuente de verdad

La transición se organizará por caso de uso y fuente de verdad, no por refactorizaciones horizontales
abstractas.
Por ejemplo:
- al migrar Usuario se encapsularán sus operaciones;
- al migrar Membresía se adaptarán los consumidores de pertenencia;
- al crear Pago se retirarán campos económicos embebidos;
- al corregir CU-075 se retirará la transacción Partido-Torneo compartida;
- al estabilizar una fuente original se adaptarán sus proyecciones derivadas.


## 4.8 Encapsulación progresiva

Los contratos, Servicios de Aplicación, Repositorios y adaptadores se incorporarán junto con los flujos
que los necesiten.
La encapsulación no deberá convertirse en una etapa global separada, una capa genérica para
cualquier colección, un repositorio universal, una abstracción sin consumidor real ni una excusa para
reestructurar todo el repositorio antes de entregar un flujo verificable.
Cuando un flujo sea migrado, su Presentación deberá dejar de modificar directamente la persistencia.


## 4.9 Pruebas antes de modificar ownership

Ningún cambio de ownership o fuente de verdad deberá realizarse sin pruebas mínimas del
comportamiento que debe conservarse y del comportamiento objetivo.
Las pruebas de caracterización no deberán legitimar autopromoción, exposición indebida, ownership
contradictorio, transacciones globales prohibidas ni datos derivados actuando como autoridad.
La cobertura requerida dependerá del riesgo. No se exigirá cobertura total antes de comenzar.


## 4.10 Retiro junto con cada migración

Toda migración deberá definir el retiro de la estructura anterior como parte del mismo incremento.
Una estructura podrá retirarse cuando:
- no tenga escritores necesarios;


- no tenga lectores necesarios;
- su reemplazo esté verificado;
- las reglas y contratos nuevos estén activos;
- las pruebas correspondientes aprueben;
- no represente una fuente de verdad vigente.
Podrá existir una revisión final de residuos, pero no una etapa posterior destinada a realizar toda la
encapsulación o todos los retiros acumulados.


## 4.11 Compatibilidad limitada a necesidades reales

La compatibilidad entre versiones se incorporará únicamente cuando sea necesaria para mantener
operativo el desarrollo incremental, coordinar frontend, Functions y reglas, conservar activos durante
la sustitución de un flujo o habilitar rollback de código dentro de un incremento.
No se mantendrá compatibilidad indefinida con modelos sin usuarios activos ni datos relevantes.


## 4.12 Prohibición de migración big bang

La posibilidad de reinicializar Firestore no autoriza reemplazar todo el sistema en una sola operación.
Deberán mantenerse incrementos pequeños, pruebas por flujo, commits recuperables, puntos de
integración explícitos, criterios de entrada y salida, retiro controlado y verificación antes de continuar.
La reinicialización simplifica la persistencia inicial, no la complejidad lógica del dominio.


## 4.13 Anti-sobreingeniería

Antes de introducir una abstracción, etapa, servicio o mecanismo técnico deberá comprobarse que:
  1. reduce un riesgo identificado;
  2. protege una fuente de verdad;
  3. permite verificar un incremento;
  4. evita una contradicción de ownership;
  5. resuelve una dependencia real;
  6. es necesaria antes de implementar.
No deberán introducirse por anticipación microservicios, Sagas, Process Managers, mensajería
distribuida, Event Sourcing, repositorios genéricos, sincronización bidireccional, infraestructura de
escala no demostrada ni nuevos Agregados o Bounded Contexts.


## 4.14 Separación entre autorización y habilitación comercial

SPORTEXA deberá preservar:
     autorización funcional != habilitación comercial != validez de dominio.
La autorización funcional determina si el actor puede solicitar una operación sobre un recurso
concreto.
La habilitación comercial determina si la Suscripción permite la capacidad o alcance solicitado.
La validez de dominio determina si la operación respeta las invariantes y estado del recurso.
Los planes superiores podrán habilitar mayores capacidades o límites comerciales relacionados con la
creación y utilización de recursos. La autorización para administrar cada recurso deportivo continuará
determinada por ownership, Membresía y permisos contextuales.
Ningún Plan podrá convertir a un Usuario en administrador de un Grupo ajeno, sustituir Membresía,
otorgar roles deportivos, conceder permisos contextuales ni modificar directamente recursos
deportivos.


# 5. Gobierno, trazabilidad y criterios comunes de los incrementos

## 5.1 Propósito

Este capítulo define cómo se aprueba, implementa, verifica y cierra cada incremento del plan.
Su objetivo es evitar:
- programar casos de uso ambiguos;
- diseñar persistencia sin considerar consultas y seguridad;
- modificar backend sin adaptar frontend;
- introducir reglas funcionales durante la codificación;
- cerrar trabajo sin retirar la estructura anterior;
- acumular refactorizaciones horizontales;
- declarar completada una etapa sin evidencia.


## 5.2 Unidad de planificación

La unidad normal de planificación será un caso de uso, un conjunto pequeño de casos relacionados
o una corrección técnica acotada necesaria para habilitarlos.
No deberá agruparse en un mismo incremento una cantidad de casos que impida identificar la fuente
de verdad, probar sus efectos, establecer rollback, verificar el frontend, retirar la estructura anterior
o comprender su unidad de consistencia.


## 5.3 Jerarquía de decisiones

Cada incremento respetará esta jerarquía:
  1. Documentos 1-4;
  2. decisiones aprobadas del Documento 5;
  3. caso de uso y reglas funcionales aplicables;
  4. Ficha de Incremento Implementable;
  5. decisiones técnicas locales;
  6. preferencias de implementación.
Una decisión de nivel inferior no podrá contradecir una superior.


## 5.4 Roles conceptuales


| Rol conceptual | Responsabilidad |
|---|---|
| Responsable de producto | Resolver comportamiento funcional y prioridades |
| Responsable arquitectónico | Verificar ownership, límites, contratos y trazabilidad |
| Responsable técnico | Diseñar e implementar el incremento |
| Responsable de seguridad | Revisar autorización, reglas y exposición |
| Responsable de pruebas | Definir y verificar evidencias |
| Responsable operativo | Verificar ambientes, despliegue y recuperación |


Una misma persona podrá ejercer varios roles. La separación expresa responsabilidades, no una
exigencia de equipo.


## 5.5 Estados de un incremento

Cada incremento atravesará:
### 1. Propuesto: alcance inicial identificado.

### 2. En definición: ficha incompleta.

### 3. Bloqueado funcionalmente: falta una decisión del producto o dominio.

### 4. Listo para implementar: ficha completa y revisada.

### 5. En implementación: cambios en curso.

### 6. Implementado: código completo, pendiente de verificación final.

### 7. Verificado: pruebas y evidencias aprobadas.

### 8. Cerrado: estructuras anteriores retiradas y trazabilidad actualizada.


No deberá iniciarse programación sustantiva mientras la ficha permanezca En definición o Bloqueada
funcionalmente.


## 5.6 Criterios comunes de entrada

Antes de implementar un incremento deberá existir:
- identificación de casos de uso;
- comportamiento funcional suficiente;
- fuente de verdad objetivo;
- Agregado propietario;
- actores y autorización;
- dependencias satisfechas;
- contratos necesarios;
- diseño físico mínimo;
- estrategia de frontend;
- plan de pruebas;
- checkpoint;
- criterio de rollback;
- estructura anterior a retirar;
- evidencia esperada.
Los campos no aplicables deberán marcarse como NO APLICA con justificación. No deberán dejarse
vacíos.


## 5.7 Tratamiento de decisiones faltantes

Una decisión será bloqueante cuando su ausencia impida determinar quién puede ejecutar el caso
de uso, cuándo resulta válido, qué estado modifica, qué Agregado es responsable, qué ocurre ante
un error relevante, qué resultado debe observar el usuario o qué postcondición debe garantizarse.
No serán bloqueantes, salvo que afecten directamente el comportamiento, los nombres de
colecciones, organización de carpetas, nombres internos de clases, herramienta de validación,
índice concreto, diseño visual fino, optimización prematura o mecanismo físico entre alternativas
equivalentes.
Cuando falte una regla funcional, la ficha deberá:
  1. describir el punto exacto;
  2. enumerar alternativas reales;
  3. explicar el efecto de cada alternativa;
  4. solicitar decisión;
  5. impedir que el programador invente la respuesta.


## 5.8 Criterios comunes de salida

Un incremento sólo podrá cerrarse cuando:
- el comportamiento funcional esté implementado;
- frontend, Functions y reglas sean compatibles;
- las pruebas exigidas aprueben;
- la fuente de verdad sea única;
- no existan escritores anteriores necesarios;
- no existan lectores anteriores necesarios;
- la estructura sustituida haya sido retirada o justificada;
- el rollback o checkpoint haya sido comprobado;
- la evidencia se encuentre registrada;
- la matriz de trazabilidad haya sido actualizada.


## 5.9 Gate obligatorio de seguridad de Etapa 0

La Etapa 0 sólo podrá cerrarse cuando las correcciones de TECH-GAP-01 y TECH-GAP-02 estén:
- implementadas en código;


- incluidas en control de versiones;
- verificadas mediante emuladores o pruebas equivalentes;
- acompañadas por casos positivos y negativos;
- revisadas contra la política de visibilidad aprobada;
- reproducibles desde la línea base documentada.
El despliegue remoto podrá quedar pendiente hasta la futura habilitación de la plataforma.
La Etapa 1 no podrá comenzar si las correcciones permanecen únicamente diseñadas, documentadas,
propuestas, pendientes de codificación o pendientes de pruebas.


## 5.10 Trazabilidad mínima


| Elemento | Pregunta de trazabilidad |
|---|---|
| Documento normativo | ¿Qué decisión de los Documentos 1-4 implementa? |
| Caso de uso | ¿Qué comportamiento funcional entrega? |
| Actor | ¿Quién lo inicia o recibe su resultado? |
| Servicio de Aplicación | ¿Quién coordina la operación? |
| Agregado | ¿Qué fuente original modifica? |
| Contrato | ¿Cómo colaboran los módulos? |
| Persistencia | ¿Cómo se representa físicamente? |
| Seguridad | ¿Quién puede acceder o modificar? |
| Frontend | ¿Cómo se solicita y comunica el resultado? |
| Pruebas | ¿Cómo se demuestra el comportamiento? |
| Retiro | ¿Qué parte del modelo anterior deja de utilizarse? |
| Evidencia | ¿Qué demuestra que el incremento está cerrado? |


## 5.11 Evidencias aceptables

Las evidencias podrán incluir pruebas automatizadas, resultados de emuladores, capturas o registros
de flujos, matrices de reglas, typecheck, lint comparado con baseline, logs controlados, evidencia
de ausencia de lectores o escritores, diff versionado, revisión de contratos, prueba de rollback y
verificación visual del frontend.
La evidencia deberá corresponder al criterio que pretende demostrar. Un typecheck exitoso no
demuestra una regla de autorización, y una captura de pantalla no demuestra una invariante de
dominio.


## 5.12 Checkpoints y rollback

Cada incremento deberá comenzar desde un commit conocido.
Antes de integrar cambios deberá existir:
- rama o checkpoint identificable;
- estado de pruebas inicial;
- alcance del cambio;
- forma de volver al checkpoint;
- tratamiento de datos creados durante pruebas;
- distinción entre rollback de código y recuperación de datos.
Debido a la inexistencia de usuarios activos, el rollback no requerirá mantener dos modelos
productivos funcionando simultáneamente.


## 5.13 Paralelización

Dos incrementos podrán avanzar en paralelo cuando:
- no modifiquen la misma fuente de verdad;
- sus contratos sean estables;
- sus dependencias obligatorias estén satisfechas;
- posean pruebas independientes;
- tengan un punto de integración definido;
- no generen doble autoridad temporal.
La numeración de etapas no deberá utilizarse para imponer una cascada rígida.


## 5.14 Control de alcance

Durante la preparación de un incremento no deberán agregarse tareas sin comprobar que reducen
un riesgo real, son necesarias para el caso de uso, protegen una fuente de verdad, permiten verificar
progreso, evitan una contradicción o son necesarias antes de programar.
Las optimizaciones, limpiezas o abstracciones no necesarias deberán registrarse como deuda o
trabajo posterior.


## 5.15 Gobierno de cambios normativos

Si durante la implementación se detecta una contradicción real en los Documentos 1-4:
- se detendrá únicamente el incremento afectado;
- se documentará el conflicto;
- no se modificará silenciosamente el modelo;
- se abrirá una decisión arquitectónica separada;
- el resto de los incrementos no afectados podrá continuar.
Una decisión de UI, Firestore o estructura de carpetas no constituye por sí misma una modificación
arquitectónica.


## 5.16 Ficha de Incremento Implementable

La ficha deberá completarse antes de programar cada caso de uso o conjunto pequeño de casos
relacionados.

### Estado de la ficha


- Estado: Propuesto / En definición / Bloqueado funcionalmente / Listo para implementar / En
    implementación / Implementado / Verificado / Cerrado
- Responsable:
- Fecha:
- Rama o checkpoint de partida:
- Etapa del roadmap:

### 1. Identificación


- ID del incremento:
- Nombre:
- Casos de uso incluidos:
- Casos de uso expresamente excluidos:
- Documentos y secciones normativas relacionadas:
- Brechas técnicas atendidas:

### 2. Objetivo funcional


Describir problema resuelto, resultado esperado, valor para el actor y razón por la cual estos casos
se agrupan. No describir todavía la solución física.

### 3. Actores


| Actor | Participación | Contexto | Resultado esperado |
|---|---|---|---|


Distinguir actor principal, actores secundarios, Sistema y servicios externos cuando correspondan.


### 4. Precondiciones


Enumerar:
- identidad necesaria;
- estado previo del recurso;
- relaciones contextuales;
- autorización;
- habilitación comercial cuando corresponda;
- datos mínimos requeridos;
- dependencias con otros módulos.
Si una precondición no se encuentra aprobada, registrar decisión faltante, alternativas, impacto y
condición que bloquea la implementación.

### 5. Flujo principal


Describir paso a paso:
 1. acción del actor;
 2. validaciones previas;
 3. autorización funcional;
 4. habilitación comercial cuando corresponda;
 5. recuperación de referencias;
 6. modificación del Agregado;
 7. persistencia;
 8. efectos posteriores;
 9. respuesta;
10. actualización del frontend.
El flujo no deberá expresar detalles internos de Firestore salvo cuando sean necesarios para
comprender una restricción técnica.

### 6. Flujos alternativos y errores


| Condición | Respuesta funcional | Estado resultante | Feedback al actor | ¿Permite reintento? |
|---|---|---|---|---|


Incluir cuando corresponda actor no autenticado, actor no autorizado, capacidad comercial no
habilitada, recurso inexistente, estado incompatible, validación fallida, conflicto de concurrencia,
dependencia no disponible, persistencia fallida, efecto posterior pendiente y reintento idempotente.

### 7. Postcondiciones y criterios de aceptación


### Postcondiciones

- estado original modificado;
- estados que permanecen sin cambios;
- información derivada pendiente o actualizada;
- eventos o efectos producidos;
- estructuras anteriores que dejan de ser autoridad.

Criterios de aceptación Utilizar condiciones observables y verificables en formato Dado / Cuando
/ Entonces. No aceptar expresiones imprecisas como “funciona correctamente”.

### 8. Frontend


### Pantallas afectadas

- pantalla nueva;
- pantalla modificada;
- pantalla retirada;
- rutas implicadas.


### Acciones

- botones;
- formularios;
- confirmaciones;
- acciones disponibles según estado y autorización.

### Estados visuales

- inicial;
- cargando;
- éxito;
- vacío;
- error;
- no autorizado;
- límite comercial;
- operación pendiente;
- recuperación o reintento.

Feedback Definir mensajes necesarios, diferencias entre errores, actualización optimista o
confirmada, navegación posterior, accesibilidad mínima y comportamiento responsive cuando
corresponda.
El frontend deberá implementarse dentro del mismo incremento. No deberá postergarse como fase
posterior al backend.

### 9. Servicio de Aplicación responsable


- Módulo propietario:
- Servicio de Aplicación:
- Operación coordinada:
- Autorizaciones aplicadas:
- Habilitación comercial:
- Contratos consumidos:
- Repositorio utilizado:
- Respuesta producida:
Verificar que el Servicio de Aplicación coordine y no implemente invariantes propias del Agregado.

### 10. Agregados y reglas


| Agregado | Tipo de participación | Operación sobre Aggregate Root | Invariantes aplicadas | ¿Se modifica? |
|---|---|---|---|---|


Para cada referencia externa indicar por qué permanece fuera del Agregado. No ampliar Agregados
para simplificar consultas o transacciones.

### 11. Consultas y contratos públicos


| Proveedor | Consumidor | Capacidad pública | Información mínima | Errores |
|---|---|---|---|---|


Distinguir contrato modificador, contrato de consulta, modelo de lectura y evento cuando
corresponda. Ningún contrato deberá exponer documentos Firestore ni Aggregate Roots ajenos.

### 12. DTO de entrada y salida

### DTO de entrada


| Campo | Tipo | Obligatorio | Validación | Origen |
|---|---|---|---|---|


### DTO de salida


| Campo | Tipo | Semántica | Consumidor |
|---|---|---|---|


### Errores contractuales


| Código o categoría | Significado | Respuesta del frontend |
|---|---|---|


Los DTO deberán responder al caso de uso, no reproducir automáticamente documentos persistentes.

### 13. Diseño físico Firestore

### 13.1 Colecciones y documentos


| Colección o ruta | Finalidad | Autoridad o proyección | Escritores | Lectores |
|---|---|---|---|---|


### 13.2 Campos


| Campo | Tipo | Obligatorio | Propietario conceptual | Original/derivado | Regla |
|---|---|---|---|---|---|


### 13.3 Referencias


| Referencia | Destino | Motivo | Validación | ¿Forma parte del Agregado? |
|---|---|---|---|---|


### 13.4 Datos originales

Identificar dato, propietario, escritor autorizado, momento de confirmación y criterio de
consistencia.

### 13.5 Proyecciones o datos derivados

Identificar fuente original, finalidad, mecanismo de actualización, tolerancia a desactualización,
posibilidad de reconstrucción y comportamiento ante fallo.

### 13.6 Índices


| Consulta | Campos | Orden | Índice necesario | Justificación |
|---|---|---|---|---|


### Reglas de diseño físico

- Los campos Firestore no se deducen automáticamente de los Agregados.
- El Agregado determina ownership, invariantes y unidad de consistencia.
- Firestore se diseña también a partir de casos de uso, consultas, contratos, seguridad y
    proyecciones.
- No deberán diseñarse colecciones que no sean necesarias para el incremento.
- Una colección no crea un Agregado.
- Una denormalización no crea una fuente de verdad adicional.


### 14. Seguridad y autorización


| Operación | Visitante | Usuario | Owner | Administrador | Integrante | Sistema |
|---|---|---|---|---|---|---|


Documentar autenticación, autorización funcional, habilitación comercial, validez de dominio,
publicación explícita, campos privados, reglas Firestore, validación backend y protección ante datos
controlados por el cliente.
Incluir pruebas positivas y negativas.

### 15. Repositorios y adaptadores


| Componente | Capa | Contrato | Implementación | Agregado o consulta |
|---|---|---|---|---|


Comprobar un Repositorio por Agregado cuando corresponda, ausencia de Repositorio genérico,
ausencia de acceso a Repositorios internos ajenos, aislamiento de Firebase y diferenciación entre
modelos de lectura y Repositorios de Agregado.

### 16. Transacción y unidad de consistencia


- Aggregate Root modificado:
- Límite transaccional:
- Datos confirmados conjuntamente:
- Validaciones externas previas:
- Concurrencia:
- Idempotencia:
- Operaciones posteriores separadas:
Si intervienen varios Agregados, especificar orden, unidades de trabajo independientes, estado ante
fallo parcial, recuperación y por qué no se crea una transacción global.

### 17. Eventos y efectos posteriores


Completar sólo cuando corresponda.

| Hecho o efecto | Productor | Consumidor | Obligatorio | Recuperable | Idempotente |
|---|---|---|---|---|---|


Si no se requieren eventos, indicar NO APLICA. No introducir eventos por uniformidad ni para sustituir
una llamada directa suficiente.

### 18. Plan de pruebas


| Nivel | Casos mínimos | Herramienta o entorno | Evidencia |
|---|---|---|---|
| Dominio | Invariantes y transiciones | | |
| Aplicación | Coordinación y errores | | |
| Contrato | Entrada, salida y compatibilidad | | |
| Integración | Repositorio, adaptadores y módulos | | |
| Reglas | Permitidos y denegados | Emuladores o equivalente | |
| Frontend | Acciones, estados y feedback | | |
| Arquitectura | Límites y dependencias | | |
| Recuperación | Fallos, reintentos y rollback | | |


### 19. Componentes actuales reutilizados


| Componente | Reutilización | Adaptación requerida | Riesgo |
|---|---|---|---|


No confundir reutilización con conservación sin cambios.

### 20. Estructuras anteriores retiradas


| Estructura | Lectores anteriores | Escritores anteriores | Reemplazo | Evidencia de retiro |
|---|---|---|---|---|


Si una estructura permanece temporalmente, justificar, indicar autoridad, prohibir nuevos escritores
cuando corresponda y establecer condición concreta de retiro.

### 21. Checkpoint y rollback


- Commit inicial:
- Rama:
- Estado de pruebas inicial:
- Checkpoint intermedio:
- Rollback de código:
- Tratamiento de datos de prueba:
- Condición para interrumpir:
- Condición para reanudar:
No utilizar doble escritura como rollback predeterminado.

### 22. Evidencia de cierre


El incremento deberá adjuntar:
- commits;
- pruebas aprobadas;
- resultado de emuladores;
- baseline de calidad;
- contratos finales;
- reglas verificadas;
- evidencia del frontend;
- evidencia de retiro;
- matriz de trazabilidad actualizada;
- deuda aceptada;
- resultado del rollback o procedimiento verificado.

### Declaración final

- Estado final: Verificado / Cerrado
- Criterios incumplidos:
- Deuda aceptada:
- Responsable de aprobación:
- Fecha de cierre:


## 5.17 Uso de la Ficha de Incremento Implementable

La ficha funciona como puente entre arquitectura y código.
El procedimiento será:
  1. seleccionar un caso de uso o grupo pequeño relacionado;
  2. completar comportamiento, actores, precondiciones, flujos y postcondiciones;
  3. detectar decisiones funcionales faltantes;
  4. identificar Agregado, fuente de verdad y contratos;
  5. diseñar el incremento completo: backend, Firestore, reglas, frontend y pruebas;


 6. revisar la ficha;
  7. marcarla como Listo para implementar;

 8. programar únicamente el alcance aprobado;
 9. adjuntar evidencias;
10. retirar la estructura sustituida;
11. cerrar el incremento.
La ficha no exige que todo quede decidido en los Documentos 1-4. Obliga a decidir lo necesario justo
antes de implementar, sin confundir decisiones físicas con decisiones del dominio.


## 5.18 Política de actualización del Documento 5

Documento 5 se actualizará al cerrar una etapa o cuando cambie una decisión de nivel plan que afecte
alcance, dependencias, secuencia, criterios de entrada o salida, ownership o asignación de brechas.

La actualización por cierre de etapa deberá registrar únicamente:

- estado de la etapa;
- incrementos cerrados mediante referencia resumida;
- matriz consolidada de criterios de salida;
- brechas tratadas y residuos asignados;
- decisiones de roadmap o dependencias que hayan cambiado;
- siguiente etapa o incremento habilitado.

No se incorporarán por cada commit ni se duplicarán DTO, contratos completos, inventarios de archivos,
resultados detallados de pruebas, pasos de UAT o diffs de implementación. Esa evidencia permanecerá en
las Fichas de Incremento Implementable, informes y cierres correspondientes.

Una actualización extraordinaria entre cierres sólo procederá cuando exista una modificación real del
plan. Las correcciones internas que no alteren el roadmap continuarán registrándose exclusivamente en
el incremento propietario.


# 6. Etapa 0 - Estabilización, conocimiento y red de seguridad

## 6.1 Propósito

La Etapa 0 establece las condiciones mínimas para modificar SPORTEXA sin ampliar vulnerabilidades,
operar sobre el ambiente equivocado, perder activos reutilizables o avanzar sin capacidad de
detectar regresiones.
No tiene como propósito implementar toda la arquitectura objetivo.
La Etapa 0 deberá producir:
- una línea base reproducible;
- contención efectiva de los riesgos críticos de seguridad;
- confirmación del proyecto y los ambientes;
- verificación de que los datos pueden descartarse;
- decisión sobre respaldo;
- preparación de una reinicialización segura;
- pruebas mínimas de caracterización;
- baseline de calidad;
- reglas operativas para la implementación incremental.


## 6.2 Alcance

La Etapa 0 comprende repositorio, frontend, Firebase Functions, Firebase Authentication, Firestore,
reglas, emuladores, configuración por ambiente, comandos de verificación, pruebas mínimas y
preparación de operaciones destructivas.
No comprende ejecución de la reinicialización, eliminación de cuentas, despliegue remoto obligatorio
de reglas, migración de dominio, implementación de capacidades nuevas, limpieza completa del lint,
cobertura total ni reorganización general del repositorio.


## 6.3 0.A - Línea base reproducible

### Objetivo


Establecer un estado técnico conocido desde el cual puedan compararse todos los incrementos
posteriores.

### Actividades


- registrar rama y commit inicial;
- registrar versiones de Node.js, npm y dependencias relevantes;
- documentar instalación y ejecución;
- comprobar frontend, Functions y emuladores;
- identificar configuración por ambiente;
- registrar comandos de typecheck, lint y sintaxis;
- identificar scripts de migración, backfill, seed o limpieza;
- impedir que scripts destructivos se ejecuten por defecto;
- registrar limitaciones de cada verificación;
- evitar lectura o exposición innecesaria de secretos.


### Entregables


- ficha de línea base;
- guía de instalación y ejecución;
- matriz de ambientes;
- inventario de comandos;
- inventario de scripts sensibles;
- registro de resultados técnicos iniciales.

### Criterios de salida


- el sistema puede ejecutarse de manera reproducible o sus bloqueos están documentados;
- los emuladores necesarios pueden iniciarse;
- los comandos técnicos poseen resultados esperados;
- el estado Git inicial es conocido;
- ningún secreto fue incorporado a documentación o pruebas;
- los scripts destructivos están identificados.


## 6.4 0.B - Contención de seguridad

### Objetivo


Contener TECH-GAP-01 y TECH-GAP-02 antes de habilitar nuevamente la plataforma y antes de iniciar
la Etapa 1.

### Política mínima de visibilidad


- privado por defecto;
- publicación explícita para recursos públicos;
- acceso contextual para información deportiva restringida;
- acceso del Usuario a su propia identidad y relación comercial;
- ausencia de permisos derivados exclusivamente del Plan.

### Actividades


- comparar reglas versionadas con reglas desplegadas;
- localizar todos los caminos de autopromoción;
- retirar updateUserRole como mecanismo disponible para el cliente;
- impedir que onboarding acepte o determine administración global;
- identificar consumidores del rol global;
- definir reglas mínimas para Visitante, Usuario, Owner, administrador e integrante;
- implementar las correcciones en el repositorio;
- agregar pruebas positivas y negativas mediante emuladores o equivalentes;
- verificar accesos mediante SDK directo y Functions;
- versionar código y pruebas;
- preparar despliegue remoto y rollback;
- registrar permisos finos que permanezcan abiertos.

### Criterios de salida


- ningún cliente puede autoconcederse administración;
- la autenticación no concede acceso general;
- correo, pagos, observaciones técnicas, permisos e información interna quedan privados por
    defecto;
- la información pública requiere una condición explícita de publicación;
- los accesos deportivos dependen de ownership, Membresía o permisos contextuales;
- las correcciones están implementadas y versionadas;
- las reglas poseen pruebas reproducibles;
- los casos positivos y negativos aprueban en emuladores o pruebas equivalentes.
El despliegue remoto podrá coordinarse con la futura habilitación de la plataforma. La implementación,
versionado y verificación local no podrán diferirse más allá de la Etapa 0.


## 6.5 0.C - Verificación y descarte controlado de datos

### Objetivo


Confirmar que datos y cuentas existentes pueden descartarse y preparar una eventual limpieza sin
afectar el ambiente equivocado.

### Alcance del perfilado


El análisis se limitará a:
- identificar proyectos y ambientes;
- distinguir emuladores de proyectos remotos;
- verificar ausencia de usuarios activos;
- verificar ausencia de información relevante;
- registrar colecciones y estructuras existentes como evidencia;
- identificar cuentas de Firebase Authentication;
- decidir si corresponde un export preventivo;
- preparar el alcance exacto de la reinicialización.
No se realizará reconciliación de pagos, mapeo detallado de users, migración de Membresías,
reconstrucción de Temporadas, backfill, clasificación exhaustiva de variantes sin valor, doble
escritura ni conservación de compatibilidad legada.

### Salvaguardas obligatorias


Antes de cualquier eliminación deberán completarse, en orden:
 1. resolver el identificador exacto del proyecto Firebase;
 2. distinguir inequívocamente emuladores, desarrollo y cualquier proyecto remoto;
 3. confirmar que no existen usuarios activos;
 4. confirmar que Firestore no contiene información relevante;
 5. decidir expresamente si se realizará un export preventivo;
 6. verificar el alcance exacto de la eliminación;
 7. obtener aprobación explícita inmediatamente antes de ejecutar;
 8. registrar el resultado de la operación;
 9. verificar que no se afectaron ambientes ajenos;
10. evaluar Firebase Authentication de forma independiente.
La aprobación documental de la estrategia no equivale a la aprobación ejecutiva de la eliminación.

### Firestore y Authentication


Firestore y Firebase Authentication constituyen recursos distintos.
Por lo tanto:
- confirmar el descarte de Firestore no autoriza eliminar cuentas;
- confirmar el descarte de cuentas no autoriza borrar Firestore;
- cada operación deberá tener alcance, verificación y aprobación propios;
- un respaldo de Firestore no constituye un respaldo de Authentication;
- deberán registrarse por separado los resultados de cada limpieza.

### Entregables


- inventario de proyectos y ambientes;
- evidencia de ausencia de usuarios activos;
- resumen de colecciones;
- decisión de respaldo;
- inventario de cuentas de Authentication;
- checklist destructivo;
- procedimiento de reinicialización;
- procedimiento de verificación posterior.


### Criterios de salida


- el ambiente objetivo está inequívocamente identificado;
- la ausencia de datos relevantes fue verificada nuevamente;
- las cuentas de Authentication fueron evaluadas separadamente;
- el respaldo fue realizado o descartado mediante decisión explícita;
- la reinicialización puede ejecutarse con alcance controlado;
- todavía no se eliminó ningún dato como parte de la redacción documental.


## 6.6 0.D - Pruebas de caracterización

### Objetivo


Conservar el comportamiento útil de los activos reutilizables y detectar regresiones durante la
transición.

### Flujos prioritarios


- autenticación;
- onboarding;
- Grupos;
- partidos sociales;
- Torneos;
- inscripciones;
- fixture;
- resultados;
- pagos;
- reglas Firestore.

### Actividades


- preparar datos sintéticos para emuladores;
- identificar entradas, resultados y efectos relevantes;
- clasificar comportamientos como correctos, tolerados o contradictorios;
- crear pruebas mínimas de callables;
- crear pruebas de reglas;
- caracterizar el núcleo de Torneos;
- evitar assertions que congelen defectos de seguridad u ownership;
- definir cobertura mínima antes de cada incremento.

### Criterios de salida


- los flujos que serán modificados primero poseen protección mínima;
- existen casos positivos y negativos de autorización;
- las pruebas se ejecutan sin escribir sobre proyectos remotos;
- los defectos conocidos están diferenciados del comportamiento que debe conservarse;
- no se exige cobertura total.


## 6.7 0.E - Baseline de calidad

### Objetivo


Crear una señal que permita detectar nueva deuda o regresiones sin convertir la limpieza histórica
en requisito absoluto.

### Actividades


- registrar el estado actual de lint;
- clasificar errores funcionales, de tipado, históricos y editoriales;
- verificar typecheck desde un estado controlado;
- mantener comprobación de sintaxis del backend;
- establecer política de no incrementar deuda;


- exigir mayor limpieza sobre archivos modificados cuando sea razonable;
- registrar excepciones temporales;
- evaluar un pipeline mínimo sin convertirlo en condición previa desproporcionada.

### Criterios de salida


- los resultados actuales son reproducibles;
- los errores nuevos pueden distinguirse de los anteriores;
- las fallas funcionales no quedan ocultas como deuda editorial;
- no se exige lint en cero;
- no se exige CI completo para iniciar la Etapa 1.


## 6.8 0.F - Decisiones operativas de transición

### Objetivo


Establecer las reglas comunes de ejecución de todos los incrementos posteriores.

### Decisiones operativas


Cada incremento deberá declarar:
- caso de uso afectado;
- fuente de verdad resultante;
- Agregado propietario;
- contratos públicos involucrados;
- accesos directos que serán retirados;
- pruebas exigidas;
- criterio de compatibilidad temporal;
- checkpoint de código;
- criterio de rollback;
- criterio de retiro;
- evidencia de cierre.
La estrategia predeterminada será:
- utilizar emuladores;
- desarrollar incrementalmente;
- coordinar frontend, Functions y reglas;
- reinicializar datos cuando esté autorizado;
- evitar doble escritura;
- mantener una sola fuente de verdad;
- retirar estructuras sustituidas junto con cada flujo;
- conservar checkpoints recuperables.

### Criterios de salida


- existe una plantilla común para los incrementos;
- la primera transición posee entrada, salida y verificaciones definidas;
- las acciones destructivas están separadas del desarrollo ordinario;
- no se diseñó coexistencia compleja sin necesidad;
- las decisiones físicas abiertas están correctamente diferidas.


## 6.9 Salida consolidada de la Etapa 0

La Etapa 0 se considerará finalizada cuando:
- el entorno sea reproducible;
- los riesgos críticos TECH-GAP-01 y TECH-GAP-02 estén corregidos en código;
- las correcciones de seguridad estén versionadas;
- sus pruebas positivas y negativas aprueben en emuladores o equivalentes;
- el proyecto Firebase objetivo esté identificado;
- la ausencia de usuarios activos y datos relevantes haya sido confirmada;


- Firestore y Authentication hayan sido evaluados separadamente;
- exista una decisión sobre respaldo;
- cualquier reinicialización tenga procedimiento y aprobación separados;
- existan pruebas mínimas de caracterización;
- exista baseline de calidad;
- la primera transición posea criterios de entrada, salida y evidencia;
- no se haya introducido una migración productiva innecesaria.
La Etapa 0 no exige desplegar remotamente las correcciones de seguridad antes de su cierre, ejecutar
la limpieza, implementar Usuario o Persona, corregir todo el lint, alcanzar cobertura total, reorganizar
todo el repositorio, implementar CI completo, diseñar todas las colecciones futuras, cerrar todos los
permisos finos ni incorporar capacidades nuevas.
La Etapa 1 no podrá comenzar mientras las correcciones de seguridad permanezcan únicamente
diseñadas o pendientes de verificación.


# 7. Roadmap revisado y mapa consolidado de etapas

Las etapas representan conjuntos de trabajo con dependencias verificables. Su numeración ordena
el plan, pero no obliga a ejecutarlas en una cascada rígida ni a publicarlas como releases separados.

## 7.1 Mapa general

| Etapa | Núcleo | Estado | Dependencia obligatoria principal | Resultado verificable |
|---|---|---|---|---|
| 0 | Estabilización y red de seguridad | `CERRADA` | Arquitectura congelada y repositorio auditado | Seguridad implementada y probada, entorno reproducible y reinicialización preparada |
| 1 | Usuario, Persona y autorización | `CERRADA` | Cierre de Etapa 0 | Identidad separada y autorización contextual inicial |
| 2 | Grupo, Membresía, Solicitud y Temporada | `CERRADA CON RIESGO RESIDUAL ACEPTADO` | Persona y actor identificables | Fuentes de verdad organizativas separadas |
| 3 | Pago deportivo | `ALCANCE FUNCIONAL Y TÉCNICO LOCAL COMPLETO; HABILITACIÓN PRODUCTIVA PENDIENTE; ETAPA ABIERTA` | Referencias estables a recursos y participantes | Pago independiente y campos embebidos retirados |
| IUX | Interetapa UX móvil | `IUX-01, IUX-03, IUX-04, IUX-05, IUX-06A E IUX-06B CERRADOS TÉCNICAMENTE EN LOCAL; IUX-02A/B INTEGRADOS TÉCNICAMENTE EN LOCAL; IUX-02 ABIERTO SIN HABILITACIÓN PRODUCTIVA` | Preservar contratos, autorizaciones y gates E3; no habilita E4 | Superficies mobile-first por incrementos acotados, sin renumeración |
| 4 | Partido-Torneo y CU-075 | `ROADMAP` | Modelo de Partido, contratos y pruebas | Resultado original y estado competitivo separados |
| 5 | Estadísticas, Rendimiento, Actividad y recuperación | `ROADMAP` | Cada fuente original correspondiente | Proyecciones reconstruibles y procesos recuperables |
| 6 | Comercial | `ROADMAP` | Usuario estable y consultas deportivas públicas | Capacidades y límites sin otorgar permisos deportivos |
| 7 | Entrenamiento y Seguimiento Deportivo | `ROADMAP` | Grupo, Temporada, Persona y Membresía | Entrenamiento y Observación Técnica separados |
| 8 | Club | `ROADMAP` | Grupo, autorización y habilitación cuando aplique | Club agrupa sin absorber Grupos |
| 9 | Cierre de transición | `ROADMAP` | Etapas incluidas en el alcance | Ausencia de doble autoridad y readiness operativo |


## 7.2 Etapa 0 - Estabilización, seguridad y preparación

- Estado: `CERRADA`.
- Cierre consolidado: `docs/implementacion/etapa-0/E0-10-cierre-consolidado-etapa-0.md`.
- Objetivo: establecer línea base, corregir seguridad, confirmar ambientes y preparar
    reinicialización.
- Fuentes afectadas: fuentes técnicas actuales; no se crea dominio nuevo.
- Dependencias: repositorio, acceso a configuración y distinción entre emuladores y proyectos
    remotos.
- Activos: emuladores, configuración Firebase, frontend, Functions, reglas, callables y auditoría.
- Brechas: TECH-GAP-01, 02, 11, 12 y preparación frente a 14.
- Entrada: proyecto y repositorio identificados.
- Salida: seguridad implementada, versionada y probada; datos verificados; baseline disponible.
- Evidencia: commits, pruebas, resultados de emuladores, matriz de reglas y checklist
    destructivo.

El cierre consolidado verificó TECH-GAP-01 y TECH-GAP-02 corregidos, pruebas positivas y negativas,
baseline de calidad, emuladores reproducibles, proyecto remoto reinicializado y barrera `deny-all`.
El desarrollo posterior continúa exclusivamente mediante emuladores y datos sintéticos; el cierre no
autoriza restaurar reglas remotas ni desplegar.


## 7.3 Etapa 1 - Usuario, Persona y autorización contextual

- Estado: `CERRADA`.
- Objetivo: separar identidad digital, identidad deportiva y autorización.
- Fuente de verdad: Usuario, Persona y vinculación Usuario-Persona.
- Dependencias: cierre de Etapa 0 y política mínima de visibilidad.
- Activos: Firebase Authentication, trigger de alta, onboarding, perfil y navegación protegida.
- Brechas: TECH-GAP-03 y partes de 07, 08 y 09.
- Salida: Usuario no es autoridad deportiva ni global; Persona posee responsabilidad propia;
    primeros consumidores usan autorización contextual.

### 7.3.1 Incrementos cerrados

| Incremento | Resultado consolidado | Evidencia de detalle |
|---|---|---|
| E1-01 — Cuenta digital de Usuario | Cuenta mínima e idempotente; alta sin rol, posición, permisos deportivos ni rendimiento; autorización `self-account` | `docs/implementacion/etapa-1/E1-01-ficha-cuenta-usuario.md`, `E1-01-informe-implementacion.md` y `E1-01-cierre.md` |
| E1-02 — Alta de Persona propia y vinculación inicial | Persona como fuente independiente; vínculo inicial atómico `Usuario.personaId`; autorización `self-person` | `docs/implementacion/etapa-1/E1-02-ficha.md`, `E1-02-informe-implementacion.md` y `E1-02-cierre.md` |
| E1-03 — Retiro del consumo global legado de `matches` en dashboard | Retiro del lector global no autorizable de partidos sin abrir reglas ni crear una consulta sustituta | `docs/implementacion/etapa-1/E1-03-ficha.md`, `E1-03-informe-implementacion.md` y `E1-03-cierre.md` |

Los informes y cierres anteriores conservan contratos, persistencia, pruebas, UAT, rollback y detalle
de commits. La tabla sólo registra su efecto sobre el plan.

### 7.3.2 Matriz consolidada de salida

| Criterio de Documento 5 | Evidencia consolidada | Resultado |
|---|---|---|
| Etapa 0 cerrada y política mínima de visibilidad disponible | E0-10 y reglas locales verificadas | Cumplido |
| Identidad digital separada | Usuario mínimo creado y consultado por contratos propios | Cumplido |
| Identidad deportiva separada | Persona posee modelo, persistencia y contratos propios | Cumplido |
| Vinculación Usuario-Persona | Vínculo inicial atómico, sin absorber Persona dentro de Usuario | Cumplido |
| Usuario no constituye nueva autoridad deportiva o global | Alta y esquema nuevos sin rol, posiciones, permisos, compromiso o rendimiento | Cumplido |
| Autorización contextual inicial | `self-account` y `self-person` derivan actor y objetivo del contexto autenticado; el cliente no selecciona recursos ajenos | Cumplido |
| Frontend, Functions y reglas compatibles | Flujos de Cuenta y Persona utilizan callables; escrituras cliente denegadas; dashboard sin lector global de `matches` | Cumplido |
| Fuente de verdad única en estructuras migradas | Un materializador de Usuario, un escritor backend de Persona y ausencia de doble escritura | Cumplido |
| Lectores y escritores sustituidos retirados o justificados | Autoridades de onboarding retiradas; consumidores deportivos restantes inventariados y asignados por flujo | Cumplido |
| Pruebas, checkpoint, rollback, evidencia y trazabilidad | Gates, emuladores, UAT, cierres y commits identificados en E1-01, E1-02 y E1-03 | Cumplido |

La autorización `self-account` y `self-person` constituye la autorización contextual inicial exigida:
limita cada operación al recurso propio, deriva actor y objetivo de una identidad autenticada confiable
y no utiliza rol global ni habilitación comercial. No sustituye la autorización futura basada en
ownership, Membresía, rol y permisos de Grupo.

### 7.3.3 Brechas tratadas y residuos asignados

| Brecha o residuo | Tratamiento en Etapa 1 | Etapa responsable del residuo |
|---|---|---|
| TECH-GAP-03 — Usuario mezclado con Persona, rol y deporte | Usuario mínimo y Persona independiente; escritores deportivos retirados del alta | E2 para atributos contextuales de Membresía; E4-E5 para consumidores de Partido y Rendimiento |
| TECH-GAP-07 — datos derivados en Usuario y Grupo | La cuenta nueva no inicializa ni requiere compromiso o rendimiento | E4 para efectos originados en Partido; E5 para Estadísticas y Rendimiento |
| TECH-GAP-08 — acceso directo a Firestore | Cuenta y Persona usan Servicios de Aplicación, Repositorios y adaptadores; E1-03 retira un lector global | Encapsulación por flujo en E2, E3, E4 y E5 |
| TECH-GAP-09 — UI como escritora o coordinadora de invariantes | Cuenta y Persona no escriben Firestore directamente | Grupo en E2, Pago en E3, Partido y Torneo en E4 |
| Roles administrativos globales legados | No participan en `self-account` ni `self-person`; su ausencia falla cerrado | Sustitución por flujo en E2 y E4; verificación final en E9 |
| `memberIds`, `adminIds` y solicitudes embebidas | Fuera del alcance de identidad | E2 |
| Posiciones, cargo y permisos leídos desde Usuario | No forman parte de la cuenta nueva | E2 mediante Membresía |
| `estadoCompromiso`, `partidosTotales` y ranking | No forman parte del esquema nuevo de Usuario | E4-E5 |
| Acceso global a Torneos desde dashboard | No fue ampliado ni declarado correcto por E1-03; las reglas continúan fallando cerrado | E4 |
| `legacyUserService`, `onboarded` y compatibilidades deportivas | Aislados y sin autoridad ante ausencia | Retiro por consumidor en E2, E4 y E5 |

Los residuos anteriores no mantienen una segunda fuente necesaria para Cuenta o Persona. Su retiro
deberá ocurrir en el incremento propietario del flujo, conforme a la regla de encapsulación progresiva.
No justifican una refactorización horizontal ni la extensión artificial de Etapa 1.

### 7.3.4 Cierre y numeración

`ETAPA 1 CERRADA — ETAPA 2 HABILITADA PARA DEFINICIÓN`

No existe un E1-04 técnico. E1-04 — Cierre consolidado documental de Etapa 1 y habilitación de Etapa 2
es una intervención exclusivamente documental, no una cuarta migración funcional. Implementar Grupo, Membresía,
Solicitud o Temporada bajo numeración E1 modificaría incorrectamente el alcance aprobado.


## 7.4 Etapa 2 - Organización, Grupo, Membresía, Solicitud y Temporada

- Estado: `CERRADA CON RIESGO RESIDUAL ACEPTADO` por DEC-E2-26/D5-045.
- Objetivo: materializar fronteras organizativas y contextuales.
- Fuentes de verdad: Grupo, Membresía, Solicitud y Temporada.
- Dependencias: Persona y actor identificables; contratos mínimos de identidad.
- Paralelización: Grupo y Temporada dentro del mismo módulo conservando Agregados
    independientes; Solicitud puede avanzar junto con Membresía.
- Activos: flujos de Grupo, solicitudes y API existente.
- Brechas: TECH-GAP-04 y dependencias de 08 y 09.
- Salida: Grupo no contiene Membresías ni Solicitudes; Temporada es Agregado independiente
    en Módulo Grupos.
- Excepción aprobada de salida: CU-013 puede permanecer diferido, visible y sin implementación bajo
    DEC-E2-21/D5-041, exclusivamente después de satisfacer los demás gates de Etapa 2 y repetir
    E2-14. Esta excepción no cubre otros casos pendientes ni habilita E3 por sí sola.
- Excepciones aprobadas de salida: posición, dorsal y observaciones de CU-026 pueden permanecer
    diferidos bajo DEC-E2-25/D5-042, y CU-034–CU-038 pueden permanecer diferidos bajo
    DEC-E2-25/D5-043 hasta que exista la primera capacidad real que deba delegarse. Los casos siguen
    reconocidos, no se cuentan como completamente implementados y sólo dejan de bloquear por sí
    solos después de satisfacer los demás gates y repetir E2-14. Estas excepciones no aprueban una
    categoría abierta de atributos, perfiles o permisos y no habilitan E3.
- Roadmap de compatibilidad residual: D5-044 asigna los seis callables y las ocho rutas HTTP
    administrativas tombstone a Etapa 9, y los dos GET del catálogo público legacy a Etapa 4 junto
    con su sustitución por una proyección pública deportiva aprobada. Las superficies se conservan
    hasta cumplir sus condiciones y una decisión posterior autorice el retiro. La asignación
    resuelve E2-COMP-01 como pendiente documental, no prueba retiro ni habilita E3.
- Cierre excepcional aprobado: D5-045 acepta de forma acotada el riesgo residual del incidente
    intermitente entre edición de cargo y finalización administrativa. La auditoría original conserva
    su resultado `230/232`; las ejecuciones posteriores documentadas, incluida una integral
    `232/232`, no reprodujeron el fallo, y la causa histórica permanece desconocida. La observabilidad
    incorporada permite conservar evidencia técnica ante reaparición. Esta aceptación cierra E2-14 y
    Etapa 2 administrativamente y habilita Etapa 3 sólo para definición; no declara resuelto el
    incidente, no convierte en aprobada la auditoría original y no autoriza producción o deploy.

### 7.4.1 Decisiones de corte preliminares

- Crear Grupo y establecer su único Owner forman un mismo corte vertical porque ownership pertenece
    al Agregado Grupo y debe quedar válido desde su creación.
- El Owner es el Usuario propietario del recurso. Los documentos congelados no exigen crearle una
    Membresía automática.
- Membresía requiere referencias válidas a Persona, Grupo y Temporada abierta. Por ello, Temporada
    inicial precede a la primera creación de Membresía.
- Grupo, Temporada, Membresía y Solicitud conservan Agregados y unidades de consistencia separados.
- Aprobar una Solicitud puede coordinar una operación independiente de creación de Membresía, pero no
    crea una transacción o Aggregate Root común.
- La habilitación comercial de CU-011 deberá declararse `NO APLICA` de manera temporal o consultarse
    mediante un contrato real cuando Comercial exista; nunca se representará mediante ownership o
    roles deportivos.

### 7.4.2 Mapa implementable preliminar

| Incremento preliminar | Corte vertical | Fuente o unidad de consistencia principal |
|---|---|---|
| E2-01 — Creación de Grupo mínimo y ownership contextual | Crear Grupo, asignar Owner en la misma operación, consultar el Grupo propio y retirar el escritor directo equivalente de UI | Grupo |
| E2-02 — Temporada inicial abierta | Crear y consultar la Temporada vigente validando el Grupo y el Owner mediante capacidad pública | Temporada |
| E2-03 — Creación inicial de Membresía | Crear Membresía para Persona, Grupo y Temporada abierta; garantizar unicidad activa sin incorporar referencias externas al Agregado | Membresía y regla de contexto de Membresías |
| E2-04 — Consulta contextual de Grupo y Membresías | Atender grupos actuales e historial mediante modelos de lectura sin exponer documentos Firestore ni arrays internos | Consultas de Grupo y Membresía |
| E2-05 — Administración del ciclo de Membresía | Editar, finalizar y reactivar con autorización contextual y Temporada abierta cuando corresponda | Membresía |
| E2-06 — Renovación de Membresía | Crear una nueva Membresía para nueva Temporada y preservar trazabilidad con la anterior | Nueva Membresía |
| E2-07 — Solicitud de ingreso a Grupo | Crear una Solicitud independiente para CU-031 | Solicitud |
| E2-08 — Resolución de Solicitud | Aprobar o rechazar; coordinar Membresía mediante operación separada, idempotente y recuperable | Solicitud; Membresía como efecto coordinado |
| E2-09 — Administración del Grupo | Separar edición, configuración, archivo y eliminación en cortes verificables; CU-013 queda diferido por DEC-E2-21/D5-041 sin contarse como implementado | Grupo |
| E2-10 — Administración e historial de Temporadas | Editar, cerrar y consultar temporadas anteriores sin modificar Grupo en la misma unidad | Temporada |
| E2-11 — Retiro de arrays y cierre consolidado | Adaptar consumidores, retirar `memberIds`, `adminIds` y solicitudes embebidas, verificar ausencia de doble autoridad | Integración y retiro por flujo |

El mapa anterior determina secuencia y límites, pero no reemplaza las Fichas de Incremento
Implementable. E2-05, E2-09 o E2-10 deberán subdividirse si sus reglas concretas exceden un cambio
funcional verificable y recuperable.

DEC-E2-21 difiere CU-013 por ausencia de una necesidad funcional concreta. El caso permanece
reconocido y sin cobertura implementada; sólo puede reabrirse cuando se aprueben necesidad,
ownership de Grupo, actor, valores, validaciones, estados, privacidad y efecto observable. D5-041
retira exclusivamente este caso como bloqueo futuro una vez cumplidos los restantes criterios; no
afecta CU-014/CU-015, no cierra E2-14 o Etapa 2 y no habilita E3. E2-22/CU-026 puede avanzar sólo a
definición independiente y no puede presuponer catálogos o permisos provenientes de CU-013.

DEC-E2-25 difiere `posición`, `dorsal` y `observaciones` de CU-026 hasta que una utilidad concreta
permita aprobar por atributo su finalidad, ownership, actor, valores, validaciones, privacidad y
lifecycle. E2-22A conserva exclusivamente la cobertura implementada de cargo descriptivo; CU-026 no
queda agotado y no se aprueba una categoría abierta de atributos. D5-042 dispone que esos atributos
no bloquean por sí solos el futuro cierre después de completar los demás gates y repetir E2-14.

La misma decisión difiere CU-034–CU-038 hasta el primer módulo con capacidades reales que deban
delegarse. Antes de implementar esa capacidad deberán definirse casos aplicables, perfiles,
capacidades, asignación, revocación, alcance contextual y revalidación backend. Cargo, rol deportivo
y perfil de permisos permanecen separados; no se crean perfiles, identificadores o asignaciones
especulativas ni se promete convertir cargos en permisos. D5-043 limita su efecto al gate de Etapa 2:
los casos siguen reconocidos y sin implementación. Ninguna de estas decisiones cierra E2-14 o
Etapa 2 ni habilita E3.

D5-044 asigna el tratamiento futuro de la compatibilidad residual sin adelantar su ejecución. En
Etapa 4 deberán aprobarse la proyección pública deportiva y su privacidad, migrarse páginas y BFF,
verificarse la ausencia de dependencia interna, comprobarse privacidad y regresiones y resolverse
el tratamiento de consumidores externos antes de retirar `GET /groups/public` y
`GET /groups/{id}/public`. En Etapa 9 cada callable y ruta tombstone deberá revisarse individualmente
o por familia justificada con inventario interno, evidencia externa disponible, rechazo sin efectos,
pruebas de exports/rutas/métodos/regresiones y una decisión documentada que autorice el retiro. La
ausencia de referencias internas no prueba ausencia externa. Si la evidencia externa resulta
insuficiente, deberá decidirse expresamente entre aviso, compatibilidad versionada o aceptación del
riesgo, sin exigir una demostración exhaustiva imposible ni inventar telemetría o ventanas cumplidas.

El siguiente incremento funcional es:

`E2-01 — Creación de Grupo mínimo y ownership contextual`.


## 7.5 Etapa 3 - Pago deportivo independiente

- Estado: `ALCANCE FUNCIONAL Y TÉCNICO LOCAL COMPLETO — E3-09 Y E3-10 CON HABILITACIÓN
    PRODUCTIVA PENDIENTE`; Etapa 3 permanece abierta y E4 no queda habilitada.
- Objetivo: establecer Pago como única fuente económica deportiva.
- Fuente de verdad: Pago.
- Dependencias: identificadores estables y comprensión de referencias de Grupo, Persona y
    participación.
- Paralelización: puede diseñarse durante Etapa 2 e implementarse por flujo en partidos y
    torneos.
- Activos: flujos actuales de cobro, estados y vistas.
- Brechas: TECH-GAP-06 y parte de 09.
- Salida: participaciones, equipos e inscripciones dejan de ser fuentes económicas.
- Primer incremento adoptado por D5-046: E3-01 — conceptos, ocurrencias, generación explícita de
    obligaciones por Membresía y consultas Owner/propias. Pago es obligación independiente; no
    incorpora ingresos, Tesorería ni liquidación prearchivo.
- Primera capacidad delegable adoptada por D5-047: E3-02 — `GROUP_TREASURY`, exclusivamente de
    consulta sobre conceptos, ocurrencias y obligaciones E3-01 del Grupo. Admite múltiples
    concesiones individuales con Cuenta–Persona única y vigencia acreditada por Período real o ancla
    legacy compatible, sin modificar Membresía. Finalización, reactivación, renovación, cambio de
    Owner y archivo no reviven ni heredan autoridad. La evolución mínima `ownershipRevision`
    pertenece a Grupo, debe ser preservada por writers ordinarios y sólo una futura transferencia
    canónica puede incrementarla junto con `ownerId`; la transferencia queda fuera de E3-02.
- Entrega informada y validación adoptadas por D5-048: E3-03 incorpora Entrega informada como
    Agregado independiente para una declaración distribuida explícitamente entre 1 y 20 Pagos de la
    misma Membresía, Temporada y Grupo. Entrega posee declaración, líneas, total derivado, decisión,
    lifecycle y trazabilidad de reversión común; cada Pago conserva obligación, aplicaciones,
    movimientos, saldo, estado y revisión económica. Confirmación y reversión modifican una Entrega
    y los Pagos alcanzados en una única transacción acotada, sin fusionar dominios ni generalizar la
    excepción. `GROUP_PAYMENT_NOTICE_REVIEW` requiere concesión independiente, sólo decide pendientes
    de terceros en Grupo activo y no habilita historia general, reversión ni operación delegada en
    archivo. Owner conserva historia/detalle de confirmadas y reversión completa; tras revertir,
    `decisionState` permanece `CONFIRMED`, `applicationState` pasa de `APPLIED` a `REVERSED` y las
    aplicaciones originales permanecen inmutables. Exintegrantes, Temporada cerrada y prearchivo
    conservan sus reglas. Tamaño, presupuesto e índices deben verificarse durante implementación y
    no se consideran medidos por esta formalización.
- Registro administrativo directo adoptado por D5-049: E3-04 generaliza de forma compatible la raíz
    a Recepción con orígenes cerrados `INFORMED | ADMINISTRATIVE`, preservando identidades,
    contratos y evidencia E3-03. Owner o una Cuenta con concesión independiente
    `GROUP_DIRECT_PAYMENT_RECORD` registra una recepción contra 1–20 Pagos del mismo contexto,
    todo-o-nada; Pago conserva obligación, aplicaciones, saldo, estado y revisión económica. Todos
    los avisos `REPORTED` de la Membresía se revisan explícitamente, con máximo 20 sólo para preview
    y registro E3-04: un aviso correcto se confirma por E3-03 y uno que requiere corregir
    importe/desglose o fecha puede pasar a `RESOLVED_BY_ADMINISTRATIVE_RECEIPT`, conservando
    declaración y vínculo sin aplicación o ingreso propios. Reportar, confirmar y rechazar E3-03 no
    reciben ese máximo. El guard es coordinación técnica sin reserva, snapshot, autorización o
    economía. Delegado no registra deuda propia, no revierte ni opera en archivo; Owner conserva
    historia general, reversión y liquidación prearchivo. Tamaño, presupuesto, índices y
    concurrencia quedan para verificación ejecutable durante implementación, sin convertir Auth/UAT
    real o una auditoría de rendimiento en gate de esta formalización.
- Anulación de obligación sin ingresos adoptada por D5-050: E3-05 incorpora exclusivamente la
    transición Owner-only de una obligación creada indebidamente que nunca tuvo aplicaciones
    económicas y no posee un aviso `REPORTED` relacionado. Pago conserva identidad, principal,
    snapshots, generación y outcomes históricos; lifecycle/estado `VOIDED` y un componente no
    monetario igual al principal explican saldo exigible cero sin crear ingreso, condonación,
    Recepción o devolución. La raíz anulada no libera la clave económica ni permite regenerar la
    misma obligación. Grupo archivado admite sólo Owner y Pago prearchivo. Historia Owner/propia se
    integra como `Abiertas | Anuladas`; Tesorería conserva lectura económica mínima sin categoría,
    actor ni explicación. La fuente complementaria es el
    [addendum E3-05 a Documentos 2/3/4](../arquitectura/Documento-2-3-4-addendum-E3-05-anulacion-obligacion-sin-ingresos.md),
    adoptado por [DEC-E3-05](../implementacion/etapa-3/DEC-E3-05-anulacion-obligacion-sin-ingresos.md).
    La comprobación ejecutable completa de avisos queda como primer gate bajo futura autorización de
    implementación, en Emulator local y con datos sintéticos; no está demostrada por la
    formalización. Si resulta inviable, esa parte se detiene y requiere decisión arquitectónica, sin
    adoptar proyección o límite implícitos. Corrección del exigible, condonación, anulación con
    aplicaciones, devolución real, permisos nuevos y Caja permanecen fuera de E3-05.
- Corrección del principal exigible adoptada por D5-051: E3-06 incorpora corrección individual
    Owner-only sobre Pago `ACTIVE` en estado `PENDING | PARTIAL | SETTLED`. Conserva principal y
    snapshot originales, identidad, generación, aplicaciones y outcomes; agrega principal base
    vigente e historia append-only dentro de Pago. El nuevo principal es positivo y no inferior al
    ingreso neto confirmado; saldo y estado se rederivan sin crear Recepción ni movimiento
    monetario. Un aviso `REPORTED` relacionado bloquea mediante comprobación completa. La anulación
    posterior de una corregida conserva historia y sólo procede con elegibilidad estricta E3-05:
    cero aplicaciones históricas —incluidas revertidas—, ingresos cero y ausencia de aviso
    relacionado; `voidedAmountMinor` extingue el principal base, `VOIDED` sigue terminal y la clave
    permanece ocupada. Historia Owner/propia usa default 20, `pageSize` 1–50 y privacidad por
    audiencia; Tesorería no recibe historia completa. Al aumentar una saldada, la UI advierte la
    nueva deuda desde el detalle canónico y el comando revalida. Las fuentes complementarias son el
    [addendum E3-06 a Documentos 2/3/4](../arquitectura/Documento-2-3-4-addendum-E3-06-correccion-principal-exigible.md),
    adoptado por [DEC-E3-06](../implementacion/etapa-3/DEC-E3-06-correccion-principal-exigible.md).
    Compatibilidad v1–v4 no requiere backfill. Condonación, Caja, devolución,
    restablecimiento/reemplazo, permisos nuevos y retiro económico legacy permanecen pendientes.
- Condonación y reversión de condonación adoptadas por D5-052: E3-07 incorpora condonación
    individual `PARTIAL | TOTAL`, Owner-only, sobre saldo positivo de Pago `ACTIVE`, y reversión
    completa, única y trazable de un hecho individual erróneo. Pago conserva principal, ingresos,
    condonación bruta/revertida/vigente, saldo, estado e historia como autoridad única; no se crea
    Agregado, ingreso, devolución ni Caja. `TOTAL` queda ligado al saldo/revisión confirmados. Una
    reversión efectiva cumple `saldoPosterior = saldoAnterior + importeRevertido`, nunca conserva
    `SETTLED` y deriva `PENDING | PARTIAL` según los componentes restantes. Revertir un ingreso
    conserva condonación y puede reabrir deuda; una corrección posterior exige principal no inferior
    a ingreso neto más condonación vigente. Cualquier historia de condonación impide anulación,
    incluso completamente revertida. Avisos `REPORTED` relacionados bloquean ambos comandos mediante
    comprobación completa y nunca se deciden automáticamente. Exintegrante, Temporada cerrada,
    prearchivo, privacidad por audiencia, catálogo cerrado, explicación interna y paginación siguen
    las reglas adoptadas. Las fuentes complementarias son el
    [addendum E3-07 a Documentos 2/3/4](../arquitectura/Documento-2-3-4-addendum-E3-07-condonacion-deuda-valida.md),
    adoptado por [DEC-E3-07](../implementacion/etapa-3/DEC-E3-07-condonacion-deuda-valida.md).
    Schemas/compatibilidad, evolución de writers/readers, query completa de avisos, índices,
    concurrencia, stale, idempotencia, recovery, mediciones, pruebas y UAT permanecen como gates
    ejecutables no comprobados. Caja monetaria puede definirse por flujos; toda consulta de
    deuda/composición debe incorporar condonación. Devolución, crédito, saldo a favor, intereses,
    recargos, pasarela, permisos nuevos, restablecimiento/reemplazo y retiro económico legacy
    permanecen pendientes.
- Consulta de movimientos de ingresos registrados adoptada por D5-053: E3-08 incorpora una consulta
    privada y read-only por Grupo y período para Owner y `GROUP_TREASURY` efectivo, ampliado de modo
    explícito sólo para esta lectura. D01–D04=A fijan eje temporal registral; fecha efectiva
    informativa; mes civil actual por defecto y máximo 92 días; y máximo 1.000 hechos, contando
    ingreso y reversión por separado, con fallo completo ante el hecho 1.001. Cada request usa una
    transacción read-only, deriva un corte exclusivo del `readTime` del servidor, reautoriza y
    reconstruye el manifiesto completo acotado; recalcula totales, digest, conteo y ancla antes de
    paginar. La reversión posterior no borra el ingreso original; streams v1/v2 y DTOs por audiencia
    evitan doble conteo y exposición lateral. Las fuentes complementarias son el
    [addendum E3-08 a Documentos 2/3/4](../arquitectura/Documento-2-3-4-addendum-E3-08-consulta-movimientos-ingresos.md),
    adoptado por [DEC-E3-08](../implementacion/etapa-3/DEC-E3-08-consulta-movimientos-ingresos.md).
    Permanecen pendientes dos gates ejecutables: A, comprobar API read-only, `readTime` común y
    frontera exclusiva con las dependencias instaladas; B, medir primera página, continuación y
    recorrido completo de 1.000 hechos con pageSize 20 y 50. Las cotas acumuladas de hasta
    50.000/20.000 resultados de movimiento no son lecturas facturadas verificadas ni presupuesto
    aprobado. Si la solución resulta inviable, la implementación se detiene y presenta alternativas
    antes de adoptar dependencias, persistencia, cache, proyecciones o cambios de writers. E3-08 no
    crea Caja, no cubre todos los casos de Caja/balance y no incorpora egresos, devolución,
    conciliación, exportación, delegación de condonación ni retiro legacy.
- Enmienda de entrega E3-08 adoptada por D5-054: conserva D5-053 y sus resultados como antecedente
    técnicamente correcto, pero sustituye su mecanismo únicamente para entrega, paginación y
    frecuencia de autorización. `listGroupRegisteredIncomeMovements` recibe
    `{ groupId, from?, to? }`; cada apertura, refresh o cambio de rango autoriza y ejecuta una única
    transacción read-only que produce hasta 1.000 movimientos mínimos, manifiesto, presentación y
    totales exactos bajo un corte común. El hecho 1.001 falla sin filas ni totales. No hay
    paginación backend, cursor, `nextCursor` ni errores exclusivos de continuación. Frontend conserva
    la respuesta sólo en memoria volátil, pagina visualmente 20/50, renderiza sólo filas visibles,
    no recalcula economía, muestra el corte de actualización, limpia al cerrar sesión/cambiar
    Cuenta o Grupo/detectar pérdida de acceso y descarta respuestas tardías de otro contexto. La
    detección de revocación usa mecanismos existentes y no se promete instantánea; revocar impide
    nuevas consultas, pero no recupera datos ya entregados. Permanecen pendientes transporte con
    callable real local, heap/render/accesibilidad de navegador y evaluación operativa sin
    presupuesto productivo aprobado. Las fuentes actualizadas son la
    [ficha E3-08](../implementacion/etapa-3/E3-08-ficha-consulta-movimientos-ingresos.md),
    [DEC-E3-08](../implementacion/etapa-3/DEC-E3-08-consulta-movimientos-ingresos.md) y el
    [addendum E3-08](../arquitectura/Documento-2-3-4-addendum-E3-08-consulta-movimientos-ingresos.md);
    no se agregan persistencia, cache, proyecciones, writers, dependencias ni permisos.
- Retiro económico legacy de partidos sociales adoptado por D5-055: E3-09 elimina de Participación
    toda autoridad económica sin construir un reemplazo vinculado a Pago. D01=A retira lecturas,
    escrituras, UI y automatismos productivos de `pagoEstado`; los valores históricos permanecen
    intactos, inertes y no se propagan a nuevas Participaciones ni originan Pago, obligación, ingreso
    o correlación retroactiva. D02=A conserva el cierre explícito `abierto -> verificando -> cerrado`,
    las autorizaciones y estados vigentes, el rechazo con `match.lock === true` y el mínimo de
    titulares `sum(posicionesObjetivo)`; no agrega gate de suplentes y retira el cierre automático
    económico. D03=A conserva temporalmente `updatePagoEstado` como tombstone con el perímetro previo
    de acceso: para una solicitud válida y autorizada devuelve `failed-precondition`, mensaje
    `La gestión económica de partidos sociales fue retirada` y
    `details.code = SOCIAL_MATCH_PAYMENT_RETIRED`, nunca éxito y sin efectos. El código/export de
    `onMatchClose` debe retirarse, pero una Cloud Function ya desplegada requiere eliminación o
    deshabilitación remota explícita y verificación durante un rollout futuro autorizado; omitir el
    export no acredita su eliminación. Las propuestas anteriores sobre referencias canónicas,
    Temporada, Membresía, elegibilidad y generación Pago–Participación quedan descartadas y no
    aprobadas. Las fuentes adoptadas son la
    [ficha E3-09](../implementacion/etapa-3/E3-09-ficha-retiro-autoridad-economica-participaciones-partidos-sociales.md),
    [DEC-E3-09](../implementacion/etapa-3/DEC-E3-09-retiro-economia-legacy-partidos-sociales.md) y el
    [addendum E3-09](../arquitectura/Documento-2-3-4-addendum-E3-09-retiro-economia-legacy-partidos-sociales.md).
    D5-056 cierra únicamente el alcance técnico local integrado de E3-09. La UAT humana permanece no
    ejecutada y no aprobada, exigible antes de habilitar el recorrido de partidos sociales a usuarios.
    La eliminación o deshabilitación remota de `onMatchClose` y la verificación de su ausencia
    operativa permanecen como requisito obligatorio del rollout. D5-044, D5-045, Auth/UAT aislada y
    baseline permanecen, y el retiro económico de inscripciones/equipos de Torneo sigue como gate
    obligatorio separado.
- Retiro económico legacy de Torneos adoptado por D5-057: E3-10 elimina de Torneo, inscripción y
    equipo toda autoridad económica sin construir un reemplazo vinculado a Pago ni rediseñar reglas
    deportivas. D01=A conserva `updateTournamentRegistrationPayment` como tombstone autenticado y
    autorizado con `failed-precondition`, `TOURNAMENT_REGISTRATION_PAYMENT_RETIRED` y cero efectos.
    D02=A rechaza atómicamente los requests de `createTournament`, `editTournament` o
    `reviewTournamentRegistration` que presenten campos económicos retirados —incluidos `null` y
    cero— antes de cualquier efecto deportivo; los requests que los omiten continúan normalmente.
    D03=A retira sólo ramas económicas de triggers compartidos y exige durante rollout reconciliar
    alertas económicas activas a `resolved` mediante lotes idempotentes y reanudables, preservando
    contenido y alertas deportivas. D04=A separa por decisión propia de E3-10 el cierre técnico local
    integrado de la habilitación productiva; no deriva de D5-056 y mantiene UAT y rollout obligatorios
    antes de usuarios. D05=A conserva el tombstone y documenta incompatibilidad e incertidumbre de
    clientes antiguos sin presumir ausencia ni exigir búsqueda indefinida. Inspección remota,
    reconciliación real y resolución operativa de compatibilidad son gates de rollout, no de entrada
    para implementación local. Historia económica permanece intacta e inerte; Rules dejan inmutables
    esos campos sin bloquear roster deportivo. Las fuentes adoptadas son la
    [ficha E3-10](../implementacion/etapa-3/E3-10-ficha-retiro-economia-legacy-torneos.md),
    [DEC-E3-10](../implementacion/etapa-3/DEC-E3-10-retiro-economia-legacy-torneos.md) y el
    [addendum E3-10](../arquitectura/Documento-2-3-4-addendum-E3-10-retiro-economia-legacy-torneos.md).
    El [cierre técnico local E3-10](../implementacion/etapa-3/E3-10-cierre.md) posterior a D5-057
    acredita la implementación local integrada. No acredita retiro productivo, no cierra el gate
    económico completo ni Etapa 3 y preserva los pendientes de E3-09, D5-044, D5-045 y Auth/UAT
    aislada.
- Coordinación E3/E4: el gate de retiro económico permanece en E3. Los contratos deportivos E4
    pueden definirse de forma delimitada bajo D5-027, pero cada incremento futuro requiere
    autorización propia y no adelanta catálogos o tombstones D5-044.


## 7.5A Interetapa UX móvil (IUX)

- Ubicación: entre E3 y E4, sin renumerar ninguna etapa, sin declarar cerrada E3 y sin habilitar E4.
- Objetivo: mejorar de forma incremental la experiencia móvil de las superficies existentes,
    conservando comportamiento, contratos y autorizaciones vigentes.
- Primer incremento: `IUX-01 — Dashboard mobile-first y adaptación de pendientes existentes`.
- Estado real de IUX-01: implementación, UAT y cierre técnico local versionados e integrados en
    `dev` por el merge `21060db`; sin despliegue ni habilitación productiva.
- Estado real de IUX-02: sus cortes IUX-02A/IUX-02B están implementados, validados técnicamente e
    integrados en local por `d34c91f` y `5def9ea`. IUX-02 completo continúa abierto: backfill,
    seguridad/operación, rendimiento y habilitación productiva requieren autorización y evidencia
    separadas. La proyección continúa deshabilitada por defecto.
- Alcance IUX-01: saludo con fallback explícito, rótulo Dashboard subordinado, adaptación de la
    sección de Pendientes a un bloque inicialmente contraído, contador de tareas con unidad y
    cobertura explícitas, navegación sin mutaciones, accesos a Crear Grupo, Mis grupos y
    `/profile/person`, estados independientes y validación móvil/escritorio. No debe mostrarse cero
    mientras la consulta disponible no permita afirmar ausencia para toda la cobertura declarada.
- Semántica aprobada por D5-059: Pendientes reúne tareas vigentes y accionables por el usuario en
    todos sus Grupos relevantes, según sus autorizaciones efectivas. Una notificación o un destacado
    puede referenciar una tarea, pero leerlo u ocultarlo no la resuelve; sólo la fuente de verdad de la
    tarea determina que fue resuelta o que ya no corresponde actuar. Los hechos informativos no
    integran el contador y toda acción se ejecuta en su sección contextual.
- Trazabilidad técnica: `pendingAlerts` queda registrado como fuente del panel legacy observado, no
    como fuente obligatoria del nuevo bloque. D5-059 descarta para IUX-01 el allowlist de nueve tipos
    de Torneos, la paginación suplementaria, el techo de 100 documentos y los textos que limitaban
    Pendientes a avisos de Torneos. Las tareas deportivas legacy de Torneos se revisarán después.
- Cobertura funcional inicial aprobada por D5-060: una tarea por solicitud de ingreso accionable
    (`IUX-N20`) y una por entrega de pago revisable (`IUX-N31`). `IUX-N30` y todos los demás
    candidatos quedan fuera. La selección no asigna campana, destacados, prioridad ni vigencia y no
    autoriza implementación. Las consultas existentes son contextuales o paginadas y no acreditan
    hoy un total global completo para el dashboard.
- Arquitectura adoptada por D5-061: proyección derivada por usuario; scope/revisión y outbox
    atómicos en writers canónicos; proyector idempotente con avance contiguo; contadores por
    usuario/Grupo; reconstrucción/reconciliación; y consulta backend autorizada para listado y total.
    Solicitud, Entrega y los módulos originales conservan autoridad. IUX-02 es una sola ficha con
    cortes internos IUX-02A e IUX-02B.
- Secuencia adoptada: IUX-02A, luego IUX-02B y finalmente integración visual IUX-01. El diseño puede
    revisarse con fixtures controlados, pero eso no permite publicar datos ficticios, un bloque
    aparente ni cero sin consulta real. Toda implementación requiere autorización posterior separada.
- Operación adoptada: consulta de pantalla al entrar, regresar desde el contexto y actualizar
    manualmente, sin polling, listeners ni refresh por focus. Retención operativa de 30 días sólo
    para procesados/inactivos y generaciones sustituidas; las tareas vigentes nunca expiran por edad.
    Objetivos provisionales de medición: 30 segundos, degradación a 5 minutos y reconciliación en 24
    horas. Presupuesto/rendimiento, backfill, seguridad, pruebas y UAT son gates de habilitación; las
    mediciones no bloquean iniciar el trabajo autorizado necesario para obtenerlas.
- Habilitación: la integración técnica local de IUX-01/IUX-02A/B no equivale a habilitación de
    IUX-02. Backfill y rollout coordinados sólo proceden tras los gates anteriores y autorización
    separada. La evidencia no satisface gates productivos E3 y no habilita E4.
- Retiro acotado del dashboard: se eliminan allí los bloques y consultas de Torneos destacados y
    actividades por carecer de una fuente relevante y autorizada para el objetivo. No se retiran
    rutas ni funcionalidades de Torneos fuera del dashboard.
- Exclusiones IUX-01: “Requiere tu atención”, Agenda, campana/historial, leído/oculto, nuevos
    productores o tipos, navbar/sidebar, roles, permisos y prioridades nuevas.
- Trabajo posterior IUX: selección de tareas destacadas para “Requiere tu atención”, Agenda,
    notificaciones/campana y navegación global. Su registro como objetivo posterior no selecciona
    candidatos, canales, prioridad, vigencia, persistencia ni autoriza implementación automática.
- Tercer incremento: `IUX-03 — “Mis grupos” mobile-first y acceso “Mi participación”`, adoptado por
    D5-062 y cerrado en su alcance local por D5-063, con UAT humana aprobada. Unifica por `groupId` los
    Grupos administrados y participados sin confundir ownership, Persona, Membresía o capabilities;
    publica fuentes independientes con cobertura parcial explícita; conserva el límite técnico
    provisional de creación; y presenta historial lazy sin colapsar cronología.
- IUX-03 incorpora `/dashboard/groups/{groupId}/membership`, título “Mi participación”, como acceso
    member-safe. Exige Membresía propia actual y Temporada abierta exacta; no crea administración.
    Conserva “Salir del grupo” y resuelve capabilities económicas al abrir, mediante sus contratos
    vigentes. La lista no ejecuta tres verificaciones por tarjeta ni crea proyección.
- Contrato mínimo IUX-03: consulta contextual de Membresía propia por `groupId`, con Grupo,
    Temporada y vínculo mínimos, no enumerable y sin persistencia nueva. Se requiere porque el
    listado paginado no aporta nombre de Temporada ni es un guard directo apropiado para deep-link.
    La ruta no puede depender de un guard Owner; resumen Owner y Economía conservan sus guards.
- Ampliación UAT IUX-03: cada tarjeta puede mostrar un badge positivo N20/N31 sólo con cobertura
    IUX-02 completa, usando `groupTaskCounts` de la consulta global autorizada. No hay consulta por
    tarjeta, conteo desde una primera página, proyección adicional ni cero supuesto ante error.
- Exclusiones IUX-03: navbar/sidebar, rediseño del detalle Owner, búsqueda, N30, contadores/métricas
    globales, Plan/contratación, permisos, Rules, proyección e infraestructura nueva. Los consumidores
    que pedían 50 Membresías usan el máximo 20 y continúan todos los cursores.
- Cierre local IUX-03: implementación, evidencia técnica y UAT humana quedan acreditadas para el
    entorno demo y frontend compilado. La mejora de velocidad y consumo observada es local; no
    acredita rendimiento productivo, ausencia definitiva de fugas ni prueba en Android real.
- Cuarto incremento: `IUX-04 — detalle de Grupo mobile-first`, adoptado por D5-064, ampliado por
    D5-065 y **CERRADO TÉCNICAMENTE EN LOCAL**. Para Owner organiza rutas propias de Resumen,
    Economía, Temporada e Integrantes; usa selector móvil bajo `md`, tabs desde `md` y conserva
    URLs, recarga, deep-links y Atrás/Adelante. Archivados mantienen accesos actuales sin roster
    histórico ni acciones nuevas; Mi participación conserva su guard member-safe.
- Resumen IUX-04: ordena Novedades, Economía, Temporada e Integrantes. Novedades reutiliza N20/N31
    sin resolver tareas; Economía conserva contenido/permisos; Temporada usa “Abrir temporada”; la
    caja Integrantes no presenta total de roster y muestra solicitudes pendientes sólo con cantidad
    N20 acreditada. Cada caja mantiene carga, error y retry independientes.
- Contrato contextual IUX-04: `listMyDashboardTasks` admite `groupId` opcional, autorizado y ligado
    al cursor. Sin filtro preserva consumidores globales IUX-01/IUX-02; `groupTaskCounts.count`
    preserva IUX-03 y agrega desglose N20/N31. Globalmente `totalTasks` suma todos los contextos;
    filtrado suma sólo el Grupo. Totales/desglose aparecen únicamente con coverage completa READY.
    Se reutilizan la proyección y persistencia IUX-02, sin consulta por tarjeta ni nuevas escrituras.
- Conteo IUX-04: D07 lo difiere fuera del incremento. No se incorpora `totalItems`, count físico,
    barrido exhaustivo, límite artificial ni proyección/contador. El lector canónico y su paginación
    permanecen intactos; Resumen no muestra cero, aproximación ni longitud de primera página. Se
    conserva la definición futura de Membresías activas canónicamente válidas del Grupo activo y su
    Temporada abierta, sin diseñar arquitectura ni asignar otro incremento.
- Integrantes IUX-04: `/dashboard/groups/{groupId}/members` es canónico y reúne Mi membresía,
    roster y solicitudes. El deep-link N20 anterior con `#integrantes` preserva `joinRequestId` y
    localización. El enlace canónico de solicitud se copia mediante un único control accesible por
    superficie, con icono/check temporal, foco conservado, 44 px, anuncio SR y error reintentable.
- Exclusiones IUX-04: notificaciones informativas, N30, otra proyección, contador persistido, roles,
    permisos, Rules, writers, migración, historia de roster archivado, cambios en formularios y
    diagnóstico especulativo de consola. El error `startTime/reportAllChanges` permanece documentado
    por separado y sin causa atribuida a SPORTEXA.
- Quinto incremento: `IUX-05 — Economía personal por Membresía`, adoptado por D5-067, implementado
    y cerrado técnicamente en local por D5-068, con UAT humana aprobada sólo para los recorridos
    informados y sin despliegue. En la ruta member-safe vigente
    consulta toda la economía de la `membershipId` acreditada, incluidos Períodos anteriores de esa
    raíz, sin incorporar raíces de renovación. Conserva Grupo/Temporada visibles, el guard actual de
    `/membership` y `Mis obligaciones` como acceso histórico global; no agrega ruta o selector
    histórico.
- Presentación IUX-05: Obligaciones, Avisos y Pagos registrados son consultas independientes sin
    snapshot común. Ajustes y aplicaciones permanecen en el detalle de obligación. Avisos ordena
    declaraciones por `reportedAt`; Pagos registrados ordena informados confirmados y recepciones
    administrativas por su fecha de registro. Un aviso confirmado puede enlazar su pago sin
    presentarse como dos pagos; información, confirmación, rechazo, registro y reversión conservan
    fechas y estados propios.
- Contratos IUX-05: páginas backend de máximo 20 con `limit + 1`, cursores ligados a identidad,
    Grupo, Temporada, Membresía, filtros, orden, tamaño y versión. Se reutilizan índices existentes
    de obligaciones, avisos y recepciones administrativas; informados confirmados requieren el
    índice `membershipId ASC, decisionState ASC, confirmedAt DESC, __name__ DESC`. Obligaciones
    incorpora evidencia acotada de avisos `REPORTED` mediante otra query agrupada `20 + 1`, con
    cobertura `COMPLETE|PARTIAL|FAILED` y estados `FOUND|NONE|UNKNOWN`, sin consultas por fila.
    Presupuestos aprobados por intento: 46 lecturas en primera página de Obligaciones, 47 en su
    continuación, 30 Avisos, 51 Pagos registrados y 72 Aplicaciones; los reintentos se cuentan por
    separado y las cifras no representan facturación ni latencia productiva.
- Exclusiones IUX-05: no hay resumen, saldo total ni cantidad agregada de Membresía, porque
    acreditarlos exigiría un barrido sin cota o una persistencia nueva. Tampoco hay subtotal de
    página, timeline unificado, navegación histórica contextual, callable único, writers,
    proyección, permisos administrativos nuevos ni acceso cliente directo. D06 queda resuelta por
    esta exclusión y D07 por los contratos/costos/índice definidos.
- Sexto incremento, primer corte: `IUX-06A — Explorar grupos`, definido por D5-069 e implementado y
    cerrado técnicamente en local por D5-070. Amplía el catálogo con códigos estables y
    compatibilidad histórica, mantiene `Otro` sin texto libre, conserva privacidad por defecto y
    permite al Owner publicar o quitar un Grupo activo de Explorar sin alterar enlace ni Solicitudes.
- Contratos IUX-06A: el lector privado revalida Grupo y Membresía, excluye Grupos administrados o
    integrados y entrega datos mínimos más el estado canónico de la Solicitud propia, sin consultas
    frontend por tarjeta ni exposición de terceros. La creación desde Explorar revalida publicación
    dentro de la transacción y mantiene la protección contra duplicados. Sin Persona se puede
    explorar, con solicitud deshabilitada y acceso a la ficha personal.
- Cierre visual IUX-06A: Explorar comparte navegación de cuenta en escritorio y móvil; el detalle
    comparte pestañas por rol. Economía del Grupo integra visualmente sus pestañas a una única caja,
    sin mover contenido ni cambiar backend. La confirmación humana cubre sólo este último ajuste;
    sidebar, tarjeta pendiente y pestañas del detalle conservan UAT autenticada pendiente.
- Exclusiones IUX-06A: Solicitudes pendientes, cancelación e historial siguen en IUX-06B;
    Integrantes en C1/C2; Conceptos y la reorganización económica en IUX-06D. No hay configuración,
    índices, Rules, migración, despliegue ni habilitación productiva.
- Sexto incremento, segundo corte: `IUX-06B — Mis grupos`, definido por D5-069 e implementado y
    cerrado técnicamente en local por D5-071. Presenta Grupos actuales deduplicados sin confundir
    ownership con Membresía, Solicitudes propias pendientes cancelables e Historial lazy de
    Membresías finalizadas, con páginas de hasta cinco y orden estable.
- Correcciones UAT IUX-06B: el HTTP 400 de `listMyCurrentGroupMemberships` provenía de un adapter
    que exigía `deporte === "voleibol"`; el Grupo UAT de fútbol y su Membresía eran válidos. El
    adapter acepta el catálogo canónico vigente y la regresión incluye fútbol y un administrador
    sin Membresía. El mismo Grupo UAT quedó acreditado una vez en `Todos` y presente en `Administro`
    e `Integro`; también se aceptaron Solicitudes pendientes/cancelación y la actualización de
    Novedades e Integrantes sin recarga manual.
- Evidencia pendiente IUX-06B: las pruebas cubren lazy load, paginación 5 + 2, reactivaciones,
    empates, estados y estructura responsive. Quedan pendientes la inspección humana del Historial
    real y la revisión visual completa en escritorio y Android 360/390 px. IUX-06C2 y D no se
    adelantan; no hay despliegue ni habilitación productiva.
- Sexto incremento, tercer corte: `IUX-06C1 — Integrantes y Tu membresía`, definido por D5-069 e
    implementado y cerrado técnicamente en local por D5-072. Unifica el padrón en filas
    desplegables, presenta al Owner primero sin duplicarlo entre páginas, conserva paginación,
    permisos y acciones canónicas, y mantiene C2 fuera del corte.
- Correcciones UAT IUX-06C1: la fila Owner inicia contraída y refleja su estado con chevron; los
    estados sin Persona y elegible usan los textos finales aprobados; el detalle activo muestra
    `ACTIVA` sin caja ni ID de Temporada. Una lectura tardía del deep-link podía devolver
    `REQUEST_NOT_PENDING` después de una aprobación confirmada; ahora la decisión terminal descarta
    esa respuesta residual, retira la Solicitud de Pendientes y refresca el padrón sin repetir el
    comando.
- Evidencia IUX-06C1: dos cuentas UAT acreditan `APPROVED`, Solicitud persistida como aprobada,
    Membresía activa, Pendientes vacío y el nuevo integrante visible por lectores canónicos. La UAT
    humana informada originó y verificó los hallazgos previos; quedan pendientes la repetición humana
    post-corrección de la aprobación con una Solicitud nueva y la matriz visual completa en escritorio
    y Android 360/390 px. No hay despliegue ni habilitación productiva.
- Décimo incremento: `IUX-10 — Agregar integrantes: búsqueda e invitaciones`, adoptado por D5-080,
    ampliado por D5-081 y cerrado por D5-082. Incorpora localización opt-in de Persona,
    privada por defecto, y un directorio Owner-scoped por prefijo que expone nombre, apellido y correo
    de contacto únicamente con consentimiento vigente. Un Owner con Cuenta canónica no necesita
    Persona propia para buscar o invitar; sí requiere Grupo activo, ownership vigente y Temporada
    abierta.
- Invitaciones IUX-10: el destinatario las ve en Mis grupos y puede aceptar o declinar; el Owner
    vigente puede cancelar antes de adquirida la aceptación. La Invitación queda ligada a la
    Temporada original, sobrevive transferencias de ownership y pasa a ser gestionada por el nuevo
    Owner. Correo exacto y notificaciones externas quedan diferidos.
- Arquitectura IUX-10: Solicitud e Invitación compiten por el mismo documento determinista físico de
    `pendingGroupJoinRequestGuards`, con schema v1 compatible para Solicitud y v2 para Invitación. La
    expiración por cierre libera el guard mediante coordinación idempotente separada antes de un
    ingreso sucesor. Aceptar generaliza por origen la única capacidad canónica de Membresía y conserva
    alta, reactivación, renovación, Períodos, guards, contador, búsqueda del padrón y outbox. El
    directorio usa referencias aleatorias opacas por ciclo de consentimiento, páginas máximas de 10,
    límites operativos y techo conservador de 95 lecturas lógicas por intento.
- Fuentes IUX-10: [ficha](../implementacion/interetapa-ux-movil/IUX-10-ficha-agregar-integrantes-busqueda-invitaciones.md)
    y [addendum conjunto](../arquitectura/Documento-1-1.5-2-3-4-addendum-IUX-10-agregar-integrantes-invitaciones.md).
- Undécimo incremento: `IUX-11 — Fichas administrativas, vinculación y fusión`,
    refinado por D5-083 a D5-089. IUX-11A/A.1 e IUX-11B están cerrados e integrados en
    `dev@acc7b263`. C define identidad 1..N, preview paginado, elección separada de principal y
    Membresía ganadora, coordinación recuperable, autorización multi-Persona y conservación de raíces.
    D5-088 adopta C-N1, C-F1, C-A1 y C-C1, preview de 24 horas y ausencia de aviso dedicado. D5-089
    registra C0 cerrado técnicamente en local como preparación compatible: no habilita pluralidad,
    UI ni fusión. C1–C4 conservan dependencias y autorizaciones separadas. El correo externo y el
    directorio de Cuentas sin Persona quedan fuera.
- Fuentes IUX-11: [relevamiento](../implementacion/interetapa-ux-movil/IUX-11-relevamiento-fichas-administrativas-vinculacion-fusion.md),
    [ficha](../implementacion/interetapa-ux-movil/IUX-11-ficha-fichas-administrativas-vinculacion-fusion.md)
    y [addendum conjunto](../arquitectura/Documento-1-1.5-2-3-4-addendum-IUX-11-fichas-administrativas-vinculacion-fusion.md).
- Ampliación post-UAT IUX-10, adoptada por D5-081: el buscador incorpora limpieza accesible y reset
    por generación; la Invitación recibida se incorpora a Pendientes como `IUX-N42`; Mis grupos
    compone Solicitudes e Invitaciones en una fila contraída; e Historial de grupos pasa a Mi perfil.
    La proyección `N20_N31_V1` permanece inmutable y N42 se define en `N20_N31_N42_V2`, con generación,
    cursores y contadores propios. La implementación final compone V1 con N42 canónica en lectura y
    no materializa una segunda proyección; D5-082 registra límites, costos y compatibilidad.
- Continuidad E3: permanecen íntegros los gates productivos de E3-09/E3-10 —UAT, retiro remoto
    verificado de `onMatchClose`, compatibilidad, despliegue coordinado, reconciliación real,
    smoke/UAT y rollback—. IUX no los satisface ni los relaja.
- Fuente de detalle: [ficha IUX-01](../implementacion/interetapa-ux-movil/IUX-01-ficha-dashboard-mobile-first-pendientes.md),
    [relevamiento](../implementacion/interetapa-ux-movil/IUX-relevamiento-dashboard-mobile-first.md),
    [inventario](../implementacion/interetapa-ux-movil/IUX-inventario-candidatos-notificacion.md) y
    [ficha IUX-02](../implementacion/interetapa-ux-movil/IUX-02-ficha-consulta-global-tareas-dashboard.md),
    [evaluación arquitectónica](../implementacion/interetapa-ux-movil/IUX-evaluacion-arquitectura-proyeccion-dashboard.md)
    y [addendum IUX-02](../arquitectura/Documento-2-3-4-addendum-IUX-02-proyeccion-dashboard.md);
    [ficha IUX-03](../implementacion/interetapa-ux-movil/IUX-03-ficha-mis-grupos-mobile-first.md),
    [relevamiento IUX-03](../implementacion/interetapa-ux-movil/IUX-03-relevamiento-mis-grupos-mobile-first.md),
    [ficha IUX-04](../implementacion/interetapa-ux-movil/IUX-04-ficha-detalle-grupo-mobile-first.md),
    [relevamiento IUX-04](../implementacion/interetapa-ux-movil/IUX-04-relevamiento-detalle-grupo-mobile-first.md),
    [addendum IUX-04](../arquitectura/Documento-2-3-4-addendum-IUX-04-detalle-grupo-mobile-first.md)
    y [cierre IUX-04](../implementacion/interetapa-ux-movil/IUX-04-cierre.md);
    [ficha IUX-05](../implementacion/interetapa-ux-movil/IUX-05-ficha-economia-personal-membresia.md),
    [relevamiento IUX-05](../implementacion/interetapa-ux-movil/IUX-05-relevamiento-economia-personal-membresia.md),
    [addendum IUX-05](../arquitectura/Documento-2-3-4-addendum-IUX-05-economia-personal-membresia.md)
    y [cierre IUX-05](../implementacion/interetapa-ux-movil/IUX-05-cierre.md);
    [ficha IUX-06](../implementacion/interetapa-ux-movil/IUX-06-ficha-evolucion-grupos-mobile-first.md)
    [informe IUX-06A](../implementacion/interetapa-ux-movil/IUX-06A-informe-implementacion-explorar-grupos.md)
    e [informe IUX-06B](../implementacion/interetapa-ux-movil/IUX-06B-informe-implementacion-mis-grupos.md).


## 7.6 Etapa 4 - Partido, Torneo y CU-075

- Objetivo: separar resultado original y consecuencias competitivas.
- Fuentes de verdad: Partido para resultado; Torneo para estado competitivo.
- Dependencias: modelo de Partido, contratos, pruebas e idempotencia.
- Paralelización: puede avanzar mientras continúan Pago u Organización si sus contratos son
    estables.
- Activos: núcleo de Torneos, fixture, fases, standings y tipos TournamentMatch.
- Brechas: TECH-GAP-05 y partes de 10 y 14.
- Compatibilidad residual asignada: sustituir el catálogo legacy por una proyección pública
    deportiva aprobada. Antes de retirar sus dos GET deberán aprobarse contrato y privacidad,
    migrarse páginas y BFF, verificarse ausencia de dependencia interna, comprobarse privacidad y
    regresiones y resolverse expresamente el tratamiento de consumidores externos.
- Salida: no existe transacción ni Repositorio compartido; fallos intermedios son detectables y
    recuperables.


## 7.7 Etapa 5 - Estadísticas, Rendimiento, Actividad y recuperación

- Objetivo: separar información derivada e histórica y recuperar procesos obligatorios.
- Fuentes: proyecciones estadísticas, rendimiento, actividad, alertas y estados técnicos.
- Dependencias: fuente original estabilizada para cada proyección.
- Paralelización: puede avanzar fuente por fuente.
- Activos: groupStats, standings, ranking, alertas, historial, cron, correo y push.
- Brechas: TECH-GAP-07, 10, 13 cuando exista evidencia y 14.
- Salida: ninguna proyección actúa como autoridad; procesos obligatorios pueden detectarse,
    reintentarse o repararse.


## 7.8 Etapa 6 - Dominio Comercial

- Objetivo: implementar Plan, Suscripción, capacidades y límites preservando separación
    Deportivo-Comercial.
- Fuente de verdad: Suscripción; Plan como definición comercial.
- Dependencias: Usuario estabilizado, referencia pública de identidad y contratos de consulta
    sobre recursos limitables.
- Paralelización: puede comenzar aunque continúen correcciones deportivas no relacionadas.
- Activos: autenticación, frontend, callables y operaciones actuales de creación.
- Capacidades: consulta, cambio, renovación y cancelación de Plan/Suscripción.
- Salida: Plan no otorga permisos; Comercial no modifica recursos deportivos.


## 7.9 Etapa 7 - Entrenamiento y Seguimiento Deportivo

- Objetivo: incorporar sesiones y observaciones técnicas individuales.
- Fuentes de verdad: Entrenamiento y Observación Técnica.
- Dependencias: Grupo, Temporada, Persona y Membresía disponibles por capacidades públicas.
- Activos: UI, Firebase, notificaciones y patrones de convocatoria reutilizables sin convertir
    Entrenamiento en Partido.
- Capacidades: CU-048 a CU-053 y CU-091.
- Salida: Entrenamiento y Observación Técnica conservan Agregados, Repositorios y transacciones
    independientes.


## 7.10 Etapa 8 - Club

- Objetivo: incorporar Club sin absorber autonomía de Grupos.
- Fuente de verdad: Club.
- Dependencias: Grupo estable, autorización contextual y capacidad comercial cuando
    corresponda.
- Activos: gestión de Grupos, navegación administrativa y contratos de identidad.
- Capacidades: CU-092 a CU-096.
- Salida: Club agrupa Grupos sin incorporarlos a su Agregado ni modificar su estado interno.


## 7.11 Etapa 9 - Cierre de transición

- Objetivo: verificar que el alcance implementado no dependa del modelo anterior.
- Dependencias: cierre de etapas seleccionadas y puntos de integración.
- Brechas: TECH-GAP-15, 16, 17 y 20 cuando corresponda.
- Compatibilidad residual asignada: revisar los seis callables y las ocho rutas HTTP administrativas
    tombstone, individualmente o por familia justificada, usando inventario interno, evidencia
    externa disponible, comprobación de rechazo sin efectos y pruebas aplicables. El retiro exige
    una decisión posterior documentada; evidencia externa insuficiente requiere decidir aviso,
    compatibilidad versionada o aceptación del riesgo.
- Salida: ausencia de doble autoridad, residuos retirados o justificados, deuda aceptada y
    operación verificada.
- Evidencia: auditoría final, trazabilidad, inventario de deuda y pruebas completas del alcance.


## 7.12 Dependencias obligatorias y parciales


| Relación | Tipo | Regla |
|---|---|---|
| Etapa 0 -> todas | Obligatoria | Ninguna transición comienza sin red de seguridad mínima |
| Usuario -> Persona vinculada | Obligatoria para vinculación | Persona puede existir sin Usuario |
| Persona -> Membresía | Obligatoria | Membresía referencia Persona |
| Grupo -> Temporada | Obligatoria como referencia | No comparten Agregado |
| Persona y Grupo -> Membresía | Obligatoria | Permanecen fuera del Agregado Membresía |
| Membresía -> Pago | Parcial | Pago puede referenciarla, pero no pertenece a ella |
| Pago -> CU-075 | No obligatoria | CU-075 puede corregirse antes del cierre total de Pago |
| Partido -> Torneo en CU-075 | Obligatoria | Torneos usa capacidad pública de Partidos |
| Fuentes originales -> Estadísticas | Obligatoria | Estadísticas no precede la estabilización de su fuente |
| Usuario -> Comercial | Obligatoria | Suscripción referencia Usuario |
| Recursos deportivos consultables -> Comercial | Obligatoria para límites | Comercial consulta información mínima |
| Grupo, Temporada y Membresía -> Entrenamiento | Obligatoria | Son referencias externas |
| Persona -> Observación Técnica | Obligatoria | Es el sujeto de la observación |
| Entrenamiento -> Observación Técnica | Opcional | Sólo como origen cuando corresponda |
| Grupo -> Club | Obligatoria | Club agrupa Grupos sin absorberlos |


## 7.13 Línea transversal obligatoria

En todas las etapas se aplicarán dentro del flujo afectado:
- contratos públicos;
- Servicios de Aplicación;
- Repositorios por Agregado;
- adaptadores de infraestructura;
- retiro de acceso directo desde UI;
- pruebas de dominio, aplicación, contrato, integración y arquitectura según corresponda;
- autorización y reglas Firestore;
- observabilidad;
- checkpoints recuperables;
- retiro de estructuras anteriores;
- trazabilidad.
Esta línea no constituye una etapa independiente ni autoriza una refactorización horizontal de todo
el repositorio.


## 7.14 Regla de paralelización

Dos trabajos podrán avanzar en paralelo cuando:
- no compitan por la misma fuente de verdad;
- sus contratos mínimos estén definidos;
- no dependan de estructuras inestables del otro;
- posean pruebas independientes;
- su integración disponga de un punto explícito;
- no introduzcan ownership compartido.
La paralelización no deberá utilizarse para ocultar dependencias todavía no resueltas.

# 8. Registro de decisiones aprobadas


| ID | Decisión normativa | Estado | Momento de aplicación | Consecuencia |
|---|---|---|---|---|
| D5-001 | Documento 5 es un plan de transición, no una reescritura arquitectónica | APROBADA | Todo el documento | Docs. 1-4 conservan autoridad |
| D5-002 | Se separan estabilización, correcciones estructurales y capacidades nuevas | APROBADA | Roadmap | Las ausencias no se tratan como defectos legados |
| D5-003 | La implementación avanza por fuente de verdad y caso de uso | APROBADA | Etapas 1-8 | Cada incremento declara ownership y evidencia |
| D5-004 | La encapsulación se realiza progresivamente por flujo | APROBADA | Todas las etapas | No existe una gran refactorización horizontal |
| D5-005 | No se exige lint en cero para cerrar Etapa 0 | APROBADA | 0.E | Se utiliza baseline y no regresión |
| D5-006 | No se exige cobertura total para comenzar | APROBADA | 0.D y posteriores | Cobertura según riesgo |
| D5-007 | Cada incremento posee entrada, salida y verificación | APROBADA | Todas las etapas | No se cierra trabajo sólo por completar código |
| D5-008 | Se admite una ventana completa de mantenimiento | APROBADA | Transición física | No se exige despliegue sin interrupción |
| D5-009 | No se requiere compatibilidad con usuarios activos | APROBADA | Transición física | Se elimina compatibilidad productiva compleja |
| D5-010 | No habrá doble escritura salvo necesidad excepcional demostrada | APROBADA | Migraciones | Una sola fuente de verdad por estado original |
| D5-011 | Firestore puede reinicializarse tras verificación y autorización | APROBADA | 0.C y ejecución posterior | No se requieren backfills históricos |
| D5-012 | La eliminación de datos no se ejecuta desde el trabajo documental | APROBADA | 0.C | Requiere intervención y aprobación separadas |
| D5-013 | Temporada queda íntegramente dentro de Organización | APROBADA | Etapa 2 | No reaparece como capacidad futura |
| D5-014 | Las etapas expresan dependencias y no releases obligatorias | APROBADA | Roadmap | Permite paralelización controlada |
| D5-015 | Firebase y Next.js permanecen como tecnologías válidas | APROBADA | Todas las etapas | No se exige sustitución tecnológica |
| D5-016 | Comercial es la primera capacidad nueva priorizada | APROBADA | Etapa 6 | Puede comenzar al cumplir dependencias mínimas |
| D5-017 | Entrenamiento y Seguimiento son segunda prioridad | APROBADA | Etapa 7 | Se preservan Agregados y transacciones separados |
| D5-018 | Club es la tercera prioridad | APROBADA | Etapa 8 | Se implementa después de prioridades anteriores |
| D5-019 | Plan determina capacidades y límites, no permisos deportivos | APROBADA | Etapa 6 y seguridad | Comercial no sustituye ownership ni Membresía |
| D5-020 | Documentos 1-4 permanecen congelados | APROBADA | Todo el plan | Documento 5 sólo implementa sus decisiones |
| D5-021 | No existen usuarios activos ni datos relevantes que conservar | APROBADA | 0.C | Se simplifica la transición física |
| D5-022 | Firestore y Authentication se limpian mediante decisiones separadas | APROBADA | 0.C | Una aprobación no alcanza ambos recursos |
| D5-023 | No existen fuentes externas autoritativas | APROBADA | Todo el plan | No se diseña reconciliación externa |
| D5-024 | Visibilidad privada por defecto y pública sólo por publicación explícita | APROBADA | Seguridad y consultas | Se eliminan lecturas públicas generales |
| D5-025 | La autenticación no concede acceso operativo general | APROBADA | 0.B, 1 y posteriores | Todo acceso privado requiere autorización contextual |
| D5-026 | Roles deportivos derivan del contexto, no del Plan | APROBADA | Etapas 1, 2 y 6 | Se retira rol global como autoridad futura |
| D5-027 | Organización, Pago y Partido-Torneo pueden avanzar parcialmente en paralelo | APROBADA | Etapas 2-4 | Se elimina cascada rígida |
| D5-028 | La ausencia de datos simplifica la migración física, no la corrección del código | APROBADA | Transición estructural | Ownership, contratos y UoW siguen siendo obligatorios |
| D5-029 | Authentication puede descartarse si su verificación separada lo permite | APROBADA | Ejecución posterior de 0.C | Requiere confirmación final independiente |
| D5-030 | El retiro forma parte de cada migración | APROBADA | Etapas 1-8 | Se evita acumular una refactorización final |
| D5-031 | Las correcciones de seguridad deben estar implementadas, versionadas y probadas para cerrar Etapa 0 | APROBADA | 0.B y gate de Etapa 1 | Un diseño de parche no es evidencia suficiente |
| D5-032 | El despliegue remoto de seguridad puede coordinarse con la futura habilitación | APROBADA | Salida de Etapa 0 | Código y pruebas locales son obligatorios; despliegue remoto puede diferirse |
| D5-033 | Los campos Firestore no se deducen automáticamente de Agregados | APROBADA | Cada Ficha de Incremento | Persistencia se diseña con casos de uso, consultas y seguridad |
| D5-034 | El frontend forma parte del mismo incremento | APROBADA | Cada Ficha de Incremento | No se posterga hasta terminar el backend |
| D5-035 | Una regla funcional faltante debe señalarse antes de programar | APROBADA | Gobierno de incrementos | No se inventan reglas fundamentales |
| D5-036 | Documento 5 se actualiza por cierre de etapa o cambio real de plan | APROBADA | Gobierno documental | Fichas, informes y cierres conservan el detalle de implementación |
| D5-037 | Etapas 0 y 1 se encuentran cerradas | APROBADA | Cierre consolidado | Etapa 2 queda habilitada para definición |
| D5-038 | No existe un incremento técnico E1-04 | APROBADA | Cierre de Etapa 1 | La revisión consolidada es documental y no amplía Etapa 1 |
| D5-039 | El siguiente incremento funcional es E2-01 — Creación de Grupo mínimo y ownership contextual | APROBADA | Entrada de Etapa 2 | Grupo y Owner se establecen en un mismo corte vertical |
| D5-040 | La condición de Owner no crea automáticamente una Membresía | APROBADA | Etapa 2 | Membresía requiere Persona, Grupo y Temporada abierta |
| D5-041 | CU-013 puede satisfacer su gate mediante diferimiento funcional explícito, deuda visible y condición verificable de reapertura; no cuenta como implementado | APROBADA | Etapa 2 / CU-013 | Sólo después de completar los demás gates y repetir E2-14 puede evaluarse el cierre; E3 no se habilita automáticamente |
| D5-042 | Posición, dorsal y observaciones de CU-026 pueden satisfacer su tratamiento de salida mediante diferimiento explícito por atributo; cargo conserva cobertura parcial y CU-026 no cuenta como completamente implementado | APROBADA | Etapa 2 / CU-026 | No bloquean por sí solos después de completar los demás gates y repetir E2-14; cada atributo se reabre antes de una utilidad que lo necesite |
| D5-043 | CU-034–CU-038 pueden satisfacer su tratamiento de salida mediante diferimiento hasta la primera capacidad real delegable, sin perfiles ni asignaciones especulativas | APROBADA | Etapa 2 / CU-034–CU-038 | No bloquean por sí solos después de completar los demás gates y repetir E2-14; antes de delegar deben aprobarse perfiles, capacidades, asignación, revocación, alcance y revalidación backend |
| D5-044 | La compatibilidad residual se conserva y asigna por superficie: seis callables y ocho rutas HTTP tombstone a Etapa 9; dos GET de catálogo legacy a Etapa 4 junto con su proyección pública deportiva sustituta | APROBADA | Etapas 2, 4 y 9 / E2-COMP-01 | Resuelve la asignación documental para repetir E2-14; cada retiro requiere condiciones verificadas y una decisión posterior, sin inferir ausencia de consumidores externos |
| D5-045 | Se acepta de forma acotada el riesgo residual del incidente intermitente entre edición de cargo y finalización administrativa, con causa histórica desconocida y observabilidad técnica incorporada | APROBADA | Cierre E2-14 y Etapa 2 | Cierra administrativamente con riesgo residual aceptado y habilita E3 sólo para definición; no aprueba retroactivamente la auditoría `230/232`, no declara resuelto el incidente ni autoriza producción o deploy |
| D5-046 | E3-01 inicia Pago con conceptos, ocurrencias, obligaciones por Membresía y consultas Owner/propias; adopta DEC-E3-01 y sus addenda, manteniendo el retiro de autoridad económica legacy como gate de E3 | APROBADA | Etapa 3 / E3-01 | La ficha queda `LISTA PARA IMPLEMENTAR`, pero código y cada incremento posterior requieren autorización separada; D5-043 se conserva antes de delegar y D5-044 no se adelanta |
| D5-047 | E3-02 adopta `GROUP_TREASURY` exclusivamente de consulta y el addendum conjunto de Documentos 2/3/4; satisface la reapertura de D5-043 sólo para esta primera capacidad delegable | APROBADA | Etapa 3 / E3-02 / CU-036–CU-038 parcial | La ficha queda `LISTO PARA IMPLEMENTAR — REQUIERE AUTORIZACIÓN SEPARADA`; CU-034/CU-035 y la cobertura restante continúan pendientes; D5-044, D5-045 y el gate económico de E3 no cambian |
| D5-048 | E3-03 adopta DEC-E3-03 y el addendum conjunto de Documentos 1/1.5/2/3/4; incorpora Entrega informada como Agregado independiente, revisión explícita, confirmación/reversión atómicas y `GROUP_PAYMENT_NOTICE_REVIEW` como capacidad fija separada | APROBADA | Etapa 3 / E3-03 / obligaciones por Membresía | La ficha queda `LISTO PARA IMPLEMENTAR — REQUIERE AUTORIZACIÓN SEPARADA`; Pago conserva toda autoridad económica, `GROUP_TREASURY` sigue read-only, los diferimientos restantes de roles/permisos, D5-044, D5-045 y el gate económico de E3 no cambian; cada incremento posterior requiere autorización independiente |
| D5-049 | E3-04 adopta DEC-E3-04 y el addendum conjunto de Documentos 1/1.5/2/3/4; generaliza Recepción con orígenes `INFORMED | ADMINISTRATIVE`, registro administrativo multiobligación, coordinación explícita con avisos y `GROUP_DIRECT_PAYMENT_RECORD` | APROBADA | Etapa 3 / E3-04 / obligaciones por Membresía | La ficha queda `LISTO PARA IMPLEMENTAR — REQUIERE AUTORIZACIÓN SEPARADA`; D5-043 queda resuelta sólo para esta capacidad fija; Pago conserva autoridad económica, `GROUP_TREASURY` sigue read-only, `GROUP_PAYMENT_NOTICE_REVIEW` no habilita registro directo y los demás diferimientos de roles/permisos, D5-044, D5-045, Auth/UAT y el gate económico legacy no cambian |
| D5-050 | E3-05 adopta DEC-E3-05 y el addendum conjunto de Documentos 2/3/4; incorpora anulación Owner-only de obligación indebida sin aplicaciones ni aviso pendiente, preservando identidad, principal, snapshots y generación | APROBADA | Etapa 3 / E3-05 / CU-081 focal | La ficha queda `LISTO PARA IMPLEMENTAR — REQUIERE AUTORIZACIÓN SEPARADA`; el gate ejecutable de avisos es el primero de una futura implementación y puede detener esa parte; corrección, condonación, obligaciones con aplicaciones, devolución, permisos nuevos y Caja siguen fuera; D5-044, D5-045, Auth/UAT y gate económico legacy no cambian |
| D5-051 | E3-06 adopta DEC-E3-06 y el addendum conjunto de Documentos 2/3/4; incorpora corrección individual Owner-only del principal exigible, preserva evidencia original e historia y armoniza anulación posterior estricta | APROBADA | Etapa 3 / E3-06 | La ficha queda `LISTO PARA IMPLEMENTAR — REQUIERE AUTORIZACIÓN SEPARADA`; condonación, Caja, devolución, restablecimiento/reemplazo y permisos nuevos siguen fuera; D5-044, D5-045, Auth/UAT y gate económico legacy no cambian |
| D5-052 | E3-07 adopta DEC-E3-07, D01–D11, R01, R02=A y el addendum conjunto de Documentos 2/3/4; incorpora condonación individual Owner-only total/parcial y reversión completa de un hecho erróneo dentro de Pago | APROBADA | Etapa 3 / E3-07 | La ficha queda `LISTO PARA IMPLEMENTAR — REQUIERE AUTORIZACIÓN SEPARADA`; los gates ejecutables permanecen no comprobados y no se autorizan código, producción o cierre; D5-044, D5-045, Auth/UAT y gate económico legacy no cambian |
| D5-053 | E3-08 adopta DEC-E3-08, D01–D04=A y el addendum conjunto de Documentos 2/3/4; incorpora consulta derivada read-only de movimientos de ingresos registrados y amplía `GROUP_TREASURY` explícitamente sólo para esa lectura | APROBADA | Etapa 3 / E3-08 | La ficha queda `LISTO PARA IMPLEMENTAR — REQUIERE AUTORIZACIÓN SEPARADA`; los gates A/B permanecen no comprobados, no se declara Caja/balance completo y D5-044, D5-045, Auth/UAT, baseline y gate económico legacy no cambian |
| D5-054 | E3-08 adopta la alternativa B y sustituye D5-053 sólo en entrega, paginación y frecuencia de autorización: respuesta única de hasta 1.000 movimientos mínimos y totales exactos, paginación visual 20/50 y autorización por apertura/refresh/cambio de rango | APROBADA | Etapa 3 / E3-08 | D5-053 y la evidencia A permanecen históricos; ficha, DEC y addendum actualizados quedan adoptados y `LISTO PARA IMPLEMENTAR — REQUIERE AUTORIZACIÓN SEPARADA`; siguen pendientes callable real local, heap/render/accesibilidad de navegador y evaluación operativa sin presupuesto productivo aprobado; D5-044, D5-045, Auth/UAT, baseline y gate económico legacy no cambian |
| D5-055 | E3-09 adopta DEC-E3-09, D01=A, D02=A, D03=A y el addendum conjunto de Documentos 2/3/4; retira la autoridad económica de `participations.pagoEstado` en partidos sociales sin reemplazo vinculado a Pago, conserva historia inerte, cierre explícito deportivo y `updatePagoEstado` como tombstone estable sin efectos | APROBADA | Etapa 3 / E3-09 / partidos sociales | La ficha queda `LISTO PARA IMPLEMENTAR — REQUIERE AUTORIZACIÓN SEPARADA`; el rollout futuro debe retirar código/export y eliminar o deshabilitar explícitamente la función remota `onMatchClose`, sin inferirlo de la omisión del export; no cambia Pago ni crea asociaciones retroactivas; D5-044, D5-045, Auth/UAT y baseline permanecen, y el retiro económico de inscripciones/equipos de Torneo sigue como gate obligatorio separado |
| D5-056 | Separa exclusivamente para E3-09 el cierre técnico local integrado de la habilitación productiva; adopta la evidencia técnica existente sin reducir verificaciones ni extender la regla a otros incrementos | APROBADA | Etapa 3 / cierre E3-09 / continuidad E3-10 | E3-09 queda cerrado sólo en su alcance técnico local y E3-10 habilitado únicamente para definición; UAT humana continúa no ejecutada/no aprobada y es obligatoria antes de habilitar el recorrido a usuarios; el rollout debe eliminar o deshabilitar `onMatchClose` remoto y verificar su ausencia operativa antes de afirmar retiro efectivo desplegado; gate económico residual de Torneo y Etapa 3 permanecen abiertos |
| D5-057 | E3-10 adopta D01–D05=A, DEC-E3-10 y el addendum conjunto a Documentos 2/3/4; retira economía legacy de Torneo, inscripciones y equipos sin reemplazo vinculado a Pago, conserva historia inerte, tombstone estable, rechazo atómico de campos retirados, Rules deportivas granulares y reconciliación de alertas | APROBADA | Etapa 3 / E3-10 / Torneos | La ficha queda `LISTO PARA IMPLEMENTAR — REQUIERE AUTORIZACIÓN SEPARADA`; cierre técnico local y habilitación productiva se separan por decisión propia de E3-10 sin extender D5-056; acceso remoto, reconciliación real, compatibilidad externa, UAT y rollout permanecen productivos; no cierra el gate completo ni Etapa 3 y preserva E3-09, D5-044, D5-045 y Auth/UAT aislada |
| D5-058 | Incorpora la interetapa UX móvil `IUX` entre E3 y E4 sin renumeración y aprueba el alcance funcional y las exclusiones de `IUX-01 — Dashboard mobile-first y adaptación de pendientes existentes` | APROBADA | IUX / IUX-01 / dashboard | Al registrarse D5-058 quedó pendiente una propuesta no adoptada de listener inicial + allowlist + paginación frontend hasta 100 documentos; D5-059 la descarta. Roles/permisos, navbar/sidebar, “Requiere tu atención”, Agenda y notificaciones quedan fuera; no cierra E3, no habilita E4 ni altera sus gates productivos |
| D5-059 | Precisa Pendientes como tareas vigentes y accionables por el usuario en todos sus Grupos relevantes, separa tarea, notificación y destacado, y descarta la estrategia basada en contenido legacy de Torneos | APROBADA | IUX / IUX-01 / Pendientes | Sustituye la propuesta técnica pendiente registrada en D5-058: no se adoptan allowlist de nueve tipos, paginación suplementaria, techo de 100 documentos ni textos de avisos de Torneos; `pendingAlerts` no es fuente obligatoria. La selección de tipos quedó entonces pendiente y fue resuelta después por D5-060; al registrarse esta decisión, la división con IUX-02 todavía estaba pendiente y fue resuelta por D5-061. No autoriza implementación ni altera E3/E4 |
| D5-060 | Selecciona para la cobertura inicial de Pendientes una tarea por solicitud de ingreso accionable (`IUX-N20`) y una por entrega de pago revisable (`IUX-N31`) | APROBADA | IUX / IUX-01 / IUX-02 | `IUX-N30` y todos los demás candidatos quedan fuera; campana, destacados, prioridad y vigencia permanecen sin asignar. La selección fue funcional y no aprobó por sí sola implementación, consulta física, índices, persistencia ni despliegue; D5-061 resuelve posteriormente la arquitectura |
| D5-061 | Adopta para IUX-02 la arquitectura B y su addendum: proyección derivada por usuario N20+N31, scope/revisión y outbox atómicos, proyector idempotente con avance contiguo, contadores por usuario/Grupo, consulta backend autorizada, reconstrucción/reconciliación, retención operativa y cadencia de pantalla | APROBADA | IUX / IUX-01 / IUX-02 / Documentos 2-3-4 | IUX-02 permanece una ficha con cortes internos IUX-02A/IUX-02B y se ejecuta antes de la integración visual IUX-01. Adopta retención de 30 días sin expirar tareas vigentes y objetivos provisionales 30 s / 5 min / 24 h sujetos a medición. IUX-01/IUX-02 quedan `LISTOS PARA IMPLEMENTAR — REQUIEREN AUTORIZACIÓN SEPARADA`; habilitación coordinada exige backfill, seguridad, rendimiento, pruebas y UAT. No autoriza código/producción, no satisface gates E3 ni habilita E4 |
| D5-062 | Adopta `IUX-03 — “Mis grupos” mobile-first y acceso “Mi participación”`, sus decisiones D01–D05 y el contrato contextual mínimo de Membresía propia por Grupo; corrige además la fotografía de integración técnica local de IUX-01 e IUX-02A/B | APROBADA | IUX / IUX-03 / `/dashboard/groups` | IUX-03 queda `LISTO PARA IMPLEMENTAR — REQUIERE AUTORIZACIÓN SEPARADA`: unifica relaciones sin inferencias, conserva resultados acreditados con cobertura parcial explícita, historial lazy por `rowKey`, orden español estable, límite técnico provisional y destinos según autorización; agrega la ruta member-safe sin administración ni permisos nuevos y resuelve capabilities sólo al abrir. No crea proyección/persistencia/Rules/Plan. IUX-01 e IUX-02A/B están integrados técnicamente en local, pero IUX-02 completo sigue abierto sin habilitación productiva. No cierra IUX/E3 ni habilita E4 |
| D5-063 | Registra el cierre de `IUX-03` en su alcance local, la UAT humana aprobada y la ampliación de badges contextuales N20/N31 por tarjeta reutilizando los contadores autorizados de IUX-02 | APROBADA | IUX / IUX-03 / cierre local | IUX-03 queda implementado, validado y aprobado localmente; la observación de mejor velocidad/consumo con frontend compilado no caracteriza producción ni descarta fugas de larga duración. No acredita Android real. IUX-02 conserva pendientes backfill/seguridad/operación/rendimiento/rollout productivos; no cierra IUX/E3 ni habilita E4 |
| D5-064 | Adopta `IUX-04 — detalle de Grupo mobile-first`, D01, D03–D07 y el addendum focal: navegación Owner por rutas, Resumen interno, filtro contextual N20/N31 compatible, `/members`, deep-links compatibles, copia accesible y diferimiento del total de roster | APROBADA | IUX / IUX-04 / detalle de Grupo / Documentos 2-3-4 | D07 supera D02 sólo dentro de IUX-04: no hay `totalItems`, count físico, barrido, límite ni proyección/contador; se conserva la definición futura. La ficha queda `LISTO PARA IMPLEMENTAR — REQUIERE AUTORIZACIÓN SEPARADA`. No autoriza código/índices/deploy, no cierra IUX/E3, no habilita E4 ni satisface gates productivos IUX-02 |
| D5-065 | Autoriza para la UAT IUX-04 la inicializacion automatica de cobertura y adopta IUX-04-D08-A: alta directa de Grupo canonico v3 con `ownershipRevision=1`, guard, scope y evento determinista atomicos | APROBADA; D08-A ADOPTADA | IUX / IUX-04 / IUX-02A / alta de Grupo | Reutiliza outbox, trigger, worker y reconciliacion. `activateOnComplete` se limita a la inicializacion live completa; backfill/rebuild conservan activacion explicita. No autoriza READY sintetico, writes desde readers, nueva proyeccion, permisos, migracion masiva ni despliegue. Cuenta sin Grupos conserva `no-contexts-v1`; v1 previos requieren evolucion canonica separada. No declara UAT ni layout resueltos, no cierra IUX/E3. |
| D5-066 | Registra la implementación y cierre técnico local de IUX-04, incluida D08-A, con D07 diferida y evidencia humana acotada | CERRADO TÉCNICAMENTE EN LOCAL | IUX / IUX-04 / detalle de Grupo | Las regresiones acreditan alta v3, idempotencia/recuperación, cobertura global/contextual y N20/N31. La confirmación humana sólo cubre N20 en Inicio/Novedades y la desaparición del doble scroll/espacio inferior en el recorrido observado; no acredita N31, concurrencia, zoom 200 %, Android real ni lector de pantalla. No cierra IUX/E3, no habilita E4 ni satisface gates productivos IUX-02. |
| D5-067 | Adopta `IUX-05 — Economía personal por Membresía`, D01–D07 y el addendum conjunto a Documentos 2/3/4: raíz acreditada completa sin renovaciones, Obligaciones/Avisos/Pagos registrados independientes, aplicaciones propias minimizadas y primer corte sin resumen agregado | APROBADA | IUX / IUX-05 / `/dashboard/groups/{groupId}/membership` | IUX-05 queda `LISTO PARA IMPLEMENTAR — REQUIERE AUTORIZACIÓN SEPARADA`; reutiliza sin ampliar `getMyCurrentGroupMembershipContext`, páginas máximas 20, cursores ligados, presupuestos por intento 30/30/51/72 y un índice informado confirmado quedan definidos. La facturación/latencia y la validación remota del índice son gates. No autoriza código/índices/deploy, no crea writers/proyección/permisos, conserva `Mis obligaciones`, UAT complementaria IUX-04 y gates productivos IUX-02/E3; no cierra IUX/E3 ni habilita E4. |
| D5-068 | Registra la implementación y cierre técnico local de IUX-05, incluida la navegación contextual, lectores SUBJECT read-only, evidencia acotada de avisos pendientes y localización sin duplicación por `deliveryId` | CERRADO TÉCNICAMENTE EN LOCAL; UAT HUMANA ACOTADA APROBADA | IUX / IUX-05 / cierre local | Obligaciones adopta presupuestos lógicos máximos de 46 lecturas en primera página y 47 en continuación por intento; reintentos se contabilizan aparte y no representan facturación ni latencia productiva. La aprobación humana cubre sólo los recorridos informados. Validación/construcción remota del índice, rendimiento productivo, rollout y matriz complementaria permanecen como gates. Conserva pendientes IUX-04 e IUX-02/E3; no cierra IUX/E3 ni habilita E4. |
| D5-069 | Adopta `IUX-06 — Evolución de Grupos, Explorar e Integrantes`: A amplía el catálogo a Vóley, Fútbol, Básquet, Handball, Hockey, Rugby, Tenis, Pádel y Otro, incorpora publicación Owner y Explorar con privacidad por defecto; B reorganiza Mis grupos, solicitudes propias e historia finalizada; C1 fusiona Tu Membresía con Integrantes; C2 define total exacto y búsqueda completa; D separa Conceptos, Deudas, avisos e Historial | APROBADA | IUX / IUX-06 / Grupos / Integrantes / Economía | IUX-06A, B, C1 y D quedan `LISTOS PARA IMPLEMENTAR — REQUIEREN AUTORIZACIÓN POSTERIOR`; A es el primer corte recomendado. C2 queda definido funcionalmente pero no listo hasta resolver P01 (conteo exacto) y P02 (búsqueda completa). `Otro` no admite texto libre y el deporte no cambia comportamiento. Publicación no altera enlace ni solicitudes. Se preservan permisos, deep-links y gates IUX-02/E3; no autoriza código, configuración, índices, Rules, datos, migración, deploy ni producción. |
| D5-070 | Registra la implementación y cierre técnico local de `IUX-06A — Explorar grupos`, incluidos catálogo compatible, privacidad por defecto, publicación Owner, descubrimiento mínimo, Solicitud canónica y ajustes de navegación/presentación surgidos de UAT | CERRADO TÉCNICAMENTE EN LOCAL; UAT HUMANA ACOTADA | IUX / IUX-06A / Explorar grupos | Gates locales completos y Emulator acreditan contratos, autorización, privacidad, duplicados y compatibilidad. La aceptación humana cubre las pestañas integradas de Economía y el recorrido aviso pendiente → Ver solicitud propia → Cancelar; sidebar y pestañas del detalle requieren reconfirmación autenticada. Economía fue un cambio visual: Conceptos y la reorganización siguen en IUX-06D. B, C1, C2 y D permanecen fuera; no hay deploy ni habilitación productiva y no se relajan gates IUX-02/E3. |
| D5-071 | Registra la implementación y cierre técnico local de `IUX-06B — Mis grupos`: relaciones actuales deduplicadas, Solicitudes propias pendientes cancelables e Historial lazy paginado de Membresías finalizadas, incluidas las correcciones UAT de cobertura inicial y catálogo deportivo | CERRADO TÉCNICAMENTE EN LOCAL; UAT HUMANA ACOTADA APROBADA | IUX / IUX-06B / Mis grupos | El HTTP 400 se debía a una validación residual `deporte === "voleibol"`; el contrato ahora acepta el catálogo canónico y se prueba con fútbol. La regresión separa administración y Membresía, incluido Owner sin Membresía. La aceptación humana acredita el mismo Grupo UAT en `Todos`, `Administro` e `Integro`, Solicitudes pendientes/cancelación y Novedades/Integrantes sin recarga. Historial, paginación, reactivación, empates y estructura responsive tienen evidencia automatizada; Historial real y revisión visual completa 360/390 px/escritorio siguen pendientes. C1, C2 y D quedan fuera; no hay deploy ni habilitación productiva. |
| D5-072 | Registra la implementación y cierre técnico local de `IUX-06C1 — Integrantes y Tu membresía`: padrón unificado en filas desplegables, Owner primero y sin duplicados, acciones canónicas, responsive y accesibilidad de teclado, incluidas las correcciones UAT de presentación y de lectura tardía posterior a aprobación | CERRADO TÉCNICAMENTE EN LOCAL; UAT HUMANA COMPLEMENTARIA PENDIENTE | IUX / IUX-06C1 / Integrantes / Solicitudes | Owner inicia contraído con o sin Membresía; conserva el flujo de Persona y Temporada, muestra `ACTIVA` sin ID de Temporada y usa los textos finales. La carrera `REQUEST_NOT_PENDING` provenía de una lectura deep-link anterior, no del comando confirmado: la Solicitud terminal se retira, el padrón se refresca y no se repite la aprobación. Dos cuentas UAT acreditan decisión `APPROVED`, persistencia, Membresía activa, Pendientes vacío y lectura member-scoped. La reproducción técnica y los gates locales están completos; aprobación post-corrección con una Solicitud humana nueva y revisión visual integral escritorio/Android siguen pendientes. C2/D y gates IUX-02/E3 no cambian; no hay deploy ni habilitación productiva. |
| D5-073 | Adopta, implementa y cierra localmente `IUX-06C2-P01 — total exacto de integrantes` mediante contador derivado por Grupo y Temporada, contribuciones idempotentes por Membresía y generaciones reconciliables | CERRADO TÉCNICAMENTE EN LOCAL; UAT HUMANA APROBADA | IUX / IUX-06C2 / P01 / Integrantes | Todos los writers canónicos de alta, aprobación, reactivación, renovación, salida y finalización actualizan el contador en la transacción de la Membresía. `NO_OPEN_SEASON` confirma cero sin Temporada abierta; `READY` acredita cero o el total exacto de la Temporada abierta; `UNAVAILABLE` o error preservan la indisponibilidad cuando el total no puede determinarse. La consulta y reconciliación requieren Owner en backend; el Owner sólo cuenta con Membresía activa válida. UAT acredita la presentación final y Emulator fija sin Temporada `0` → Temporada vacía `0` → alta `1` → finalización `0`, además de comparación multipágina, reintentos, concurrencia, datos anteriores y cambio de Temporada. P02 queda fuera y pendiente; no hay migración, deploy ni habilitación productiva. |
| D5-074 | Adopta e implementa localmente `IUX-06C2-P02 — búsqueda completa de integrantes` mediante proyección privada generacional por Membresía activa y prefijos normalizados de cada palabra | IMPLEMENTADO LOCALMENTE; EMULATOR APROBADO; UAT PENDIENTE | IUX / IUX-06C2 / P02 / Integrantes | Desde tres caracteres busca el comienzo de cualquier palabra sin distinguir mayúsculas ni tildes sobre toda la Temporada abierta, no sólo páginas cargadas. Backend revalida Owner, scope y Membresía; cursor liga actor, Grupo, Temporada y término. Una fila determinista evita duplicados entre palabras y páginas. Altas, aprobaciones, reactivaciones, renovaciones, salidas y finalizaciones actualizan la proyección en la transacción canónica; datos anteriores se cargan con generación reconciliable. `Sin resultados` exige cobertura `READY`; error o incompatibilidad no se convierten en vacío. El modelo vigente no admite edición nominal posterior a `ensureMyPerson`; cualquier writer futuro deberá mantener la proyección antes de habilitarse. Sin deploy ni habilitación productiva. |
| D5-075 | Registra la implementación, UAT humana aprobada y cierre local de `IUX-06D — Reorganización de Economía del grupo`, incluidos el lector Owner-only de avisos resueltos y los ajustes visuales finales | CERRADO TÉCNICAMENTE EN LOCAL; UAT HUMANA APROBADA | IUX / IUX-06D / Economía / cierre local | El build `NlxWGcw83yQphYlrWDiE2` ordena Deudas, Pagos informados, Historial y Conceptos; separa avisos pendientes/resueltos e ingresos sin duplicar pagos; conserva capabilities, archivo y deep-links. UAT acredita la reorganización y los ajustes de salida discreta, encabezados uniformes, entrada a Integrantes sin salto e Historia contraída. Automatización cubre autorización, estados, relación administrativa, reversión, navegación, foco y responsive. Lint focal pasa; lint global mantiene 31 errores y 8 warnings preexistentes. Datos UAT preservados; sin deploy ni habilitación productiva. |
| D5-076 | Consolida el cierre documental de `IUX-06` desde `dev@ee909ca98d493f47ee40c9779c7b139ab271c69d`, que integra A, B, C1, C2-P01, C2-P02 y D | INTEGRADO EN DEV; UAT HUMANA COMPLEMENTARIA PENDIENTE | IUX / IUX-06 / cierre consolidado | Integraciones: A `f244675`, B `e1fbb05`, C1 `7d471b5`, C2-P01 `a3c8b6e`, C2-P02 `953984b` y D `ee909ca`. La automatización y UAT efectiva quedan discriminadas en la ficha IUX-06. Para una prueba MVP con usuarios condicionan los recorridos correspondientes: Historial de Membresías con datos reales, aprobación humana de una Solicitud nueva post-corrección C1 y Android 360/390 px en gestión de grupos, membresías e Integrantes. La matriz visual exhaustiva, carreras manuales adicionales y accesibilidad ampliada pueden completarse después si se excluyen del guion MVP. D5-075 se conserva; no hay cambios de código, deploy ni habilitación productiva. |
| D5-080 | Adopta `IUX-10 — Agregar integrantes: búsqueda e invitaciones`, D01–D14 y el addendum conjunto a Documentos 1/1.5/2/3/4: localización opt-in, directorio privado, Invitación separada, exclusión compatible con Solicitudes y aceptación mediante el writer canónico de Membresía | APROBADA; LISTA PARA IMPLEMENTAR CON AUTORIZACIÓN SEPARADA | IUX / IUX-10 / Integrantes / Invitaciones / Identidad / Organización | Owner sin Persona puede buscar/invitar con Grupo activo y Temporada abierta; destinatario exige vínculo Persona válido. Invitaciones se responden en Mis grupos, pertenecen a la Temporada original, sobreviven transferencias y admiten cancelación por Owner vigente. Se conserva `pendingGroupJoinRequestGuards` como autoridad física v1/v2; expiración libera de forma recuperable; Membresía conserva alta/reactivación/renovación, contador, padrón y outbox. Directorio máximo 10, rate limits y techo conservador 95 lecturas; `candidateRef` es aleatorio opaco con revalidación, no firmado. Correo exacto/notificaciones externas quedan fuera. No autoriza código, índices, Rules, datos, migración, commit, push, deploy ni producción; no cierra IUX-02/E3 ni habilita E4. |
| D5-081 | Adopta la ampliación post-UAT de IUX-10: limpieza accesible del buscador; Invitación recibida `IUX-N42` en Pendientes; composición contraída de Solicitudes e Invitaciones en Mis grupos; e Historial de grupos en Mi perfil | IMPLEMENTADA; CERRADA POR D5-082 | IUX / IUX-10 / IUX-02 / Mis grupos / Historial | N42 pertenece al destinatario y muestra Grupo, Temporada y Ver invitación; Solicitud enviada sigue siendo espera del solicitante. `N20_N31_V1` no cambia y los consumidores contextuales permanecen en V1. Mis grupos sólo acredita vacío tras ambas consultas exitosas. Historial reutiliza `listMyGroupMembershipHistory`, muestra sólo finalizadas de a cinco y etiqueta el último Período sin inferir continuidad. El mecanismo V2 efectivo y sus gates quedan registrados en D5-082. No quedan decisiones funcionales nuevas pendientes. |
| D5-082 | Registra implementación, validación, UAT aprobada y cierre de IUX-10/D5-081; adopta la composición de lectura efectiva de `N20_N31_N42_V2` | CERRADA; UAT APROBADA; INTEGRACIÓN Y PUSH AUTORIZADOS | IUX / IUX-10 / D5-081 / cierre | BUILD_ID aprobado `y4yCbXKTQaTuXSSZFByXH`; implementación `89b4b252415d2782c7bfabb2d9c0277174180af7`. V2 compone la proyección V1 inmutable con Invitaciones pendientes canónicas revalidadas; usa generación `live-v2.<generation-v1>`, cursor firmado propio, totales de la unión y continuación live deduplicable. Fuentes de 10 con fusible de 100 páginas; una página N42 completa cuesta hasta 43 lecturas lógicas aproximadas además de V1. No hubo rebuild V2 ni despliegue. Secretos estables, índices remotos, medición productiva y rollout/rollback siguen pendientes. Suite focal `12/12`, Emulator aislado `1/1`, build/TypeScript/lint/diff OK; suite general `490/491`, con IUX-06A reproducible en `dev@2d5a4b4`. |
| D5-083 | Adopta el refinamiento documental de `IUX-11 — Fichas administrativas, vinculación y fusión`: alta administrativa con correo opcional y economía; candidatura interna por correo verificado; una ficha principal con asignaciones trazables; y finalización canónica elegida de Membresía activa duplicada sin alterar economía | APROBADA DOCUMENTALMENTE; IUX-11A LISTO CON AUTORIZACIÓN SEPARADA; IUX-11B/C NO LISTOS | IUX / IUX-11 / Identidad / Integrantes / Membresías / Economía | No impone unicidad de Persona por correo ni reescribe `personId`/`membershipId`. A adopta custodia por Owner vigente, transferencia contextual, corrección en Grupo archivado, delete bloqueado por Membresía/custodia y `ORPHANED_CUSTODY` sin autoridad residual ante ausencia anómala; creación/corrección quedan atómicas, idempotentes y recuperables. Archivo, cierre y finalización no bloquean vinculación futura. `users.personaId` queda propuesto como proyección de principal. B/C siguen no listos hasta elegir contratos de rechazo, nombre, fusiones sucesivas, admisiones pendientes y capabilities, además de retención. Aviso por correo diferido. No autoriza código, configuración, índices, Rules, datos, migración, commit, push, despliegue ni producción. |


| D5-084 | Registra UAT satisfactoria de IUX-11A y adopta su refinamiento documental post-UAT: modal accesible, edición acreditada por fila, caja única con pestañas Integrantes/No integrantes/Invitaciones, lector paginado de custodias sin activa y reincorporación canónica | IUX-11A VALIDADO EN UAT; IUX-11A.1 DEFINIDO Y NO AUTORIZADO; DIRECTORIO AMPLIADO NO LISTO | IUX / IUX-11A / Integrantes / Custodia / Invitaciones / Directorio | A.1 conserva precondiciones de A: corrección en Grupo activo/archivado, alta/reincorporación sólo con Grupo activo y Temporada abierta. No integrantes es Owner-only, máximo 20 y excluye toda activa del Grupo; incluye finalizadas y temporadas anteriores. Invitaciones pagina cinco, pendientes antes que terminales, con lectura histórica y cancelación canónica de pendientes por el Owner vigente también en Grupo archivado; crear/aceptar sigue prohibido y el reader IUX-10 debe desacoplarse de `ownedOpen`. Reincorporación prepara `CREATE/REACTIVATE/RENEW` sobre el writer vigente. Ampliar búsqueda a Cuenta sin Persona se separa: requiere Nombre/Apellido explícitos, opt-in revocable, referencia opaca, decisión sobre correo, carrera con `ensureMyPerson`, retención y defensa contra enumeración; no usa `displayName`, no localiza por defecto y no vincula automáticamente. Este paso es documental: preserva implementación, `visuals/` y datos UAT; sin commit, push ni deploy. |
| D5-085 | Registra implementación, validación, UAT humana aprobada y cierre de IUX-11A/IUX-11A.1 | CERRADA; UAT APROBADA; INTEGRACIÓN Y PUSH AUTORIZADOS | IUX / IUX-11A / IUX-11A.1 / cierre | BUILD_ID aprobado `gdZvN1YTNPMteaRxngA6N`; definición `5f01f6116ca6fab655aa44a053563cb75e7cfdfd`; implementación/pruebas `67030348fbcc37d937a131dc60d87221e93a3dee`. Emulator aislado `1/1` acredita alta con/sin correo, recovery, corrección, custodia, `CREATE/REACTIVATE/RENEW`, rechazo de preview stale, contador, padrón, búsqueda, obligación y pago de ficha sin Cuenta. TypeScript, lint baseline, sintaxis `556/556`, focales `5/5`, build y diff pasan. Suite general `492/493`: deuda previa `iux06aPresentation.test.js:41`, reproducida `2/3`, exige `gridTemplateColumns` retirado por IUX-06D. Vinculación B, fusión C, correo externo D y directorio de Cuenta sin Persona permanecen pendientes. Sin despliegue ni cambios de datos UAT. |
| D5-086 | Adopta el cierre funcional y técnico documental de `IUX-11B — candidatura y adopción` | APROBADA DOCUMENTALMENTE; IUX-11B LISTO PARA IMPLEMENTAR CON AUTORIZACIÓN SEPARADA | IUX / IUX-11B / Identidad / Ficha personal / Vinculación | Coincidencia con correo primario verificado por Firebase Auth/Admin; sin correo no hay candidatura. **Ahora no** cierra sin suspender. Rechazo por Cuenta + Persona retira sugerencia, sobrevive cambios/ida-vuelta del correo y sólo reconsideración explícita lo levanta. Sin Persona, adopción atómica usa `users.personaId` como barrera compartida con `ensureMyPerson` y guard inverso por Persona; con Persona, `RECOGNIZED_PENDING_MERGE` conserva autoridad vigente y C revalida. Página máxima 10; presupuesto 1 Auth + hasta 24 Firestore por página, 9 por detalle y 12 por comando; listado 30/min + burst 10/10 s, detalle/decisiones 12/min y adopción 6/min; paginar/Actualizar consumen solicitud. App Check es gate transversal productivo; flag/secretos/UAT reproducible y backfill emulator son B; backfill remoto y habilitación son separados. Rechazo mínimo persiste hasta reconsideración/borrado de Cuenta; B no usa outbox. Lectores legacy de una Persona conservan contrato; multi-Persona pertenece a C. No autoriza código, configuración, índices, secrets, backfill remoto, migración, commit, push, despliegue ni producción. |
| D5-087 | Registra implementación, mantenimiento UAT y cierre funcional de `IUX-11B — candidatura y adopción` | CERRADA; UAT FUNCIONAL APROBADA; INTEGRADA EN DEV | IUX / IUX-11B / cierre | Implementación `35e33a6`, cierre `87ff812`, BUILD_ID funcional `FR-tYzB5t0m4TKc_fpDKo` y entorno UAT portable integrado en `acc7b263`. B acredita Auth/Admin, candidatura paginada, rechazo/reconsideración, adopción atómica, `RECOGNIZED_PENDING_MERGE`, carrera con `ensureMyPerson`, exclusividad, receipts y recuperación de respuesta perdida. La revisión visual quedó diferida. Flag, secretos, índice, App Check transversal, backfill/enable y observabilidad productivos siguen como gates separados; no hubo deploy ni backfill remoto. |
| D5-088 | Adopta la definición de `IUX-11C — fusión y elección de principal` y concreta el primer corte técnico C0 | APROBADA DOCUMENTALMENTE; IUX-11C LISTO POR CORTES; C0 LISTO PARA IMPLEMENTAR CON AUTORIZACIÓN SEPARADA | IUX / IUX-11C / Identidad / Membresías / Economía / Admisiones | C-N1 usa principal en superficies vigentes y nombre original en historia/auditoría. C-F1 admite 1..N y revalida conflictos. C-A1 conserva admisiones compatibles y terminaliza colisiones/redundancias por writers canónicos con confirmación. C-C1 conserva grants válidas, caduca anchor finalizado, revoca self-conflict y no transfiere permisos. Sin aviso Owner dedicado; motivo/trazabilidad consultables. Preview 24 h, revalidación y digest de consecuencias. Retención separa preview efímero, coordinación 30 días, evidencia mínima sin PII nominal y receipts de dominio. C0 crea espejo `MIRRORED_SINGLE`, assignment directo, dual-write atómico de `ensureMyPerson`/B e inspección local; no habilita UI, pluralidad ni fusión. C0–C2 son preparación invisible; C4 remoto/productivo requiere autorización específica. Esta decisión no autoriza código, configuración, índices, datos, backfills, staging, commit, push, deploy ni cambios UAT. |
| D5-089 | Registra implementación, validación de apply y cierre técnico local de `IUX-11C0 — identidad compatible` | CERRADO TÉCNICAMENTE EN LOCAL; PREPARACIÓN INTERNA; SIN FUNCIONALIDAD DE FUSIÓN ENTREGADA | IUX / IUX-11C0 / Identidad / cierre local | Definición `fa79e6a`; implementación/pruebas `75f1219b30f95a5500e944c8141a4f090bbe3fde`. `accountIdentities` y `personIdentityAssignments` mantienen `MIRRORED_SINGLE` exacto de `users.personaId`; `ensureMyPerson` y adopción B hacen dual-write atómico; fallback legacy no escribe; divergencias y parejas huérfanas se rechazan sin reparación; Rules niegan cliente. Apply pertenece a C0 sólo como validación Emulator local: inspección, interrupción/recuperación por manifest, repetición `created=0`, divergencia rechazada y registros ajenos invariantes. Emulator sintético `341/341`, focal C0 `2/2`, sintaxis `577/577`, TypeScript/build/lint baseline/diff aprobados; unitarias `506/507` con única deuda histórica IUX-06A. No hubo UAT, operación remota, backfill, índice, configuración, deploy ni habilitación. C1–C4 y la fusión continúan pendientes. |
| D5-090 | Registra implementación, revisión y cierre técnico de `IUX-11C1 — autorización y readers de identidad en sombra` | CERRADO TÉCNICAMENTE; PREPARACIÓN INTERNA; SIN FUNCIONALIDAD DE FUSIÓN ENTREGADA | IUX / IUX-11C1 / Identidad / Readers / cierre | Implementación/pruebas `4983f82bb6fefc6d88bb63ee9a744a75112d2bf0`. SUBJECT, reverse lookup, economía, Membresías, admisiones y capabilities calculan la identidad candidata 1..N, pero `users.personaId` conserva respuesta y permiso efectivos hasta C4. La auditoría corrigió gates sombra que podían alterar conducta; Emulator prueba divergencia `legacy=ALLOW/identity=DENY` sin cambiar el capability público. Assignments y proyección privada paginan, ligan cursor a revisión y no afirman ausencia sin cobertura; Rules niegan cliente. El índice queda declarado pero no construido. Focal C1 `2/2`, E3-03 `11/11`, Emulator `343/343`, sintaxis `580/580`, TypeScript/build/lint/diff aprobados; unitarias `506/507` sólo por IUX-06A. Población/reproyección es C2; construcción remota/activación es C4. C2–C4 y la fusión siguen pendientes. |
| D5-091 | Registra revisión, implementación y cierre técnico de `IUX-11C2 — writers canónicos y coordinación de fusión apagada` | CERRADO TÉCNICAMENTE; PREPARACIÓN INTERNA; SIN FUNCIONALIDAD DE FUSIÓN ENTREGADA | IUX / IUX-11C2 / Identidad / Writers / Coordinación / cierre | Implementación/pruebas `5494e6a0e6b666092db665d4d58188aaee0424fd`. El plan sellado separa principal y Membresía sobreviviente; locks, revisiones, assignments transitorios y receipts soportan concurrencia, recuperación, respuestas perdidas y fusiones sucesivas. `PROFILE_MERGE` finaliza por mecanismos canónicos y preserva historia/economía; admisiones compatibles permanecen y las redundantes exigen resolución explícita; coordinación de aprobación/aceptación activa rechaza sin efectos parciales. Capabilities se revalidan sin transferencia. Reproyección paginada sólo publica cobertura completa. Rules niegan las raíces privadas y no existe endpoint/composición pública. Focal C2 `6/6`, unitarias C2 `4/4`, Emulator `348/348`, sintaxis `587/587`, TypeScript/build/lint/diff aprobados; unitarias globales `510/511` sólo por IUX-06A. El primer fallo E3-03 `0 !== 1` no se reprodujo en focal `11/11` ni en la suite posterior; su causa no fue determinada. Sin población, reproyección, apply, backfill, índice, configuración, UAT/remoto ni deploy. C3/C4 y la fusión siguen pendientes. |
| D5-092 | Registra implementación, incidente/recovery, correctivos post-UAT y cierre local de `IUX-11C3 — preview, confirmación y fusión en demo` | CERRADO LOCALMENTE; UAT HUMANA APROBADA; C4 PRODUCTIVO PENDIENTE | IUX / IUX-11C3 / Identidad / Preview / UAT / cierre | Base `550af7cb63c3a8ce842a5ec7094e1eaa4468def1`; implementación/pruebas `d24084ed`. El usuario aprobó el recorrido funcional y los ajustes finales del BUILD_ID `uylvdudP002rnfIuf-l8V`. El incidente original se debió a interpretar una transición `MERGING` correlacionada como divergencia después de adquirir efectos; se preservó evidencia y se recuperó la misma operación idempotente sin duplicar efectos. Los correctivos incluyen recovery de respuesta perdida, historia/archivo, consecuencias, correo Auth/Admin, presencia/descarte y accesibilidad responsive. Focales C3 `6/6`, C2 `6/6`, C1 `2/2`, C0 `2/2`, B `1/1`; TypeScript, lint baseline, sintaxis `603/603`, build y diff aprobados. Unitarias `522/523` sólo por IUX-06A. Flag apagado por defecto; sin merge/push/deploy ni operaciones remotas. C4 y habilitación productiva requieren autorización separada; reversión de fusiones fuera de alcance. |


| D5-093 | Define IUX-11C4 por cortes y registra el cierre técnico local de `IUX-11C4A — activación y continuidad` | C4A CERRADO TÉCNICAMENTE EN LOCAL; PRODUCCIÓN DENEGADA; C4B/C4C/C4D/C4R PENDIENTES | IUX / IUX-11C4A / Identidad / Activación / Continuidad | Definición `d8b25824479f9b377dde4fa734e53b80d458ebe4`; implementación/pruebas `761adf5303b6a4cf52a999157ddad160cc7a25dc`. Nuevos inicios requieren Emulator `demo-*` y cohorte backend privada; fuera de Emulator se deniegan con 0 lecturas de cohorte. Retirar cohorte antes de confirmar bloquea una operación nueva; después de iniciada conserva resultado/retry/recovery sin cambiar elecciones. Identidades `READY` y `MERGING` correlacionadas mantienen acceso 1..N y self sobre todas las Personas; incompatibilidad falla cerrada sin fallback singular. El puerto legacy C1 se conserva y los consumidores efectivos usan un puerto separado. Rules niega cohortes. Focal C4A/C3 `6/6`, unitarias focales `39/39`, C2 `6/6`, C1 `2/2`, C0 `2/2`, B `1/1`, economía `60/60`; TypeScript, lint, sintaxis `606/606`, build y diff aprobados. Unitarias `525/526` sólo por IUX-06A. Sin UAT nueva, producción, deploy, configuración, índices, datos, materialización ni backfill remoto. |
| D5-094 | Registra implementación, revisión y cierre técnico local de `IUX-11C4B — operadores y recovery` | CERRADO TÉCNICAMENTE EN LOCAL; SIN OPERACIÓN REMOTA NI HABILITACIÓN PRODUCTIVA | IUX / IUX-11C4B / Operadores / Recovery / cierre | Base `93659f76ebce5d61a84e6d0bb33de3bf61e1dc68`. Inventario paginado estable, inspect/dry-run sin escrituras y recovery por la misma `operationRef`; leases de 60 s, revisión exacta, manifests ligados/sellados y `COMMITTED` idempotente. La etiqueta de operador no acredita autoridad: en Emulator se verifica allowlist backend + loopback + proyecto `demo-*`; proveedor/IAM remoto queda para C4R. C0/B quedan disponibles sólo bajo sus contratos existentes; cobertura/reproyección/`READY` pertenecen a C4C. Unitarias C4B `6/6`, Emulator `7/7` subpruebas (`8/8` TAP), C0 `2/2`, B `1/1`, TypeScript, lint, sintaxis `614/614`, build y diff aprobados. Unitarias globales `532/533` sólo por IUX-06A. C4C/C4D/C4R pendientes. |
| D5-095 | Registra implementación, revisión y cierre técnico local de `IUX-11C4C — cobertura y reproyección` | CERRADO TÉCNICAMENTE EN LOCAL; ÍNDICE SÓLO DECLARADO; SIN OPERACIÓN REMOTA NI HABILITACIÓN PRODUCTIVA | IUX / IUX-11C4C / Cobertura / Reproyección / cierre | Base `c673a4fb72bd3c63a131d90722bb5180857415b2`; implementación/pruebas `f7425f417b94e8bf5a44e8f32a94c9ba5a34b31c`. Fuente canónica de Membresías, admisiones, capabilities activas y pagos; generaciones v2 con compatibilidad v1/v2; cursores y manifests ligados a revisión; `READY` sólo con digest estable y conteo exacto. Inspect/dry-run no escriben dominio; apply pagina 20 y es reanudable/idempotente. Cada intento limita 30 Personas, 5.000 recursos y 5.000 lecturas canónicas; la acreditación destino lee hasta `sourceCount + 1`, sin barridos ilimitados. Focal C4C `9/9`, unitarias `3/3`, C2 `6/6`, C1 `2/2`, TypeScript, lint, sintaxis `619/619`, build y diff aprobados; global `535/536` sólo por IUX-06A. Índice v2 declarado localmente, no construido ni validado remoto. C4D/C4R, observabilidad, housekeeping, IAM, canary y producción pendientes. |
| D5-096 | Registra revisión, implementación y cierre técnico local de `IUX-11C4D — observabilidad y housekeeping` | CERRADO TÉCNICAMENTE EN LOCAL; COORDINACIONES TERMINALES NO SE ELIMINAN; SIN INFRAESTRUCTURA PRODUCTIVA | IUX / IUX-11C4D / Observabilidad / Retención / cierre | Base `bb054e330bc982e31ad48e5174df5badcdd75d49`; implementación/pruebas `eedfe7c896aefff44333c1e156d667d209e4d9b2`. Inventario paginado/acotado y señales sin PII; inspect/dry-run con 0 escrituras; apply Emulator `demo-*` revalida estado, vencimiento y referencias en el mismo commit que borra hasta 20 documentos técnicos. Preserva previews activos, recovery, evidence, receipts y dominio. Sin acuse terminal canónico del outbox, coordinaciones vencidas devuelven `REPROJECTION_COMPLETION_POLICY_UNDEFINED`: se retienen sin plazo y consumen almacenamiento. Cota: observabilidad 683 lecturas lógicas por página; purga 47 snapshots/23 escrituras por intento. Fixture: apply 22/16 y observabilidad 14 lecturas/10 elementos. C4D `9/9`; global `538/539` sólo por IUX-06A; TypeScript, lint, sintaxis `624/624`, build y diff aprobados. Alertas, scheduler, IAM, métricas productivas, C4R y producción pendientes. |
| D5-097 | Adopta la preparación de una prueba MVP remota separada y define el primer corte implementable de `IUX-11C4R` | DEFINICIÓN OPERATIVA ADOPTADA; C4R NO IMPLEMENTADO; SIN AUTORIZACIÓN REMOTA | IUX / IUX-11C4R / MVP / Preproducción / Operación | La prueba utilizará un proyecto Firebase de preproducción sin datos, Auth ni secretos compartidos con producción; comenzará con dos Cuentas internas y sólo podrá ampliarse hasta cinco tras revisar resultados. Rodolfo puede ejercer despliegue, recovery y decisión de detener, manteniendo acciones y credenciales separables. Torneos queda fuera del MVP. C4R1 debe agregar descriptor de entorno/proyecto con denegación por defecto, cohorte backend remota limitada, autoridad operativa IAM, runner remoto explícito, manifiestos/checkpoints, señales mínimas y bootstrap App Check verificable, sin eliminar las guardas Emulator existentes ni crear endpoints administrativos públicos. Acceso 1..N y recovery permanecen independientes de la admisión. El mantenimiento IUX-06A reemplazó la expectativa obsoleta por contratos vigentes y acreditó focal `3/3` y suite `539/539`, sin cambios de aplicación. No se implementó C4R ni se creó/configuró proyecto, IAM, App Check, secretos, índices, datos o infraestructura remota. |
| D5-098 | Registra implementación, revisión y cierre técnico local limitado de `IUX-11C4R1 — contratos de preproducción` | CERRADO TÉCNICAMENTE EN LOCAL; C4R REMOTO Y PRODUCCIÓN NO HABILITADOS | IUX / IUX-11C4R1 / Preproducción / IAM / App Check / cierre | Base `4ad8672f1ed069db12e92850624a33aae3b2a04d`. Descriptor/proyecto exacto, referencia obligatoria y distinta del proyecto de producción, default deny, cohorte `STOPPED/CANARY` de hasta dos Cuentas, continuidad/recovery independientes, autoridad por acción, runner con objetivo cerrado, manifests v2 HMAC y señales sanitizadas. App Check queda sólo bootstrap, sin enforcement remoto. La revisión impide reejecutar un manifest `COMPLETED`, liga `action` al HMAC y acredita fallos de configuración antes del dominio; scripts C4B–C4D siguen Emulator-only. Focal C4R1 `9/9`, combinado C4A/B/R1 `18/18`, Emulator `6/6`, suite final `548/548`, sintaxis `631/631`, TypeScript, lint baseline, build y diff aprobados. Una corrida combinada previa `546/547` quedó sin causa acreditada; repeticiones posteriores pasaron. Dobles no acreditan IAM real. ADC/IAM concretos, operadores remotos, secretos, índices, App Check real, observabilidad y toda operación remota siguen pendientes. |

# 9. Decisiones abiertas no bloqueantes


| Decisión abierta | Momento de resolución |
|---|---|
| DTO concretos y versionado de contratos | Al implementar cada contrato |
| Nombres y estructura física de colecciones | Al diseñar cada adaptador Firestore |
| Índices Firestore | Cuando las consultas concretas estén definidas |
| Organización interna de carpetas | Durante implementación modular |
| Mecanismo físico de CU-075 | Etapa 4 |
| Registro técnico de idempotencia | Etapa 4 |
| Estrategia exacta de reintentos | Etapas 4 y 5 |
| Herramienta final de observabilidad | Etapa 5 o cierre |
| Paginación y optimización N+1 | Cuando volumen o mediciones lo justifiquen |
| Contenido, límites y precios definitivos de Planes | Etapa 6 |
| Política fina de visibilidad por recurso | Etapa correspondiente, respetando privado por defecto |
| Roles, perfiles y capacidades posteriores a las capacidades fijas E3-02/E3-03/E3-04 | D5-047 resuelve `GROUP_TREASURY` read-only, D5-048 sólo `GROUP_PAYMENT_NOTICE_REVIEW` y D5-049 sólo `GROUP_DIRECT_PAYMENT_RECORD`; cualquier perfil configurable, CRUD de roles o capacidad adicional requiere necesidad y decisión propias bajo los límites de D5-043 |
| Diseño físico de Repositorios | Junto con cada Agregado |
| Retención histórica futura | Cuando exista necesidad operativa o legal |
| Alcance del export preventivo | Antes de reinicialización |
| Inclusión de cuentas Authentication en limpieza | Verificación final de 0.C |
| Composición de etapas en releases | Antes de cada ciclo de entrega |
| Cobertura mínima exacta por incremento | Al aprobar su criterio de entrada |


## 9.1 Decisiones históricamente bloqueantes para la ejecución de Etapa 0

Las siguientes decisiones bloquearon actividades concretas durante la Etapa 0 y fueron resueltas por
sus incrementos de preparación, contención y reinicialización:

| Decisión | Resolución |
|---|---|
| Identificador exacto de cada proyecto Firebase y función | Resuelta en E0-07 y cierre E0-10 |
| Correspondencia entre reglas versionadas y desplegadas | Resuelta en E0-07B, E0-09B y E0-09C |
| Decisión sobre export preventivo | Resuelta antes de E0-09D |
| Confirmación separada sobre cuentas Authentication | Resuelta antes de E0-09D |
| Mapeo mínimo de recursos con publicación explícita | Resuelto mediante política privada por defecto y pruebas |
| Selección del primer incremento de caracterización | Resuelta en E0-05 |
| Rama y commit de línea base ejecutiva | Resuelta en E0-01 |


No permanece una decisión de Etapa 0 abierta que bloquee Etapa 2.


# 10. Validación de consistencia

Se confirma que el Documento 5 consolidado:
- respeta los Documentos 1-4;
- no modifica los 13 Agregados normativos;
- no crea nuevas Entidades, Aggregate Roots ni Bounded Contexts;
- mantiene Temporada exclusivamente dentro de Organización y Módulo Grupos;
- no presenta Temporada como capacidad futura;
- mantiene Grupo y Temporada como Agregados independientes;
- establece que Plan no otorga permisos deportivos;
- mantiene autorización, habilitación comercial y validez de dominio separadas;
- ubica Comercial antes que Entrenamiento/Seguimiento y Club;
- conserva Entrenamiento y Observación Técnica como Agregados independientes;
- impide que Club absorba Grupos;
- mantiene Partido como fuente del resultado original;
- mantiene Torneo como fuente del estado competitivo;
- separa Pago deportivo de Suscripción;
- simplifica Etapa 0 sin conservar migración histórica innecesaria;
- evalúa Firestore y Authentication por separado;
- exige implementación, versionado y pruebas de seguridad antes de Etapa 1;
- representa encapsulación como línea transversal;
- incorpora retiro dentro de cada migración;
- permite paralelización controlada;
- mantiene Firebase y Next.js como tecnologías válidas;
- no introduce microservicios, mensajería, Sagas, doble escritura ni nuevas tecnologías;
- no exige lint en cero, cobertura total ni CI completo;
- no convierte la reinicialización en reescritura big bang;
- incorpora frontend, persistencia y pruebas dentro de cada incremento;
- difiere decisiones físicas hasta que el incremento correspondiente esté próximo a implementarse.


# 11. Secuencia recomendada para la ejecución técnica de Etapa 0

Esta secuencia se conserva como registro del plan ejecutado. Etapa 0 fue cerrada por E0-10; las formas
verbales prospectivas de este capítulo describen la planificación original y no reabren actividades.

La ejecución técnica fue organizada mediante incrementos pequeños:
## 11.1 E0-01 - Línea base reproducible

- registrar commit;
- verificar instalación;
- iniciar emuladores;
- ejecutar typecheck, lint y sintaxis;
- documentar resultados.
## 11.2 E0-02 - Infraestructura mínima de pruebas

- incorporar mecanismo de pruebas;
- preparar datos sintéticos;
- comprobar que ninguna prueba utilice proyectos remotos.
## 11.3 E0-03 - Contención de autopromoción

- retirar el camino de autopromoción;
- adaptar onboarding;
- incorporar pruebas positivas y negativas;
- versionar la corrección.
## 11.4 E0-04 - Política mínima de lectura

- reemplazar lecturas públicas generales;
- aplicar privado por defecto;
- permitir sólo publicación explícita;
- probar reglas mediante emuladores;
- versionar la corrección.
## 11.5 E0-05 - Caracterización de activos prioritarios

- autenticación;
- Grupos;
- partidos;
- Torneos;
- fixture;
- resultado;
- pagos.
## 11.6 E0-06 - Baseline de calidad

- clasificar lint;
- establecer no regresión;
- registrar verificaciones obligatorias.
## 11.7 E0-07 - Verificación remota de sólo lectura

- identificar proyecto;
- comprobar reglas y datos;
- confirmar ausencia de usuarios activos;
- evaluar Authentication por separado.
## 11.8 E0-08 - Preparación destructiva

- decidir export;
- preparar checklist;
- delimitar Firestore y Authentication;
- no ejecutar hasta una autorización específica posterior.
El cierre de Etapa 0 exige que E0-03 y E0-04 estén implementados, versionados y probados. No exige
todavía desplegarlos remotamente ni ejecutar E0-08.
La ejecución deberá comenzar por E0-01 y no deberá modificar funcionalidad ni datos durante ese
primer incremento.


# 12. Estado de redacción posterior

Etapas 0 y 1 permanecen cerradas y Etapa 2 cerrada con el riesgo residual aceptado por D5-045.
E3-09 y E3-10 quedan `CERRADOS EN SU ALCANCE TÉCNICO LOCAL — HABILITACIÓN PRODUCTIVA PENDIENTE`.
La [evaluación consolidada de salida](../implementacion/etapa-3/E3-evaluacion-salida-consolidada.md)
clasifica el alcance funcional y técnico local de E3 como completo, pero Etapa 3 permanece abierta:
la evidencia no acredita los gates productivos ni habilita E4.

No existe autorización de implementación completa. Los gates A/B locales conservaron evidencia de
corrección de A y motivaron D5-054 sin presentarlo como fallido. Para B permanecen transporte con
callable real local, heap/render/accesibilidad en navegador y evaluación operativa con límites
explícitos; no existe presupuesto productivo aprobado. Un resultado inviable detiene ese trabajo y
exige presentar alternativas antes de modificar dependencias o arquitectura. E3-08 no está
implementado, verificado o cerrado.

D5-055 adopta el retiro de autoridad económica legacy sólo para participaciones de partidos
sociales, y D5-056 cierra su alcance técnico local integrado sin afirmar retiro productivo. Los datos
históricos quedan inertes y el tombstone permanece. La UAT humana sigue no ejecutada y no aprobada;
debe aprobar antes de habilitar el recorrido a usuarios. La eliminación o deshabilitación remota de
`onMatchClose` y la verificación de su ausencia operativa son obligatorias durante el rollout antes de
afirmar retiro efectivo en el entorno desplegado. El retiro efectivo en ambientes desplegados de la
autoridad económica en inscripciones/equipos de Torneo permanece pendiente como gate obligatorio
separado y Etapa 3 permanece abierta.

D5-057 adopta el retiro económico legacy de Torneo, inscripciones y equipos sin reemplazo vinculado
a Pago y sin rediseño deportivo; el cierre posterior acredita sólo el alcance técnico local. UAT,
inspección remota, reconciliación real de alertas, tratamiento operativo de clientes antiguos y
rollout continúan pendientes antes de habilitar el recorrido a usuarios. La evidencia local no
acredita retiro desplegado, no cierra el gate económico completo ni Etapa 3 y preserva los pendientes
productivos de E3-09, D5-044, D5-045 y Auth/UAT aislada.

D5-058 incorpora IUX entre E3 y E4 sin renumeración y confirma el alcance funcional de IUX-01:
dashboard, Pendientes existentes, retiro de consultas/bloques de Torneos destacados/actividades y
tres accesos rápidos. D5-059 precisa que Pendientes significa tareas vigentes y accionables, no
avisos informativos ni contenido legacy de Torneos, y descarta la propuesta anterior de allowlist y
paginación frontend hasta 100 documentos. D5-060 selecciona sólo N20+N31 para la cobertura inicial
y excluye N30, sin asignar canales de notificación, destacados, prioridad o vigencia. D5-061 adopta
posteriormente la arquitectura B, su addendum y la entrega coordinada: IUX-02A, IUX-02B e integración
visual IUX-01. El historial y los cierres técnicos posteriores acreditan IUX-02A/IUX-02B e IUX-01
versionados e integrados en `dev`; esa evidencia es local, la proyección permanece deshabilitada por
defecto e IUX-02 completo sigue abierto hasta backfill, gates y habilitación productiva autorizados.

D5-062 incorpora IUX-03 para la vista “Mis grupos”: fuentes independientes con cobertura parcial
explícita, deduplicación por `groupId`, filtros sin contadores completos, historial lazy y ruta
member-safe “Mi participación”. La ruta acredita directamente la Membresía propia y Temporada
vigente mediante un lector mínimo sin persistencia, conserva salida propia y resuelve capabilities
económicas sólo al abrir. Ownership, Membresía y capability permanecen relaciones distintas; no se
crean permisos, Plan, proyección, Rules ni infraestructura nueva. D5-063 registra la implementación,
el cierre local y la UAT humana aprobada, incluida la ampliación de badges N20/N31 por tarjeta con
los contadores contextuales existentes de IUX-02.

D5-064 adopta IUX-04 para el detalle Owner de Grupo: rutas Resumen/Economía/Temporada/Integrantes,
selector móvil y tabs desde `md`, `/members` canónico y compatibilidad de deep-links. El Resumen
reutiliza N20/N31 con filtro `groupId` opcional y cursor ligado, mantiene el consumidor global y
expone desglose contextual sólo bajo coverage READY. D07 difiere el total de integrantes fuera de
IUX-04: no se modifica el roster ni se presenta cero, aproximación o primera página como total. La
definición canónica futura se conserva sin arquitectura asignada. D01, D03–D07 quedan adoptadas; D02
es superada por D07 sólo en este alcance. D5-065 incorpora D08-A y D5-066 registra la implementación
y el cierre técnico local. La UAT humana complementaria y los gates productivos quedan pendientes:
no se infieren N31, concurrencia, zoom 200 %, Android real ni lector de pantalla de la evidencia
automatizada o de las confirmaciones humanas acotadas.

D5-067 adopta IUX-05 para Economía personal de la `membershipId` vigente acreditada por
`/membership`, incluidos sus Períodos anteriores y sin raíces de renovación. Obligaciones, Avisos y
Pagos registrados se consultan y paginan por separado; aplicaciones y ajustes se explican en el
detalle propio sin identidades administrativas. El primer corte no muestra resumen, saldo total o
cantidad agregada, no deriva totales de páginas y no incorpora timeline o navegación histórica
contextual. Contratos, cursores, presupuestos e índice mínimo quedaron definidos para su
implementación posterior. Los pendientes
IUX-04 y gates productivos IUX-02/E3 permanecen íntegros; no se cierra IUX/E3 ni se habilita E4.

La autorización posterior de implementación local incorpora evidencia limitada de avisos propios
`REPORTED` en Obligaciones. Una única consulta agrupada de 20 documentos y un lookahead acredita
`FOUND`; sólo cobertura `COMPLETE` acredita `NONE`, mientras `PARTIAL` o fallo producen `UNKNOWN`.
El presupuesto lógico de Obligaciones queda en 46 lecturas para primera página y 47 para
continuación por intento, sin modificar saldo, permisos, writers, proyecciones ni límites del
dominio.

D5-068 registra la implementación y el cierre técnico local: readers SUBJECT read-only, navegación
integrada, aplicaciones y ajustes propios, descripciones históricas, estados en español, flujo
existente **Informar un pago**, encabezado y selector de Grupo, reutilización del contexto entre
secciones y localización de avisos sin duplicación por `deliveryId`. La UAT humana queda aprobada
únicamente para los recorridos informados por el usuario; no acredita matriz completa, Android real,
todos los viewports, zoom 200 % o lector de pantalla. La validación y construcción remota del índice,
facturación/latencia productiva, rollout y smoke desplegado siguen pendientes.

D5-069 adopta la definición de IUX-06 en cinco cortes. IUX-06A amplía el catálogo deportivo sin
introducir comportamiento por deporte, mantiene `Otro` como categoría cerrada, establece privacidad
por defecto y separa publicación en Explorar del enlace y de las solicitudes existentes. IUX-06B
ordena Mis grupos en relaciones actuales deduplicadas, solicitudes propias pendientes e historia de
Membresías finalizadas, con páginas de hasta cinco. IUX-06C1 integra Tu Membresía en las filas de
Integrantes y conserva al Owner primero sin inferir que posee Membresía. IUX-06C2 define el total
exacto y la búsqueda completa, pero permanece bloqueado hasta adoptar P01 y P02. IUX-06D separa
Conceptos, Deudas, Pagos informados e Historial, preservando capabilities y enlaces directos.

A, B, C1 y D quedan listos para una implementación que requiere autorización posterior; A es el
primer corte recomendado. La revisión de la base vigente no encontró una contradicción funcional que
cambie esos estados: confirmó, como brechas a implementar, el catálogo actual limitado a Vóley, la
ausencia de publicación canónica y la presentación todavía separada. No se autorizan código,
configuración, índices, Rules, datos, migraciones, despliegue ni producción. Los gates IUX-02/E3 y
las decisiones anteriores no modificadas expresamente permanecen.

D5-070 registra el cierre técnico local del corte IUX-06A. La implementación conserva compatibilidad
con Grupos anteriores, privacidad por defecto, autorización exclusiva del Owner, respuesta mínima de
Explorar y revalidación transaccional al solicitar. También incorpora navegación compartida, estado
canónico de Solicitud pendiente por página y pestañas compartidas del detalle. El ajuste de Economía
del Grupo es sólo visual y fue confirmado por el usuario; Conceptos y el traslado de contenidos
siguen en IUX-06D. También se acepta humanamente el aviso pendiente, su acceso a la Solicitud propia
y la cancelación canónica. Sidebar y pestañas del detalle tienen evidencia automatizada completa,
pero conservan UAT humana autenticada pendiente en escritorio y Android. No se registran fallos
funcionales bloqueantes, despliegue ni habilitación productiva; IUX-06B/C1/C2/D y los gates IUX-02/E3
no cambian.

D5-071 registra el cierre técnico local de IUX-06B. `Mis grupos` separa administración de
Membresía acreditada, deduplica el doble rol sin perder filtros ni acceso administrativo, incorpora
Solicitudes propias pendientes con cancelación canónica e Historia finalizada lazy, paginada de a
cinco. El HTTP 400 observado con el Grupo UAT de fútbol provenía de la restricción residual del
adapter a Vóley, no de una Membresía ausente; se corrigió contra el catálogo vigente y se agregó
regresión con fútbol y administrador sin Membresía. La aceptación humana cubre el mismo Grupo UAT en
los tres filtros, Solicitudes pendientes/cancelación y actualización de Novedades/Integrantes sin
recarga. Las pruebas cubren historial, reactivaciones, empates y estructura responsive; quedan
pendientes su inspección humana con datos reales y la revisión visual completa en escritorio y
Android 360/390 px. IUX-06C1/C2/D y los gates IUX-02/E3 no cambian.

D5-072 registra el cierre técnico local de IUX-06C1. `Tu membresía` se integra como primera fila
contraída del padrón de Integrantes; el Owner no se duplica al paginar, y cada fila conserva detalles,
acciones canónicas, permisos, teclado, foco visible y apilado móvil. Los ajustes UAT fijan los textos
«Seguís administrando el grupo. Para sumarte como integrante, necesitás crear tu ficha personal.» y
«Ya podés sumarte como integrante y seguir administrando el grupo.», retiran el mensaje general sin
Temporada y simplifican el detalle activo a `ACTIVA` e «Integrante desde». La falsa alerta
`REQUEST_NOT_PENDING` se originaba en una lectura deep-link tardía posterior al commit exitoso; el
frontend ahora descarta ese resultado residual, retira la Solicitud terminal y refresca el padrón sin
repetir el comando. La evidencia con Owner y solicitante acredita el resultado autoritativo y la
Membresía activa. La revisión humana post-corrección completa en escritorio/Android queda pendiente;
IUX-06C2/D y los gates IUX-02/E3 permanecen sin cambios.

D5-073 registra la decisión, el cierre técnico local y la UAT aprobada de IUX-06C2-P01. El total de
Integrantes se deriva por Grupo y Temporada mediante un resumen generacional y una contribución
idempotente por Membresía. Los writers canónicos actualizan ambos en la misma transacción del cambio
de estado; la carga inicial y la reconciliación revalidan el padrón paginado mientras comparten la
generación con altas y bajas concurrentes. Un resumen `READY` expone el conteo exacto de la Temporada
abierta; la ausencia confirmada de Temporada se distingue como `NO_OPEN_SEASON` y muestra
«0 integrantes». `BUILDING`, error, incompatibilidad o falta de cobertura se presentan como
«Total no disponible».
Consulta y reconciliación requieren Owner en backend, y el Owner integra el total únicamente si posee
una Membresía activa válida. La aceptación observa `NO_OPEN_SEASON(0)`, `READY(0)`, `READY(2)` y la
reserva de `UNAVAILABLE`/error para totales no determinables; la regresión fija en un mismo Grupo
sin Temporada `0` → Temporada vacía `0` → alta `1` → finalización `0`. P02 continúa separado y
pendiente; rendimiento productivo, deploy y habilitación permanecen fuera de este cierre técnico local.

D5-074 registra la decisión e implementación local de IUX-06C2-P02. La búsqueda usa una proyección
privada por Membresía activa y Temporada: normaliza nombre y apellido sin mayúsculas ni diacríticos y
materializa, sin duplicados, los prefijos desde tres caracteres de cada palabra, incluidas las
intermedias de nombres y apellidos compuestos. El callable Owner-scoped cubre todo el padrón,
revalida autorización y validez canónica, devuelve sólo la presentación mínima ya autorizada y pagina
con cursor ligado a actor, Grupo, Temporada, término y orden. El roster habitual conserva su cursor
independiente y reaparece al limpiar el término.

La carga de datos anteriores comparte una generación `BUILDING` con los writers concurrentes y sólo
publica `READY` tras recorrer y revalidar toda la Temporada. Altas Owner, aprobaciones, reactivaciones,
renovaciones, salidas y finalizaciones mantienen la fila en la transacción que cambia la Membresía.
La proyección no tiene acceso cliente. Sólo `READY` puede acreditar «Sin resultados»; cobertura
incompleta, incompatibilidad o error quedan no disponibles. El sistema vigente crea Persona una sola
vez y no expone cambio de nombre/apellido; un writer nominal futuro deberá incorporar mantenimiento
de esta proyección antes de habilitarse. Emulator acredita resultado fuera de primera página,
compuestos, tildes/caso, paginación sin duplicados, alta, baja y rechazo no autorizado.

El usuario aprueba la UAT y los tres ajustes de cierre. Aprobar sin Temporada abierta conserva la
Solicitud pendiente y el mensaje «Abrí una Temporada antes de aprobar.», y agrega «Ir a Temporada»
hacia la ruta canónica del mismo Grupo sin relajar la validación backend. El buscador mantiene el
campo montado y enfocado mientras se refina o borra el término, descarta respuestas tardías y vuelve
al padrón habitual por debajo de tres caracteres. Un Owner con Membresía activa válida participa de
la proyección y aparece una sola vez. La secuencia Paredes/Paris (`par` ambos, `pari` sólo Paris,
`parix` sin resultados) queda atribuida a la prueba aislada en Emulator; la consulta backend
autorizada sobre UAT confirmó la Membresía activa de Jorge Paredes, localizó su ausencia en una
proyección todavía no inicializada y, tras quedar `READY`, lo devolvió exactamente una vez con `jor`
y `par`. Sólo se inicializó información derivada: los datos canónicos UAT fueron preservados.

D5-074 queda cerrado y versionado localmente. Integración, rendimiento productivo, deploy y
habilitación continúan pendientes.

D5-075 registra el cierre local y la UAT humana aprobada de IUX-06D sobre la base
`953984bacaffff618f85b8074e6fada2506ce511`. Economía del grupo queda organizada en Deudas, Pagos
informados, Historial y Conceptos. Los avisos resueltos se leen con autorización Owner y paginación;
un aviso resuelto por registro administrativo referencia el ingreso sin crear un segundo pago. Se
preservan capabilities delegadas, Grupos archivados y deep-links.

La aprobación del build `NlxWGcw83yQphYlrWDiE2` incluye los ajustes finales de presentación: salida
del Grupo en una fila discreta con confirmación interna, encabezados uniformes, entrada a Integrantes
sin salto automático hacia Solicitudes pendientes e Historia de pagos contraída en cada entrada. Las
regresiones automatizadas cubren contratos, permisos, estados, reversión, navegación, recarga, foco y
390×844/1440×900. ESLint focal, TypeScript, build y diff pasan; el lint global mantiene 31 errores y
8 warnings preexistentes fuera de IUX-06D. Los datos UAT fueron preservados. Integración, deploy y
habilitación productiva permanecen fuera del cierre.

D5-076 registra que `origin/dev` y `dev` contienen la integración de IUX-06D en
`ee909ca98d493f47ee40c9779c7b139ab271c69d` y consolida en esa línea los seis cortes de IUX-06. Los
SHAs de integración son A `f244675eefcb1f443df98b2ac03d7c237165f625`, B
`e1fbb05354daef2361fc9eefe72173c6a2f6ec99`, C1
`7d471b52169322405248756240f3c5a49a073597`, C2-P01
`a3c8b6efd973ddf576dc5a703bcf221ea5a2a60c`, C2-P02
`953984bacaffff618f85b8074e6fada2506ce511` y D
`ee909ca98d493f47ee40c9779c7b139ab271c69d`. D5-075 permanece vigente e inalterada.

La evidencia automatizada está completa en el alcance informado por cada corte y P01, P02 y D tienen
UAT humana aprobada. A y B conservan aprobación humana acotada; C1 conserva comprobación técnica
autoritaria, pero no aprobación humana completa posterior a su corrección. Para probar con usuarios
los recorridos MVP de gestión de grupos, Membresías y pagos, quedan como condiciones del recorrido
afectado: inspeccionar el Historial de Membresías con datos reales, aprobar una Solicitud humana nueva
y observar su alta inmediata en Integrantes, y recorrer en Android 360/390 px Explorar, Mis grupos,
Historial e Integrantes. Economía/pagos tiene UAT humana aprobada y no agrega un bloqueo funcional
IUX-06 conocido; mantiene fuera de alcance rendimiento productivo, deploy y gates IUX-02/E3.

La matriz visual exhaustiva de estados vacíos/error y múltiples tarjetas, Owner sin Persona repetido
en navegador, carreras manuales adicionales, zoom/rotación, teclado externo, TalkBack y capturas
completas pueden realizarse después de una prueba MVP acotada que no pretenda acreditar esos casos.
Esta clasificación no convierte evidencia automatizada en UAT ni habilita producción.

“Requiere tu atención”, Agenda, notificaciones/campana, navbar/sidebar y roles o permisos permanecen
fuera del incremento y sujetos a definición posterior. Presupuesto/rendimiento deben medirse durante
la ejecución y son gates de habilitación, no decisiones de diseño pendientes. La observación local
de mejor velocidad y consumo no acredita Android real, rendimiento productivo ni ausencia definitiva
de fugas. IUX-02 conserva sus gates productivos; el cierre no cierra IUX/E3 ni habilita E4.

D5-077 registra la implementación y el cierre de IUX-07. El Inicio público presenta SPORTEXA como
herramienta para crear, organizar y participar en grupos deportivos, conserva el acceso con Google y
ofrece `Ir a Mis grupos` con sesión. Se retiran del Inicio los bloques y el código exclusivo de
Torneos vigentes y Próximos partidos. La navegación compartida conserva Mis grupos, Explorar grupos,
Mis obligaciones y el acceso a perfil, y deja de ofrecer Grupos, Torneos, Mis torneos y Mi gestión >
Torneos, incluido el contenedor Mi gestión al quedar vacío. Explorar conserva
`/dashboard/groups/explore`; sidebar, drawer, Navbar y menú de cuenta no exponen accesos equivalentes.

Las rutas, código, datos y permisos de Torneos permanecen sin cambios para una etapa posterior al
MVP. El usuario aprueba de forma general la UAT del BUILD_ID `MNZQG2uQHntRJuO3jLCF1`; no informó una
matriz humana desglosada por escenario. La evidencia individual corresponde al runner reproducible:
1440×900, 360×800 y 390×844 acreditan copy, CTA con sesión sintética, navegación administradora sin
Torneos, ausencia de overflow, ruta canónica de Explorar y cierre del drawer. TypeScript, ESLint
focal, build final `UliVvIKyxlJ6EBVueJEE-` y `git diff --check` pasan. No se ejecutaron despliegue,
seeds, migraciones, limpieza ni cambios de datos UAT. Los gates IUX-02/E3 y pendientes anteriores no
cambian; este cierre no habilita producción ni E4.

D5-078 registra la implementación y el cierre de IUX-08. La Navbar global adopta el wordmark
`SPORTEXA` aprobado: una única familia sans-serif, con la X naranja del mismo tamaño, peso y línea
base que las demás letras. El enlace a Inicio, la composición centrada de escritorio y el
comportamiento responsive móvil permanecen vigentes. El favicon pasa a representar la X naranja
sobre azul noche mediante un ICO con entradas nativas de 16, 32, 48 y 256 px. La comparativa visual
se conserva fuera de los commits y no se rediseñan otras superficies de marca.

El usuario aprueba humanamente el logo y favicon del BUILD_ID `dnj8IFSPvltjJWJUtg7ah`. Esa
confirmación es general para el resultado del incremento y no se desagrega como observación humana
por cada escenario. La evidencia individual automatizada y visual cubre Navbar pública y
autenticada, temas claro/oscuro, 1440×900, 360×800 y 390×844, foco, ausencia de solapamientos y
overflow, y favicon a 16/32 px. TypeScript, ESLint focal, build final
`TnpH5WxHR0BoSibefP99-` y `git diff --check` pasan. No se ejecutaron despliegue, cambios de
configuración, seeds, migraciones ni escrituras de datos UAT; los gates IUX-02/E3 y pendientes
anteriores permanecen sin cambios.

D5-079 registra la implementación y el cierre de IUX-09. Mi perfil queda organizado en Resumen
(`/profile/info`), Ficha personal (`/profile/person`) y Mis obligaciones
(`/dashboard/obligations`) tanto en escritorio como en móvil, preservando rutas directas y el acceso
desde Economía personal. `MyAccount` incorpora de forma aditiva `accountCreatedAt`, leído sólo de
`users.createdAt` con la serialización ISO vigente; un valor ausente o inválido se representa como
`null` y se omite visualmente. Resumen muestra el estado confirmado de Persona y una única página
parcial de hasta tres obligaciones abiertas, sin total ni recorrido de páginas adicionales. Ficha
personal reutiliza el alta vigente, permite reconsultar y descarta datos o respuestas tardías al
cambiar de cuenta.

El ajuste visual aprobado uniforma márgenes, separación superior, tamaño, peso y alineación de
títulos en Resumen, Ficha personal, Mis obligaciones, Inicio autenticado, Mis grupos y Explorar
grupos. Ficha personal y Mis obligaciones ubican «Volver» arriba del título; el retorno ordinario
lleva a Resumen y Mis obligaciones conserva el retorno contextual cuando se ingresa desde Economía
personal. El usuario aprobó humanamente la UAT funcional y visual del BUILD_ID
`2qn119a5HcGb_Qg4yvYWL` el 17 de noviembre de 2026.

Por separado, las comprobaciones automatizadas focales de Cuenta, Persona, obligaciones,
navegación, aislamiento y presentación pasan, al igual que TypeScript, ESLint focal, build,
`git diff --check` y la matriz de 1440×900, 360×800 y 390×844 sin overflow horizontal. IUX-06A
mantiene 2/3 tanto en la rama como en `dev@3f518b2`: la expectativa `gridTemplateColumns` es un
fallo preexistente, no una regresión de IUX-09. `visuals/`, capturas, builds, configuración local y
exportaciones UAT se excluyen. No se ejecutan despliegue ni cambios de datos UAT; los gates IUX-02/E3
y pendientes previos no cambian.

D5-080 adopta IUX-10 y el addendum conjunto a Documentos 1, 1.5, 2, 3 y 4. La localización de
Persona es opt-in y desactivada por defecto; antes de activarla se informa que Owners de Grupos con
Temporada abierta podrán ver nombre, apellido y correo de contacto. Una Persona sin correo compatible
no puede publicarse. El directorio privado busca prefijos desde tres caracteres, usa páginas máximas
de 10, referencias aleatorias opacas renovadas por ciclo de consentimiento, rate limits concretos y
un techo conservador de 95 lecturas lógicas por intento. La firma de `candidateRef` se descarta por no
agregar autoridad frente a la revalidación backend completa.

La Invitación es un Aggregate Root separado, visible al destinatario en Mis grupos con Aceptar y
Declinar. Permanece ligada a la Temporada original, sobrevive a transferencias de ownership y la
gestiona el Owner vigente, que puede cancelarla antes de adquirida la aceptación. Owner no requiere
Persona propia para buscar o invitar; aceptar sí exige vínculo Cuenta–Persona destinataria válido.
Correo exacto y notificaciones externas quedan diferidos.

Solicitud e Invitación compiten por la misma clave física Persona–Grupo en
`pendingGroupJoinRequestGuards`: schema v1 preserva Solicitudes existentes y v2 representa
Invitación, con rollout escalonado y fallo cerrado de versiones anteriores. Una Invitación expirada
por cierre se terminaliza y libera en una transacción propia; el ingreso sucesor compite después, por
lo que un fallo intermedio queda seguro y recuperable. Aceptar generaliza por origen la capacidad
canónica de Membresía y conserva alta, reactivación, renovación, Períodos, active/lifecycle guards,
contador, búsqueda del padrón y outbox. La ficha queda `LISTA PARA IMPLEMENTAR — REQUIERE
AUTORIZACIÓN SEPARADA`; D5-080 no autoriza código, índices, Rules, datos, migración, commit, push,
deploy ni producción, no cierra IUX-02/E3 y no habilita E4.

D5-081 adopta la ampliación surgida de UAT sin modificar la implementación local. El buscador debe
ofrecer una X accesible y tratar tanto esa acción como el borrado manual como una nueva generación que
limpia resultados, errores y cursores, conserva foco y descarta respuestas anteriores. Con menos de
tres caracteres vuelve a la ayuda inicial.

La Invitación recibida pasa a Pendientes como `IUX-N42`, tarea de la Cuenta actualmente vinculada a la
Persona destinataria. Crear produce la tarea; aceptar, declinar, cancelar o materializar expiración la
resuelven; toda lectura revalida vínculo, Invitación, Grupo y Temporada y la reconciliación corrige
cambios de audiencia. Como `N20_N31_V1` codifica enums, contadores y cursores exclusivos de N20/N31,
N42 usa `N20_N31_N42_V2` y `live-v2`. V1 permanece disponible para consumidores contextuales; Inicio
conmuta a V2 sólo con backfill/rebuild `READY`. No se reutilizan cursores entre coberturas.

Mis grupos mantiene Grupos actuales como contenido principal y reúne Invitaciones recibidas y
Solicitudes enviadas en **Solicitudes e invitaciones**, contraído inicialmente, con indicador no
numérico y estados/paginaciones independientes. Sólo afirma ausencia cuando ambas consultas terminan
correctamente. Los deep-links abren el bloque y localizan mediante lecturas canónicas; la entrada
normal no desplaza foco.

Historial de grupos se mueve a `/profile/memberships/history`, accesible desde Mi perfil. Reutiliza
`listMyGroupMembershipHistory`, que en el repositorio devuelve exclusivamente Membresías finalizadas y,
si hubo reactivaciones, expone las fechas del último Período junto con `validityPeriodCount`. La UI debe
nombrar ese intervalo como último Período y advertir que no representa continuidad. La página inicial
es de cinco; enlaces anteriores desde Mis grupos redirigen durante al menos un release. D5-081 no
autoriza implementar esta ampliación, commit, push, despliegue ni producción; no cierra IUX-02/E3 ni
habilita E4.

D5-082 registra el cierre de IUX-10 y reemplaza, para este corte, la previsión de una segunda
proyección materializada. `N20_N31_N42_V2` compone en lectura la proyección V1 inmutable con las
Invitaciones pendientes canónicas revalidadas. La generación pública es
`live-v2.<generation-v1>`; el cursor firmado liga Cuenta, coverage, generación, filtro y ancla, y la
continuación es live, no snapshot. Totales y contadores pertenecen a la unión. V1 sigue atendiendo
los consumidores contextuales y no acepta cursores V2.

Cada fuente se recorre en páginas de 10 con máximo defensivo de 100 páginas. Una página completa de
N42 demanda hasta 43 lecturas lógicas aproximadas además del costo V1; por eso el fusible no constituye
un presupuesto productivo. No hubo outbox, backfill ni rebuild V2: el backfill UAT previo sólo
reconcilió V1 —2 Grupos y 2 usuarios, sin scopes dirty/degraded ni eventos failed/processing—. La
eliminación de la segunda autoridad justifica la variante, y la medición real puede exigir
materialización antes de habilitar producto.

El Emulator aislado acreditó 13 IDs `iux-10-page-invitation-00`…`12`: páginas crudas `5/5/4` porque
`12` pasó de pendiente a aceptada entre la primera y la segunda, 14 apariciones y 13 identidades
finales tras deduplicar. El build `y4yCbXKTQaTuXSSZFByXH` recibió aprobación UAT. Focales `12/12`,
Emulator `1/1`, TypeScript, lint baseline, build y diff aprobaron; la suite general quedó `490/491`.
El único fallo IUX-06A es reproducible en `dev@2d5a4b4`, cuya prueba exige `gridTemplateColumns` y
cuya página de Economía ya carece de ese marcador. Secretos estables, construcción remota de índices,
medición V2 y habilitación/rollback coordinados quedan operacionales; no hubo despliegue.

D5-085 cierra IUX-11A e IUX-11A.1 con UAT humana aprobada sobre el BUILD_ID
`gdZvN1YTNPMteaRxngA6N`. La implementación conserva Persona y Membresía administrativas sin Cuenta,
correo opcional fuera del directorio, custodia por Owner vigente, corrección en Grupo activo o
archivado, reincorporación canónica `CREATE/REACTIVATE/RENEW`, bloqueo de eliminación, recovery y
economía sobre las raíces originales. La caja de Integrantes incorpora modal accesible, edición
acreditada, No integrantes e Invitaciones históricas sin reinterpretar archivo como escritura general.

La validación de cierre acredita alta, corrección, custodia, contador, padrón, búsqueda, obligación y
registro de pago para una ficha sin Cuenta. TypeScript, lint baseline, sintaxis `556/556`, focales
`5/5`, Emulator aislado `1/1`, build y diff pasan. La suite general queda `492/493`; el único fallo es
la deuda previa `iux06aPresentation.test.js:41`, reproducida aisladamente `2/3`, que todavía exige
`gridTemplateColumns` aunque Economía fue recompuesta por IUX-06D. No pertenece a A/A.1.

Vinculación IUX-11B, fusión IUX-11C, correo externo IUX-11D y el directorio de Cuentas sin Persona
permanecen pendientes y requieren contratos/autorizaciones propios. `visuals/`, configuración local,
secretos, builds, exportaciones y datos UAT quedan fuera de Git. Se autoriza integración y push normal;
no hay despliegue, backfill, migración ni habilitación productiva.

D5-086 completa la definición de IUX-11B sobre `dev@c6619d6752d2a2396b162b6be2d569f966619f08`.
El rechazo queda por Cuenta + Persona y sólo reconsideración lo levanta. Auth/Admin acredita correo;
páginas de diez, presupuestos, rate limits y Actualizar quedan verificables. La adopción usa la misma
barrera `users.personaId` que `ensureMyPerson` y un guard inverso, en un único commit recuperable.

App Check se separa como gate transversal productivo. Flag, secretos de prueba y backfill emulator hacen
reproducible UAT; backfill remoto/enable siguen autorizaciones productivas. Retención mínima soporta el
rechazo; no se agrega outbox. B conserva lectores de una Persona y deja multi-Persona a C. IUX-11B queda
listo para implementar con autorización separada; no queda decisión funcional B pendiente. IUX-11C,
correo externo y directorio ampliado siguen abiertos. No se autoriza código, configuración, cambios de
datos, commit, push ni despliegue; `visuals/` permanece fuera de alcance.

D5-087 registra la implementación y el cierre funcional de IUX-11B. El usuario aprobó la UAT funcional
del BUILD_ID `FR-tYzB5t0m4TKc_fpDKo` sobre el proyecto sintético aislado
`demo-sportexa-iux11b-uat`; la revisión visual y sus ajustes quedan expresamente diferidos. La aprobación
humana acredita los recorridos funcionales y se distingue de la evidencia automatizada.

La implementación acredita el correo primario verificado mediante Firebase Auth/Admin SDK, presenta
páginas máximas de diez y revisión explícita, conserva «Ahora no», rechazo estable y reconsideración,
y adopta una ficha sin Persona previa en un único commit que revoca la edición administrativa. Con una
Persona previa registra `RECOGNIZED_PENDING_MERGE` sin cambiar custodia ni permisos. La coordinación con
`ensureMyPerson`, el guard Cuenta–Persona, receipts e intenciones idempotentes impiden adopciones
parciales, dos principales y pérdida irrecuperable de respuesta. El detalle selecciona explícitamente la
participación más reciente.

Emulator IUX-11B queda `1/1`; unitarias focales `6/6`; TypeScript, lint focal/baseline, build y
`git diff --check` pasan. La suite general queda `498/499`. El único fallo es la deuda previa
`iux06aPresentation.test.js:41`, reproducida aisladamente `2/3`: la prueba presente en `dev@c6619d6`
todavía exige `gridTemplateColumns`, marcador ausente de la composición vigente de Economía/IUX-06D.
El build técnico posterior `BFvRmjKpGzzLGkgRh8rMf` acredita los refuerzos automatizados, pero no amplía
la aprobación visual.

Flag, secretos administrados, construcción remota del índice, App Check cuando exista política
transversal, backfill/enable productivos y observabilidad de rollout siguen pendientes de habilitación.
IUX-11C1–C4, la funcionalidad de fusión y correo externo continúan fuera de alcance. Configuración local, secretos, datos sintéticos,
builds, logs, manifests, exportaciones y `visuals/` quedan fuera de Git. No hubo despliegue ni backfill
remoto y se conservan los datos UAT.

D5-088 verifica `dev`, `origin/dev` y `FETCH_HEAD` en `acc7b263195ba7c05ce1362e76da306602a0b2c7`
después de `fetch origin dev`; no existen avances remotos posteriores. La base contiene IUX-11B y su
mantenimiento UAT portable. El código confirma que B deja `RECOGNIZED_PENDING_MERGE` como intención
sin assignment ni cambio de custodia, mientras `ensureMyPerson`, readers propios, Invitaciones,
Solicitudes, economía y capabilities todavía dependen de una sola `users.personaId`.

La definición aprobada de C conserva Personas, Membresías, Períodos, obligaciones, Pagos y auditoría; separa
principal de Membresía ganadora; finaliza duplicados activos por el writer canónico y considera propias
las Personas consolidadas. C-N1, C-F1, C-A1 y C-C1 adoptan presentación principal, identidad 1..N,
resolución canónica de admisiones y conservación/revocación contextual de capabilities sin transferencia.
La definición usa manifest paginado, locks/assignments transitorios,
receipts por efecto, `operationRef`, autorización SUBJECT por assignment, reproyección nominal y cortes
C0–C4. Los presupuestos son por lote/página y no inventan un máximo de Personas.

C0, versionado en `75f1219b30f95a5500e944c8141a4f090bbe3fde`, materializa
`MIRRORED_SINGLE` y assignment directo en el mismo commit de alta propia/adopción B, mantiene fallback
legacy sin writes y falla cerrado ante divergencia. El cierre acreditó los diez criterios, incluido
apply sólo sobre Emulator sintético: inspección previa, interrupción y recuperación por manifest,
repetición idempotente, rechazo sin reparación y ausencia de efectos sobre registros ajenos. La suite
Emulator pasó `341/341`; focal C0 `2/2`; sintaxis Functions `577/577`; TypeScript, build, lint baseline
y diff check pasaron. Unitarias quedaron `506/507` por la deuda histórica IUX-06A ya declarada.

C0 no consume reconocimiento pendiente ni habilita pluralidad, UI o fusión. Preview completo vive 24
horas; coordinación terminal 30 días; evidencia mínima omite nombres/correos/importes y los receipts
permanecen bajo cada recurso. IUX-11C1–C4 quedan listos para avanzar por dependencias y con autorización
separada; C4 remoto/productivo mantiene autorización específica. No se ejecutaron UAT, apply/backfill
remoto, configuración, índices, datos, `visuals/`, push ni despliegue.

D5-090 registra el cierre técnico de C1 sobre `dev@31199b9bf824450fc76120c1e7e41c517ace9168`,
sin avances remotos al iniciar. La implementación adapta consumers SUBJECT/self, economía,
Membresías, Solicitudes, Invitaciones y capabilities mediante evaluación candidata 1..N en sombra.
La decisión legacy continúa siendo la única efectiva; fallos o divergencias de la sombra se observan
sin cambiar DTO, permiso ni escritura. La prueba ejecutable de identidad divergente acredita
`legacy=ALLOW`, `identity=DENY`, respuesta legacy conservada y cero escrituras.

Las lecturas se mantienen acotadas: principal/SUBJECT hasta 3, assignments `limit(21)` para páginas
de 20 con techo 22, y proyección de recursos con techo 25 en primera página. E3-03 sostiene 29
lecturas y 5 escrituras para 20 líneas. `accountIdentityResourceEntries` y su cobertura son privadas;
Rules niegan cliente y el índice compuesto sólo se declara en el repositorio. No se ejecutaron
población, reproyección, apply, backfill, construcción remota, flags, despliegue ni cambios UAT.

C1 queda como preparación técnica invisible. Ese cierre dejó para C2 los writers de
población/reproyección y el coordinador apagado; C3 conserva preview/UI/UAT y C4 construcción remota,
canary y activación. La fusión no estaba entregada al cierre de C1. La suite general pasó `343/343` en
Emulator y las unitarias continuaron `506/507` por la deuda histórica IUX-06A
(`gridTemplateColumns`), que no se atribuyó ni se corrigió en C1.

D5-091 registra el cierre técnico de C2 sobre `dev@39511029d5d947dda048e4f57024a2aba73eca72`.
La implementación `5494e6a0e6b666092db665d4d58188aaee0424fd` incorpora writers canónicos,
coordinación recuperable y reproyección privada, sin componerlos en la superficie productiva. La
principal y la Membresía sobreviviente son decisiones independientes; sólo los efectos sellados se
ejecutan. Una admisión compatible no listada permanece intacta y una terminalización exige
`TERMINATE_REDUNDANT`, `conflictRef`, guard correlacionado y ausencia de aprobación/aceptación en
curso. Personas, referencias, Períodos, obligaciones, pagos, saldos y deudas no se reasignan ni se
eliminan.

Locks Persona, revisión de identidad, receipts y cursores persistentes acreditan reintentos
concurrentes, interrupción, respuesta perdida y fusión sucesiva con tercera ficha. La cobertura queda
`REPROJECTING` hasta completar exactamente la fuente paginada; sólo entonces pasa a `READY`. Rules
niegan acceso cliente y la autoridad pública legacy no cambia.

El focal C2 pasa `6/6`, las unitarias C2 `4/4`, la suite Emulator posterior `348/348`, sintaxis
Functions `587/587`, TypeScript, build, lint baseline y diff check. La primera corrida integral observó
una falla E3-03 `0 !== 1`; la repetición focal pasó `11/11` y la integral posterior `348/348`. No se
determinó su causa y no se atribuye a C2. Unitarias globales `510/511`: persiste únicamente la deuda
histórica IUX-06A (`gridTemplateColumns`). C2 es preparación interna cerrada; C3/C4, la experiencia de
fusión y toda operación remota permanecen pendientes y requieren autorización separada.

D5-092 registra el cierre local de C3 sobre base
`550af7cb63c3a8ce842a5ec7094e1eaa4468def1`, con implementación/pruebas `d24084ed`. La aprobación
humana se produjo en dos momentos: recorrido funcional de fusión y, posteriormente, correctivos y
ajustes finales del BUILD_ID `uylvdudP002rnfIuf-l8V`. Los builds/escenarios humanos se distinguen de
los focales automatizados.

El incidente original quedó preservado con checkpoint. Una operación con principal cambiada y
Membresía sobreviviente independiente había adquirido efectos; un reader singular trató el estado
`MERGING` correlacionado como divergencia. El correctivo acepta exclusivamente esa transición
recuperable y consulta/completa la misma operación idempotente. No repara guards ambiguos, no crea
otra fusión y no oculta incompatibilidades. La candidatura refleja el resultado autoritativo.

Los correctivos post-UAT abarcan consecuencias, historial y Grupos archivados, recovery ante
respuesta perdida, accesibilidad, correo Auth/Admin, presencia global de candidaturas,
descarte/reconsideración transaccional, avisos de ausencia y responsive. C3 queda cerrado localmente;
C4 mantiene población/reproyección remota, configuración/secretos, índices, housekeeping, canary,
enable y rollback con autorización específica. El flag sigue apagado por defecto. Deshacer una
fusión confirmada no está implementado ni aprobado y permanece fuera de alcance.

D5-093 define operativamente IUX-11C4 por cortes sin cerrarlo ni autorizar operaciones remotas. El código
demuestra que el primer riesgo no es el backfill: un flag único bloquea inicio/resultado/recovery, el
gate demo decide consumidores consolidados y efectos finales, y la UI no separa iniciar de retomar.

Se adopta la secuencia documental `C4A → C4B/C4C → C4D → C4R`. C4A separa admisión de fusión nueva,
lectura/autorización consolidada efectiva y recovery correlacionado; C4B crea operadores e inventario;
C4C acredita reproyección/cobertura; C4D aporta observabilidad y housekeeping; C4R reserva despliegue,
índices, configuración, datos, sombra y canary para autorizaciones remotas posteriores.

Son decisiones vigentes los invariantes 1..N, continuidad, self, idempotencia, retención separada,
ausencia de undo y autorización remota propia. Son propuestas pendientes de implementación/medición los
nombres de cortes, recurso de cohorte, estados de disponibilidad, umbrales temporales/de rendimiento y
mecanismo App Check; documentarlos no los habilita productivamente.

C4A usa default deny y cohorte privada backend. Retirar una Cuenta sólo detiene nuevos inicios:
identidades plurales/`MERGING` válidas conservan acceso 1..N y las operaciones existentes conservan
resultado/recovery. Legacy/`MIRRORED_SINGLE` mantienen contrato; divergencia falla cerrado. No existe
`ON` global en el primer corte ni se selecciona proyecto.

App Check continúa como gate transversal B pendiente de política/enforcement; no reemplaza Auth,
autorización, cohorte, self, idempotencia o recovery. IUX-06A sigue separada: se propone mantenimiento
independiente para actualizar su caracterización obsoleta conservando comprobaciones útiles del diseño
vigente. No bloquea técnicamente C4A, pero la suite global no puede declararse aprobada.

No quedan decisiones funcionales para C4A. Proyecto, cohorte real, responsables/ventana, IAM/secretos,
política App Check, baseline/umbrales reales, scheduler/tablero y toda operación remota pueden esperar a
C4R y requieren autorización específica. C4 queda `DEFINIDO POR CORTES; C4A CERRADO TÉCNICAMENTE
EN LOCAL; C4B/C4C/C4D/C4R PENDIENTES; PRODUCCIÓN NO HABILITADA`.

El cierre C4A conserva separada la evidencia automatizada de la UAT humana C3. La implementación
`761adf5303b6a4cf52a999157ddad160cc7a25dc` acredita default deny, cohorte backend privada,
continuidad 1..N independiente del gate demo y recovery correlacionado después de retirar cohorte.
No reemplaza contratos legacy: agrega puertos efectivos explícitos. El presupuesto B sube sólo en
Emulator de 9 a 10 lecturas para el detalle con Temporada; fuera de Emulator la cohorte consume 0.
Rules niega acceso cliente. C4A no habilita producción ni autoriza C4B/C4C/C4D/C4R.

D5-094 registra el cierre técnico local de `IUX-11C4B — operadores y recovery` sobre base
`93659f76ebce5d61a84e6d0bb33de3bf61e1dc68`. El inventario usa orden por ID, cursor estable, lookahead y
límite 20; cada operación se reinspecciona antes de recovery. Inspect/dry-run no escriben dominio, leases ni
auditoría. Recovery adquiere lease operacional de 60 segundos y reanuda la misma `operationRef` mediante el
coordinador C2, preservando elecciones y receipts. `COMMITTED` después de una respuesta perdida es resultado
terminal idempotente; revisiones, locks o estados incompatibles se rechazan sin reparación.

Los manifests quedan ligados a ambiente, proyecto, operador, SHA, comando y operación, y sellan además
cursor, contadores y checkpoints. Ese sello acredita integridad, no autoridad. En Emulator la autoridad real
es una allowlist backend combinada con host loopback y proyecto `demo-*`; fuera de ese perímetro se deniega.
No hay proveedor remoto/IAM, endpoint administrativo ni herramienta remota habilitada: su definición y
autorización pertenecen a C4R. Rules niega leases y auditoría al cliente; los diagnósticos/auditoría mínima
omiten PII e información económica sensible.

El mantenimiento incluido sólo envuelve los writers vigentes C0 de raíces/assignments y B de candidaturas,
con inspect/apply separados y rechazo de divergencias. No reemplaza C4C: no acredita cobertura total de
recursos, no reproyecta consumidores y no publica `READY`. C4C/C4D/C4R, observabilidad, housekeeping,
operaciones remotas y habilitación productiva continúan pendientes.

La evidencia local acredita C4B unitario `6/6`, Emulator `7/7` subpruebas (`8/8` TAP), C0 `2/2`, B `1/1`,
TypeScript, lint baseline, sintaxis Functions `614/614`, build y diff check. Unitarias globales `532/533`:
persiste únicamente IUX-06A (`gridTemplateColumns`), por lo que no se declara aprobada la suite completa.
C4B queda `CERRADO TÉCNICAMENTE EN LOCAL; PRODUCCIÓN NO HABILITADA`.

D5-095 registra el cierre técnico local de `IUX-11C4C — cobertura y reproyección` sobre base
`c673a4fb72bd3c63a131d90722bb5180857415b2`. El operador C4B incorpora inspect, dry-run y apply de
recursos, siempre bajo Emulator `demo-*`; no existe endpoint administrativo ni ejecución remota
habilitada. Las fuentes recorren identidad efectiva, Membresías, Solicitudes, Invitaciones,
capabilities activas y pagos, y conservan las raíces originales como autoridad.

La cobertura v2 separa generaciones y conserva compatibilidad con marcadores, entries y cursores v1.
Sólo publica `READY` después de revalidar revisión/digest, alcanzar el cursor final y acreditar conteo
fuente=destino. Altas, eliminaciones, cambios concurrentes, destino excedente, generación, cursor o
manifest obsoletos detienen la operación sin reparación automática. Durante `REPROJECTING` los readers
devuelven cobertura desconocida, no un falso vacío.

Una página proyecta hasta 20 recursos. Cada intento queda acotado a 30 Personas, 5.000 recursos y
5.000 lecturas documentales canónicas globales; la acreditación final vuelve a aplicar esa cota y lee
como máximo `sourceCount + 1` entries destino. El índice v2 está sólo declarado localmente: Emulator no
prueba construcción ni estado remoto `READY`.

La evidencia acredita C4C `9/9`, unitarias focales `3/3`, C2 `6/6`, C1 `2/2`, TypeScript, lint
baseline, sintaxis Functions `619/619`, build y diff check. La suite global queda `535/536` únicamente
por IUX-06A (`gridTemplateColumns`). C4D/C4R, IAM/proveedor remoto, observabilidad, housekeeping,
índices remotos, canary y habilitación productiva continúan pendientes. C4C queda
`CERRADO TÉCNICAMENTE EN LOCAL; PRODUCCIÓN NO HABILITADA`.

D5-096 registra el cierre técnico local de `IUX-11C4D — observabilidad y housekeeping` sobre base
`bb054e330bc982e31ad48e5174df5badcdd75d49`. El operador C4B incorpora inventario paginado de
operaciones, locks, leases, cobertura, reproyección y previews, con señales deduplicadas y dimensiones
sin nombres, correos, tokens, previews completos ni información económica. Inspect y dry-run escriben
cero dominio. La autoridad sigue limitada a Emulator loopback, proyecto `demo-*` y allowlist backend;
fuera de ese perímetro no existe proveedor remoto ni endpoint administrativo.

Housekeeping selecciona como máximo 20 documentos técnicos por página. Adquiere revisión, revalida
nuevamente vencimiento, estado y referencias y ejecuta el borrado en el mismo commit transaccional.
Una confirmación que aparece entre adquisición y commit detiene la página sin eliminar el snapshot.
Manifest sellado, `runId` y revisión permiten reanudar interrupciones y respuestas perdidas sin
duplicar efectos. Previews activos o sin plazo, operaciones recuperables, evidence, receipts,
identidades, assignments, Personas, Membresías, admisiones, capabilities y economía se conservan.

La eliminación de coordinaciones terminales está deshabilitada de forma explícita. El outbox de
reproyección vigente no posee un acuse terminal canónico; aun vencido `purgeAfter`, inspect informa
`REPROJECTION_COMPLETION_POLICY_UNDEFINED` y apply no borra. La limitación evita perder recovery o
correlación, pero mantiene coordinación, confirmación y evidencia sin plazo acotado y aumenta
almacenamiento. C4D no implementa el acuse, TTL ni borrado manual compensatorio.

La cota por página de observabilidad es 683 lecturas documentales lógicas y la purga limita 47
snapshots observados y 23 escrituras lógicas por intento. El fixture midió apply `22/16`
lecturas/escrituras y observabilidad `14` lecturas para 10 elementos; no son cotas productivas. La
evidencia acredita C4D `9/9`, C4C `9/9`, C4B `8/8`, C4A/C3 `6/6`, C2 `6/6`, C1 `2/2`, C0 `2/2` y
B `1/1`; TypeScript, lint baseline, sintaxis `624/624`, build y diff check. La suite global queda
`538/539` sólo por IUX-06A (`gridTemplateColumns`) y no se declara aprobada completa.

Alertas, scheduler, tablero, proveedor/IAM, infraestructura y calibración productiva de métricas,
App Check, índices remotos, canary, despliegue y habilitación pertenecen a C4R y requieren autorización
posterior. C4D queda `CERRADO TÉCNICAMENTE EN LOCAL; PRODUCCIÓN NO HABILITADA`.

D5-097 adopta la preparación del MVP remoto en un proyecto Firebase exclusivo de preproducción, sin
compartir datos, Auth ni secretos con producción. La primera validación queda limitada a dos Cuentas
internas; ampliar hasta cinco exige revisar los resultados. Torneos permanece fuera. Rodolfo puede
ejercer despliegue, datos/recovery y decisión de detener: no se imponen personas distintas, pero cada
acción conserva autoridad, credencial y trazabilidad separables.

El mantenimiento independiente de IUX-06A sustituyó la caracterización retirada de tres columnas por
comprobaciones del contrato IUX-06D vigente: visibilidad por capability, orden, pestañas accesibles,
navegación real, teclado y contención responsive. Acreditó focal `3/3` y suite unitaria `539/539` sin
modificar aplicación. Los resultados anteriores `538/539` se conservan como evidencia histórica del
estado de C4D; la deuda quedó resuelta después y no se reescribe retroactivamente.

C4R no es una ejecución de scripts existentes. El primer corte C4R1 debe implementar descriptor
cerrado de ambiente/proyecto, proveedor backend remoto de cohorte con `STOPPED` por defecto y máximo
dos Cuentas, autoridad operativa respaldada por IAM, runner remoto sin proyecto implícito, manifests
v2 autenticados/checkpoints, señales estructuradas sin PII y bootstrap verificable de App Check. Las
guardas Emulator `demo-*` se conservan; el puerto remoto sólo puede seleccionarse con ambiente
`PREPRODUCTION` y coincidencia exacta de proyecto. Producción, ausencia o discordancia fallan cerrado.

Admisión, continuidad consolidada y recovery son controles independientes. Detener o retirar la
cohorte bloquea nuevas operaciones, pero no puede cortar lectura/autorización 1..N, `getResult`, retry
o recovery de operaciones ya iniciadas. C4R no crea endpoints administrativos públicos ni habilita
cohorte. App Check protege contra clientes no atestados, pero no sustituye Auth, autorización de
dominio, Rules, IAM, locks o idempotencia.

Aunque Torneos no aparece en la navegación de Cuenta, sus rutas y callables compilados siguen siendo
directamente accesibles bajo sus autorizaciones. E3-09/E3-10 y los gates IUX se evalúan contra
superficies invocables, no sólo enlaces visibles. Antes de invitar usuarios se requiere decidir y
acreditar el bloqueo explícito de Torneos, inventariar Functions remotas, completar los gates de los
recorridos IUX-02/IUX-10 que efectivamente se incluyan y extender App Check a todos los clientes del
recorrido MVP.

C4R queda `DEFINIDO PARA IMPLEMENTACIÓN LOCAL POSTERIOR; NO IMPLEMENTADO; SIN AUTORIZACIÓN REMOTA`.
Crear/configurar proyecto, IAM, Auth, App Check, secretos, índices, Functions, hosting, Firestore,
cohorte, observabilidad, manifests o datos; desplegar; inspeccionar; materializar; reproyectar;
recuperar o limpiar remotamente requieren autorizaciones posteriores expresas.

D5-098 registra el cierre técnico local limitado de C4R1 sobre
`dev@4ad8672f1ed069db12e92850624a33aae3b2a04d`. Se implementaron descriptor cerrado y coincidencia
exacta de proyecto, default deny, cohorte backend `STOPPED/CANARY` de hasta dos Cuentas, puertos de
autoridad por acción, runner con proyecto/objetivo explícitos, manifests v2 HMAC, señales sanitizadas
y bootstrap App Check. La selección remota no envuelve continuidad 1..N, `getResult` ni recovery; las
herramientas C4B–C4D existentes continúan rechazando todo ambiente distinto de Emulator.

El cierre distingue implementación de acreditación: dobles probaron el contrato del verificador IAM
y Emulator probó fusión, recovery, compatibilidad `demo-*` y Rules deny-all. No hubo ADC, principal,
permiso, llamada IAM, Firestore, Function, App Check o índice remoto real. Sin proveedor concreto,
permisos por acción, clave de manifest y adaptador de comando, el runner falla antes de invocar
dominio. La etiqueta operativa y el principal sólo se propagan hasheados.

La revisión corrigió un defecto C4R1: repetir un manifest ya `COMPLETED` podía invocar otra vez el
adaptador con el mismo `runId`. El runner ahora devuelve el resultado autenticado sin repetir efectos;
`action` también queda ligada al HMAC y los objetivos rechazan campos fuera del contrato. Focal C4R1
`9/9`, combinado C4A/C4B/C4R1 `18/18`, Emulator `6/6`, suite final `548/548`, sintaxis `631/631`,
TypeScript, lint baseline, build y diff check quedan aprobados.

Se conserva la incidencia no explicada de una corrida combinada `546/547`: la salida truncada no
permitió acreditar el caso y no se le atribuye causa. Las ejecuciones posteriores aisladas quedaron
`547/547` antes del caso adicional de cierre y `548/548` después. C4R1 queda `CERRADO TÉCNICAMENTE EN
LOCAL`; C4R remoto no está cerrado. Adaptadores ADC/IAM concretos, composición remota C0/B/C4B–C4D,
secretos, índices, App Check enforcement, observabilidad, proyecto, datos, despliegue y canary siguen
pendientes y requieren autorizaciones posteriores.
