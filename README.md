# Fuera de Serie — concepto de sitio

Propuesta de diseño (no oficial) para **Fuera de Serie**, perfumes en microlotes de Buenos Aires: lanzamiento con lista de espera, expediente clasificado con cuenta regresiva y kit descubrimiento.

**En vivo:** https://federico-schwindt.github.io/fuera-de-serie-web/

> Fragancias, notas, precios y fechas de etapas son ilustrativos. Las imágenes y el video fueron generados para el concepto.

## Qué tiene

- **Hero guiado por el scroll:** secuencia de cuadros de un plano cinematográfico (lámpara, frasco Nº 08) que avanza con el scroll, con titular "todos huelen igual. vos, no."
- **1 de cada 580.834:** campo de puntos (la población) que se acerca hasta un solo punto naranja.
- **Informe de investigación:** memo de Jere y Abril, polaroids del laboratorio unidas por un hilo, tabla de datos.
- **Cómo se construye un fuera de serie (3D, three.js):** el frasco de 5 ml se llena con fondo, corazón y salida, se macera y se cierra con su etiqueta numerada.
- **Edición 001:** ocho expedientes en scroll horizontal, con lupa sobre las fotos. Las notas están tachadas hasta que la persona entra a la lista.
- **Expediente 08:** linterna UV que revela pistas, cuenta regresiva y revelado solo para la lista.
- **Kit descubrimiento + precios por etapa:** preventa (−15% pagando por adelantado) → apertura (solo lista) → remanente (+10%).
- **Lista de espera:** interrogatorio de 5 pasos (nombre, email, WhatsApp, dirección de envío, carpeta, reserva o pago) con validación y ficha de ingreso.
- **Archivo de casos cerrados** y **preguntas frecuentes**.
- Etiqueta **Concepto** fija con modo demo: ver como suscriptor, simular la apertura del 17.12 y reiniciar.

## Sin base de datos

La ficha se guarda en el navegador (`localStorage`) y desbloquea las notas y el 08. Para producción, en `src/data/fds.ts`:

- `WAITLIST_ENDPOINT`: URL que recibe cada inscripción por `POST` (por ejemplo un Google Apps Script que escribe en una planilla, o Formspree).
- `BRAND_WHATSAPP`: número de la marca (formato `549...`) para el botón "Confirmar por WhatsApp".
- `LAUNCH_ISO` / `STAGE2_END_ISO`: fechas de apertura y fin de la etapa 02.

## Desarrollo

```bash
npm install
npm run dev
```

Deploy: GitHub Actions publica `dist/` en GitHub Pages en cada push a `main`.

Stack: Astro · GSAP + ScrollTrigger · Lenis · three.js · Outfit + Courier Prime.
