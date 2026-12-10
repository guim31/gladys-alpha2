# Möhlenhoff Alpha 2

Esta integración conecta Gladys con una base **Möhlenhoff Alpha 2**, el
regulador de un suelo radiante (base EZR, unidades de ambiente y actuadores
térmicos), a través de su red local: sin nube, sin cuenta.

> **Desarrollada sin el hardware: sus comentarios son bienvenidos.** Sigue la
> API local que usan la integración de Home Assistant y la biblioteca
> moehlenhoff-alpha2, y se ha probado contra una simulación fiel construida
> a partir de respuestas reales de bases Alpha 2. Cuéntenos cómo funciona
> con la suya en [GitHub](https://github.com/guim31/gladys-alpha2/issues).

Sin relación con Möhlenhoff GmbH.

## Lo que obtiene

### Las habitaciones

Un dispositivo por zona de calefacción (habitación) de la base, con el
nombre de la habitación (`Salón (Alpha 2)`):

- **Temperatura**: la temperatura de la habitación;
- **Consigna**: la temperatura deseada, ajustable en pasos de 0,2 °C dentro
  de los límites fijados en la base (de 5 a 30 °C por lo general);
- **Modo**: **Auto** (el programa semanal de la base), **Día** o **Noche**,
  que Gladys muestra como Programación, Confort y Noche;
- **Funcionamiento**: si la habitación pide calor ahora (o frío, en una base
  en modo refrigeración);
- **Válvula 1**, **Válvula 2**…: una por salida de actuador de la
  habitación, activa cuando la salida está alimentada (válvula abierta);
- **Batería baja**: una por unidad de ambiente de la habitación.

Una habitación cuya unidad de ambiente ya no responde conserva sus
dispositivos, pero no se publica ninguna temperatura hasta que vuelva.

### La base

Un dispositivo para la propia base:

- **Alarma**: activa mientras haya al menos una alarma;
- **Detalle de alarmas**: las alarmas activas en palabras sencillas, o
  «Ninguna alarma».

Las alarmas son **Unidad de ambiente sin respuesta** (enlace de radio
perdido), **Batería baja** (baja o agotada), **Error en la base** (la base
cuenta errores) y **Base sin respuesta** (tres lecturas seguidas fallidas).

## Requisitos

- Una base Alpha 2 conectada a su red por su puerto Ethernet, con una
  dirección IP fija (lo mejor es una reserva DHCP en su router).
- Gladys 5.2 o posterior.

## Configuración

1. Instale la integración: **Integraciones → Instalar desde GitHub**,
   dirección `https://github.com/guim31/gladys-alpha2`.
2. En la pestaña **Configuración**, introduzca la
   **Dirección IP de la base**. Su router la muestra, a menudo con un nombre
   que empieza por `EZR`.
3. **Intervalo de actualización**: frecuencia de lectura de la base, un
   minuto por defecto. Un suelo radiante reacciona en horas: no sirve de
   nada leerlo más rápido.
4. **Permitir que Gladys modifique la calefacción**: desactivado por
   defecto, Gladys solo lee. Actívelo para cambiar consignas y modos desde
   Gladys, sus escenas y el widget, y para ajustar el reloj de la base.
5. **Idioma de los nombres**: el idioma de los nombres de las funciones, de
   las opciones de modo y de los textos de alarma (francés por defecto). Los
   nombres se asignan al añadir un dispositivo: cámbielo antes de añadirlos.
6. Guarde y luego añada la base y las habitaciones que desee desde la
   pestaña **Descubrimiento**.

## Acciones

- **Comprobar la conexión**: lee la base ahora e indica su nombre, sus
  habitaciones, su firmware y sus alarmas.
- **Ajustar el reloj de la base**: ajusta el reloj de la base a la hora de
  Gladys. El programa semanal sigue ese reloj, que se desvía tras un corte
  de luz cuando la base no tiene acceso a internet.

Los cambios de consigna y de modo se aplican de inmediato en la base. En
**Auto**, una nueva consigna se mantiene hasta el siguiente cambio del
programa semanal; en **Día** o **Noche**, se convierte en la consigna de día
o de noche de la habitación, como en la unidad de ambiente.

## Escenas

La integración añade sus propias tarjetas al editor de escenas (Gladys 5.1 o
posterior), en la categoría **Integraciones**:

- **Alarma de la base Alpha 2** (disparador): una nueva alarma, una vez por
  alarma. Elija una habitación (las alarmas de sus unidades de ambiente)
  o la base (sus propias alarmas: error, sin respuesta) y los tipos de
  alarma; déjelos vacíos para todos. Las acciones siguientes pueden usar
  `{{triggerEvent.data.message}}` (un mensaje listo),
  `{{triggerEvent.data.room}}` y `{{triggerEvent.data.kind}}` (`room_unit`,
  `battery`, `base_error`, `unreachable`). Las alarmas ya presentes al
  iniciarse la integración se muestran en el dispositivo de la base, sin
  dispararse.
- **Cambiar el modo de todas las habitaciones** (acción): todas las
  habitaciones de la base en Auto, Día o Noche de una vez: Noche cuando se
  va el fin de semana, Auto a su regreso. Devuelve el número de
  habitaciones.
- **Ajustar el reloj de la base** (acción): igual que la acción de arriba,
  por ejemplo una vez por semana o tras el cambio de hora.

La consigna y el modo de una habitación son las acciones habituales
«Controlar un dispositivo» de Gladys. Las acciones necesitan **Permitir que
Gladys modifique la calefacción**.

## Panel

Añada el widget **Habitaciones Alpha 2**: todas las habitaciones en una
tarjeta, con la temperatura, la consigna, el modo cuando no es Auto y un
punto de color mientras la habitación pide calor; después, las alarmas
activas.

- **Mostrar las alarmas**: activado por defecto.
- **Mostrar los botones para todas las habitaciones**: desactivado por
  defecto. Tres botones ponen todas las habitaciones en Auto, Día o Noche;
  la opción actual lleva una marca. Solo aparecen si el control está
  permitido.

## Límites

- Gladys no modifica el modo refrigeración de la base, su modo vacaciones,
  su programa semanal ni sus ajustes de instalador: use para ello las
  unidades de ambiente o la app Alpha 2.
- La apertura de las válvulas en porcentaje, que dan los firmwares
  recientes, no se publica: Gladys no tiene un sensor de porcentaje
  genérico.
- La base no tiene autenticación y atiende una petición a la vez: la
  integración la lee entera, una vez por intervalo.

## Solución de problemas

- «La base Alpha 2 no responde»: compruebe su dirección IP, su cable de red
  y abra `http://<dirección>/data/static.xml` en un navegador de la misma
  red: debe aparecer un documento XML.
- No cambia nada al mover una consigna: compruebe que **Permitir que Gladys
  modifique la calefacción** está activado y que la consigna no está
  bloqueada en la base.
- Los registros de la integración están en **Integraciones → Möhlenhoff
  Alpha 2 → Registros**; `LOG_LEVEL=debug` muestra cada lectura.

## Créditos

Construida sobre el trabajo de la
[integración de Home Assistant](https://www.home-assistant.io/integrations/moehlenhoff_alpha2/)
(Apache 2.0) y de la biblioteca
[moehlenhoff-alpha2](https://github.com/j-a-n/python-moehlenhoff-alpha2) de
Jan Schneider, cuyos documentos reales de base sirven como datos de prueba.
