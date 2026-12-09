module FallingSand
  ( Element(..)
  , SandParams
  , RenderParams
  , packCell
  , cellElement
  , cellLife
  , cellTint
  , stepSand
  , renderSand
  ) where

import Prelude

import Data.Int as Int
import Purwgsl.Buffer (index)
import Purwgsl.Math (clampF, mix, sin, sqrt)
import Purwgsl.Random (hash2i, imul, pcgHash)
import Purwgsl.UInt (UInt, andU, orU, shlU, shrU, toInt, fromInt)
import Purwgsl.Vec (Vec2, Vec2i(..), Vec3, Vec4, mix3, vec2X, vec2Y, vec3, vec3X, vec3Y, vec3Z, vec4)

-- | Payload-free 8-element sum ADT.
-- | Automatically compacted by `purwgsl` into a bare `u32` (zero `struct Element` wrapper),
-- | and bit-packed alongside 8-bit `life` and 8-bit `tint` into a single 32-bit cell (`4 bytes/cell`).
data Element
  = Empty
  | Sand
  | Water
  | Stone
  | Wood
  | Fire
  | Steam
  | Acid

type SandParams =
  { stepIndex :: Int
  , phase :: Int
  , brushX :: Int
  , brushY :: Int
  , brushRadius :: Int
  , brushActive :: Boolean
  , brushElem :: Element
  , gravity :: Int
  }

type RenderParams =
  { width :: Int
  , height :: Int
  , time :: Number
  , brushX :: Int
  , brushY :: Int
  , brushRadius :: Int
  , showBrush :: Boolean
  }

type Block2x2 =
  { tl :: UInt
  , tr :: UInt
  , bl :: UInt
  , br :: UInt
  }

-- | Bit-pack `(Element, life [0..255], tint [0..255])` into one 32-bit `UInt` cell.
elemToInt :: Element -> Int
elemToInt e = case e of
  Empty -> 0
  Sand -> 1
  Water -> 2
  Stone -> 3
  Wood -> 4
  Fire -> 5
  Steam -> 6
  Acid -> 7

intToElem :: Int -> Element
intToElem n =
  if n == 1 then Sand
  else if n == 2 then Water
  else if n == 3 then Stone
  else if n == 4 then Wood
  else if n == 5 then Fire
  else if n == 6 then Steam
  else if n == 7 then Acid
  else Empty

packCell :: Element -> Int -> Int -> UInt
packCell elem life tint =
  let
    eBits = andU (fromInt (elemToInt elem)) (fromInt 15)
    lClamped = if life < 0 then 0 else if life > 255 then 255 else life
    tClamped = if tint < 0 then 0 else if tint > 255 then 255 else tint
    lBits = shlU (fromInt lClamped) (fromInt 8)
    tBits = shlU (fromInt tClamped) (fromInt 16)
  in
    orU eBits (orU lBits tBits)

cellElement :: UInt -> Element
cellElement cell = intToElem (toInt (andU cell (fromInt 15)))

cellLife :: UInt -> Int
cellLife cell = toInt (andU (shrU cell (fromInt 8)) (fromInt 255))

cellTint :: UInt -> Int
cellTint cell = toInt (andU (shrU cell (fromInt 16)) (fromInt 255))

isEmpty :: Element -> Boolean
isEmpty e = case e of
  Empty -> true
  _ -> false

isLiquid :: Element -> Boolean
isLiquid e = case e of
  Water -> true
  Acid -> true
  _ -> false

isDissolvable :: Element -> Boolean
isDissolvable e = case e of
  Sand -> true
  Stone -> true
  Wood -> true
  _ -> false

isFire :: Element -> Boolean
isFire e = case e of
  Fire -> true
  _ -> false

isWater :: Element -> Boolean
isWater e = case e of
  Water -> true
  _ -> false

isWood :: Element -> Boolean
isWood e = case e of
  Wood -> true
  _ -> false

isAcid :: Element -> Boolean
isAcid e = case e of
  Acid -> true
  _ -> false

isSand :: Element -> Boolean
isSand e = case e of
  Sand -> true
  _ -> false

isSteam :: Element -> Boolean
isSteam e = case e of
  Steam -> true
  _ -> false

emptyCell :: UInt
emptyCell = packCell Empty 0 0

-- | Safe grid lookup with solid Stone border outside the world bounds.
readCell :: Array UInt -> Int -> Int -> Int -> Int -> UInt
readCell grid w h x y =
  if x < 0 || x >= w || y < 0 || y >= h then
    packCell Stone 0 90
  else
    index grid (y * w + x)

-- | Extract unsigned bit-exact positive random integer in `[0, mask]` (`mask = 2^k - 1`).
randBits :: Int -> Int -> Int
randBits rnd mask = toInt (andU (fromInt rnd) (fromInt mask))

-- | Age volatile elements (Fire burns out, Steam cools & condenses back into Water).
ageCell :: UInt -> Int -> Int -> UInt
ageCell cell y rnd =
  let
    e = cellElement cell
    life = cellLife cell
    tint = cellTint cell
  in
    case e of
      Fire ->
        let
          decay = 5 + randBits rnd 7
          nextLife = life - decay
        in
          if nextLife <= 0 then
            if randBits rnd 3 == 0 then packCell Steam 70 tint
            else emptyCell
          else
            packCell Fire nextLife tint
      Steam ->
        let
          decay = if y < 6 then 8 else 2
          nextLife = life - decay
        in
          if nextLife <= 0 then
            if randBits rnd 3 == 0 then packCell Water 0 tint
            else emptyCell
          else
            packCell Steam nextLife tint
      _ -> cell

-- | Apply pairwise chemical reactions between two adjacent cells `(a, b)`.
reactPair :: UInt -> UInt -> Int -> { a :: UInt, b :: UInt }
reactPair a b rnd =
  let
    ea = cellElement a
    eb = cellElement b
    la = cellLife a
    lb = cellLife b
    ta = cellTint a
    tb = cellTint b
    roll = randBits rnd 15
  in
    -- Fire + Water => Steam + Empty
    if isFire ea && isWater eb then
      { a: packCell Steam 160 ta, b: emptyCell }
    else if isWater ea && isFire eb then
      { a: emptyCell, b: packCell Steam 160 tb }
    -- Fire + Wood => Wood ignites into Fire
    else if isFire ea && isWood eb && roll < 5 then
      { a, b: packCell Fire 210 tb }
    else if isWood ea && isFire eb && roll < 5 then
      { a: packCell Fire 210 ta, b }
    -- Acid dissolves Stone / Wood / Sand
    else if isAcid ea && isDissolvable eb && roll < 4 then
      let nextAcid = if la <= 65 then emptyCell else packCell Acid (la - 65) ta
      in { a: nextAcid, b: emptyCell }
    else if isDissolvable ea && isAcid eb && roll < 4 then
      let nextAcid = if lb <= 65 then emptyCell else packCell Acid (lb - 65) tb
      in { a: emptyCell, b: nextAcid }
    else
      { a, b }

-- | Deterministic, mass-conserving 2x2 Margolus block transition.
-- | Every thread inside the 2x2 block computes the exact same result and stores its own corner.
stepBlock :: Block2x2 -> Int -> Int -> Block2x2
stepBlock blk by rnd0 =
  let
    -- 1. Age volatile Fire & Steam cells
    tl0 = ageCell blk.tl by (pcgHash (rnd0 + 11))
    tr0 = ageCell blk.tr by (pcgHash (rnd0 + 23))
    bl0 = ageCell blk.bl (by + 1) (pcgHash (rnd0 + 37))
    br0 = ageCell blk.br (by + 1) (pcgHash (rnd0 + 53))

    -- 2. Chemical reactions across vertical and horizontal edges of the 2x2 block
    vL = reactPair tl0 bl0 (pcgHash (rnd0 + 71))
    vR = reactPair tr0 br0 (pcgHash (rnd0 + 89))
    hT = reactPair vL.a vR.a (pcgHash (rnd0 + 107))
    hB = reactPair vL.b vR.b (pcgHash (rnd0 + 131))

    tl = hT.a
    tr = hT.b
    bl = hB.a
    br = hB.b

    etl = cellElement tl
    etr = cellElement tr
    ebl = cellElement bl
    ebr = cellElement br

    flipLR = randBits (pcgHash (rnd0 + 173)) 1 == 0

    -- Helper: can heavy `top` swap straight down into lighter `bot`?
    fallsInto topE botE =
      (isSand topE && (isEmpty botE || isLiquid botE))
        || (isLiquid topE && isEmpty botE)

    -- Helper: buoyant gases rise into empty air (or swap above heavier liquids/sand)
    risesInto botE topE =
      ((isFire botE || isSteam botE) && isEmpty topE)
        || (isSteam botE && isLiquid topE)

    -- 3. Vertical gravity / buoyancy first (both columns independently)
    colLSwap = fallsInto etl ebl || risesInto ebl etl
    colRSwap = fallsInto etr ebr || risesInto ebr etr
  in
    if colLSwap || colRSwap then
      { tl: if colLSwap then bl else tl
      , tr: if colRSwap then br else tr
      , bl: if colLSwap then tl else bl
      , br: if colRSwap then tr else br
      }
    else
      -- 4. Diagonal sliding (Sand piles & liquid waterfalls)
      let
        diagLR = fallsInto etl ebr
        diagRL = fallsInto etr ebl
        gasLR = risesInto ebl etr
        gasRL = risesInto ebr etl
      in
        if diagLR && diagRL then
          if flipLR then { tl: br, tr, bl, br: tl }
          else { tl, tr: bl, bl: tr, br }
        else if diagLR then
          { tl: br, tr, bl, br: tl }
        else if diagRL then
          { tl, tr: bl, bl: tr, br }
        else if gasLR && gasRL then
          if flipLR then { tl, tr: bl, bl: tr, br }
          else { tl: br, tr, bl, br: tl }
        else if gasLR then
          { tl, tr: bl, bl: tr, br }
        else if gasRL then
          { tl: br, tr, bl, br: tl }
        else
          -- 5. Horizontal liquid & gas dispersion
          let
            flowBot = (isLiquid ebl && isEmpty ebr) || (isEmpty ebl && isLiquid ebr)
            flowTop = (isLiquid etl && isEmpty etr) || (isEmpty etl && isLiquid etr)
              || ((isSteam etl || isFire etl) && isEmpty etr)
              || (isEmpty etl && (isSteam etr || isFire etr))
          in
            { tl: if flowTop then tr else tl
            , tr: if flowTop then tl else tr
            , bl: if flowBot then br else bl
            , br: if flowBot then bl else br
            }

-- | 2D ping-pong `@compute` kernel (`workgroup_size(8, 8)`) advancing the Falling Sand world
-- | one Margolus phase per dispatch with zero write conflicts and 4-byte cells.
stepSand :: SandParams -> Array UInt -> Vec2i -> Vec2i -> UInt
stepSand params grid coord@(Vec2i x y) (Vec2i w h) =
  let
    -- Check interactive brush painting first
    dx = x - params.brushX
    dy = y - params.brushY
    r = params.brushRadius
    inBrush = params.brushActive && (dx * dx + dy * dy <= r * r)
  in
    if inBrush then
      let
        hVal = pcgHash (hash2i coord + imul params.stepIndex 374761)
        tint = randBits hVal 255
        -- Organic scatter for granular/gas brushes; solid fill for Stone/Wood/Empty
        scatter = randBits (pcgHash (hVal + 19)) 3 /= 0
        paintCell = case params.brushElem of
          Empty -> emptyCell
          Stone -> packCell Stone 0 tint
          Wood -> packCell Wood 0 tint
          Sand -> if scatter then packCell Sand 0 tint else readCell grid w h x y
          Water -> if scatter then packCell Water 0 tint else readCell grid w h x y
          Fire -> if scatter then packCell Fire (190 + (tint / 4)) tint else readCell grid w h x y
          Steam -> if scatter then packCell Steam (180 + (tint / 4)) tint else readCell grid w h x y
          Acid -> if scatter then packCell Acid 240 tint else readCell grid w h x y
      in
        paintCell
    else
      let
        -- 4-phase Margolus offset cycling: (0,0), (1,1), (1,0), (0,1)
        ph = params.phase - (params.phase / 4) * 4
        ox = if ph == 1 || ph == 2 then 1 else 0
        oy = if ph == 1 || ph == 3 then 1 else 0
        sx = x - ox
        sy = y - oy
        -- Floor division by 2 for non-negative or -1 coordinates
        bx = (if sx < 0 then -2 else (sx / 2) * 2) + ox
        by = (if sy < 0 then -2 else (sy / 2) * 2) + oy
        lx = x - bx
        ly = y - by
      in
        -- Keep boundary cells outside active 2x2 tiles unchanged
        if bx < 0 || by < 0 || (bx + 1) >= w || (by + 1) >= h then
          readCell grid w h x y
        else
          let
            blk :: Block2x2
            blk =
              { tl: readCell grid w h bx by
              , tr: readCell grid w h (bx + 1) by
              , bl: readCell grid w h bx (by + 1)
              , br: readCell grid w h (bx + 1) (by + 1)
              }
            rnd = pcgHash (imul bx 73856093 + imul by 19349663 + imul params.stepIndex 83492791)
            out = stepBlock blk by rnd
          in
            if lx == 0 && ly == 0 then out.tl
            else if lx == 1 && ly == 0 then out.tr
            else if lx == 0 && ly == 1 then out.bl
            else out.br

-- | Fullscreen `@fragment` shader reading the bit-packed `Array UInt` grid zero-copy.
-- | Dispatches directly on the compacted bare `u32` `Element` via native WGSL `switch (elem)`.
renderSand :: RenderParams -> Array UInt -> Vec2 -> Vec4
renderSand params grid uv =
  let
    u = clampF (vec2X uv) 0.0 0.9999
    v = clampF (vec2Y uv) 0.0 0.9999
    px = Int.floor (u * Int.toNumber params.width)
    py = Int.floor (v * Int.toNumber params.height)
    cx = if px < 0 then 0 else if px >= params.width then params.width - 1 else px
    cy = if py < 0 then 0 else if py >= params.height then params.height - 1 else py
    cell = index grid (cy * params.width + cx)
    elem = cellElement cell
    life = Int.toNumber (cellLife cell) / 255.0
    tint = Int.toNumber (cellTint cell) / 255.0
    t = params.time

    baseCol :: Vec3
    baseCol = case elem of
      Empty ->
        -- Deep cavernous backdrop with subtle depth gradient
        mix3 (vec3 0.035 0.045 0.075) (vec3 0.07 0.08 0.125) v
      Sand ->
        mix3 (vec3 0.76 0.58 0.28) (vec3 0.96 0.81 0.46) tint
      Water ->
        let
          wave = 0.5 + 0.5 * sin (t * 4.2 + Int.toNumber cx * 0.18 + Int.toNumber cy * 0.25)
          shimmer = clampF (tint * 0.45 + wave * 0.55) 0.0 1.0
        in
          mix3 (vec3 0.08 0.36 0.72) (vec3 0.24 0.70 0.96) shimmer
      Stone ->
        let
          strata = 0.5 + 0.5 * sin (Int.toNumber cy * 0.35 + tint * 2.0)
        in
          mix3 (vec3 0.24 0.26 0.31) (vec3 0.46 0.48 0.54) (mix tint strata 0.45)
      Wood ->
        let
          grain = 0.5 + 0.5 * sin (Int.toNumber cy * 0.65 + Int.toNumber cx * 0.06 + tint * 3.0)
        in
          mix3 (vec3 0.36 0.21 0.11) (vec3 0.58 0.36 0.19) (mix tint grain 0.6)
      Fire ->
        let
          flicker = clampF (life * 0.85 + 0.15 * sin (t * 18.0 + tint * 12.0)) 0.0 1.0
        in
          if flicker > 0.62 then
            mix3 (vec3 1.0 0.55 0.08) (vec3 1.0 0.96 0.68) ((flicker - 0.62) / 0.38)
          else
            mix3 (vec3 0.55 0.07 0.02) (vec3 1.0 0.48 0.06) (flicker / 0.62)
      Steam ->
        let
          alpha = clampF (0.25 + life * 0.65) 0.0 1.0
          bg = mix3 (vec3 0.035 0.045 0.075) (vec3 0.07 0.08 0.125) v
        in
          mix3 bg (vec3 (0.74 + tint * 0.18) (0.80 + tint * 0.15) (0.88 + tint * 0.10)) alpha
      Acid ->
        let
          pulse = 0.5 + 0.5 * sin (t * 6.5 + Int.toNumber cx * 0.28 - Int.toNumber cy * 0.15 + tint * 6.0)
        in
          mix3 (vec3 0.22 0.78 0.08) (vec3 0.68 1.0 0.24) pulse

    -- Crisp brush reticle overlay
    bdx = Int.toNumber (cx - params.brushX)
    bdy = Int.toNumber (cy - params.brushY)
    bDist = sqrt (bdx * bdx + bdy * bdy)
    bRad = Int.toNumber params.brushRadius
    onRing = params.showBrush && bDist >= (bRad - 0.9) && bDist <= (bRad + 0.9)
    finalCol = if onRing then mix3 baseCol (vec3 1.0 1.0 1.0) 0.75 else baseCol
  in
    vec4 (vec3X finalCol) (vec3Y finalCol) (vec3Z finalCol) 1.0
