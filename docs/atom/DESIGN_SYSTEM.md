# ATOM design system

Shared tokens and primitives for later ATOM pages. This commit does not build the commercial pages or the image set. The current `/reliseii` stub can stay until that later commit.

Shop pages keep the existing gold/black identity in `src/index.css`. ATOM tokens live under `.atom-brand` and must not replace shop `:root` values.

## Import

Later ATOM pages should import:

```ts
import {
  ATOM_COLORS,
  ATOM_SLOGANS,
  AtomPage,
  AtomStack,
  AtomHeading,
  AtomText,
  AtomSlogan,
  AtomCard,
  AtomBadge,
  AtomButton,
  AtomBrandLockup,
} from "@/atom/design";
```

`AtomPage` already loads `tokens.css` and `primitives.css`. Wrap ATOM page content in `AtomPage` so the tokens apply.

Do not import these primitives into shop homepage, catalog, or repair pages.

## Color tokens

| Name | Token | Hex |
| --- | --- | --- |
| Deep Space | `--atom-deep-space` | `#050810` |
| Midnight | `--atom-midnight` | `#101B32` |
| Intelligence Blue | `--atom-intelligence-blue` | `#367EFF` |
| Silver Light | `--atom-silver-light` | `#B9D7FF` |
| Voice Energy | `--atom-voice-energy` | `#FF8A42` |
| Empathy | `--atom-empathy` | `#56D8C4` |
| Deep Mind | `--atom-deep-mind` | `#9564F4` |
| Premium Gold | `--atom-premium-gold` | `#F5C96B` |
| Pure Light | `--atom-pure-light` | `#F5F7FC` |

TypeScript copies: `ATOM_COLORS` in `src/atom/design/tokens.ts`.

Living Sphere state colors stay in `AtomVisualState.ts`. They are sphere lighting, not page chrome.

## Type and space

- Display: Oswald
- Body: Roboto
- Radius: 16 px cards, 10 px buttons
- Space scale: 4 / 8 / 12 / 16 / 24 / 32 px

## Primitives

| Component | Role |
| --- | --- |
| `AtomPage` | Brand scope and page background |
| `AtomStack` | Vertical rhythm |
| `AtomHeading` | Display titles |
| `AtomText` | Body copy |
| `AtomSlogan` | Official slogans only |
| `AtomCard` | Surface block |
| `AtomBadge` | Small ATOM label |
| `AtomButton` | Primary, ghost, or voice action |
| `AtomBrandLockup` | Badge plus primary slogan |

## Motion

Respect `prefers-reduced-motion`. Primitives do not add looping decoration.

## Out of scope here

- Full commercial pages
- ATOM image set
- Restyling the shop
- Publishing or deploying

## Сборка V11 для проверки

Цвета берутся из src/atom/design/tokens.css и ограничены .atom-brand. Главный экран использует один экземпляр AtomOrb, контроллер передаёт состояние и амплитуду отдельно. Элемент работает с клавиатуры. Уменьшение движения сохраняет статичные формы. Панель «Образы» не открывает микрофон при выборе реакции. Камера и файлы требуют отдельного действия. Плавающий виджет магазина сохраняет размеры 62 и 96 px и отдельный движок WebGL. Большая сфера использует Canvas 2D с проекцией координат и снижением плотности частиц.
