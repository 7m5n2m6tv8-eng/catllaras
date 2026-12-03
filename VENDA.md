# Fita · pasos para venderla

Lo que ya está hecho en la app (versión 3.1.0):

- **Datos con uso comercial permitido** (modo «Profesional», por defecto): meteo de MET Norway, clima de NASA POWER, caminos de OpenStreetMap (Private.coffee y OpenFreeMap), mapas oficiales. El radar y los frentes se abren en las webs oficiales (AEMET, Meteocat, Met Office, DWD).
- **Modo «Personal»** (Ajustes → Datos y licencias): permite además Open-Meteo gratuito, el radar de RainViewer y los frentes del Met Office dentro de la app. Solo para uso sin ánimo de lucro.
- **Claves opcionales** (Ajustes → Datos y licencias): Open-Meteo comercial (meteo con 4 modelos) y Pollinations (IA automática con más margen).
- **Licencias Pro** preparadas pero **apagadas**: versión gratuita limitada a 2 rutas y pantalla «Fita Pro» para activar la clave. Mientras no las actives, todo sigue siendo gratis para todos.
- **Aviso legal, privacidad y créditos** dentro de la app, y aviso de seguridad la primera vez que se abre.
- **Enviar rutas** completas a otros guías (archivo `.fita.json`).
- **Tres planes (simulados)**: Gratis (2 rutas, crear y seguir rutas, GPX, meteo del día), Plus 19,99 €/año (rutas ilimitadas y mapas sin conexión) y Guía Pro 79 €/año (todo). Prueba de 14 días de Guía Pro. Pantalla «Planes» con la comparativa y un **simulador** para ver la app como cada cliente (botón ⭐ en Rutas). Los precios están en `js/plans.js` (`PREUS`).

Lo que tienes que hacer tú, por orden:

## 1. Antes de cobrar: papeles
1. **Darte de alta como autónomo** (o vender a través de tu empresa) e informarte con tu gestor de cómo declarar las ventas de software.
2. **Marca «Fita»**: busca en la OEPM (https://consultas2.oepm.es/LocalizadorWeb) que no esté registrada en las clases 9 (software) y 42 (servicios informáticos). Si está libre, puedes registrarla.
3. **Revisa el aviso legal** de la app con un asesor y con tu seguro de responsabilidad civil (la app da horas límite y planes de seguridad).

## 2. Probar con guías de confianza (gratis)
1. Pásales el enlace de la app. Cada uno tiene su app con sus rutas, solo en su móvil.
2. Envíales una ruta tuya con 📤 Enviar para que vean el resultado.
3. Apunta lo que falla o echan en falta.

## 3. Tienda y licencias con Lemon Squeezy
Lemon Squeezy cobra, emite la factura y paga el IVA europeo por ti (aprox. 5 % + 0,50 $ por venta, sin cuota mensual; consulta https://lemonsqueezy.com/pricing).

1. Crea una cuenta en https://lemonsqueezy.com y una tienda (Store).
2. Crea un producto «Fita Pro»:
   - Precio: pago único o suscripción anual (lo que decidas).
   - Activa **«Generate license keys»**.
   - **Activation limit**: por ejemplo 2 (móvil y tablet).
   - **License length**: «Never expires» (pago único) o igual que la suscripción.
3. Copia:
   - El **enlace de compra**: Share → Checkout link.
   - El **Store ID**: Settings → Stores, el número.
   - El **Product ID**: lo ves en la URL del producto o en la API.
4. Abre `js/config.js` y rellénalo:
   ```js
   llicencies: true,
   compra: "https://TU-TIENDA.lemonsqueezy.com/buy/…",
   botiga: 12345,
   producte: 67890,
   rutesGratis: 2,
   ```
5. Sube `VERSIO` en `sw.js` y publica. A partir de ese momento, quien tenga más de 2 rutas verá «Fita Pro».

Cuando alguien compra, recibe la clave por correo y la pega en la app (Ajustes, al pie → «Fita Pro»). La app la comprueba una vez por semana y funciona sin cobertura hasta 30 días.

> El código de la app es visible, así que alguien con conocimientos podría saltarse la licencia. Sirve para que la gran mayoría pague, no es una protección total.

## 4. Repositorio privado y dominio propio (recomendado antes de vender)
Ahora el código está público en GitHub. Para que no te lo copien:

1. Compra un dominio (por ejemplo `fita.app` o `fitaguia.com`; unos 10–20 €/año).
2. Crea una cuenta gratuita en **Cloudflare Pages** (https://pages.cloudflare.com) y conecta el repositorio de GitHub. Admite repositorios privados en el plan gratuito. Directorio de salida: la raíz; sin comando de compilación.
3. Asocia tu dominio en Cloudflare Pages.
4. En GitHub, pon el repositorio en **privado** (Settings → General → Danger zone → Change visibility).

> ⚠️ **Muy importante al cambiar de dirección web:** las rutas de cada usuario están guardadas por dirección web. Si la app pasa de `7m5n2m6tv8-eng.github.io` a tu dominio, **la nueva dirección empieza vacía**. Antes de cambiar, pide a todos los usuarios (y haz tú) una copia de cada ruta (Ficha → Exportar → Copia de seguridad) para restaurarla en la nueva dirección. Lo mejor es hacerlo **antes de tener muchos usuarios**.

## 5. Google Play (opcional)
1. Cuenta de desarrollador de Google Play: **25 $ una sola vez**.
2. Empaqueta la app con **PWABuilder** (https://www.pwabuilder.com): pon la dirección de la app y descarga el paquete para Android. O usa Bubblewrap.
3. Si vendes Fita Pro dentro de la app de Google Play, Google obliga a usar **su sistema de pagos** (comisión del 15 % en suscripciones). Alternativa: publicarla gratis en Play y vender la licencia solo desde tu web.
4. Apple (iPhone) cuesta 99 $/año y suele rechazar apps web empaquetadas: de momento, que los usuarios de iPhone la instalen desde Safari («Añadir a pantalla de inicio»).

## 6. Servicios externos: buenas prácticas
- **Private.coffee** (caminos de OpenStreetMap) y **OpenFreeMap** (teselas) permiten el uso comercial y piden una donación voluntaria: cuando vendas, es buena idea colaborar.
- **MET Norway**: gratis también para uso comercial; pide citar la fuente (ya se cita en la app) y no abusar.
- **Open-Meteo**: si quieres la meteo con 4 modelos y el mapa más detallado, contrata su plan comercial (https://open-meteo.com/en/pricing) y pon la clave en Ajustes.
- **Pollinations** (IA automática): sus condiciones para uso comercial no están claras. Lo más seguro es registrarte en https://enter.pollinations.ai y poner tu clave en Ajustes, o usar el modo «copiar en tu chat».
- **iNaturalist**: se usa poco (una consulta por ruta). Si la app crece mucho, escríbeles para confirmar que les parece bien.

## 7. Planes y precios (decididos, de momento simulados)
| | Gratis | Plus | Guía Pro |
|---|---|---|---|
| Precio | 0 € | 19,99 €/año | 79 €/año (lanzamiento: 49 €/año para los 100 primeros guías) |
| Rutas | 2 | Ilimitadas | Ilimitadas |
| Para quién | Probarla | Senderista (como Wikiloc o Mapy) | Guía profesional |

- Equipos de 5 guías: 299 €/año.
- Prueba gratuita de 14 días de Guía Pro.
- En Lemon Squeezy: un producto con dos variantes de suscripción anual (Plus y Guía Pro), con claves de licencia. Al activar las licencias reales hará falta que la app distinga la variante (Plus o Pro) de cada clave: está preparado en `js/plans.js` (`llicencia.dades().pla`).
