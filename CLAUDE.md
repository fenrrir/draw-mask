# DrawMask: contexto para continuar o trabalho

Responda em português. Este arquivo descreve o estado do projeto em 28/11/2026 e o que falta.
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
- O overlay de fps foi para dentro do painel do espelho, com `pointer-events: none`: antes ele cobria
  os botões ✨ e ✖️ da galeria e da foto no modo debug.

**Ainda não feito ou não testado**

- **Nada foi testado com um rosto de verdade.** Faltam os marcos 2 a 4 com a câmera do Mac (Safari ou
  Chrome em `http://localhost:5173/?debug=1`): wireframe colado no rosto, perto e longe; coroa na
  cabeça; parte de trás sumindo ao girar; tremor e atraso da suavização.
- O 📤 Compartilhar não foi clicado (o Chromium do painel não tem `navigator.share`, então cairia no
  download).
- Nada foi testado no iPad.
- Se a câmera falhar, o app fica parado na tela do ▶️. O molde e o desenho poderiam funcionar sem
  câmera, mas hoje o `boot()` para no primeiro erro.

## Como rodar

```bash
npm install            # o postinstall copia o WASM do MediaPipe para public/mediapipe-wasm
npm run fetch-models   # baixa face_landmarker.task (o OBJ já está na pasta)
npm run dev            # http://localhost:5173 — no Mac, localhost é contexto seguro e a câmera funciona
npm run dev:ipad       # HTTPS autoassinado + --host, para o iPad abrir https://<ip-do-mac>:5173
npm run build          # tsc --noEmit && vite build
```

No iPad, o Safari mostra um aviso de certificado no `dev:ipad`; é preciso aceitar para a câmera
funcionar. A tela inicial mostra um botão ▶️, que liga a câmera e carrega o modelo.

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

O botão 🐞 no canto do espelho também liga e desliga o modo debug.

## Próximos passos, em ordem

1. **Rodar com o rosto, no Safari ou Chrome do Mac:** `http://localhost:5173/?debug=1`, tocar em ▶️
   e permitir a câmera. (O painel de navegador do app Claude bloqueia a câmera.)
2. **Validar a pose (marco 2 da spec).** O wireframe ciano tem de ficar colado no rosto, perto e longe
   da câmera, e com a cabeça virada. FOV de 63° e ordem coluna-maior já batem com o código-fonte do
   MediaPipe, então um desalinhamento aponta para outra causa (proporção do vídeo, layout).
   - Wireframe embaralhado ou girado de forma estranha: testar `?transpose=1`.
   - Alinhado de perto, mas desalinhado de longe (ou o contrário): ajustar `?fov=`.
   - Fixar em `src/config.ts` os valores que funcionarem.
3. **Validar a casca (marco 3) com o rosto.** Coroa acima da testa do molde na cabeça; ao girar ~70°,
   a parte de trás some. Se tremer com a cabeça parada, baixar `?mc`; se atrasar no movimento, subir
   `?beta`. (Geometria e oclusor já conferidos com pose sintética.)
4. **Teste do "F" com o rosto.** Já passou com pose sintética; confirmar com a câmera.
5. **📤 Compartilhar** no Safari (no Mac e no iPad).
6. **iPad.** `npm run dev:ipad` e abrir no Safari. Testar a câmera, o Apple Pencil (pressão e palma
   da mão), o desempenho (meta: 30 fps, ver o overlay do debug), o layout em retrato (o vídeo da
   câmera pode vir em pé) e a instalação por Compartilhar → Adicionar à Tela de Início, com a câmera
   funcionando no app instalado.

## Arquivos

| Arquivo | Papel |
| --- | --- |
| `src/main.ts` | Liga tudo: botão ▶️, barras de ferramentas, galeria, foto, layout e o laço de render |
| `src/config.ts` | Parâmetros de URL e caminhos de modelo, OBJ e WASM |
| `src/canonical.ts` | Parser do OBJ, pontos de referência (`LM`) e medidas da cabeça (`headMetrics`) |
| `src/camera.ts` | `getUserMedia` com a câmera frontal em 1280×720 |
| `src/draw/molde.ts` | Especificação do molde, conversões molde ↔ canônico e desenho das guias |
| `src/draw/brush.ts` | Canvas de desenho: Pointer Events, pressão, palma, borracha, desfazer |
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
- **Desfazer:** 10 cópias do canvas (~4,8 MB cada). Mais que isso pesa no iPad.
- **Foto:** a prévia abre num overlay, e o 📤 chama `navigator.share` num toque novo, porque o Safari
  recusa o compartilhamento depois de operações assíncronas.
- **Versões:** `@mediapipe/tasks-vision` fixado em 1.2.3 (a 1.3 ainda está em RC), three 0.187,
  Vite 8, TypeScript 5.9.
- **Cores do debug:** ciano e magenta. Não use verde contra vermelho para distinguir coisas na UI.
- O dev server do Vite devolve o `index.html` para arquivos que faltam; por isso o tracker confere o
  `content-type` antes de usar o modelo local.
