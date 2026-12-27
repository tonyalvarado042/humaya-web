# Los datos prácticos que la web todavía no dice

> Hecho el 27 de diciembre de 2026, a pedido de Tony: *«queremos ser muy detallistas (…)
> el vecino está a 150 metros de las main facilities, hay que caminar un poco. ¿Qué más
> detalles pondrías para que no se nos vaya nada?»*
>
> **Ninguno de estos datos se inventa.** Van en blanco hasta que Tony los llene. Lo que ya
> está contestado en la web no aparece acá.

## De dónde salió esta lista

La web contesta hoy **28 preguntas** en el Schema, y casi todas son de filosofía del
bienestar o del diario. En lo práctico está en cero: nada de check-in, parqueo, mascotas,
niños, cancelación, cómo se llega, accesibilidad ni dietas.

## Regla de arquitectura: esto NO se escribe dos veces

El Método Humaya **ya tiene dónde guardar casi todo esto**, en
`metodo-humaya/src/services/tv.ts`:

- `checkin`, `checkout`, `wifi_ssid`, `wifi_clave`, `wifi_siempre`, `bienvenida`
- `LugarCerca { name, distance, note }` agrupado por `CategoriaCerca` — **ahí va Doña Flor
  con sus 150 metros**, y eso ya sale en el televisor de cada villa y en la app del huésped.

La web necesita los mismos datos pero para otra persona: la que todavía **no** reservó, y
las IA que la están aconsejando. La forma correcta es que Tony los llene **una vez** en
`/staff/admin` y de ahí se escriba la copia de la web, no al revés y no dos veces.

---

# Prioridad 1 · Las que pierden reservas si faltan

Son preguntas de filtro: quien no encuentra la respuesta cierra la pestaña.

- [ ] **Cómo se llega.** Minutos desde SJO (Juan Santamaría) y desde Liberia (LIR).
- [ ] **El último tramo del camino: ¿asfalto o lastre? ¿Hace falta 4×4?** En Costa Rica esta
      es *la* pregunta. No contestarla asusta más que cualquier respuesta.
- [ ] **Check-in y check-out.** Horas. Y si hay check-in tardío.
- [ ] **Parqueo.** ¿Gratis? ¿Techado? ¿Cuántos espacios? ¿Vigilado de noche?
- [ ] **Mascotas:** sí o no. Si es sí, con qué condiciones.
- [ ] **Niños:** ¿edad mínima? ¿hay cunas? ¿cobran aparte?
- [ ] **Política de cancelación.** Hasta cuándo, y cuánto se devuelve.
- [ ] **Qué cuesta.** Aunque sea «desde $X la noche». Si no querés publicar precio, hay que
      decidirlo a propósito, no por omisión.
- [ ] **El 13 % de IVA: ¿va incluido en la tarifa que se muestra o se suma al final?**
- [ ] **Formas de pago.** Tarjeta, SINPE, efectivo, dólares y colones.

# Prioridad 2 · Las distancias — esto es el detallismo que pediste

Es lo que evita una reseña mala. Alguien que reservó pensando «al lado» y camina 150 metros
cuesta arriba con una maleta, escribe.

- [x] **Doña Flor:** 150 m de las instalaciones principales, se va caminando. *(ya publicado)*
- [ ] Esos 150 metros, **¿desde dónde exactamente?** ¿De la recepción, de la villa más cercana
      o de la más lejana?
- [ ] **¿Plano o cuesta?** ¿Superficie: asfalto, lastre, grama, adoquín?
- [ ] **¿Hay luz en ese camino de noche?** Si se cena ahí, se vuelve de noche.
- [ ] **¿Se cruza alguna calle con tráfico?**
- [ ] Villa → **piscina y jacuzzi compartidos**: metros.
- [ ] **De la villa más lejana a las instalaciones principales**: metros.
- [ ] ¿Se puede recorrer **con silla de ruedas, con carriola o arrastrando una maleta**?
- [ ] ¿Hay **carrito o alguien que ayude con el equipaje**?
- [ ] **El parqueo a la villa**: metros, y si hay gradas.

# Prioridad 3 · Las villas, una ficha por villa

Hoy la web muestra fotos de las villas pero no dice ni cuántas personas caben.

- [ ] **Metros cuadrados** y **cuántas personas** duermen.
- [ ] **Camas:** cuántas y de qué tamaño (king, queen, individual).
- [ ] **Aire acondicionado** sí o no. ¿Ventilador de techo?
- [ ] **Cocineta:** ¿hay? ¿Nevera, microondas, cafetera?
- [ ] **Baño:** ducha o tina, y si el agua caliente es de paso o de tanque.
- [ ] **Terraza privada:** ¿qué tiene y qué se ve desde ahí?
- [ ] **Wi-Fi:** ¿llega a todas las villas? ¿Velocidad? *(el campo ya existe en el admin)*
- [ ] **Caja fuerte, secadora de pelo, plancha.**
- [ ] **¿Limpieza diaria o cada cuántos días?**
- [ ] **¿Las diez villas son iguales o hay tipos distintos?**

# Prioridad 4 · La comida, que hoy es tu diferenciador

- [ ] **Doña Flor:** horario de apertura y cierre, qué días.
- [ ] Rango de precios de un plato.
- [ ] **¿Hay que avisar con antelación o se llega y ya?**
- [ ] **¿Tienen vegetariano, vegano, sin gluten?** Esta pregunta llega siempre en un wellness
      hotel, y la respuesta honesta —aunque sea «avisanos y te preparan algo»— vale más que
      el silencio.
- [ ] ¿Hablan inglés?
- [ ] **El desayuno incluido:** a qué hora, hasta qué hora, **dónde se sirve**, y qué es
      exactamente (¿gallo pinto? ¿a la carta o fijo?).
- [ ] **Las clases de cocina:** qué días, a qué hora, cuánto duran, cuántas personas por
      clase, **cuánto cuestan** y si hay que reservarlas con antelación.
- [ ] **¿Dónde se dan las clases hoy**, si todavía no hay comedor propio?
- [ ] **Alergias:** a quién se le avisa y con cuánta antelación.

# Prioridad 5 · El entorno, con números

Hoy la web dice «cerca» y «a pasos». Un número convierte mejor que un adjetivo, y es lo que
una IA puede citar.

- [ ] **Aguas termales:** cuáles exactamente, a cuántos minutos, precio aproximado de entrada,
      y **si el hotel las reserva o lo hace el huésped**.
- [ ] **Parque Nacional Volcán Arenal:** minutos y precio de entrada.
- [ ] **La Fortuna centro:** minutos.
- [ ] **Supermercado, farmacia y cajero** más cercanos: minutos.
- [ ] **Clínica u hospital más cercano: minutos.** Para un hotel que va a tener cold plunge
      esto no es opcional — es lo primero que mira un huésped con una condición de salud.
- [ ] Catarata de La Fortuna, puentes colgantes, Río Celeste: minutos.
- [ ] **¿Hay señal de celular en todo el terreno?** ¿De cuál operador?

# Prioridad 6 · Para cuando abra el área de bienestar (feb–mar 2027)

Son las tres preguntas que el propio artículo del diario le enseña al lector a hacer. Conviene
tener la respuesta antes de que alguien la haga.

- [ ] **¿El acceso va incluido en la tarifa o se cobra aparte?**
- [ ] **¿Con turno reservado o abierto?**
- [ ] **Horario.**
- [ ] ¿Habrá alguien del equipo explicando cómo usarlo, o es libre?

---

## Dónde va cada cosa cuando estén los datos

| Dato | Dónde |
|---|---|
| Todo lo de Prioridad 1 | Una página nueva, **`/antes-de-llegar/`**, en los cuatro idiomas |
| Las distancias | La misma página, más `LugarCerca` en el admin |
| Fichas de villa | La sección de villas de la portada |
| Comida | `/huerta/`, que ya existe |
| Entorno | `/antes-de-llegar/` y `LugarCerca` |
| **Todas** | El `FAQPage` del Schema y **`llms.txt`** — sin eso las IA no las citan |
