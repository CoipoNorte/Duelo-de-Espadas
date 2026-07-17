# [⚔ Duelo de Espadas](https://coiponorte.github.io/Duelo-de-Espadas/)

> *Un juego de esgrima del Siglo de Oro español*

![Duelo de Espadas](https://img.shields.io/badge/Siglo_de_Oro-⚔_Duelo_de_Espadas-c4a030?style=for-the-badge&labelColor=1a0a0a)

**Duelo de Espadas** es un juego web de duelos con espada inspirado en el mundo de los Tercios Españoles y el Capitán Alatriste. Enfréntate a espadachines enemigos en combates rápidos donde cada corte cuenta.

## 🎮 Cómo Jugar

| Acción | Móvil | PC |
|--------|-------|-----|
| **Bloquear** | Desliza el dedo sobre la espada dorada ⚔ | Mantén clic y arrastra sobre la espada |
| **Estocar** | Toca el ⭕ rojo cuando la guardia esté rota | Clic en el ⭕ rojo |

### Mecánicas

1. 🗡 El enemigo hará **amagues** (fintas) para confundirte — ¡no te dejes engañar!
2. ⚔ Cuando su espada **brille dorada**, desliza tu dedo para interceptar el corte
3. 🛡 Intercepta **3 cortes** para romper su guardia
4. ⭕ Cuando aparezca el **círculo rojo**, toca para asestar la **estocada**
5. 💀 ¡Derrota al rival y enfréntate al siguiente! Cada vez más rápido...

### Controles

- **Estela blanca**: tu dedo / cursor dejará una estela que indica tu recorrido
- **Estela dorada**: la espada enemiga deja un rastro dorado que también puedes interceptar
- **Estela roja**: aparece durante tu estocada

## 🏗 Tecnologías

- **React 19** + **TypeScript**
- **Three.js** — Gráficos 3D con estilo *plastilina* (toon shading)
- **Vite** — Build tool
- **Tailwind CSS 4** — Estilos
- **Web Audio API** — Sonidos procedurales
- **IndexedDB** (idb-keyval) — Récords locales

## 🚀 Desarrollo Local

```bash
# Instalar dependencias
npm install

# Servidor de desarrollo
npm run dev

# Build de producción
npm run build

# Preview del build
npm run preview
```

## 📦 Desplegar en GitHub Pages

### Opción 1: Build estático (recomendado)

1. Edita `vite.config.ts` — cambia la base y quita el plugin singlefile:

```ts
export default defineConfig({
  base: '/Duelo-de-Espadas/',
  plugins: [react(), tailwindcss()],
  // ... (sin viteSingleFile)
});
```

2. Haz el build:

```bash
npm run build
```

3. Despliega la carpeta `dist/` a GitHub Pages.

### Opción 2: GitHub Actions (automático)

Crea `.github/workflows/deploy.yml`:

```yaml
name: Deploy to GitHub Pages

on:
  push:
    branches: [main]

permissions:
  contents: read
  pages: write
  id-token: write

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
      - run: npm ci
      - run: |
          # Ajustar base para gh-pages
          sed -i 's|plugins: \[|base: "/Duelo-de-Espadas/", plugins: [|' vite.config.ts
          # Quitar singlefile plugin para gh-pages
          sed -i 's|viteSingleFile()||' vite.config.ts
          npm run build
      - uses: actions/upload-pages-artifact@v3
        with:
          path: dist
      - uses: actions/deploy-pages@v4
```

## 🎨 Diseño

### Personaje Enemigo
- **Cuerpo de huevo** con cara expresiva ( ojos, cejas, nariz, boca `( --- )` )
- **Sombrero chambergo** con pluma roja
- **Manos flotantes** (guantes blancos) — sin brazos
- **Botitas** de cuero marrón
- Estilo **plastilina / claymation** con toon shading

### Expresiones Faciales
| Estado | Cara |
|--------|------|
| Idle | Ojos tranquilos, cejas relajadas |
| Enojado | Cejas fruncidas, mirada fija |
| Atacando | Ojos muy abiertos, boca abierta |
| Herido | Ojos entrecerrados, mueca |
| Mareado | Ojos girando, cejas locas |
| Muerto | Ojos X_X |

### Ambientación
- Escenario de **taberna / sala de armas** española
- Iluminación cálida de antorchas
- Columnas de piedra
- Estética del **Siglo de Oro**

## 📝 Licencia

MIT

## 🙏 Inspiración

- **Capitán Alatriste** — Arturo Pérez-Reverte
- **Los Tercios Españoles** — Siglo XVII
- **Fruit Ninja** — Mecánica de deslizar
- **Castlevania** — Estética barroca

---

*¡En guardia! ⚔*
