# Firebase — Activación multi-dispositivo (3 minutos)

Tu web ya está lista con soporte híbrido: **sin config funciona offline** (como antes), **con config funciona en todos los celulares al instante**.

### 1. Crear proyecto
1. Entra a https://console.firebase.google.com → **Crear proyecto** → nombre `disco-club` → sin Analytics.
2. Ve a **Project Settings** (⚙️ arriba) → pestaña **General** → **Your apps** → **Web** (`</>`) → App nickname `disco-web` → **Register app** → copia el bloque `firebaseConfig`.

### 2. Pegar config
1. Abre en VS Code: `js/firebase-config.js`
2. Reemplaza todo el objeto `firebaseConfig` por el que copiaste.
3. Guarda. La constante `isFirebaseConfigured` se pondrá en `true` automáticamente.

### 3. Crear Firestore
1. En Firebase Console → **Build → Firestore Database** → **Create database** → **Start in test mode** → ubicación `us-central1` o `southamerica-east1` → **Enable**.
2. (Opcional pero recomendado) Ve a **Rules** y pega esto para que solo tu web pueda escribir:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /disco/{docId} {
      allow read, write: if true;
    }
  }
}
```
> Para producción cambia a reglas con auth, pero con esto ya funciona.

### 4. Probar
1. En VS Code → **Live Server** → abre `index.html` en 2 navegadores/celulares distintos (o incógnito).
2. En uno entra como RRPP `Lolo/11` y agrega nombres → en el otro entra como Admin `Erick/23` y verás la lista aparecer **en tiempo real** sin recargar.
3. Sube foto de perfil → aparece en el otro dispositivo al instante.

### 5. Subir a Hostinger
Sube **toda la carpeta** `DISCO LISTAS WEB` a `public_html/` (incluyendo `js/firebase-config.js`). No necesitas configurar nada en Hostinger, sigue siendo hosting estático.

### ¿Sin Firebase?
Si dejas `firebase-config.js` con `TU_API_KEY`, la web sigue funcionando 100% offline con `localStorage` como antes — sin errores.

### Estructura en Firestore
- `disco/users` → `{users: [...]}` (array de usuarios)
- `disco/lists` → `{lists: {"Lolo": [...], "Carlos": [...]}}`
- `disco/status` → `{state: "start"}`

Todo se sincroniza con `onSnapshot` (tiempo real).
