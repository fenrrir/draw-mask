# DrawMask

Desenhe no molde do tablet e veja o desenho no seu rosto, ao vivo. App web (PWA) feito para iPad,
com MediaPipe Face Landmarker e three.js, tudo no navegador.

```bash
npm install
npm run fetch-models
npm run dev        # Mac: http://localhost:5173
npm run dev:ipad   # iPad na mesma rede: https://<ip-do-mac>:5173 (aceite o aviso de certificado)
```

No iPad, instale pelo Safari em Compartilhar → Adicionar à Tela de Início.

Publicação: o workflow `.github/workflows/deploy.yml` publica no GitHub Pages a cada push na `main`
(ative Settings → Pages → Source: GitHub Actions).
Estado do projeto e próximos passos: veja `CLAUDE.md`.
