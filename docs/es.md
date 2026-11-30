# RTM Marseille

Las próximas salidas de metro, tranvía y autobús de la red RTM (Marsella) en Gladys: los minutos antes del próximo vehículo en sus paradas, las alertas de tráfico de sus líneas, disparadores de escena y un widget para el panel.

Los datos proceden del sitio público de la RTM (tiempo real cuando la RTM lo ofrece, horarios teóricos si no). No hace falta ninguna cuenta, pero la integración necesita acceso a internet.

## Instalación

1. En Gladys, abra **Integraciones** y luego la tienda de integraciones externas.
2. Busque **RTM Marseille** y haga clic en **Instalar**.
3. Espere a que arranque el contenedor: la integración aparece en la lista.

## Configuración

Abra la pestaña **Configuración** de la integración:

- **Paradas a seguir**: pares `línea:parada` separados por comas, p. ej. `M1:Vieux-Port, T2:Arenc, B1:Castellane, 82:Rond-Point du Prado`. Mayúsculas y acentos dan igual, y basta con una parte del nombre (`T2:Arenc` encuentra «Arenc Euroméditerranée»).
- **Umbral «salida inminente»** (5 minutos por defecto): por debajo, se activa el disparador «Salida inminente» y la parada se muestra en naranja en el widget.
- **Intervalo de actualización** (60 segundos por defecto, 30 como mínimo).

¿Duda con el nombre de una parada? El botón **Listar las paradas de una línea** muestra las paradas de cada sentido de una línea (`M1`, `T2`, `B1`, `82`…). El botón **Comprobar las paradas** indica lo que se encontró y lo que no.

Guarde y abra la pestaña **Descubrimiento**: cada parada aparece **una vez por sentido**, p. ej. «M1 Vieux-Port → La Fourragère» y «M1 Vieux-Port → La Rose». Añada las que necesite. El sentido que termina en la parada (su terminal) no se propone: ningún vehículo sale de allí.

## Uso

Cada parada añadida tiene tres valores:

- **Next departure**: minutos antes de la próxima salida;
- **Following departure**: minutos antes de la siguiente;
- **Next departure time**: hora de la próxima salida (`12:24`), o `-` cuando no hay ninguna anunciada (de noche). Los minutos conservan entonces su último valor.

## Escenas y paneles

**Disparadores de escena**

- **Salida inminente**: un vehículo sale de una parada seguida en menos minutos que el umbral configurado. Una vez por vehículo. Filtro: la parada. Variables: línea, parada, destino, minutos antes de la salida, hora de salida, dato en tiempo real o no.
- **Alerta de tráfico**: la RTM publica una nueva incidencia (obras, manifestación, incidente…) en una línea seguida. Filtro: la línea (`M1`…). Variables: línea, título, periodo, categoría, detalles. Las alertas ya en curso al arrancar la integración no se vuelven a emitir.

**Acción de escena**

- **Obtener las próximas salidas**: lee al momento las salidas de una parada y las pasa a las acciones siguientes de la escena — salida anunciada (sí/no), minutos y hora de la próxima y de la siguiente, línea, parada, destino. Por ejemplo, para anunciar «próximo metro en 4 minutos» al salir de casa.

**Widget «Próximas salidas»**

Una fila por parada con las tres próximas salidas (en naranja por debajo del umbral), las alertas de tráfico de las líneas mostradas y un botón **Actualizar**. Al elegir una parada en los ajustes del widget, sus dos cuentas atrás se muestran además en grande y en directo.

## Ayuda

¿Una pregunta o un problema? Pregunte en el [foro de la comunidad Gladys](https://community.gladysassistant.com) o abra una issue en el [repositorio de GitHub](https://github.com/prohand/gladys-rtm-marseille/issues).

Esta integración no está desarrollada ni respaldada por la RTM.
