# Konfiguratorn

Bygg ett pepparkakshus i 3D och skriv ut ritningen i skala 1:1. Allt körs i webbläsaren.

```sh
npm install
npm run dev      # utvecklingsserver
npm test         # enhetstester (Vitest)
npm run e2e      # flöden i webbläsaren (Playwright)
npm run build    # statisk webbplats i dist/
```

Kravbilden står i [docs/SPEC.md](docs/SPEC.md), principerna för koden i [CLAUDE.md](CLAUDE.md) och ägarens beslut i [docs/beslut.md](docs/beslut.md).

Mätruta för mobilen: lägg till `?matt` i adressen.

## Licenser för andras kod

Ikonerna kommer från [Lucide](https://lucide.dev) (ISC, och MIT för ikonerna som kommer från Feather). Licenstexten följer med webbplatsen som [`public/licenses/lucide.txt`](public/licenses/lucide.txt), eftersom bygget tar bort licenskommentarerna ur koden.
