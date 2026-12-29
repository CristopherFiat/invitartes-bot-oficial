# 🧠 v9: IA con Claude + datos persistentes

## 1. Volumen persistente (hacer ANTES de publicar esta versión)
Sin volumen, cada deploy borra la sesión de WhatsApp y el estado de los chats.
1. Railway → servicio del bot → **Settings → Volumes → New Volume**.
2. Mount path: **`/data`**
3. Variables → agregar **`DATA_DIR=/data`**.

La sesión queda en `/data/auth_info` y el estado de los chats en `/data/state.json`.
La primera vez que arranque con el volumen hay que **escanear el QR una vez** (abrir el dominio de Railway). Después ya no se pierde en cada deploy.

## 2. Variables de entorno
| Variable | Valor | Para qué |
|---|---|---|
| `ANTHROPIC_API_KEY` | su clave de console.anthropic.com | Sin ella la IA queda apagada y el bot funciona como antes |
| `NTFY_TOPIC` | su canal secreto de ntfy | Avisos al celular |
| `DATA_DIR` | `/data` | Carpeta del volumen |
| `IA_ESPERA_MIN` | `1` | Minutos sin respuesta antes de que conteste la IA |
| `IA_ESPERA_DUENO_MIN` | `10` | En los chats que lleva usted: minutos que la IA espera, desde que el cliente escribe, antes de contestar |
| `IA_HORARIO` | `0-24` | Horario de la IA (hora de Ecuador). De 22:00 a 8:00 responde, pero no manda seguimientos |
| `IA_HORA_SOLO_RESPONDER` | `22` | Desde esta hora la IA solo responde, sin empujar la venta |
| `NAVIDAD_HASTA` | `2026-12-20` | Último día de precios navideños |
| `RESERVAS_POR_MES` | número (opcional) | Si lo pone, la IA dice "aceptamos máximo N reservas por mes"; si no, dice "número limitado" sin cifra |
| `IA_ACTIVA` | `0` para apagarla | Interruptor de emergencia |

## Cómo atiende la IA (v10)
- El bot tradicional corre primero (menú, paquetes, ejemplos). Si el cliente escribe algo que **no es una opción del menú**, lo atiende la IA al minuto (cada mensaje nuevo del cliente reinicia ese minuto, para contestar todo junto); si después escribe un número, el menú sigue funcionando.
- Si usted escribe en el chat, la IA **no hace seguimientos** ahí. Si el cliente vuelve a escribir y usted no contesta en 10 minutos, la IA sigue la conversación según el contexto. Si es algo que no sabe o un cliente que ya compró pide cambios o su diseño, le dice que el equipo le escribe (de noche: mañana) y le avisa a usted.
- **Correo al terminar cada atención:** cuando pasa 1 hora sin mensajes después de que la IA atendió, le llega un correo con cliente, evento, lo que quería, paquete y presupuesto, objeciones, acuerdos, en qué quedó, probabilidad de compra, próximo paso, los seguimientos programados y la conversación. Si el cliente vuelve a escribir (por ejemplo, al responder un seguimiento), al terminar esa nueva conversación llega otro correo.
- **Mensaje de valor:** si la IA le hace una pregunta a un cliente que todavía no recibió los paquetes y no contesta en 5 minutos (`IA_VALOR_MIN`), le manda una sola vez un mensaje con todo lo que puede tener su invitación (sin precios ni decir qué paquete lo incluye).
- **Propuesta completa:** si tampoco responde al mensaje de valor en 2 horas (`IA_PROPUESTA_MIN`), la IA manda en 3 mensajes: 2 modelos de su evento, los paquetes recomendando el Élite, que trabajamos hasta que quede satisfecho, cómo empezar (abonito de $10 + formulario) y "¿Tiene alguna pregunta?". Si cae de noche, sale al día siguiente a las 10:00.
- **Resumen final:** si después del último seguimiento (día 30) pasan 3 días sin respuesta, llega un último correo con en qué quedó el cliente, y no se le escribe más.
- **Seguimientos de la IA:** al día 1, 3, 7 y 30 de terminar la atención, entre 9:00 y 20:00. Se cancelan si el cliente vuelve a escribir (se reprograman al terminar la nueva atención), si usted toma el chat, si la IA lo pasa a usted, si manda comprobante, o si dice que no le interesa o que no le escriban. Los chats que solo pasaron por el bot tradicional siguen con sus seguimientos de siempre.
- **Resumen del día** por correo a las 21:00 (desde las 7:00), con los seguimientos enviados y los de mañana.
- La promoción navideña está apagada (`NAVIDAD_HASTA=2026-12-15`): el menú ya no muestra la opción 4.

| Variable | Valor | Para qué |
|---|---|---|
| `ATENCION_CIERRE_MIN` | `60` | Minutos sin mensajes para dar por terminada una atención |
| `ATENCION_DIAS_CIERRE_FINAL` | `3` | Días después del último seguimiento sin respuesta para mandar el resumen final |
| `IA_SEGUIMIENTO_DIAS` | `1,3,7,30` | Días de los seguimientos de la IA |
| `RESUMEN_NOCHE_HORA` | `21:00` | Hora del resumen del día por correo |

## Resumen matutino
Cada día a las **7:00 (Ecuador)** el bot le manda un resumen de lo que pasó desde las **18:00 del día anterior**: cuántas personas escribieron, qué quería cada una, qué le contestó la IA, en qué quedó, comprobantes recibidos (por verificar) y pendientes para hoy. Lo redacta Claude; si no hay `ANTHROPIC_API_KEY` o falla, sale un resumen básico igual de útil.
- Llega por WhatsApp al chat **"Tú"** (mensaje a sí mismo) del número del bot, o a los números de `RESUMEN_PARA`.
- Llega por **correo** si están `RESUMEN_EMAIL` y `RESEND_API_KEY`. Se usa Resend porque Railway bloquea el correo por SMTP. Cuenta gratis en resend.com **con el mismo correo** que recibe el resumen (sin dominio propio, Resend solo envía al correo de la cuenta). API Keys → Create → pegar en Railway.
- Escriba **resumen** en ese chat de WhatsApp para recibirlo al momento.

| Variable | Valor | Para qué |
|---|---|---|
| `RESUMEN_EMAIL` | su correo | Destino del correo |
| `RESEND_API_KEY` | `re_...` | Clave de resend.com |
| `RESUMEN_HORA` | `7:00` | Hora de envío (Ecuador) |
| `RESUMEN_DESDE` | `18` | Desde qué hora del día anterior cuenta |
| `RESUMEN_PARA` | `593...` (opcional) | Otros números que lo reciben por WhatsApp, separados por coma |
| `RESUMEN_ACTIVO` | `0` para apagarlo | Interruptor |

Precios, políticas y datos bancarios están en `config.js` (los bancos también se pueden cambiar con `BANCO_ECUADOR`, `BANCO_MEXICO`, `BANCO_INTERNACIONAL`).
Ponga un tope de gasto mensual en la consola de Anthropic.

## Modelos por color y los que más venden

- Los modelos que la IA puede enviar están en `modelos.js`, con tipo de evento y colores. Para agregar o quitar uno, edite esa lista.
- Si el cliente pide un color o estilo, la IA manda los modelos que se parecen; si no hay ninguno, manda el catálogo. Siempre recalca que la invitación es completamente personalizada (puede basarse en un modelo o en una imagen de referencia).
- Cada vez que el bot o la IA mandan un modelo, queda anotado en el chat. Si después el cliente manda comprobante, cuenta como venta de ese modelo. La IA prefiere los que más ventas consiguen y el resumen del día (21:00) trae la tabla "ventas/envíos" por modelo.

## Comprobantes y seguimientos acordados

- Si el comprobante trae el monto correcto, la IA le dice al cliente que ya quedó agendado y a usted le llega el aviso para que revise que el dinero llegó. Si no coincide, le dice que lo están revisando.
- Si el cliente pide que le escriban más adelante ("en dos meses", "en enero"), la IA anota la fecha. Le llega un correo con el enlace para agregarlo a Google Calendar (y el evento .ics adjunto). Ese día a las 10:00 le llega otro correo y la IA le escribe al cliente, salvo que usted haya tomado el chat. Mientras tanto no van los seguimientos 1-3-7-30.

## Clientes que ya escribían antes

Cuando escribe alguien que el bot no conoce, primero le pide a WhatsApp los últimos 50 mensajes de ese chat (espera hasta 6 segundos, `HISTORIAL_PREVIO_SEG`).
- Si ya había conversación: no le manda el menú, guarda esa conversación como contexto para la IA y le avisa a usted. Si el último en escribir fue usted, la IA le deja 10 minutos para contestar.
- Si no había nada, WhatsApp no responde o hay cualquier error: es un cliente nuevo y recibe el flujo normal.
- Para apagarlo: `HISTORIAL_PREVIO=no`.

## 3. Probar sin WhatsApp
```bash
npm install
node test/simulador.js                                  # IA simulada, no gasta
ANTHROPIC_API_KEY=sk-... node test/simulador.js --real  # con Claude de verdad
```

---

# 🚀 GUÍA RÁPIDA - DEPLOYMENT EN 5 MINUTOS

## Opción A: Railway (Recomendado - Más estable)

### Paso 1: Preparar el código
```bash
# Si no tienes Git instalado, descárgalo de: https://git-scm.com/

# En la carpeta del proyecto:
git init
git add .
git commit -m "Bot InvitArtes listo"
```

### Paso 2: Subir a GitHub
1. Ve a https://github.com y crea cuenta (si no tienes)
2. Click en "New repository" (botón verde)
3. Nombre: `invitartes-bot`
4. Click "Create repository"
5. Copia los comandos que te muestra y pégalos en tu terminal

**ALTERNATIVA SIN GITHUB:**
Si no quieres usar GitHub, puedes usar Railway CLI:
```bash
npm i -g @railway/cli
railway login
railway init
railway up
```

### Paso 3: Desplegar en Railway
1. Ve a https://railway.app
2. Click "Start a New Project"
3. Login con GitHub
4. Click "Deploy from GitHub repo"
5. Selecciona `invitartes-bot`
6. ¡Railway empezará a desplegar automáticamente!

### Paso 4: Obtener URL pública
1. En Railway, click en tu proyecto
2. Ve a "Settings" → "Networking"
3. Click "Generate Domain"
4. Copia la URL (ejemplo: `invitartes-bot.up.railway.app`)

### Paso 5: Conectar WhatsApp
1. Abre la URL en tu navegador
2. Espera a que aparezca el QR (30-60 segundos)
3. Abre WhatsApp en tu celular
4. Ve a Configuración → Dispositivos Vinculados
5. Escanea el QR
6. ✅ ¡LISTO! Tu bot está funcionando 24/7

---

## Opción B: Render (Gratis pero con limitaciones)

### Paso 1: Subir a GitHub
(Mismo proceso que Railway, pasos 1-2 de arriba)

### Paso 2: Desplegar en Render
1. Ve a https://render.com
2. Crea una cuenta
3. Click "New +" → "Web Service"
4. Click "Connect a repository" → Autoriza GitHub
5. Selecciona `invitartes-bot`

### Paso 3: Configurar
- **Name:** `invitartes-bot`
- **Environment:** Node
- **Build Command:** `npm install`
- **Start Command:** `npm start`
- **Instance Type:** Free

Click "Create Web Service"

### Paso 4: Conectar WhatsApp
1. Espera a que termine el deploy (2-3 minutos)
2. Abre la URL que te da Render (ejemplo: `invitartes-bot.onrender.com`)
3. Escanea el QR con WhatsApp
4. ✅ ¡LISTO!

**⚠️ IMPORTANTE DE RENDER:**
- El servicio se duerme después de 15 min sin actividad
- Cuando alguien escriba, se despertará (tarda ~30 segundos)
- Tendrás que reconectar WhatsApp después de reinicios

---

## 🎯 ¿Cuál elegir?

| Característica | Railway | Render |
|---------------|---------|--------|
| **Precio** | $5 gratis/mes | Gratis |
| **Estabilidad** | ⭐⭐⭐⭐⭐ | ⭐⭐⭐ |
| **Se duerme** | ❌ No | ✅ Sí (15 min) |
| **Reconectar QR** | Raro | Frecuente |
| **Recomendado para** | Producción | Pruebas |

**MI RECOMENDACIÓN:** Railway (los $5 gratis alcanzan perfectamente para un bot)

---

## ✅ Verificar que funciona

1. Abre la URL de tu bot en el navegador
2. Deberías ver "Bot Conectado" o el QR
3. Envía "hola" desde otro WhatsApp al número del bot
4. Deberías recibir toda la información automáticamente

---

## 🆘 Si algo sale mal

### No aparece el QR
- Espera 1-2 minutos después del deploy
- Refresca la página (F5)
- Revisa los logs en Railway/Render

### Error al desplegar
- Verifica que `package.json` existe
- Asegúrate de haber subido todos los archivos
- Revisa los logs para ver el error específico

### El bot no responde
- Verifica en la URL que diga "Bot Conectado"
- Asegúrate de que WhatsApp esté conectado (QR escaneado)
- Prueba desde otro número (no desde el mismo WhatsApp del bot)

---

## 📱 Mantener el bot activo (Render)

Si usas Render y quieres que no se duerma:

1. Ve a https://uptimerobot.com
2. Crea una cuenta gratis
3. Agrega un monitor:
   - Type: HTTP(s)
   - URL: tu URL de Render
   - Monitoring Interval: 5 minutos

Esto hará ping cada 5 min y evitará que se duerma.

---

## 🎉 ¡Eso es todo!

Tu bot debería estar funcionando. Cualquier duda, revisa el README.md completo.
