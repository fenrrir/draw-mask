# DrawMask: contexto para continuar o trabalho

Responda em português. Este arquivo descreve o estado do projeto em 28/11/2026 e o que falta.
Repositório: https://github.com/fenrrir/draw-mask (público). Site: https://fenrrir.github.io/draw-mask/
(GitHub Pages, publicado a cada push na `main`). A branch `feat/desenho` foi juntada na `main` em
30/11/2026.
A especificação completa está no doc "Desenho no rosto — implementação nível 2 (navegador)":
https://claude.ai/artifact/9GR2avtgjt4N6jMKixB3UV

## O que é

App web instalável (PWA) para iPad, todo no navegador e sem backend. A criança desenha com o dedo ou
o Apple Pencil num molde de rosto na tela. Ao lado, a câmera frontal mostra o desenho já no rosto
dela, acompanhando a cabeça em 3D (MediaPipe Face Landmarker + three.js).

Ideia central: o canvas de desenho **é a textura** de uma malha 3D (a "casca") presa ao espaço do
rosto canônico do MediaPipe. A malha recebe a matriz de pose a cada frame. Não há conversão por
traço: qualquer coisa que o Canvas 2D desenhar aparece no rosto.

## Estado atual

**Feito**

- Código da v1 completo (lista de arquivos abaixo).
- `tsc --noEmit` e `vite build` passam. Foram validados numa cópia em Linux, fora desta pasta.
- Geometria da casca validada com o OBJ real, num teste em Node: 11.252 vértices, 21.993 triângulos
  (87 descartados na borda entre rosto e cilindro), montagem em ~9 ms. A UV do ponto 10 bate com o
  molde, e o nariz fica em z ≈ 7,5 cm (+Z para a frente, unidade cm).
- `public/models/canonical_face_model.obj` já baixado (468 vértices, 898 faces, sem buracos).
- Ícones do app em `public/icons/`.
- Em 28/11/2026, nesta pasta: `npm install`, `npm run fetch-models` (o `face_landmarker.task` veio do
  Hugging Face, 3,6 MB) e `npm run build` passam.
- **Rodou no Chromium (painel de navegador do app Claude), com uma câmera falsa.** Esse painel bloqueia
  a câmera, então o teste trocou `navigator.mediaDevices.getUserMedia` por um `canvas.captureStream()`
  antes do ▶️. Funcionou: console sem erros, MediaPipe na GPU (detect de 3 a 5 ms), molde, vídeo
  espelhado, overlay de fps, cores, 3 tamanhos, borracha, desfazer, apagar tudo, salvar (o mesmo id é
  atualizado), galeria, abrir, apagar com dois toques, ✨, foto 1280×720 espelhada, ⛶, 🐞 e o layout
  em paisagem (1180×820) e em retrato (820×1180).
- **Casca validada com pose sintética** (módulos importados no navegador, matriz montada à mão): o F
  escrito na testa do molde sai legível no espelho, e uma marca do lado direito do papel sai do lado
  direito do espelho. A coroa fica acima da testa. Com a cabeça girada 70°, o oclusor esconde a
  bochecha de trás. Não é preciso trocar o sinal de x no molde.
- **FOV e ordem da matriz confirmados no código-fonte do MediaPipe:** o `FaceGeometryFromLandmarksGraph`
  usa uma câmera perspectiva com FOV vertical de 63°, near 1 e far 10000 quando não recebe um
  Environment (`face_geometry_from_landmarks_graph.cc`). A matriz sai coluna-maior (`matrix.cc`
  copia o buffer do Eigen e o `layout` padrão é `COLUMN_MAJOR`). `?transpose=1` não deve ser preciso.
- Repositório git criado (branch `main`), com o primeiro commit.
- **Marcos 2 a 4 validados com um rosto adulto, na câmera do Mac (28/11/2026), sem mudar parâmetros:**
  o wireframe fica colado perto, longe (~1 m), com a cabeça virada ~45° e inclinada de lado. A coroa
  acompanha a cabeça e o F sai legível na testa. De perfil (~90°) o MediaPipe perde o rosto: o desenho
  some e aparece o 🙂, como previsto. Pontos roxos nos olhos, no modo debug, são reflexo das lentes dos
  óculos, não o crânio: medido no modelo, a elipsoide fica ≥ 0,5 cm atrás da pele no rosto todo.
- O overlay de fps foi para dentro do painel do espelho, com `pointer-events: none`: antes ele cobria
  os botões ✨ e ✖️ da galeria e da foto no modo debug.
- **Modo de desenho melhorado (28/11/2026, branch `feat/desenho`),** conferido no Chromium com a câmera
  falsa e com testes Vitest (71):
  - **Tela cheia** (⛶ na barra; 🪞 volta). O espelho some e o laço da câmera para (sem detect, sem
    render, vídeo pausado, câmera aberta). O laço também para com o app em segundo plano.
  - **Girar o papel** só em tela cheia: ↻ ou dois dedos (o giro só começa depois de 15° e encaixa em
    90° ao soltar). Deitado, o papel de lado cresce de 0,55 para 0,79 px por px.
  - **Zoom e arraste:** pinça e dois dedos no iPad; no Mac, ctrl/⌘ + roda e a pinça do trackpad dão
    zoom, a roda ou espaço/botão do meio arrastam; teclas `+ − 0 r ⌘Z`. 🔍 volta ao papel inteiro.
  - **Espessura livre** de 3 a 80 px (cunha no popover do ●), com prévia no tamanho real na tela.
  - **Cor:** só o seletor do sistema, na barra de ferramentas (sem cores pré-definidas, a pedido). A
    bolinha de arco-íris é desenhada pelo app; o `<input type="color">` fica invisível por cima dela
    e recebe o toque, porque a aparência nativa do iOS saía oval.
  - Uma barra só no molde (coluna à esquerda deitado, linha embaixo em pé). Os botões encolhem até
    40 px em vez de quebrar linha: num iPad de 10,2" no Safari (~1080 × 736) a quebra empurrava o
    papel e os últimos botões para fora da tela.
  - Revisão independente da branch: corrigidos o `pointercancel` gravando a palma, a palma apoiada
    antes do Pencil, o Pencil no meio de um gesto, o texto pendente fora do 💾/📷 e o ↩️ no meio do
    traço.
  - **Formas** (círculo, elipse, quadrado, retângulo, triângulo, estrela, coração, linha), do centro
    para fora, cheias ou contorno, com prévia num canvas que nunca vai para o rosto.
  - **Balde** com regiões do molde: num ponto vazio, pinta só a pele, só um olho, só os lábios etc.;
    num ponto já pintado, valem os traços. 7 a 26 ms no Mac.
  - **Texto** (🔤): toque no papel, barra de digitação no alto, prévia, arrastar move, ✅ grava.
  - Bugs corrigidos: palma antes do Pencil travava o Pencil; botões direito e do meio do mouse
    desenhavam; o Safari dava zoom de pinça na página.

**Ainda não feito ou não testado**

- Tremor e atraso da suavização com o rosto: as capturas não mostram; falta a impressão de quem testou.
- O 📤 Compartilhar não foi clicado (o Chromium do painel não tem `navigator.share`, então cairia no
  download).
- Nada foi testado no iPad. Das ferramentas novas, só o iPad responde: pinça e giro com os dedos, palma
  apoiada durante gestos, o seletor de cor do iOS (e se ele manda `input` ao vivo), o teclado abrindo
  no toque do 🔤, emojis no texto e o tempo do balde.
- As ferramentas novas ainda não foram vistas no rosto (formas, balde e texto no espelho).
- Achados menores da revisão, deixados para depois: fechar um popover com o 1º dedo de uma pinça faz o
  2º dedo desenhar (`popover.ts`); não há recuperação se um `up` do mouse se perder (`gestures.ts`,
  dá para usar `buttons === 0`); espaço + arrastar no Chrome do Mac reaciona o último botão clicado
  (`input.ts`).
- Se a câmera falhar, o app fica parado na tela do ▶️. O molde e o desenho poderiam funcionar sem
  câmera, mas hoje o `boot()` para no primeiro erro.

## Como rodar

```bash
npm install            # o postinstall copia o WASM do MediaPipe para public/mediapipe-wasm
npm run fetch-models   # baixa face_landmarker.task (o OBJ já está na pasta)
npm run dev            # http://localhost:5173 — no Mac, localhost é contexto seguro e a câmera funciona
npm run dev:ipad       # HTTPS autoassinado + --host, para o iPad abrir https://<ip-do-mac>:5173
npm run build          # tsc --noEmit && vite build
npm test               # Vitest (lógica pura do desenho: entrada, vista, formas, regiões, balde, texto)
```

Para testar sem câmera (por exemplo, no painel de navegador do app Claude, que bloqueia a câmera):
`http://localhost:5173/?fakecam=1` troca a câmera por um canvas e expõe `window.__dm` (`ink`, `px`,
`drag`, `pointer`, `canvasToScreen`) para conferir pixels e simular toques. Só existe no `npm run dev`
(`src/dev/testkit.ts`). O Vite 8 não deixa dois servidores de dev no mesmo projeto: com o `dev:ipad`
rodando, a configuração `dev-teste` do `.claude/launch.json` sobe outro na porta 5175 com
`--bypass-lock`.

No iPad, o Safari mostra um aviso de certificado no `dev:ipad`; é preciso aceitar para a câmera
funcionar. A tela inicial mostra um botão ▶️, que liga a câmera e carrega o modelo.

### Publicar no GitHub Pages

`.github/workflows/deploy.yml` publica a cada push na `main` (ou à mão, em Actions → Deploy → Run
workflow): `npm ci` (copia o WASM), `npm run fetch-models` (o modelo e o OBJ não estão no git),
`npm test` e `npm run build -- --base=<caminho do site>/`, com o caminho vindo do
`actions/configure-pages`. No repositório, ative Settings → Pages → Source: **GitHub Actions**. O site
fica em `https://<usuário>.github.io/<repositório>/`, com HTTPS de verdade: no iPad a câmera abre sem
aviso e a instalação pela Tela de Início funciona. Repositório privado exige plano pago do GitHub para
ter Pages.

Publicado em 30/11/2026: o Pages foi ativado com fonte "GitHub Actions" e o primeiro deploy passou.
No site, o contexto é seguro, o service worker registra (escopo `/draw-mask/`), o molde aparece e
OBJ, modelo e WASM carregam do subcaminho. O kit de teste não entra no build. (Num `vite preview`
local, o service worker não registrava no painel de navegador do app Claude; no site, registra.)

O remoto `origin` usa SSH (`git@github.com:fenrrir/draw-mask.git`), que autentica como `fenrrir`. Por
HTTPS, o token do `gh` dessa conta não tem o escopo `workflow`, e o GitHub recusa push que mexe em
`.github/workflows/`.

### Parâmetros de URL (calibração sem recompilar, em `src/config.ts`)

| Parâmetro | Padrão | Para quê |
| --- | --- | --- |
| `?debug=1` | desligado | Wireframe ciano do rosto canônico, crânio magenta, fps e tempo do detect |
| `?fov=63` | 63 | FOV vertical da câmera virtual do three.js |
| `?transpose=1` | desligado | Transpõe a matriz de pose, caso ela venha em linha-maior |
| `?z=1.5` | 0 | Afasta o cilindro da casca (cabelo volumoso), em cm |
| `?occ=0.95` | 1 | Escala do oclusor (rosto de criança é menor que o canônico) |
| `?mc=1&beta=0.05` | 1 / 0.05 | One Euro da posição: corte mínimo (Hz) e beta |
| `?cpu=1` | GPU | Força o delegate CPU do MediaPipe |
| `?fakecam=1` | desligado | Só no dev: câmera falsa e helpers de teste em `window.__dm` |

O botão 🐞 no canto do espelho também liga e desliga o modo debug.

## Próximos passos, em ordem

1. **Suavização com o rosto.** Se o desenho tremer com a cabeça parada, baixar `?mc`; se atrasar no
   movimento, subir `?beta`. Fixar em `src/config.ts` o que funcionar.
2. **Rosto de criança.** O canônico é adulto; testar `?occ=` (escala do oclusor) e a altura da coroa
   no molde com uma criança.
3. **📤 Compartilhar** no Safari (no Mac e no iPad).
4. **iPad.** `npm run dev:ipad` e abrir no Safari. Testar a câmera, o Apple Pencil (pressão e palma
   da mão), o desempenho (meta: 30 fps, ver o overlay do debug), o layout em retrato (o vídeo da
   câmera pode vir em pé) e a instalação por Compartilhar → Adicionar à Tela de Início, com a câmera
   funcionando no app instalado. Das ferramentas novas: pinça e giro com os dedos, Pencil com a palma
   durante gestos, o seletor de cor do iOS, o teclado do 🔤 e o tempo do balde.
5. **Ferramentas novas no rosto** (Mac): formas, balde e texto no espelho, legíveis e no lugar.
6. **Site publicado no iPad:** abrir https://fenrrir.github.io/draw-mask/ no Safari (a câmera deve
   abrir sem aviso de certificado), instalar pela Tela de Início e testar sem rede (modo offline).

## Arquivos

| Arquivo | Papel |
| --- | --- |
| `src/main.ts` | Liga tudo: botão ▶️, barras de ferramentas, galeria, foto, layout e o laço de render |
| `src/config.ts` | Parâmetros de URL e caminhos de modelo, OBJ e WASM |
| `src/canonical.ts` | Parser do OBJ, pontos de referência (`LM`) e medidas da cabeça (`headMetrics`) |
| `src/camera.ts` | `getUserMedia` com a câmera frontal em 1280×720 |
| `src/draw/molde.ts` | Especificação do molde, conversões molde ↔ canônico, guias e `templateLoops` (balde) |
| `src/draw/board.ts` | O documento: canvas de desenho (a textura) e desfazer (`begin`/`abort`/`undo`) |
| `src/draw/gestures.ts` | Máquina de estados da entrada (pura): traço, palma, Pencil, dois dedos, arraste |
| `src/draw/input.ts` | `InputRouter`: Pointer Events, roda, gestos do Safari e espaço → ferramentas e vista |
| `src/draw/view.ts` | Vista do papel (pura): matriz, inversa, encaixe, zoom, gesto, limites |
| `src/draw/paperView.ts` | Aplica a vista no `.paper` (transform CSS), anima e trata gestos, roda e ↻ |
| `src/draw/tools/` | `controller` (estilo e ferramenta ativa), `brush`, `shape`, `fill`, `text` |
| `src/draw/shapes.ts` | Geometria das formas (pura) e `traceShape` |
| `src/draw/regions.ts` | Laços e rasterização das regiões do molde (pura) |
| `src/draw/fill.ts` | Balde (puro): varredura com tolerância, regiões, borda misturada |
| `src/draw/text.ts` | Layout do texto (puro) |
| `src/ui/toolbar.ts` | Barras de cores e ferramentas, popovers de espessura e formas, input de cor |
| `src/ui/popover.ts`, `sizeSlider.ts`, `sizeScale.ts`, `textBar.ts` | Popover, cunha da espessura, escala log, barra do texto |
| `src/ar/loop.ts` | Laço do espelho (detect, suavização, textura, render) com `start`/`stop` |
| `src/dev/testkit.ts` | Só no dev (`?fakecam=1`): câmera falsa e helpers de teste |
| `src/ar/tracker.ts` | FaceLandmarker (modo VIDEO, matriz de pose), fallback de GPU e de modelo remoto |
| `src/ar/smoothing.ts` | One Euro (implementação própria) e `PoseSmoother` (slerp adaptativo na rotação) |
| `src/ar/scene.ts` | Renderer, câmera 63° na origem olhando para −Z, grupo `head` |
| `src/ar/shell.ts` | Casca: grade 96×115, z por rasterização do rosto, UV = posição no molde |
| `src/ar/occluder.ts` | Oclusor (rosto + elipsoide do crânio, só depth) e visual do modo debug |
| `src/storage.ts` | Galeria no IndexedDB (`idb-keyval`) |
| `src/photo.ts` | Foto (vídeo + WebGL, espelhados) e Compartilhar |
| `scripts/copy-wasm.mjs` | Copia o WASM do tasks-vision para `public/` (roda no postinstall) |
| `scripts/fetch-models.mjs` | Baixa `face_landmarker.task` e o OBJ para `public/models/` |

## Decisões e números

- **Molde:** vista frontal espelhada do modelo canônico. x = −(px − u₀)/k e y = −(py − v₀)/k, com
  canvas de 1000 × 1200 px, k = 33,3 px/cm, u₀ = 500 e v₀ ≈ 802,6. O queixo fica a 7% da borda de
  baixo; acima da testa sobram ~16 cm para coroa e chapéu.
- **Casca:** o z de cada vértice vem do rosto (+0,2 cm); fora dele, de um cilindro com
  R = meia largura do rosto + 1 cm (8,66 cm) e eixo em z_a = z₁₀ + 0,5 − R (−3,68 cm); fora do
  cilindro, do plano z = z_a. Material `MeshBasicMaterial` transparente, `depthWrite: false`,
  `DoubleSide`, `renderOrder = 1`.
- **Oclusor:** mesh canônico e elipsoide do crânio (rx 7,46, ry 9,6, rz 7,13 cm), com
  `colorWrite: false` e `renderOrder = 0`. O rz é limitado para a elipsoide nunca passar da pele.
- **Pose:** a matriz do MediaPipe vai para `Matrix4.fromArray` sem transpor. Coluna-maior e FOV
  vertical de 63° (near 1, far 10000, origem no canto superior esquerdo) conferidos no código-fonte
  do MediaPipe (`face_geometry_from_landmarks_graph.cc` e `framework/formats/matrix.cc`).
- **Suavização:** quando o rosto volta depois de mais de 500 ms sumido, o filtro reinicia na pose
  nova, para o desenho não "deslizar". Sem rosto por 150 ms, o desenho some com fade.
- **Textura:** reenviada para a GPU no máximo a cada 50 ms enquanto ela desenha.
- **Desfazer:** 10 cópias do canvas (~4,8 MB cada). Mais que isso pesa no iPad. Pincel, forma, balde,
  texto e apagar tudo são uma entrada cada; zoom, giro, cor e ferramenta não entram.
- **Entrada:** o Pencil sempre desenha e desfaz um traço de dedo com menos de 500 ms (era a palma);
  dedo sozinho não desenha por 3 s depois do Pencil; segundo dedo em até 350 ms cancela o traço e vira
  gesto (depois disso é ignorado); o dedo que sobra de um gesto não desenha. Regras e testes em
  `gestures.ts`.
- **Vista:** o canvas continua com 1000 × 1200 (é a textura); zoom e giro só mudam a vista, até 3 px
  CSS por px do canvas. A animação é em JS (não transição CSS) para o toque bater com a tela; um toque
  durante a animação pula para o fim.
- **Balde:** regiões do molde só valem num ponto vazio (alfa < 128); tolerância 40 em cores
  pré-multiplicadas; cresce 2 px sobre bordas com tinta e mistura (sem halo).
- **Texto e formas** ficam em pé no papel (e no rosto), mesmo com o papel girado; letra = 3 × a
  espessura, mínimo 24 px; fonte do sistema (offline).
- **Câmera:** sem câmera conectada (num Mac mini, por exemplo), o Safari não dá `NotFoundError`, dá
  `OverconstrainedError` ("Invalid constraint"), mesmo com as preferências só como `ideal`. O
  `openCameraStream` (`src/camera.ts`) confere o `enumerateDevices`: sem câmera, vira "Nenhuma câmera
  encontrada. Conecte uma câmera e toque em 🔄."; com câmera, tenta de novo com `{ video: true }`.
  As mensagens ficam em `cameraErrorMessage` (bloqueada, ausente, ocupada por outro app).
- **Foto:** a prévia abre num overlay, e o 📤 chama `navigator.share` num toque novo, porque o Safari
  recusa o compartilhamento depois de operações assíncronas.
- **Versões:** `@mediapipe/tasks-vision` fixado em 1.2.3 (a 1.3 ainda está em RC), three 0.187,
  Vite 8, TypeScript 5.9.
- **Cores do debug:** ciano e magenta. Não use verde contra vermelho para distinguir coisas na UI.
- O dev server do Vite devolve o `index.html` para arquivos que faltam; por isso o tracker confere o
  `content-type` antes de usar o modelo local.
