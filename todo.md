# `purwgsl`: Roadmap Mosaïque de Démo (Demo-Driven Compiler Evolution)

> **Principe directeur :** chaque item de la mosaïque live (`https://0x000000000000000000001.github.io/purwgsl/`) est un POC interactif **CPU (PureScript JS) vs GPU (WebGPU WGSL)** conçu pour **débloquer et prouver une nouvelle capacité générale du compilateur `purwgsl`**.
>
> Aucun hack spécifique à une démo : chaque nouvelle tuile correspond à une vraie passe ou fonctionnalité réutilisable dans le compilateur, le bridge `*.layout.js` ou la bibliothèque standard `Purwgsl.*`, documentée au fil de l’eau dans `README.md`.

---

## Prérequis : Infrastructure Mosaïque & README (avant le POC #02)

- [x] Transformer `docs/index.html` en **mosaïque responsive** (grille de cartes, thème sombre WebGPU cohérent avec `Particles`) :
  - Chaque carte affiche : numéro, titre, aperçu visuel, courte accroche, **badges des facultés compilateur** illustrées, et lien direct vers la démo.
  - Les liens existants vers `https://0x000000000000000000001.github.io/purwgsl/` arrivent sur la mosaïque avec `#01 Particles` en première tuile (1 clic).
- [x] Déplacer chaque démo dans un sous-dossier dédié : `demo/<slug>/` → synchronisé vers `docs/<slug>/`, avec un bouton `← All demos` dans le HUD de chaque POC.
- [x] Créer un script racine `demo/build-all.mjs` (branché sur `npm run demo:build`) compilant tous les POCs + générant/copiant `docs/index.html`.
- [x] Mettre à jour `README.md` avec une section **Live Demos** expliquant le principe (*1 tuile = 1 capacité compilateur*) et un tableau récapitulatif : `Demo · Compiler capabilities · Source (PS → WGSL)`.

---

## Vue d’ensemble (16 items, grille 4×4 à terme)

| # | POC | Domaine | Facultés `purwgsl` débloquées / prouvées | Statut |
| --- | --- | --- | --- | --- |
| **01** | **Particles (250k)** | Physique 2D | `@compute` 1D (`Params -> Item -> Item`), Records, Sum ADT, `Vec2`, layout §14.4 | ✅ Fait |
| **02** | **3D Raymarching SDF** | Rendu 3D | `@fragment` (0 WGSL manuel), boucles `loop`, `Vec3`/`Vec4`, `Maybe` polymorphe, typeclasses | ✅ Fait |
| **03** | **Boids Flocking / N-Body** | Multi-agents | `var<storage, read>` (`Array Item`), ping-pong, spécialisation de buffers inter-fonctions | ✅ Fait |
| **04** | **Reaction-Diffusion 2D** | EDP / Turing | `@compute` 2D `@workgroup_size(8, 8)`, `Vec2i`/`Vec2u`, stencils, multi-substeps | ⬜ À faire |
| **05** | **Procedural 3D Ocean / Terrain** | Moteur 3D | Pipeline `@vertex` + `@fragment`, `@location` varyings, `Mat3`/`Mat4`, vertex layouts | ⬜ À faire |
| **06** | **Live Image / Webcam Filter Lab** | Traitement d’image | `texture_2d`, `sampler`, `texture_storage_2d`, `FixedArray n a` (`array<T, N>`) | ⬜ À faire |
| **07** | **Bitonic Sort & Prefix Scan** | Algos parallèles | Mémoire partagée `var<workgroup>`, `workgroupBarrier()`, `local_invocation_id` | ⬜ À faire |
| **08** | **Strange Attractors Heatmap** | Fractales / Data | Atomiques (`atomic<u32>`, `atomicAdd`), bindings multiples hétérogènes, multi-pass | ⬜ À faire |
| **09** | **Digit Recognizer (Mini-MLP)** | IA / ML | Tiled MatMul, `override` (constantes de spécialisation), `UInt` (`u32`), packing | ⬜ À faire |
| **10** | **3D Monte Carlo Path Tracer** | Rendu PBR | PRNG déterministe `u32`/bitwise (`bitcast`), défonctionnalisation HOF statiques | ⬜ À faire |
| **11** | **Falling Sand (Noita-style)** | Automates / Jeux | `switch` sur Sum ADT, enums compacts (`u32`), compaction de payloads ADT | ⬜ À faire |
| **12** | **2D Fluid Simulation (Navier-Stokes)** | Fluides / VFX | Multi-kernels dans un seul module (`--kernels`), graphe de passes partagé | ⬜ À faire |
| **13** | **3D Cloth / Soft-Body (XPBD)** | Physique 3D | Zero-copy `@compute` → Vertex Buffer, graphes de contraintes, `newtype` zero-cost | ⬜ À faire |
| **14** | **GPU Audio Synth & Live FFT** | Audio / DSP | FFT Radix-2 (builtins bit-level), readback async GPU → CPU typé, WebAudio | ⬜ À faire |
| **15** | **3D Voxel / Volumetric Raycaster** | Volumétrique | `@compute` 3D `@workgroup_size(4, 4, 4)`, `texture_3d`, DDA 3D, subgroups optionnels | ⬜ À faire |
| **16** | **Neural Cellular Automata** | IA générative | `enable f16;` (avec repli `f32`), réductions workgroup (Softmax/LayerNorm), fusion | ⬜ À faire |

---

## Détail des items par palier

### Palier 1 : Fondations Graphics & Compute

#### [x] #01 · Particles (250k)
- **Statut :** déjà en ligne (`demo/particles/` → à migrer vers `docs/particles/`).
- **Facultés illustrées :**
  - Compute 1D embarrassingly parallel (`Params -> Particle -> Particle`, `var<storage, read_write>`).
  - Records imbriqués, Sum ADT (`Force`), `Vec2`, builtins math (`Purwgsl.Math`), bridge `*.layout.js` aligné W3C WGSL §14.4.

#### [x] #02 · 3D Raymarching SDF
- **Pourquoi en #02 :** contraste maximal avec `Particles` (on passe du `@compute` 2D au **rendu 3D 100 % PureScript** avec 0 ligne de WGSL écrite à la main) tout en exploitant des briques déjà prêtes dans le compilo.
- **Nouvelles facultés `purwgsl` :**
  - Mode **Fragment Shader** (`--fragment <fn>`, ex. `Params -> Vec2 -> Vec4`) : émission automatique d’un `@vertex` fullscreen triangle + `@fragment` entrypoint.
  - Mise en production live des **boucles tail-récursives** (`LetRec` → `loop { ... continue; }`), de **`Vec3` / `Vec4`**, des **ADT polymorphes** (`Data.Maybe.Maybe Hit`) et de la **monomorphisation de typeclasses** (ex. `class SDF a`).
  - Nouveaux builtins dans `Purwgsl.Vec` / `Purwgsl.Math` (`reflect`, `refract`, `step`, `sign`, `mod`).
- **Expérience démo :** scène 3D morphing (sphères, tore, fusion lisse `smin`, ombres douces, réflexions), caméra orbitale souris/tactile, Sum ADT `Material` / `Scene` commutable en direct ; CPU rend dans un `ImageData` 2D avec exactement la même fonction `shadePixel`.

#### [x] #03 · Boids Flocking / N-Body Galaxy
- **Pourquoi :** brise la limite « chaque thread ne voit que son propre élément » et débloque tout le calcul inter-threads.
- **Nouvelles facultés `purwgsl` :**
  - **Buffers en lecture seule (`var<storage, read>`)** en paramètre de kernel : `stepBoid :: Params -> Array Boid -> Int -> Boid` (et `Array In -> Int -> Out`).
  - **Double-buffering ping-pong** natif (`buf_in` read-only -> `buf_out` read-write) avec métadonnées `pingPong` / `inItemStruct` dans `*.layout.js`.
  - **Spécialisation statique portable WGSL 1.0** des paramètres `Array T` vers les bindings module-scope (`buf_in`) à travers toute chaîne de fonctions auxiliaires + module `Purwgsl.Buffer` (`length`, `index`).
- **Expérience démo :** 4 000 à 8 000 boids (séparation, alignement, cohésion + prédateur/aimant au curseur) en $O(N^2)$, avec un écart spectaculaire entre CPU JS et GPU WGSL.

#### [ ] #04 · Reaction-Diffusion 2D (Gray-Scott)
- **Pourquoi :** introduit le calcul sur grilles 2D / images (stencils de voisinage, base des EDP et des convolutions).
- **Nouvelles facultés `purwgsl` :**
  - **Compute 2D** (`--workgroup-size 8,8`, `gid.xy`, garde de bornes 2D).
  - Vecteurs entiers (`Vec2i` → `vec2<i32>`, `Vec2u` → `vec2<u32>`) + opérations entières/modulo pour coordonnées toroïdales.
  - Exécution multi-substeps (ex. 8 à 16 pas ping-pong par frame côté GPU) avant affichage.
- **Expérience démo :** motifs de Turing organiques sur grille 512×512 qu’on ensemence à la souris ou au doigt, avec Sum ADT de régimes (`Coral | Mitosis | Solitons | Maze`).

---

### Palier 2 : Pipeline Graphique Complet & Mémoire GPU

#### [ ] #05 · Procedural 3D Ocean / Terrain Mesh
- **Nouvelles facultés `purwgsl` :**
  - **Pipeline graphique complet `@vertex` + `@fragment`** compilé depuis un même module PureScript : les champs du record `Varyings` retourné par le vertex shader deviennent automatiquement `@location(0..N)` en sortie du vertex et en entrée du fragment.
  - **Matrices natives** (`Purwgsl.Mat` : `Mat3` → `mat3x3<f32>`, `Mat4` → `mat4x4<f32>`, produits `mulMat4Vec4`, `mulMat4`, layout §14.4 colonne-majeur).
  - Génération du `GPUVertexBufferLayout` dans `*.layout.js` à partir du record `Vertex`.
- **Expérience démo :** océan 3D animé (vagues de Gerstner + éclairage spéculaire / Fresnel) ou terrain procédural fBm ; mode CPU recalcule le maillage en JS vs `@vertex` GPU.

#### [ ] #06 · Live Image / Webcam Filter Lab
- **Nouvelles facultés `purwgsl` :**
  - **Textures & Samplers WGSL** (`Purwgsl.Texture` : `Texture2D`, `Sampler`, `StorageTexture2D`, `textureSample`, `textureLoad`, `textureStore`, `textureDimensions`).
  - **Tableaux de taille fixe** (`FixedArray n a` → `array<T, N>`) pour noyaux de convolution 3×3 / 5×5 et palettes de couleurs.
- **Expérience démo :** filtres temps réel en Sum ADT (`Sobel | GaussianBlur | ChromaticAberration | Dither | CRT`) sur image test ou webcam, avec rideau avant/après et bascule CPU (`ImageData`) / GPU.

#### [ ] #07 · GPU Bitonic Sort & Parallel Prefix Sum (Scan)
- **Nouvelles facultés `purwgsl` :**
  - **Mémoire partagée de workgroup (`var<workgroup>`)** et synchronisation **`workgroupBarrier()`**.
  - Accès aux builtins de topologie : `local_invocation_id`, `local_invocation_index`, `workgroup_id`, `num_workgroups`.
  - Abstraction PureScript sûre/scopée pour la mémoire partagée, avec exécution équivalente sur CPU JS pour la vérification et le toggle live.
- **Expérience démo :** tri visuel (arc-en-ciel / barres) et scan préfixe en direct sur 256k à 1M d’éléments.

#### [ ] #08 · Strange Attractors Density Heatmap
- **Nouvelles facultés `purwgsl` :**
  - **Opérations atomiques WGSL** (`Purwgsl.Atomic` : `atomic<u32>`, `atomic<i32>`, `atomicAdd`, `atomicMax`, `atomicMin`, `atomicExchange`, `atomicCompareExchangeWeak`).
  - **Bindings storage multiples hétérogènes** dans un même kernel (`@binding(0..k)` dérivés automatiquement des arguments de la fonction PureScript).
  - Pipeline multi-passes (`clear` → `splat` atomique → `tonemap` logarithmique).
- **Expérience démo :** 2M+ d’itérations par frame d’attracteurs (Clifford, Peter de Jong, Ikeda en Sum ADT) dessinant des voiles lumineux ultra-fins en temps réel.

---

### Palier 3 : Expressivité PureScript & Architectures Multi-Passes

#### [ ] #09 · Interactive Digit Recognizer (Mini-MLP & Tiled MatMul)
- **Nouvelles facultés `purwgsl` :**
  - **Multiplication matricielle tuilée** combinant `var<workgroup>` + multiples buffers `storage, read` (poids & biais pré-entraînés).
  - **Constantes de spécialisation (`override`)** pour paramétrer tailles de tuiles / dimensions à l’instanciation du pipeline WebGPU.
  - Type **`UInt` (`u32`)** de première classe + intrinsèques de packing (`pack4x8snorm`, `unpack4x8unorm`) pour poids compressés.
- **Expérience démo :** canevas où l’on dessine un chiffre (MNIST), visualisation en direct des couches cachées + probabilités, et benchmark batch (ex. 10k inférences CPU vs GPU).

#### [ ] #10 · 3D Monte Carlo Path Tracer
- **Nouvelles facultés `purwgsl` :**
  - **`Purwgsl.Random`** : PRNG déterministe `u32` (PCG32 / Hash) avec arithmétique bitwise complète et **`bitcast<f32>` / `bitcast<u32>`**, bit-à-bit identique entre CPU JS et GPU WGSL.
  - **Défonctionnalisation / spécialisation des HOF statiques** : permettre d’écrire des combinateurs PureScript idiomatiques (`foldRange`, `iterateN`, `sampleHemisphere`) prenant des fonctions en argument, complètement inlinés/spécialisés avant codegen WGSL (sans closures runtime).
  - Accumulation progressive multi-frames en `vec4<f32>`.
- **Expérience démo :** Cornell Box / sphères verre, métal et émissives qui convergent vers un rendu photoréaliste à 60 FPS sur GPU (vs bruit quasi figé sur CPU).

#### [ ] #11 · Falling Sand (Cellular Automata Rich Physics)
- **Nouvelles facultés `purwgsl` :**
  - **Lowering des pattern matches de Sum ADT vers `switch (x.tag)`** (meilleur code généré et meilleure divergence GPU que les cascades `if / else if`).
  - **Compaction des ADTs** :
    - Enums sans payload → simple `u32` (au lieu d’un struct `{ tag: u32 }`).
    - Stratégies compactes / bit-packing des états de cellules pour diviser la bande passante mémoire.
- **Expérience démo :** bac à sable interactif (voisinage de Margolus sans race condition) avec 8+ éléments en ADT (`Empty | Sand | Water | Stone | Wood | Fire | Steam | Acid`) que l’on dessine au pinceau.

#### [ ] #12 · 2D Fluid Simulation (Navier-Stokes, Smoke & Dye)
- **Nouvelles facultés `purwgsl` :**
  - **Compilation multi-kernels dans un seul module PureScript** (ex. `--kernels splat,advect,divergence,jacobi,project`) partageant structs, uniforms et helpers dans un unique `.wgsl` sans duplication.
  - Bilinear sampling / advection sur grilles 2D + orchestration déclarative d’un graphe de passes depuis `*.layout.js`.
- **Expérience démo :** fluide visqueux coloré ultra-réactif à la souris et au tactile, 100 % écrit en PureScript.

---

### Palier 4 : GPU Avancé, Zero-Copy & IA

#### [ ] #13 · 3D Cloth / Soft-Body Physics (XPBD)
- **Nouvelles facultés `purwgsl` :**
  - **Interop `@compute` → `@vertex` zero-copy** : le même record PureScript `ClothNode` sert de sortie `storage, read_write` au solveur physique et de vertex buffer au pipeline de rendu, sans aucun aller-retour CPU.
  - Buffers de contraintes indexées (`Array Constraint` → indices dans `Array ClothNode`) + garantie **zero-cost des `newtype`** en WGSL.
- **Expérience démo :** drapeau / tissu 3D haute résolution soumis au vent, collisions avec une sphère déplaçable, déchirure interactive.

#### [ ] #14 · GPU Audio Synthesizer & Live FFT Spectrogram
- **Nouvelles facultés `purwgsl` :**
  - **Intrinsèques bit-level WGSL** (`reverseBits`, `countTrailingZeros`, `firstLeadingBit`, `countOneBits`) pour **FFT Radix-2** GPU.
  - **Readback asynchrone GPU → CPU typé** généré dans `*.layout.js` (`readItems` / staging buffer + `mapAsync`) pour renvoyer des blocs audio vers WebAudio.
- **Expérience démo :** synthétiseur additif/granulaire (milliers de partiels décrits par un ADT d’oscillateurs/filtres) calculé sur GPU + spectrogramme FFT en direct.

#### [ ] #15 · 3D Volumetric / Voxel Raycaster
- **Nouvelles facultés `purwgsl` :**
  - **Compute 3D** (`--workgroup-size 4,4,4`, `gid.xyz`) + **Textures 3D (`texture_3d<f32>`)**.
  - Traversée de grille 3D (**DDA Amanatides & Woo**) en boucle tail-récursive PureScript.
  - Support optionnel des **subgroups** (`subgroupAdd`, `subgroupBallot`) avec détection / repli portable.
- **Expérience démo :** monde voxel destructible ou nuages volumétriques éclairés en temps réel.

#### [ ] #16 · Neural Cellular Automata (NCA)
- **Nouvelles facultés `purwgsl` :**
  - **Extension WGSL `enable f16;`** (calcul demi-précision pour l’IA) avec repli `f32` automatique si l’adaptateur WebGPU ne supporte pas `shader-f16`.
  - **Réductions parallèles dans un workgroup** (max/sum reductions réutilisables pour `softmax` et `layerNorm`).
  - **Composition / fusion statique de passes** (perceptions Sobel + couches MLP par cellule sans buffers intermédiaires).
- **Expérience démo :** organisme neuronal vivant qui fait pousser et **auto-régénère** le logo `purwgsl` / PureScript même quand l’utilisateur en efface des morceaux au doigt ou à la souris.
